/**
 * 4K Webcam & Mobile Selfie/Rear Camera Manager
 * - On Windows 10 PC: supports selecting Raptor Vision 4K at 3840x2160.
 * - On Mobile (Android/iOS): supports reliable front (selfie, facingMode: 'user')
 *   and rear (facingMode: 'environment') switching with graceful resolution fallback.
 */

const RESOLUTION_PRESETS = {
  '4k': { width: { ideal: 3840 }, height: { ideal: 2160 } },
  '1080p': { width: { ideal: 1920 }, height: { ideal: 1080 } },
  '720p': { width: { ideal: 1280 }, height: { ideal: 720 } },
};

export function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

export class CameraManager {
  constructor(videoEl, demoCanvasEl) {
    this.videoEl = videoEl;
    this.demoCanvasEl = demoCanvasEl;
    this.stream = null;
    this.demoMode = false;
    this.demoRaf = null;
    this.activeLabel = '';
    this.activeResolution = '';
    this.activeFacingMode = ''; // 'user' | 'environment' | ''
    this.activeDeviceId = '';
  }

  async listCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label || `Cámara ${index + 1}`,
        isRaptor: /raptor|4k|vision/i.test(d.label || ''),
        isFront: /front|user|selfie|facetime|frontal/i.test(d.label || ''),
        isBack: /back|rear|environment|trasera/i.test(d.label || ''),
      }));
  }

  /**
   * @param {string} deviceId Specific camera deviceId (optional, mainly for desktop USB cameras)
   * @param {string} resolutionKey '4k' | '1080p' | '720p'
   * @param {boolean} forceDemo Force studio demo canvas
   * @param {'user'|'environment'|''} facingMode Preferred mobile camera facing ('user' = selfie, 'environment' = rear)
   */
  async start(deviceId = '', resolutionKey = '4k', forceDemo = false, facingMode = '') {
    this.stop();

    if (forceDemo || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._startDemoFeed();
      return {
        ok: true,
        demo: true,
        facingMode: '',
        label: 'Cámara Demo (Estudio)',
        resolution: '1200×1800',
      };
    }

    // On mobile phones, default to selfie ('user') when neither deviceId nor facingMode is specified
    const effectiveFacing = facingMode || (!deviceId && isMobileDevice() ? 'user' : '');
    const preset = RESOLUTION_PRESETS[resolutionKey] || RESOLUTION_PRESETS['4k'];

    // Build ordered fallback attempts so mobile selfie/rear switches NEVER fail on resolution mismatch
    const attempts = [];
    if (effectiveFacing) {
      attempts.push({
        ...preset,
        frameRate: { ideal: 30 },
        facingMode: { exact: effectiveFacing },
      });
      attempts.push({
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        facingMode: { exact: effectiveFacing },
      });
      attempts.push({
        facingMode: { exact: effectiveFacing },
      });
      attempts.push({
        facingMode: { ideal: effectiveFacing },
      });
    } else if (deviceId) {
      attempts.push({
        ...preset,
        frameRate: { ideal: 30 },
        deviceId: { exact: deviceId },
      });
      attempts.push({
        deviceId: { ideal: deviceId },
      });
    } else {
      attempts.push({
        ...preset,
        frameRate: { ideal: 30 },
      });
    }
    attempts.push(true);

    let lastErr = null;
    for (const videoConstraint of attempts) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!this.stream) {
      console.warn('No se detectó cámara física, activando modo demo:', lastErr);
      this._startDemoFeed();
      return {
        ok: false,
        demo: true,
        facingMode: '',
        error: lastErr?.message || 'Sin cámara física',
        label: 'Cámara Demo (Sin webcam conectada)',
        resolution: '1200×1800',
      };
    }

    this.demoMode = false;
    this.demoCanvasEl.style.display = 'none';
    this.videoEl.style.display = 'block';
    this.videoEl.srcObject = this.stream;

    await new Promise((resolve) => {
      this.videoEl.onloadedmetadata = () => {
        this.videoEl.play().catch(() => {});
        resolve();
      };
    });

    const track = this.stream.getVideoTracks()[0];
    const settings = track ? track.getSettings() : {};
    this.activeLabel = track?.label || (effectiveFacing === 'user' ? 'Cámara Frontal (Selfie)' : 'Cámara Web');
    this.activeResolution = `${settings.width || this.videoEl.videoWidth}×${settings.height || this.videoEl.videoHeight}`;
    this.activeDeviceId = settings.deviceId || deviceId || '';

    if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
      this.activeFacingMode = settings.facingMode;
    } else if (effectiveFacing) {
      this.activeFacingMode = effectiveFacing;
    } else if (/front|user|selfie|frontal/i.test(this.activeLabel)) {
      this.activeFacingMode = 'user';
    } else if (/back|rear|environment|trasera/i.test(this.activeLabel)) {
      this.activeFacingMode = 'environment';
    } else {
      this.activeFacingMode = '';
    }

    return {
      ok: true,
      demo: false,
      facingMode: this.activeFacingMode,
      deviceId: this.activeDeviceId,
      label: this.activeLabel,
      resolution: this.activeResolution,
    };
  }

  stop() {
    if (this.demoRaf) {
      cancelAnimationFrame(this.demoRaf);
      this.demoRaf = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  setMirrorPreview(enabled) {
    this.videoEl.classList.toggle('mirrored', Boolean(enabled));
    this.demoCanvasEl.classList.toggle('mirrored', Boolean(enabled));
  }

  getCaptureSource() {
    return this.demoMode ? this.demoCanvasEl : this.videoEl;
  }

  isVideoReady() {
    return !this.demoMode && this.videoEl.readyState >= 2 && this.videoEl.videoWidth > 0;
  }

  _startDemoFeed() {
    this.demoMode = true;
    this.videoEl.style.display = 'none';
    this.demoCanvasEl.style.display = 'block';
    this.demoCanvasEl.width = 1200;
    this.demoCanvasEl.height = 1800;
    const ctx = this.demoCanvasEl.getContext('2d');
    const startTime = performance.now();

    const renderFrame = (now) => {
      const t = (now - startTime) * 0.001;
      const w = this.demoCanvasEl.width;
      const h = this.demoCanvasEl.height;

      const bg = ctx.createRadialGradient(
        w * (0.5 + Math.sin(t * 0.35) * 0.08),
        h * 0.36,
        60,
        w * 0.5,
        h * 0.5,
        h * 0.72
      );
      bg.addColorStop(0, '#1e1044');
      bg.addColorStop(0.48, '#0f0a28');
      bg.addColorStop(1, '#060512');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const orbs = [
        { x: 0.22, y: 0.28, r: 145, s: 0.45, c: '0, 229, 255', a: 0.16 },
        { x: 0.78, y: 0.24, r: 165, s: -0.35, c: '255, 42, 157', a: 0.15 },
        { x: 0.68, y: 0.62, r: 185, s: 0.28, c: '0, 229, 255', a: 0.12 },
        { x: 0.26, y: 0.68, r: 140, s: -0.3, c: '255, 42, 157', a: 0.13 },
      ];
      orbs.forEach((orb, i) => {
        const ox = w * orb.x + Math.sin(t * orb.s + i) * 34;
        const oy = h * orb.y + Math.cos(t * orb.s * 0.8 + i) * 26;
        const g = ctx.createRadialGradient(ox, oy, 8, ox, oy, orb.r);
        g.addColorStop(0, `rgba(${orb.c}, ${orb.a})`);
        g.addColorStop(1, `rgba(${orb.c}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.save();
      ctx.fillStyle = 'rgba(244, 247, 255, 0.08)';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.37, 132, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.68, 255, 290, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      if (this.demoCanvasEl.classList.contains('mirrored')) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.fillStyle = 'rgba(0, 229, 255, 0.7)';
      ctx.textAlign = 'center';
      ctx.font = '700 26px "Orbitron", "Plus Jakarta Sans", sans-serif';
      ctx.fillText('BAR DE LOS CHANDI DEMO — CONECTÁ TU CÁMARA', w / 2, h * 0.52);
      ctx.restore();

      this.demoRaf = requestAnimationFrame(renderFrame);
    };

    this.demoRaf = requestAnimationFrame(renderFrame);
  }
}
