/**
 * 100% Static Web controller for Espejo Mágico (BAR DE LOS CHANDI — Neón 80s/90s & Edición Navideña).
 * Zero backend required: runs on Netlify, Vercel, Cloudflare Pages, GitHub Pages, or any HTTPS host.
 * Storage: IndexedDB locally + optional Supabase Cloud for 4G/5G QR Digital Album.
 * Printing: Exact 100mm x 150mm multi-copy @media print (silent with Chrome/Edge --kiosk-printing).
 */

import { CameraManager, isMobileDevice } from './camera.js';
import { composePhoto10x15 } from './frames.js';
import { GestureEngine } from './gestures.js';
import { generateTestCardDataUrl, printPhotoWeb10x15 } from './print-web.js';
import { generateQrDataUrl } from './qr.js';
import { SoundEffects } from './sound.js';
import {
  deletePhotoRecord,
  ensureEventRecord,
  getAlbumPageUrl,
  getEventPhotos,
  isCloudEnabled,
  listEvents,
  loadConfig,
  recordPhotoPrint,
  saveCapturedPhoto,
  saveConfig,
  slugifyEventId,
  testCloudConnection,
} from './storage.js';
import { getEditionPreset } from './theme-defaults.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 28;

class EspejoWebApp {
  constructor() {
    this.config = loadConfig();
    this.state = 'idle'; // 'idle' | 'slideshow' | 'countdown' | 'preview' | 'copies' | 'printing'
    this.isRetake = false;
    this.copiesOrigin = 'capture'; // 'capture' | 'slideshow'
    this.lastPrintOrigin = 'capture';
    this.selectedCopies = Number(this.config.default_copies || 1);
    this.currentPhoto = null;
    this.drawerOpen = false;
    this.demoModeForced = false;

    this.holdGesture = null;
    this.holdStartMs = 0;
    this.cooldownUntilMs = 0;
    this.autoReturnTimer = null;

    this.reviewTimer = null;
    this.reviewLastInteractionMs = 0;
    this.copiesTimer = null;
    this.copiesLastInteractionMs = 0;

    this.lastActivityMs = performance.now();
    this.idleWatcherTimer = null;
    this.slideshowLoading = false;
    this.slideshowPhotos = [];
    this.slideshowIndex = 0;
    this.slideshowTickTimer = null;
    this.slideShownAtMs = 0;

    this.sound = new SoundEffects();
    this._bindDom();
    this._bindEvents();
  }

  _bindDom() {
    this.appEl = document.getElementById('mirror-app');
    this.videoEl = document.getElementById('camera-video');
    this.demoCanvasEl = document.getElementById('demo-canvas');
    this.handCanvasEl = document.getElementById('hand-canvas');
    this.flashEl = document.getElementById('flash-overlay');
    this.toastEl = document.getElementById('toast');

    this.eventTitleEl = document.getElementById('event-title');
    this.eventSubtitleEl = document.getElementById('event-subtitle');
    this.gestureChipEl = document.getElementById('gesture-status-chip');
    this.gestureChipTextEl = document.getElementById('gesture-status-text');

    this.countdownNumberEl = document.getElementById('countdown-number');
    this.countdownCaptionEl = document.getElementById('countdown-caption');

    this.previewImgEl = document.getElementById('preview-photo-img');
    this.previewCopiesBadgeEl = document.getElementById('preview-copies-badge');
    this.reviewPromptPillEl = document.getElementById('review-prompt-pill');
    this.reviewTimeoutFillEl = document.getElementById('review-timeout-fill');
    this.retakeTitleEl = document.getElementById('btn-retake-title');
    this.retakeSubEl = document.getElementById('btn-retake-sub');
    this.printBtnTitleEl = document.getElementById('btn-print-title');
    this.cancelPrintTitleEl = document.getElementById('btn-cancel-print-title');
    this.cancelPrintSubEl = document.getElementById('btn-cancel-print-sub');
    this.copiesTimeoutPillEl = document.getElementById('copies-timeout-pill');
    this.copiesTimeoutFillEl = document.getElementById('copies-timeout-fill');

    this.slideshowImgEl = document.getElementById('slideshow-photo-img');
    this.slideshowCounterEl = document.getElementById('slideshow-counter');
    this.slideshowTimerFillEl = document.getElementById('slideshow-timer-fill');
    this.slideshowIntervalLabelEl = document.getElementById('slideshow-interval-label');
    this.btnSlidePrevEl = document.getElementById('btn-slide-prev');
    this.btnSlideNextEl = document.getElementById('btn-slide-next');
    this.slidePrevFillEl = document.getElementById('slide-prev-fill');
    this.slideNextFillEl = document.getElementById('slide-next-fill');

    this.liveGestureBarEl = document.getElementById('live-gesture-bar');
    this.liveGestureTextEl = document.getElementById('live-gesture-text');

    this.ringPalmEl = document.getElementById('ring-palm');
    this.ringSlideshowPalmEl = document.getElementById('ring-slideshow-palm');
    this.ringSlideshowPrintEl = document.getElementById('ring-slideshow-print');
    this.ringApproveEl = document.getElementById('ring-approve');
    this.ringRetakeEl = document.getElementById('ring-retake');
    this.ringConfirmEl = document.getElementById('ring-confirm');
    this.ringCancelEl = document.getElementById('ring-cancel');
    this.miniQrCardEl = document.getElementById('mini-qr-card');
    this.miniQrImgEl = document.getElementById('mini-qr-img');

    this.printingThumbEl = document.getElementById('printing-thumb-img');
    this.printingQrEl = document.getElementById('printing-qr-img');
    this.printingQrBoxEl = document.getElementById('printing-qr-box');
    this.printingTitleEl = document.getElementById('printing-title');
    this.printingSubtitleEl = document.getElementById('printing-subtitle');
    this.autoReturnFillEl = document.getElementById('auto-return-fill');

    this.drawerEl = document.getElementById('settings-drawer');
    this.drawerBackdropEl = document.getElementById('drawer-backdrop');

    this.camera = new CameraManager(this.videoEl, this.demoCanvasEl);
    this.gestures = new GestureEngine(this.videoEl, this.handCanvasEl, {
      getStage: () => this.state,
      onGestureFrame: (gesture, hasHand, now) => this._handleGestureFrame(gesture, hasHand, now),
      onStatus: (level, text) => this._setGestureStatus(level, text),
    });

    [
      this.ringPalmEl,
      this.ringSlideshowPalmEl,
      this.ringSlideshowPrintEl,
      this.ringApproveEl,
      this.ringRetakeEl,
      this.ringConfirmEl,
      this.ringCancelEl,
    ].forEach((el) => {
      if (!el) return;
      el.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
      el.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;
    });
  }

  _bindEvents() {
    ['pointerdown', 'keydown'].forEach((evt) => {
      window.addEventListener(
        evt,
        () => {
          this.lastActivityMs = performance.now();
          if (this.state === 'copies') this._resetCopiesTimeout();
        },
        { passive: true }
      );
    });

    this.btnSlidePrevEl.addEventListener('click', () => {
      if (this.state === 'slideshow') this.stepSlideshow(-1);
    });
    this.btnSlideNextEl.addEventListener('click', () => {
      if (this.state === 'slideshow') this.stepSlideshow(1);
    });
    document.getElementById('btn-slideshow-print').addEventListener('click', () => {
      if (this.state === 'slideshow') this.openCopiesFromSlideshow();
    });
    document.getElementById('btn-exit-slideshow').addEventListener('click', () => {
      if (this.state === 'slideshow') this.exitSlideshowToPhotoMode();
    });

    document.getElementById('btn-manual-shoot').addEventListener('click', () => {
      if (this.state === 'idle') this.startCountdown(false);
    });
    document.getElementById('btn-approve-photo').addEventListener('click', () => {
      if (this.state === 'preview') this.approvePhotoForCopies();
    });
    document.getElementById('btn-retake-photo').addEventListener('click', () => {
      if (this.state === 'preview') this.handleReviewThumbsDown();
    });
    document.getElementById('btn-confirm-print').addEventListener('click', () => {
      if (this.state === 'copies') this.confirmAndPrint();
    });
    document.getElementById('btn-cancel-print').addEventListener('click', () => {
      if (this.state === 'copies') this.cancelFromCopies();
    });
    document.getElementById('btn-new-photo').addEventListener('click', () => {
      this.returnAfterPrinting();
    });

    document.querySelectorAll('.copy-pill').forEach((btn) => {
      btn.addEventListener('click', () => this.setCopies(Number(btn.dataset.copies), true));
    });

    document.getElementById('btn-flip-camera')?.addEventListener('click', () => this.flipCamera());
    document.getElementById('btn-flip-camera-drawer')?.addEventListener('click', () => this.flipCamera());
    document.getElementById('btn-fullscreen').addEventListener('click', () => this.toggleFullscreen());
    document.getElementById('btn-open-settings').addEventListener('click', () => this.toggleDrawer(true));
    document.getElementById('btn-close-settings').addEventListener('click', () => this.toggleDrawer(false));
    this.drawerBackdropEl.addEventListener('click', () => this.toggleDrawer(false));

    document.querySelectorAll('.drawer-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.drawer-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
      });
    });

    document.getElementById('btn-save-settings').addEventListener('click', () => this.saveSettingsFromForm());
    document.getElementById('btn-print-test').addEventListener('click', () => this.printTestPage());
    document.getElementById('btn-create-event').addEventListener('click', () => this.createNewEvent());
    document.getElementById('btn-toggle-demo').addEventListener('click', () => this.toggleDemoCamera());
    document.getElementById('input-custom-frame').addEventListener('change', (e) => this.uploadCustomFrame(e));
    document.getElementById('btn-test-cloud').addEventListener('click', () => this.testCloudFromForm());

    const zoomSlider = document.getElementById('cfg-gallery-zoom');
    if (zoomSlider) {
      zoomSlider.addEventListener('input', (e) => this._applyGalleryZoom(Number(e.target.value)));
    }
    document.querySelectorAll('.zoom-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.zoom || 100);
        if (zoomSlider) zoomSlider.value = String(val);
        this._applyGalleryZoom(val);
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === 'c') {
        e.preventDefault();
        this.toggleDrawer(!this.drawerOpen);
        return;
      }
      if (key === 'f') {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }
      if (key === 'd') {
        e.preventDefault();
        this.toggleDemoCamera();
        return;
      }
      if (this.drawerOpen) {
        if (key === 'escape') this.toggleDrawer(false);
        return;
      }

      if (this.state === 'slideshow') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.stepSlideshow(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.stepSlideshow(-1);
        } else if (key === 'p') {
          e.preventDefault();
          this.openCopiesFromSlideshow();
        } else if (e.code === 'Space' || key === 'enter' || key === 'escape') {
          e.preventDefault();
          this.exitSlideshowToPhotoMode();
        }
      } else if (this.state === 'idle' && (e.code === 'Space' || key === 'enter')) {
        e.preventDefault();
        this.startCountdown(false);
      } else if (this.state === 'preview') {
        if (key === 'enter' || e.code === 'Space') {
          e.preventDefault();
          this.approvePhotoForCopies();
        } else if (key === 'r') {
          e.preventDefault();
          this.retakePhoto();
        } else if (key === 'escape' || key === 'backspace') {
          e.preventDefault();
          this.handleReviewThumbsDown();
        }
      } else if (this.state === 'copies') {
        if (['1', '2', '3', '4'].includes(key)) {
          this.setCopies(Number(key), true);
        } else if (key === 'enter' || key === 'p') {
          e.preventDefault();
          this.confirmAndPrint();
        } else if (key === 'escape' || key === 'backspace') {
          e.preventDefault();
          this.cancelFromCopies();
        }
      } else if (this.state === 'printing' && (e.code === 'Space' || key === 'escape')) {
        e.preventDefault();
        this.returnAfterPrinting();
      }
    });
  }

  async init() {
    this.config = loadConfig();
    await ensureEventRecord(this.config.event_id, this.config.event_name, this.config.event_subtitle);
    this.applyConfigToUI();
    await this.startCamera();
    await this.populateSettingsForm();
    this._preloadGuideSlides();
    this._startIdleWatcher();
    const ok = await this.gestures.init();
    if (ok) {
      this.gestures.start();
    }
  }

  applyConfigToUI() {
    const preset = getEditionPreset(this.config.theme_edition);
    this.appEl.dataset.theme = preset.id;
    document.title =
      preset.id === 'navidad'
        ? 'BAR DE LOS CHANDI — Espejo Mágico Navideño 🎄'
        : 'BAR DE LOS CHANDI — Espejo Mágico Neón';

    const brandLogoEl = document.getElementById('brand-medallion-img');
    const printLogoEl = document.getElementById('printing-logo-img');
    const faviconEl = document.querySelector('link[rel="icon"]');
    if (brandLogoEl) brandLogoEl.src = preset.logo_url;
    if (printLogoEl) printLogoEl.src = preset.logo_url;
    if (faviconEl) faviconEl.href = preset.logo_url;

    this.eventTitleEl.textContent = this.config.event_name || preset.event_name;
    this.eventSubtitleEl.textContent = this.config.event_subtitle || preset.event_subtitle;
    this.sound.enabled = this.config.sound_enabled !== false;

    this.appEl.classList.toggle('mode-glass', this.config.mirror_mode === 'glass');
    this.camera.setMirrorPreview(this.config.mirror_preview !== false);
    const handStyle = this.config.hand_visual_style || (this.config.show_hand_landmarks === false ? 'none' : 'neon-glove');
    this.gestures.handStyle = handStyle;
    this.gestures.themeEdition = preset.id;
    this.gestures.showLandmarks = handStyle !== 'none';
    this.gestures.mirrorOverlay = this.config.mirror_preview !== false;

    if (this.slideshowIntervalLabelEl) {
      this.slideshowIntervalLabelEl.textContent = String(Number(this.config.slideshow_interval_seconds || 5));
    }
    this._applyGalleryZoom(this.config.gallery_zoom || 100);

    const maxCopies = Math.max(1, Math.min(4, Number(this.config.max_copies || 4)));
    document.querySelectorAll('.copy-pill').forEach((btn) => {
      btn.style.display = Number(btn.dataset.copies) <= maxCopies ? 'inline-flex' : 'none';
    });

    if (this.selectedCopies > maxCopies) this.selectedCopies = maxCopies;
    this.setCopies(this.selectedCopies, false);

    const albumUrl = getAlbumPageUrl(this.config, this.config.event_id);
    document.getElementById('link-album').href = `./album.html?event=${encodeURIComponent(this.config.event_id)}`;
    document.getElementById('drawer-album-link').href = `./album.html?event=${encodeURIComponent(this.config.event_id)}`;

    if (this.config.show_qr_on_mirror !== false) {
      this.miniQrCardEl.style.display = 'flex';
      this.miniQrImgEl.src = generateQrDataUrl(albumUrl, 180);
    } else {
      this.miniQrCardEl.style.display = 'none';
    }
  }

  _getGuideSlides() {
    return getEditionPreset(this.config.theme_edition).guides;
  }

  _applyGalleryZoom(percent) {
    const pct = Math.max(60, Math.min(150, Math.round(Number(percent || 100))));
    const factor = pct / 100;
    const imgScale = factor > 1.25 ? 1 + (factor - 1.25) : 1;
    this.appEl.style.setProperty('--gallery-zoom', String(factor));
    this.appEl.style.setProperty('--gallery-img-scale', String(imgScale));
    const valEl = document.getElementById('cfg-gallery-zoom-value');
    if (valEl) valEl.textContent = `${pct}%`;
    document.querySelectorAll('.zoom-preset-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.zoom) === pct);
    });
  }

  async startCamera() {
    const info = await this.camera.start(
      this.config.camera_device_id || '',
      this.config.camera_resolution || '4k',
      this.demoModeForced,
      this.config.camera_facing || ''
    );
    const infoEl = document.getElementById('camera-live-info');
    if (infoEl) infoEl.textContent = `${info.label} (${info.resolution})`;

    // Keep mirror preview natural: mirrored on selfie camera, unmirrored on rear camera
    if (!info.demo && info.facingMode === 'environment') {
      this.camera.setMirrorPreview(false);
      this.gestures.mirrorOverlay = false;
    } else {
      this.camera.setMirrorPreview(this.config.mirror_preview !== false);
      this.gestures.mirrorOverlay = this.config.mirror_preview !== false;
    }

    if (info.demo && !this.demoModeForced) {
      this.showToast('Sin webcam física detectada — Modo Demo activado (tecla Espacio para probar)');
    }
  }

  async flipCamera() {
    this.demoModeForced = false;
    const currentFacing = this.camera.activeFacingMode || this.config.camera_facing;

    // On mobile (or whenever facingMode is active), toggle cleanly between Selfie ('user') and Rear ('environment')
    if (isMobileDevice() || currentFacing === 'user' || currentFacing === 'environment') {
      const nextFacing = currentFacing === 'user' ? 'environment' : 'user';
      this.config = saveConfig({
        camera_facing: nextFacing,
        camera_device_id: '',
        mirror_preview: nextFacing === 'user',
      });
      await this.startCamera();
      await this.populateSettingsForm();
      this.showToast(nextFacing === 'user' ? 'Cámara frontal (Selfies) activada' : 'Cámara trasera activada');
      return;
    }

    // On desktop with multiple USB cameras, cycle to the next available camera
    const cameras = await this.camera.listCameras();
    if (cameras.length > 1) {
      const idx = cameras.findIndex((c) => c.deviceId === (this.camera.activeDeviceId || this.config.camera_device_id));
      const nextCam = cameras[(idx + 1) % cameras.length];
      this.config = saveConfig({ camera_device_id: nextCam.deviceId, camera_facing: '' });
      await this.startCamera();
      await this.populateSettingsForm();
      this.showToast(`Cámara activa: ${nextCam.label}`);
      return;
    }

    // Fallback: toggle facingMode anyway (e.g. tablets/hybrid laptops)
    const nextFacing = currentFacing === 'user' ? 'environment' : 'user';
    this.config = saveConfig({ camera_facing: nextFacing, camera_device_id: '' });
    await this.startCamera();
    await this.populateSettingsForm();
    this.showToast(nextFacing === 'user' ? 'Cámara frontal (Selfies) activada' : 'Cámara trasera activada');
  }

  async toggleDemoCamera() {
    this.demoModeForced = !this.demoModeForced;
    await this.startCamera();
    this.showToast(this.demoModeForced ? 'Cámara Demo activada' : 'Buscando cámara física...');
  }

  setState(newState) {
    if (this.state === 'slideshow' && newState !== 'slideshow') this._stopSlideshowTimer();
    if (this.state === 'preview' && newState !== 'preview') this._stopReviewTimeout();
    if (this.state === 'copies' && newState !== 'copies') this._stopCopiesTimeout();
    this.state = newState;
    this.appEl.dataset.state = newState;
    this.lastActivityMs = performance.now();
    this._resetHoldIndicators();
    this.gestures.resetHistory();
    this.cooldownUntilMs = performance.now() + 850;
    this._updateStageBadges();
    if (newState === 'preview') this._startReviewTimeout();
    if (newState === 'copies') this._startCopiesTimeout();
  }

  _updateStageBadges() {
    if (this.state === 'preview') {
      this.previewCopiesBadgeEl.textContent = this.isRetake ? '10×15 cm • Segunda toma' : '10×15 cm • Vista previa';
      if (this.isRetake) {
        this.reviewPromptPillEl.textContent = 'Segunda toma — ¿Te gustó o cancelamos?';
        this.retakeTitleEl.textContent = 'Cancelar y volver al espejo';
        this.retakeSubEl.textContent = 'Pulgar abajo 👎 nuevamente para cancelar';
      } else {
        this.reviewPromptPillEl.textContent = 'Paso 1 de 2 — ¿Te gustó cómo salió la foto?';
        this.retakeTitleEl.textContent = 'Repetir foto';
        this.retakeSubEl.textContent = 'Pulgar abajo 👎 para sacar otra toma';
      }
    } else if (this.state === 'copies') {
      const label = this.selectedCopies === 1 ? '1 copia' : `${this.selectedCopies} copias`;
      this.previewCopiesBadgeEl.textContent =
        this.copiesOrigin === 'slideshow' ? `Galería • ${label}` : `10×15 cm • ${label}`;
      if (this.copiesOrigin === 'slideshow') {
        this.cancelPrintTitleEl.textContent = 'Volver a la galería';
        this.cancelPrintSubEl.textContent = 'Pulgar abajo 👎 o Esc (sin imprimir)';
      } else {
        this.cancelPrintTitleEl.textContent = 'Cancelar y volver al espejo';
        this.cancelPrintSubEl.textContent = 'Pulgar abajo 👎 o Esc (no imprime)';
      }
    }
  }

  // Review timeout: if nobody picks 👍 or 👎 after taking a photo -> delete draft & show gallery
  _startReviewTimeout() {
    this._stopReviewTimeout();
    this.reviewLastInteractionMs = performance.now();
    const timeoutSec = Math.max(5, Number(this.config.review_timeout_seconds || 10));
    const timeoutMs = timeoutSec * 1000;

    const updateText = (sec) => {
      this.reviewPromptPillEl.textContent = this.isRetake
        ? `Segunda toma — ¿Te gustó o cancelamos? • Se borra en ${sec} s`
        : `¿Te gustó la foto? • Se descarta y vuelve a la galería en ${sec} s`;
    };

    updateText(timeoutSec);
    if (this.reviewTimeoutFillEl) this.reviewTimeoutFillEl.style.transform = 'scaleX(1)';

    this.reviewTimer = setInterval(() => {
      if (this.state !== 'preview') {
        this._stopReviewTimeout();
        return;
      }
      if (this.drawerOpen || this.holdGesture !== null) {
        this.reviewLastInteractionMs = performance.now();
        if (this.reviewTimeoutFillEl) this.reviewTimeoutFillEl.style.transform = 'scaleX(1)';
        updateText(timeoutSec);
        return;
      }
      const elapsed = performance.now() - this.reviewLastInteractionMs;
      const remainingMs = Math.max(0, timeoutMs - elapsed);
      if (this.reviewTimeoutFillEl) {
        this.reviewTimeoutFillEl.style.transform = `scaleX(${remainingMs / timeoutMs})`;
      }
      updateText(Math.max(1, Math.ceil(remainingMs / 1000)));
      if (elapsed >= timeoutMs) this._handleReviewTimeout();
    }, 60);
  }

  _stopReviewTimeout() {
    if (this.reviewTimer) {
      clearInterval(this.reviewTimer);
      this.reviewTimer = null;
    }
  }

  async _handleReviewTimeout() {
    if (this.state !== 'preview') return;
    this._stopReviewTimeout();
    this.cooldownUntilMs = performance.now() + 1200;
    this.sound.playCancel();
    await this._discardCurrentDraft();
    this.isRetake = false;
    await this.enterSlideshow(true);
    this.showToast('Sin respuesta — foto descartada, mostrando la galería');
  }

  // Copies timeout
  _startCopiesTimeout() {
    this._stopCopiesTimeout();
    this.copiesLastInteractionMs = performance.now();
    const timeoutSec = Math.max(3, Number(this.config.copies_timeout_seconds || 7));
    const timeoutMs = timeoutSec * 1000;

    const updateText = (sec) => {
      this.copiesTimeoutPillEl.textContent =
        this.copiesOrigin === 'slideshow'
          ? `Elegí copias con los dedos • Continúa la galería en ${sec} s`
          : `Elegí copias con los dedos • Se guarda sin imprimir en ${sec} s`;
    };

    updateText(timeoutSec);
    this.copiesTimeoutFillEl.style.transform = 'scaleX(1)';

    this.copiesTimer = setInterval(() => {
      if (this.state !== 'copies') {
        this._stopCopiesTimeout();
        return;
      }
      if (this.drawerOpen || this.holdGesture !== null) {
        this.copiesLastInteractionMs = performance.now();
        this.copiesTimeoutFillEl.style.transform = 'scaleX(1)';
        updateText(timeoutSec);
        return;
      }
      const elapsed = performance.now() - this.copiesLastInteractionMs;
      const remainingMs = Math.max(0, timeoutMs - elapsed);
      this.copiesTimeoutFillEl.style.transform = `scaleX(${remainingMs / timeoutMs})`;
      updateText(Math.max(1, Math.ceil(remainingMs / 1000)));
      if (elapsed >= timeoutMs) this._handleCopiesTimeout();
    }, 60);
  }

  _resetCopiesTimeout() {
    this.copiesLastInteractionMs = performance.now();
  }

  _stopCopiesTimeout() {
    if (this.copiesTimer) {
      clearInterval(this.copiesTimer);
      this.copiesTimer = null;
    }
  }

  _handleCopiesTimeout() {
    if (this.state !== 'copies') return;
    this._stopCopiesTimeout();
    this.sound.playStep();
    if (this.copiesOrigin === 'slideshow') {
      this.currentPhoto = null;
      this._resumeSlideshow();
      this.showToast('Sin impresión — continuando la galería');
    } else {
      this.currentPhoto = null;
      this.isRetake = false;
      this.setState('idle');
      this.showToast('Foto guardada en el álbum digital (sin imprimir)');
    }
  }

  // Idle Slideshow (10s idle -> 5s per photo)
  _startIdleWatcher() {
    if (this.idleWatcherTimer) clearInterval(this.idleWatcherTimer);
    this.lastActivityMs = performance.now();
    this.idleWatcherTimer = setInterval(() => {
      if (this.state !== 'idle' || this.drawerOpen || this.slideshowLoading) return;
      if (this.config.slideshow_enabled === false) return;
      const idleMs = Math.max(3, Number(this.config.slideshow_idle_seconds || 10)) * 1000;
      if (performance.now() - this.lastActivityMs >= idleMs) this.enterSlideshow();
    }, 500);
  }

  _preloadImage(url) {
    if (!this._imageCache) this._imageCache = new Map();
    if (this._imageCache.has(url)) return this._imageCache.get(url);
    const p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.decode) {
          img.decode().catch(() => {}).finally(() => resolve(img));
        } else {
          resolve(img);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
    this._imageCache.set(url, p);
    return p;
  }

  _preloadGuideSlides() {
    this._getGuideSlides().forEach((slide) => this._preloadImage(slide.url));
  }

  _buildSlideshowDeck(photos) {
    const guides = this._getGuideSlides();
    if (!photos.length) return [...guides];
    const deck = [];
    let gIdx = 0;
    for (let i = 0; i < photos.length; i++) {
      deck.push(photos[i]);
      if ((i + 1) % 3 === 0 && gIdx < guides.length) {
        deck.push(guides[gIdx++]);
      }
    }
    while (gIdx < guides.length) {
      deck.push(guides[gIdx++]);
    }
    return deck;
  }

  async enterSlideshow(force = false) {
    if ((!force && this.state !== 'idle') || this.slideshowLoading) return;
    this.slideshowLoading = true;
    try {
      const data = await getEventPhotos(this.config, this.config.event_id);
      const photos = data.photos || [];
      if ((!force && this.state !== 'idle') || this.drawerOpen) {
        this.lastActivityMs = performance.now();
        return;
      }
      this.slideshowPhotos = this._buildSlideshowDeck(photos);
      this.slideshowIndex = 0;
      this._preloadGuideSlides();
      this.setState('slideshow');
      await this._renderSlide('next');
      this._startSlideshowTimer();
    } catch {
      this.slideshowPhotos = [...this._getGuideSlides()];
      this.slideshowIndex = 0;
      this._preloadGuideSlides();
      if ((force || this.state === 'idle') && !this.drawerOpen) {
        this.setState('slideshow');
        await this._renderSlide('next');
        this._startSlideshowTimer();
      }
    } finally {
      this.slideshowLoading = false;
    }
  }

  _resumeSlideshow() {
    if (!this.slideshowPhotos.length) {
      this.setState('idle');
      return;
    }
    this.setState('slideshow');
    this._renderSlide('next');
    this._startSlideshowTimer();
  }

  async _renderSlide(direction = 'next') {
    if (!this.slideshowPhotos.length) {
      this.exitSlideshowToPhotoMode();
      return;
    }
    const seq = (this._slideRenderSeq = (this._slideRenderSeq || 0) + 1);
    const idx = this.slideshowIndex;
    const photo = this.slideshowPhotos[idx];

    // Preload & decode target image completely BEFORE swapping src + running animation (zero flicker!)
    await this._preloadImage(photo.url);
    if (seq !== this._slideRenderSeq || this.state !== 'slideshow') return;

    // Warm next slide in background
    if (this.slideshowPhotos.length > 1) {
      const nextSlide = this.slideshowPhotos[(idx + 1) % this.slideshowPhotos.length];
      if (nextSlide) this._preloadImage(nextSlide.url);
    }

    this.slideshowImgEl.classList.remove('anim-next', 'anim-prev');
    this.slideshowImgEl.src = photo.url;
    void this.slideshowImgEl.offsetWidth;
    this.slideshowImgEl.classList.add(direction === 'prev' ? 'anim-prev' : 'anim-next');

    const printBtn = document.getElementById('btn-slideshow-print');
    if (photo.isGuide) {
      this.slideshowCounterEl.textContent = photo.label || 'Guía de Gestos';
      printBtn?.classList.add('is-hidden-guide');
    } else {
      this.slideshowCounterEl.textContent = `Galería • ${idx + 1} / ${this.slideshowPhotos.length}`;
      printBtn?.classList.remove('is-hidden-guide');
    }

    this.slideShownAtMs = performance.now();
    this.slideshowTimerFillEl.style.transform = 'scaleX(0)';
  }

  _startSlideshowTimer() {
    this._stopSlideshowTimer();
    this.slideShownAtMs = performance.now();
    const intervalMs = Math.max(2, Number(this.config.slideshow_interval_seconds || 5)) * 1000;

    this.slideshowTickTimer = setInterval(() => {
      if (this.state !== 'slideshow' || this.drawerOpen || this.holdGesture !== null) return;
      const elapsed = performance.now() - this.slideShownAtMs;
      this.slideshowTimerFillEl.style.transform = `scaleX(${Math.min(1, elapsed / intervalMs)})`;
      if (elapsed >= intervalMs) {
        this.slideShownAtMs = performance.now();
        if (this.slideshowPhotos.length > 1) {
          this.slideshowIndex = (this.slideshowIndex + 1) % this.slideshowPhotos.length;
          this._renderSlide('next');
        }
      }
    }, 60);
  }

  _stopSlideshowTimer() {
    if (this.slideshowTickTimer) {
      clearInterval(this.slideshowTickTimer);
      this.slideshowTickTimer = null;
    }
  }

  stepSlideshow(delta) {
    if (this.state !== 'slideshow' || !this.slideshowPhotos.length) return;
    const len = this.slideshowPhotos.length;
    this.slideshowIndex = (this.slideshowIndex + delta + len) % len;
    this._renderSlide(delta >= 0 ? 'next' : 'prev');
    this.sound.playStep();
  }

  openCopiesFromSlideshow() {
    if (this.state !== 'slideshow' || !this.slideshowPhotos.length) return;
    const photo = this.slideshowPhotos[this.slideshowIndex];
    if (!photo || photo.isGuide) return;
    this._stopSlideshowTimer();
    this.sound.playStep();
    this.copiesOrigin = 'slideshow';
    this.currentPhoto = { id: photo.id, url: photo.url, framedDataUrl: photo.url, savingPromise: null };
    this.previewImgEl.src = photo.url;
    this.setCopies(Number(this.config.default_copies || 1), false);
    this.setState('copies');
    this.showToast('Elegí copias con 1 a 4 dedos y hacé 👍 para imprimir');
  }

  exitSlideshowToPhotoMode() {
    if (this.state !== 'slideshow') return;
    this._stopSlideshowTimer();
    this.sound.playStep();
    this.setState('idle');
    this.showToast('¡Modo foto activado! Mostrá la palma abierta para sacar tu foto');
  }

  // Copies & gestures
  setCopies(count, withSound = false) {
    const maxCopies = Math.max(1, Math.min(4, Number(this.config.max_copies || 4)));
    this.selectedCopies = Math.max(1, Math.min(maxCopies, count));
    document.querySelectorAll('.copy-pill').forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.copies) === this.selectedCopies);
    });
    const label = this.selectedCopies === 1 ? '1 copia' : `${this.selectedCopies} copias`;
    if (this.state === 'copies') {
      this.previewCopiesBadgeEl.textContent =
        this.copiesOrigin === 'slideshow' ? `Galería • ${label}` : `10×15 cm • ${label}`;
      this._resetCopiesTimeout();
    }
    this.printBtnTitleEl.textContent = `Imprimir (${label})`;
    if (withSound) this.sound.playStep();
  }

  _setGestureStatus(level, text) {
    this.gestureChipEl.classList.remove('ready', 'error');
    if (level === 'ready' || level === 'error') this.gestureChipEl.classList.add(level);
    this.gestureChipTextEl.textContent = text;
  }

  _resetHoldIndicators() {
    this.holdGesture = null;
    this.holdStartMs = 0;
    [
      this.ringPalmEl,
      this.ringSlideshowPalmEl,
      this.ringSlideshowPrintEl,
      this.ringApproveEl,
      this.ringRetakeEl,
      this.ringConfirmEl,
      this.ringCancelEl,
    ].forEach((el) => {
      if (el) el.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;
    });
    document.querySelectorAll('.copy-pill').forEach((btn) => {
      btn.classList.remove('holding');
      const bar = btn.querySelector('.copy-hold-bar');
      if (bar) bar.style.width = '0%';
    });
    this.btnSlidePrevEl?.classList.remove('holding');
    this.btnSlideNextEl?.classList.remove('holding');
    if (this.slidePrevFillEl) this.slidePrevFillEl.style.width = '0%';
    if (this.slideNextFillEl) this.slideNextFillEl.style.width = '0%';
    this.liveGestureBarEl.classList.remove('visible', 'active-confirm', 'active-cancel', 'active-gold');
  }

  _setRingProgress(ringEl, progress) {
    if (!ringEl) return;
    ringEl.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, progress)))}`;
  }

  _handleGestureFrame(gesture, hasHand, now) {
    if (hasHand && this.state === 'idle') this.lastActivityMs = now;
    if (this.drawerOpen || this.state === 'countdown') {
      this._resetHoldIndicators();
      return;
    }
    if (now < this.cooldownUntilMs) return;

    let actionable = null;
    let holdDuration = Number(this.config.gesture_hold_ms || 1150);

    if (this.state === 'slideshow') {
      const currentSlide = this.slideshowPhotos[this.slideshowIndex];
      if (gesture === 'OPEN_PALM') {
        actionable = 'EXIT_SLIDESHOW';
        holdDuration = 650;
      } else if (gesture === 'THUMBS_UP' && currentSlide && !currentSlide.isGuide) {
        actionable = 'SLIDESHOW_PRINT';
        holdDuration = 750;
      } else if (gesture === 'POINT_RIGHT') {
        actionable = 'SLIDE_NEXT';
        holdDuration = 420;
      } else if (gesture === 'POINT_LEFT') {
        actionable = 'SLIDE_PREV';
        holdDuration = 420;
      }
    } else if (this.state === 'idle') {
      if (gesture === 'OPEN_PALM') actionable = 'OPEN_PALM';
    } else if (this.state === 'preview') {
      if (gesture === 'THUMBS_UP') actionable = 'APPROVE';
      else if (gesture === 'THUMBS_DOWN') actionable = 'REVIEW_DOWN';
    } else if (this.state === 'copies') {
      if (gesture === 'THUMBS_UP') actionable = 'PRINT';
      else if (gesture === 'THUMBS_DOWN') actionable = 'CANCEL_PRINT';
      else if (gesture && gesture.startsWith('COUNT_')) {
        const n = Number(gesture.replace('COUNT_', ''));
        if (n >= 1 && n <= Number(this.config.max_copies || 4) && n !== this.selectedCopies) {
          actionable = gesture;
          holdDuration = Number(this.config.gesture_copies_hold_ms || 850);
        }
      }
    } else if (this.state === 'printing') {
      if (gesture === 'OPEN_PALM') actionable = 'NEW_PHOTO';
    }

    if (!actionable) {
      this._resetHoldIndicators();
      if (hasHand && this.state === 'copies' && gesture && gesture.startsWith('COUNT_')) {
        const n = Number(gesture.replace('COUNT_', ''));
        if (n === this.selectedCopies) {
          this.liveGestureTextEl.textContent = `✓ ${n} ${n === 1 ? 'copia seleccionada' : 'copias seleccionadas'} — hacé 👍 para imprimir`;
          this.liveGestureBarEl.classList.add('visible', 'active-gold');
        }
      }
      return;
    }

    if (this.holdGesture !== actionable) {
      this._resetHoldIndicators();
      this.holdGesture = actionable;
      this.holdStartMs = now;
    }

    const progress = Math.min(1, (now - this.holdStartMs) / holdDuration);
    this.liveGestureBarEl.classList.add('visible');

    if (actionable === 'EXIT_SLIDESHOW') {
      this.liveGestureBarEl.classList.add('active-gold');
      this.liveGestureTextEl.textContent = '🖐️ Palma abierta — pasando al modo sacar foto...';
      this._setRingProgress(this.ringSlideshowPalmEl, progress);
    } else if (actionable === 'SLIDESHOW_PRINT') {
      this.liveGestureBarEl.classList.add('active-confirm');
      this.liveGestureTextEl.textContent = '👍 Pulgar arriba — elegir copias para imprimir esta foto...';
      this._setRingProgress(this.ringSlideshowPrintEl, progress);
    } else if (actionable === 'SLIDE_NEXT') {
      this.liveGestureBarEl.classList.add('active-gold');
      this.liveGestureTextEl.textContent = '👉 Próxima foto...';
      this.btnSlideNextEl?.classList.add('holding');
      if (this.slideNextFillEl) this.slideNextFillEl.style.width = `${Math.round(progress * 100)}%`;
    } else if (actionable === 'SLIDE_PREV') {
      this.liveGestureBarEl.classList.add('active-gold');
      this.liveGestureTextEl.textContent = '👈 Foto anterior...';
      this.btnSlidePrevEl?.classList.add('holding');
      if (this.slidePrevFillEl) this.slidePrevFillEl.style.width = `${Math.round(progress * 100)}%`;
    } else if (actionable === 'OPEN_PALM') {
      this.liveGestureBarEl.classList.add('active-gold');
      this.liveGestureTextEl.textContent = '🖐️ Palma abierta detectada — mantené para sacar foto...';
      this._setRingProgress(this.ringPalmEl, progress);
    } else if (actionable === 'APPROVE') {
      this.liveGestureBarEl.classList.add('active-confirm');
      this.liveGestureTextEl.textContent = '👍 ¡Foto aprobada! Pasando a elegir copias...';
      this._setRingProgress(this.ringApproveEl, progress);
    } else if (actionable === 'REVIEW_DOWN') {
      this.liveGestureBarEl.classList.add('active-cancel');
      this.liveGestureTextEl.textContent = this.isRetake
        ? '👎 Cancelando y volviendo al espejo...'
        : '👎 Repitiendo foto...';
      this._setRingProgress(this.ringRetakeEl, progress);
    } else if (actionable === 'PRINT') {
      this.liveGestureBarEl.classList.add('active-confirm');
      this.liveGestureTextEl.textContent = `👍 Imprimiendo ${this.selectedCopies} ${this.selectedCopies === 1 ? 'copia' : 'copias'}...`;
      this._setRingProgress(this.ringConfirmEl, progress);
    } else if (actionable === 'CANCEL_PRINT') {
      this.liveGestureBarEl.classList.add('active-cancel');
      this.liveGestureTextEl.textContent =
        this.copiesOrigin === 'slideshow'
          ? '👎 Volviendo a la galería...'
          : '👎 Cancelando impresión y volviendo al espejo...';
      this._setRingProgress(this.ringCancelEl, progress);
    } else if (actionable.startsWith('COUNT_')) {
      const n = Number(actionable.replace('COUNT_', ''));
      this.liveGestureBarEl.classList.add('active-gold');
      this.liveGestureTextEl.textContent = `Seleccionando ${n} ${n === 1 ? 'copia' : 'copias'}...`;
      const pill = document.querySelector(`.copy-pill[data-copies="${n}"]`);
      if (pill) {
        pill.classList.add('holding');
        const bar = pill.querySelector('.copy-hold-bar');
        if (bar) bar.style.width = `${Math.round(progress * 100)}%`;
      }
    } else if (actionable === 'NEW_PHOTO') {
      this.liveGestureBarEl.classList.add('active-gold');
      this.liveGestureTextEl.textContent = '🖐️ Volviendo al espejo...';
    }

    if (progress >= 1) {
      this._resetHoldIndicators();
      if (actionable === 'SLIDE_NEXT') {
        this.cooldownUntilMs = now + 850;
        this.stepSlideshow(1);
      } else if (actionable === 'SLIDE_PREV') {
        this.cooldownUntilMs = now + 850;
        this.stepSlideshow(-1);
      } else if (actionable === 'SLIDESHOW_PRINT') {
        this.cooldownUntilMs = now + 1100;
        this.openCopiesFromSlideshow();
      } else if (actionable === 'EXIT_SLIDESHOW') {
        this.cooldownUntilMs = now + 950;
        this.exitSlideshowToPhotoMode();
      } else if (actionable === 'OPEN_PALM') {
        this.cooldownUntilMs = now + 1300;
        this.startCountdown(false);
      } else if (actionable === 'APPROVE') {
        this.cooldownUntilMs = now + 1300;
        this.approvePhotoForCopies();
      } else if (actionable === 'REVIEW_DOWN') {
        this.cooldownUntilMs = now + 1300;
        this.handleReviewThumbsDown();
      } else if (actionable === 'PRINT') {
        this.cooldownUntilMs = now + 1300;
        this.confirmAndPrint();
      } else if (actionable === 'CANCEL_PRINT') {
        this.cooldownUntilMs = now + 1200;
        this.cancelFromCopies();
      } else if (actionable.startsWith('COUNT_')) {
        this.cooldownUntilMs = now + 1000;
        const n = Number(actionable.replace('COUNT_', ''));
        this.setCopies(n, true);
        this.showToast(`Seleccionado: ${n} ${n === 1 ? 'copia' : 'copias'} — hacé 👍 para imprimir`);
      } else if (actionable === 'NEW_PHOTO') {
        this.cooldownUntilMs = now + 1100;
        this.returnAfterPrinting();
      }
    }
  }

  // Capture, Review, Print
  async startCountdown(isRetake = false) {
    if (this.state !== 'idle' && !isRetake) return;
    this.isRetake = isRetake;
    this.setState('countdown');

    const totalSec = Math.max(1, Number(this.config.countdown_seconds || 3));
    // Spaced 3-2-1 countdown that takes 5 full seconds (1667 ms per step)
    const stepMs = totalSec === 3 ? Math.round(5000 / 3) : 1667;
    const isNavidad = this.config.theme_edition === 'navidad';
    const captions = isRetake
      ? ['¡Nueva toma!', '¡Mirá la cámara!', isNavidad ? '¡Felices Fiestas!' : '¡A puro Neón!']
      : ['¡Acomodate!', '¡Mirá la cámara!', isNavidad ? '¡Felices Fiestas!' : '¡Salud amigos!'];

    for (let sec = totalSec; sec >= 1; sec--) {
      this.countdownNumberEl.textContent = String(sec);
      this.countdownCaptionEl.textContent = captions[totalSec - sec] || '¡Salud!';
      this.countdownNumberEl.style.animation = 'none';
      void this.countdownNumberEl.offsetWidth;
      this.countdownNumberEl.style.animation = '';
      this.sound.playTick(sec === 1);
      await new Promise((r) => setTimeout(r, stepMs));
      if (this.state !== 'countdown') return;
    }

    await this.capturePhoto();
  }

  async capturePhoto() {
    this.sound.playShutter();
    this.flashEl.classList.remove('active');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('active');

    const source = this.camera.getCaptureSource();
    const { framedDataUrl } = await composePhoto10x15(source, this.config);

    this.previewImgEl.src = framedDataUrl;
    this.copiesOrigin = 'capture';
    this.setCopies(Number(this.config.default_copies || 1), false);
    this.currentPhoto = { id: null, framedDataUrl, savingPromise: null };
    this.setState('preview');

    this.currentPhoto.savingPromise = saveCapturedPhoto(this.config, {
      framedDataUrl,
      frameStyle: this.config.frame_style || (this.config.theme_edition === 'navidad' ? 'chandi-navidad' : 'chandi-neon'),
    })
      .then((saved) => {
        if (this.currentPhoto && this.currentPhoto.framedDataUrl === framedDataUrl) {
          this.currentPhoto.id = saved.id;
          this.currentPhoto.url = saved.cloud_url || saved.url;
        }
        if (saved?.cloud_error) {
          this.showToast(`Foto guardada local — error nube: ${saved.cloud_error}`);
        }
        return saved;
      })
      .catch((err) => {
        console.error('Error guardando foto:', err);
        this.showToast('Error guardando la foto en el navegador');
        return null;
      });
  }

  approvePhotoForCopies() {
    if (this.state !== 'preview' || !this.currentPhoto) return;
    this.sound.playStep();
    this.copiesOrigin = 'capture';
    this.setState('copies');
    this.showToast('Elegí copias con 1 a 4 dedos y hacé 👍 para imprimir');
  }

  handleReviewThumbsDown() {
    if (this.state !== 'preview') return;
    if (this.isRetake) this.cancelAndReturnToMirror();
    else this.retakePhoto();
  }

  async _discardCurrentDraft() {
    const discarded = this.currentPhoto;
    this.currentPhoto = null;
    if (!discarded) return;
    try {
      const saved = discarded.savingPromise ? await discarded.savingPromise : discarded;
      if (saved && saved.id) await deletePhotoRecord(this.config, saved.id, this.config.event_id);
    } catch {
      // Ignore
    }
  }

  async retakePhoto() {
    this.sound.playCancel();
    this._discardCurrentDraft();
    this.showToast('Foto descartada — ¡Preparate para repetir la toma!');
    await this.startCountdown(true);
  }

  async cancelFromCopies() {
    if (this.state !== 'copies') return;
    this._stopCopiesTimeout();
    if (this.copiesOrigin === 'slideshow') {
      this.sound.playCancel();
      this.currentPhoto = null;
      this._resumeSlideshow();
      this.showToast('Volviendo a la galería');
      return;
    }
    await this.cancelAndReturnToMirror();
  }

  async cancelAndReturnToMirror() {
    this.sound.playCancel();
    this._discardCurrentDraft();
    this.isRetake = false;
    this.setState('idle');
    this.showToast('Impresión cancelada — Mostrá la palma abierta cuando quieras otra foto');
  }

  async confirmAndPrint() {
    if (this.state !== 'copies' || !this.currentPhoto) return;
    this._stopCopiesTimeout();
    this.sound.playConfirm();

    const copies = this.selectedCopies;
    const photoRef = this.currentPhoto;
    this.lastPrintOrigin = this.copiesOrigin;
    this.isRetake = false;
    this.setState('printing');

    this.printingThumbEl.src = photoRef.framedDataUrl;
    this.printingTitleEl.textContent = copies === 1 ? 'Imprimiendo 1 copia...' : `Imprimiendo ${copies} copias...`;
    this.printingSubtitleEl.textContent = 'Preparando hoja 10×15 cm para tu Epson L1250...';
    this.printingQrBoxEl.style.display = 'none';
    this.autoReturnFillEl.style.transform = 'scaleX(1)';

    try {
      const saved = photoRef.savingPromise ? await photoRef.savingPromise : photoRef;
      const photoId = saved?.id || photoRef.id;
      const result = await printPhotoWeb10x15(
        photoRef.framedDataUrl,
        copies,
        Boolean(this.config.simulate_print)
      );

      if (photoId) {
        await recordPhotoPrint(this.config, photoId, copies);
      }

      this.printingTitleEl.textContent = result.simulated
        ? '¡Foto guardada en el álbum! (Simulación)'
        : '¡Tu recuerdo está saliendo!';
      this.printingSubtitleEl.textContent = result.message;

      if (this.config.show_qr_on_mirror !== false && photoId) {
        const shareUrl = getAlbumPageUrl(this.config, this.config.event_id, photoId);
        this.printingQrEl.src = generateQrDataUrl(shareUrl, 240);
        this.printingQrBoxEl.style.display = 'flex';
      }

      this._startAutoReturn(9500);
    } catch (err) {
      console.error(err);
      this.printingTitleEl.textContent = 'Error al imprimir';
      this.printingSubtitleEl.textContent = err.message || 'Verificá tu impresora Epson L1250.';
      this._startAutoReturn(7000);
    }
  }

  _startAutoReturn(durationMs) {
    if (this.autoReturnTimer) clearInterval(this.autoReturnTimer);
    const started = performance.now();
    this.autoReturnTimer = setInterval(() => {
      const elapsed = performance.now() - started;
      this.autoReturnFillEl.style.transform = `scaleX(${Math.max(0, 1 - elapsed / durationMs)})`;
      if (elapsed >= durationMs) this.returnAfterPrinting();
    }, 60);
  }

  returnAfterPrinting() {
    if (this.autoReturnTimer) {
      clearInterval(this.autoReturnTimer);
      this.autoReturnTimer = null;
    }
    this.currentPhoto = null;
    this.isRetake = false;
    if (this.lastPrintOrigin === 'slideshow' && this.slideshowPhotos.length) {
      this.lastPrintOrigin = 'capture';
      this._resumeSlideshow();
    } else {
      this.setState('idle');
    }
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }

  async toggleDrawer(open) {
    this.drawerOpen = open;
    this.lastActivityMs = performance.now();
    this.drawerEl.classList.toggle('open', open);
    this.drawerBackdropEl.classList.toggle('open', open);
    if (open) await this.populateSettingsForm();
    else this._applyGalleryZoom(this.config.gallery_zoom || 100);
  }

  async populateSettingsForm() {
    const editionEl = document.getElementById('cfg-theme-edition');
    const currentEdition = this.config.theme_edition || 'neon';
    if (editionEl) {
      editionEl.value = currentEdition;
      editionEl.onchange = () => {
        const nextPreset = getEditionPreset(editionEl.value);
        document.getElementById('cfg-frame-style').value = nextPreset.frame_style;
        const subEl = document.getElementById('cfg-event-subtitle');
        const curSub = subEl.value.trim();
        if (
          !curSub ||
          curSub === getEditionPreset('neon').event_subtitle ||
          curSub === getEditionPreset('navidad').event_subtitle
        ) {
          subEl.value = nextPreset.event_subtitle;
        }
      };
    }

    document.getElementById('cfg-event-name').value = this.config.event_name || '';
    document.getElementById('cfg-event-subtitle').value = this.config.event_subtitle || '';
    document.getElementById('cfg-frame-style').value =
      this.config.frame_style || (currentEdition === 'navidad' ? 'chandi-navidad' : 'chandi-neon');

    const events = await listEvents(this.config);
    const evSelect = document.getElementById('cfg-event-select');
    evSelect.innerHTML = '';
    events.forEach((ev) => {
      const opt = document.createElement('option');
      opt.value = ev.event_id;
      opt.textContent = `${ev.name} (${ev.photo_count} ${ev.photo_count === 1 ? 'foto' : 'fotos'})`;
      opt.selected = ev.event_id === this.config.event_id;
      evSelect.appendChild(opt);
    });
    evSelect.onchange = () => {
      const chosen = events.find((e) => e.event_id === evSelect.value);
      if (chosen) {
        document.getElementById('cfg-event-name').value = chosen.name;
        document.getElementById('cfg-event-subtitle').value = chosen.subtitle || '';
      }
    };

    document.getElementById('cfg-simulate-print').checked = Boolean(this.config.simulate_print);
    document.getElementById('cfg-default-copies').value = String(this.config.default_copies || 1);
    document.getElementById('cfg-max-copies').value = String(this.config.max_copies || 4);

    const facingSelect = document.getElementById('cfg-camera-facing');
    if (facingSelect) facingSelect.value = this.config.camera_facing || '';

    const cameras = await this.camera.listCameras();
    const camSelect = document.getElementById('cfg-camera-id');
    camSelect.innerHTML = '<option value="">Cámara predeterminada del sistema</option>';
    cameras.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.deviceId;
      opt.textContent = c.isRaptor ? `${c.label} ★` : c.label;
      opt.selected = c.deviceId === this.config.camera_device_id;
      camSelect.appendChild(opt);
    });

    document.getElementById('cfg-camera-res').value = this.config.camera_resolution || '4k';
    document.getElementById('cfg-mirror-mode').value = this.config.mirror_mode || 'normal';
    document.getElementById('cfg-mirror-preview').checked = this.config.mirror_preview !== false;
    document.getElementById('cfg-unmirror-output').checked = this.config.unmirror_output !== false;

    document.getElementById('cfg-countdown').value = String(this.config.countdown_seconds || 3);
    document.getElementById('cfg-hold-ms').value = String(this.config.gesture_hold_ms || 1150);
    const handStyleEl = document.getElementById('cfg-hand-style');
    if (handStyleEl) handStyleEl.value = this.config.hand_visual_style || 'neon-glove';
    document.getElementById('cfg-sound-enabled').checked = this.config.sound_enabled !== false;
    document.getElementById('cfg-slideshow-enabled').checked = this.config.slideshow_enabled !== false;
    document.getElementById('cfg-slideshow-idle').value = String(this.config.slideshow_idle_seconds || 10);
    document.getElementById('cfg-slideshow-interval').value = String(this.config.slideshow_interval_seconds || 5);
    const zoomEl = document.getElementById('cfg-gallery-zoom');
    const zoomVal = Number(this.config.gallery_zoom || 100);
    if (zoomEl) zoomEl.value = String(zoomVal);
    this._applyGalleryZoom(zoomVal);
    const reviewTimeoutEl = document.getElementById('cfg-review-timeout');
    if (reviewTimeoutEl) reviewTimeoutEl.value = String(this.config.review_timeout_seconds || 10);
    document.getElementById('cfg-copies-timeout').value = String(this.config.copies_timeout_seconds || 7);
    document.getElementById('cfg-show-qr').checked = this.config.show_qr_on_mirror !== false;

    // Cloud (Supabase)
    document.getElementById('cfg-supabase-url').value = this.config.supabase_url || '';
    document.getElementById('cfg-supabase-key').value = this.config.supabase_anon_key || '';
    document.getElementById('cfg-supabase-bucket').value = this.config.supabase_bucket || 'espejo-fotos';
    document.getElementById('cloud-status-text').textContent = isCloudEnabled(this.config)
      ? 'Conectado a Supabase (QR 4G/5G activo)'
      : 'Solo almacenamiento local del navegador (IndexedDB)';
    document.getElementById('network-album-url').textContent = getAlbumPageUrl(this.config, this.config.event_id);
  }

  async saveSettingsFromForm() {
    const prevCamId = this.config.camera_device_id;
    const prevCamRes = this.config.camera_resolution;
    const prevCamFacing = this.config.camera_facing;
    const prevEdition = this.config.theme_edition;

    const selectedFacing = document.getElementById('cfg-camera-facing')?.value || '';
    const selectedDeviceId = selectedFacing ? '' : document.getElementById('cfg-camera-id').value;
    const selectedHandStyle = document.getElementById('cfg-hand-style')?.value || 'neon-glove';
    const selectedEdition = document.getElementById('cfg-theme-edition')?.value || 'neon';

    this.config = saveConfig({
      theme_edition: selectedEdition,
      event_id: document.getElementById('cfg-event-select').value || this.config.event_id,
      event_name: document.getElementById('cfg-event-name').value.trim() || 'BAR DE LOS CHANDI',
      event_subtitle: document.getElementById('cfg-event-subtitle').value.trim(),
      frame_style: document.getElementById('cfg-frame-style').value,
      simulate_print: document.getElementById('cfg-simulate-print').checked,
      default_copies: Number(document.getElementById('cfg-default-copies').value),
      max_copies: Number(document.getElementById('cfg-max-copies').value),
      camera_facing: selectedFacing,
      camera_device_id: selectedDeviceId,
      camera_resolution: document.getElementById('cfg-camera-res').value,
      mirror_mode: document.getElementById('cfg-mirror-mode').value,
      mirror_preview: document.getElementById('cfg-mirror-preview').checked,
      unmirror_output: document.getElementById('cfg-unmirror-output').checked,
      countdown_seconds: Number(document.getElementById('cfg-countdown').value),
      gesture_hold_ms: Number(document.getElementById('cfg-hold-ms').value),
      hand_visual_style: selectedHandStyle,
      show_hand_landmarks: selectedHandStyle !== 'none',
      sound_enabled: document.getElementById('cfg-sound-enabled').checked,
      slideshow_enabled: document.getElementById('cfg-slideshow-enabled').checked,
      slideshow_idle_seconds: Number(document.getElementById('cfg-slideshow-idle').value),
      slideshow_interval_seconds: Number(document.getElementById('cfg-slideshow-interval').value),
      gallery_zoom: Number(document.getElementById('cfg-gallery-zoom')?.value || 100),
      review_timeout_seconds: Number(document.getElementById('cfg-review-timeout')?.value || 10),
      copies_timeout_seconds: Number(document.getElementById('cfg-copies-timeout').value),
      show_qr_on_mirror: document.getElementById('cfg-show-qr').checked,
      supabase_url: document.getElementById('cfg-supabase-url').value,
      supabase_anon_key: document.getElementById('cfg-supabase-key').value,
      supabase_bucket: document.getElementById('cfg-supabase-bucket').value || 'espejo-fotos',
    });

    await ensureEventRecord(this.config.event_id, this.config.event_name, this.config.event_subtitle);
    this.applyConfigToUI();
    this._preloadGuideSlides();

    if (this.state === 'slideshow' && this.config.slideshow_enabled === false) {
      this.exitSlideshowToPhotoMode();
    } else if (this.state === 'slideshow') {
      if (prevEdition !== this.config.theme_edition) {
        const data = await getEventPhotos(this.config, this.config.event_id);
        this.slideshowPhotos = this._buildSlideshowDeck(data.photos || []);
        this.slideshowIndex = 0;
        await this._renderSlide('next');
      }
      this._startSlideshowTimer();
    }

    if (
      prevCamId !== this.config.camera_device_id ||
      prevCamRes !== this.config.camera_resolution ||
      prevCamFacing !== this.config.camera_facing
    ) {
      await this.startCamera();
    }

    this.toggleDrawer(false);
    this.showToast('Ajustes guardados correctamente');
  }

  async testCloudFromForm() {
    const tempCfg = {
      supabase_url: document.getElementById('cfg-supabase-url').value.trim().replace(/\/+$/, ''),
      supabase_anon_key: document.getElementById('cfg-supabase-key').value.trim(),
      supabase_bucket: document.getElementById('cfg-supabase-bucket').value.trim() || 'espejo-fotos',
    };
    const res = await testCloudConnection(tempCfg);
    document.getElementById('cloud-status-text').textContent = res.message;
    this.showToast(res.message);
  }

  async createNewEvent() {
    const nameInput = document.getElementById('cfg-new-event-name');
    const name = nameInput.value.trim();
    if (!name) {
      this.showToast('Escribí el nombre del nuevo evento');
      return;
    }
    const preset = getEditionPreset(this.config.theme_edition);
    const subtitle = document.getElementById('cfg-event-subtitle').value.trim() || preset.event_subtitle;
    const event_id = slugifyEventId(name);
    await ensureEventRecord(event_id, name, subtitle);
    this.config = saveConfig({ event_id, event_name: name, event_subtitle: subtitle });
    nameInput.value = '';
    this.applyConfigToUI();
    await this.populateSettingsForm();
    this.showToast(`Evento "${name}" creado y activado`);
  }

  uploadCustomFrame(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.png')) {
      this.showToast('Subí un archivo PNG con fondo transparente (1200×1800 px)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.config = saveConfig({ frame_style: 'custom', custom_frame_data_url: reader.result });
      document.getElementById('cfg-frame-style').value = 'custom';
      this.showToast('Marco PNG cargado y activado');
    };
    reader.readAsDataURL(file);
  }

  async printTestPage() {
    const btn = document.getElementById('btn-print-test');
    btn.disabled = true;
    btn.textContent = 'Preparando prueba...';
    try {
      const testUrl = await generateTestCardDataUrl(
        this.config.event_name || 'BAR DE LOS CHANDI',
        this.config.theme_edition || 'neon'
      );
      const simulate = document.getElementById('cfg-simulate-print').checked;
      const result = await printPhotoWeb10x15(testUrl, 1, simulate);
      this.showToast(result.message);
    } catch (err) {
      this.showToast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Imprimir prueba 10×15 cm';
    }
  }

  showToast(message) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), 3400);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new EspejoWebApp();
  app.init();
});
