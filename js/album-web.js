/**
 * 100% Static Web Digital Album controller (BAR DE LOS CHANDI — Neón 80s/90s & Navidad).
 * Reads from Supabase Cloud (on guest 4G/5G phones) or local IndexedDB automatically.
 * Supports HD download, Web Share API, in-browser ZIP download, and 10x15 reprint.
 */

import { printPhotoWeb10x15 } from './print-web.js';
import {
  deletePhotoRecord,
  getEventPhotos,
  listEvents,
  loadConfig,
  recordPhotoPrint,
} from './storage.js';
import { getEditionPreset } from './theme-defaults.js';
import { buildZipBlob } from './zip.js';

class DigitalAlbumWebApp {
  constructor() {
    this.config = loadConfig();
    this.events = [];
    this.activeEventId = '';
    this.photos = [];
    this.lightboxIndex = -1;

    this.logoEl = document.getElementById('album-logo-img');
    this.titleEl = document.getElementById('album-title');
    this.subtitleEl = document.getElementById('album-subtitle');
    this.metaEl = document.getElementById('album-meta');
    this.eventSelectEl = document.getElementById('album-event-select');
    this.downloadZipBtn = document.getElementById('btn-download-zip');
    this.gridEl = document.getElementById('gallery-grid');
    this.emptyEl = document.getElementById('empty-state');

    this.lightboxEl = document.getElementById('lightbox');
    this.lbImgEl = document.getElementById('lb-image');
    this.lbCounterEl = document.getElementById('lb-counter');
    this.lbDownloadEl = document.getElementById('lb-download');
    this.lbShareBtn = document.getElementById('lb-share');
    this.lbCopiesEl = document.getElementById('lb-reprint-copies');
    this.toastEl = document.getElementById('album-toast');

    const preset = getEditionPreset(this.config.theme_edition);
    document.body.dataset.theme = preset.id;
    if (this.logoEl) this.logoEl.src = preset.logo_url;
    const fav = document.querySelector('link[rel="icon"]');
    if (fav) fav.href = preset.logo_url;

    this._bindEvents();
  }

  _bindEvents() {
    this.eventSelectEl.addEventListener('change', () => {
      this.activeEventId = this.eventSelectEl.value;
      const url = new URL(window.location.href);
      url.searchParams.set('event', this.activeEventId);
      url.searchParams.delete('photo');
      window.history.replaceState({}, '', url);
      this.loadEvent(this.activeEventId);
    });

    document.getElementById('btn-refresh').addEventListener('click', () => {
      this.loadEvent(this.activeEventId);
      this.showToast('Álbum actualizado');
    });

    this.downloadZipBtn.addEventListener('click', () => this.downloadAllZip());
    document.getElementById('lb-close').addEventListener('click', () => this.closeLightbox());
    document.getElementById('lb-prev').addEventListener('click', () => this.stepLightbox(-1));
    document.getElementById('lb-next').addEventListener('click', () => this.stepLightbox(1));
    document.getElementById('lb-reprint').addEventListener('click', () => this.reprintCurrent());
    document.getElementById('lb-delete').addEventListener('click', () => this.deleteCurrent());

    if (navigator.share) {
      this.lbShareBtn.style.display = 'inline-flex';
      this.lbShareBtn.addEventListener('click', () => this.shareCurrent());
    } else {
      this.lbShareBtn.style.display = 'none';
    }

    this.lightboxEl.addEventListener('click', (e) => {
      if (e.target === this.lightboxEl) this.closeLightbox();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.lightboxEl.classList.contains('open')) return;
      if (e.key === 'Escape') this.closeLightbox();
      if (e.key === 'ArrowLeft') this.stepLightbox(-1);
      if (e.key === 'ArrowRight') this.stepLightbox(1);
    });
  }

  async init() {
    const params = new URLSearchParams(window.location.search);
    const requestedEvent = params.get('event');
    const requestedPhoto = params.get('photo');
    const preset = getEditionPreset(this.config.theme_edition);

    this.events = await listEvents(this.config);
    this.activeEventId = requestedEvent || this.config.event_id || this.events[0]?.event_id || preset.event_id;

    this.eventSelectEl.innerHTML = '';
    this.events.forEach((ev) => {
      const opt = document.createElement('option');
      opt.value = ev.event_id;
      opt.textContent = `${ev.name} (${ev.photo_count})`;
      opt.selected = ev.event_id === this.activeEventId;
      this.eventSelectEl.appendChild(opt);
    });

    await this.loadEvent(this.activeEventId, requestedPhoto);
  }

  async loadEvent(eventId, openPhotoId = null) {
    const data = await getEventPhotos(this.config, eventId);
    const preset = getEditionPreset(this.config.theme_edition);

    this.titleEl.textContent = data.name || preset.event_name;
    this.subtitleEl.textContent = data.subtitle || preset.event_subtitle;
    const photosText = data.photo_count === 1 ? '1 foto guardada' : `${data.photo_count} fotos guardadas`;
    const printsText = data.total_prints === 1 ? '1 impresión' : `${data.total_prints} impresiones`;
    const sourceBadge = data.source === 'cloud' ? ' • Nube 4G/5G' : ' • Local';
    this.metaEl.textContent = `${photosText} • ${printsText}${sourceBadge}`;
    this.downloadZipBtn.style.display = data.photo_count > 0 ? 'inline-flex' : 'none';

    this.photos = data.photos || [];
    this.renderGrid();

    if (openPhotoId) {
      const idx = this.photos.findIndex((p) => p.id === openPhotoId);
      if (idx >= 0) this.openLightbox(idx);
    }
  }

  renderGrid() {
    this.gridEl.innerHTML = '';
    if (!this.photos.length) {
      this.emptyEl.style.display = 'block';
      return;
    }
    this.emptyEl.style.display = 'none';

    this.photos.forEach((photo, idx) => {
      const card = document.createElement('article');
      card.className = 'photo-tile';
      const timeLabel = photo.created_at
        ? new Date(photo.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';

      card.innerHTML = `
        <img src="${photo.thumb_url || photo.url}" alt="Foto ${idx + 1} del evento" loading="lazy" />
        <div class="photo-tile-bar">
          <span>${timeLabel}</span>
          ${photo.copies_printed > 0 ? `<span class="printed-tag">${photo.copies_printed} imp.</span>` : ''}
        </div>
      `;
      card.addEventListener('click', () => this.openLightbox(idx));
      this.gridEl.appendChild(card);
    });
  }

  openLightbox(index) {
    if (index < 0 || index >= this.photos.length) return;
    this.lightboxIndex = index;
    const photo = this.photos[index];
    this.lbImgEl.src = photo.url;
    this.lbDownloadEl.href = photo.url;
    this.lbDownloadEl.download = photo.filename || `foto_${photo.id}.jpg`;
    this.lbCounterEl.textContent = `Foto ${index + 1} de ${this.photos.length}`;
    this.lightboxEl.classList.add('open');
  }

  closeLightbox() {
    this.lightboxEl.classList.remove('open');
    this.lightboxIndex = -1;
  }

  stepLightbox(delta) {
    if (!this.photos.length) return;
    this.openLightbox((this.lightboxIndex + delta + this.photos.length) % this.photos.length);
  }

  async shareCurrent() {
    const photo = this.photos[this.lightboxIndex];
    if (!photo || !navigator.share) return;
    try {
      const resp = await fetch(photo.url);
      const blob = await resp.blob();
      const file = new File([blob], photo.filename || 'bar-de-los-chandi.jpg', { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: this.titleEl.textContent, text: 'Mi foto en Bar de los Chandi', files: [file] });
      } else {
        await navigator.share({ title: this.titleEl.textContent, url: window.location.href });
      }
    } catch {
      // Cancelled
    }
  }

  async reprintCurrent() {
    const photo = this.photos[this.lightboxIndex];
    if (!photo) return;
    const copies = Number(this.lbCopiesEl.value || 1);
    try {
      const res = await printPhotoWeb10x15(photo.url, copies, Boolean(this.config.simulate_print));
      await recordPhotoPrint(this.config, photo.id, copies);
      this.showToast(res.message);
      await this.loadEvent(this.activeEventId);
    } catch (err) {
      this.showToast(err.message);
    }
  }

  async deleteCurrent() {
    const photo = this.photos[this.lightboxIndex];
    if (!photo) return;
    if (!window.confirm('¿Eliminar esta foto del álbum digital?')) return;
    await deletePhotoRecord(this.config, photo.id, this.activeEventId);
    this.closeLightbox();
    this.showToast('Foto eliminada');
    await this.loadEvent(this.activeEventId);
  }

  async downloadAllZip() {
    if (!this.photos.length) return;
    this.downloadZipBtn.disabled = true;
    this.downloadZipBtn.textContent = 'Armando .ZIP...';
    try {
      const files = [];
      for (let i = 0; i < this.photos.length; i++) {
        const p = this.photos[i];
        const res = await fetch(p.url);
        const buf = await res.arrayBuffer();
        const num = String(i + 1).padStart(3, '0');
        files.push({
          name: `${num}_${p.filename || `foto_${p.id}.jpg`}`,
          bytes: new Uint8Array(buf),
        });
      }
      const zipBlob = buildZipBlob(files);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(zipBlob);
      link.download = `album_${this.activeEventId}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      this.showToast(`Álbum descargado (${files.length} fotos)`);
    } catch (err) {
      console.error(err);
      this.showToast('Error armando el archivo .ZIP');
    } finally {
      this.downloadZipBtn.disabled = false;
      this.downloadZipBtn.textContent = 'Descargar todo (.ZIP)';
    }
  }

  showToast(msg) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.toastEl.classList.remove('show'), 3200);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const album = new DigitalAlbumWebApp();
  album.init();
});
