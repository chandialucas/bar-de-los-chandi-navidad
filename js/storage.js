/**
 * Unified 100% Web Storage Engine:
 *  - Local persistence via localStorage (settings) + IndexedDB (photos, thumbnails, events, custom frames)
 *  - Optional Cloud Sync via Supabase Storage + PostgREST (pure fetch, zero SDK bundle!)
 *    so guests can scan the QR code on 4G/5G from any phone and view/download the Digital Album.
 */

import { CLOUD_DEFAULTS } from './cloud-config.js';
import { DEFAULT_EDITION, getEditionPreset } from './theme-defaults.js';

const PRESET = getEditionPreset(DEFAULT_EDITION);
const CONFIG_STORAGE_KEY = `espejo_chandi_${DEFAULT_EDITION}_config_v1`;
const DB_NAME = `EspejoMagicoChandi_${DEFAULT_EDITION}_DB`;
const DB_VERSION = 1;

export const DEFAULT_CONFIG = {
  theme_edition: PRESET.id, // 'neon' | 'navidad'
  event_id: PRESET.event_id,
  event_name: PRESET.event_name,
  event_subtitle: PRESET.event_subtitle,
  simulate_print: false,
  default_copies: 1,
  max_copies: 4,
  countdown_seconds: 3,
  gesture_hold_ms: 1150,
  gesture_copies_hold_ms: 850,
  show_hand_landmarks: true,
  hand_visual_style: 'neon-glove', // 'neon-glove' | 'mj-glove' | 'thick' | 'classic' | 'none'
  mirror_mode: 'normal', // 'normal' | 'glass'
  mirror_preview: true,
  unmirror_output: true,
  camera_device_id: '',
  camera_facing: '', // '' (auto: selfie en celular) | 'user' (selfie) | 'environment' (trasera)
  camera_resolution: '4k',
  frame_style: PRESET.frame_style,
  custom_frame_data_url: '',
  show_qr_on_mirror: true,
  sound_enabled: true,
  slideshow_enabled: true,
  slideshow_idle_seconds: 10,
  slideshow_interval_seconds: 5,
  gallery_zoom: 100,
  review_timeout_seconds: 10,
  copies_timeout_seconds: 7,
  config_version: 3,
  supabase_url: CLOUD_DEFAULTS.supabaseUrl || '',
  supabase_anon_key: CLOUD_DEFAULTS.supabaseAnonKey || '',
  supabase_bucket: CLOUD_DEFAULTS.storageBucket || 'espejo-fotos',
  public_album_base_url: '', // Optional override, defaults to current web origin + folder
};

export function slugifyEventId(name) {
  const slug = String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (slug || `evento-${Date.now()}`).slice(0, 60);
}

export function loadConfig() {
  const cfg = { ...DEFAULT_CONFIG };
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.assign(cfg, parsed);
      }
    }
  } catch {
    // Ignore storage parse error
  }
  if (!cfg.supabase_url && CLOUD_DEFAULTS.supabaseUrl) cfg.supabase_url = CLOUD_DEFAULTS.supabaseUrl;
  if (!cfg.supabase_anon_key && CLOUD_DEFAULTS.supabaseAnonKey) cfg.supabase_anon_key = CLOUD_DEFAULTS.supabaseAnonKey;
  return cfg;
}

export function saveConfig(updates) {
  const current = loadConfig();
  const next = { ...current, ...updates, config_version: 3 };
  next.theme_edition = next.theme_edition === 'navidad' ? 'navidad' : 'neon';
  next.default_copies = Math.max(1, Math.min(4, Number(next.default_copies || 1)));
  next.max_copies = Math.max(1, Math.min(4, Number(next.max_copies || 4)));
  next.countdown_seconds = Math.max(1, Math.min(10, Number(next.countdown_seconds || 3)));
  next.gesture_hold_ms = Math.max(500, Math.min(3000, Number(next.gesture_hold_ms || 1150)));
  next.slideshow_idle_seconds = Math.max(3, Math.min(120, Number(next.slideshow_idle_seconds || 10)));
  next.slideshow_interval_seconds = Math.max(2, Math.min(30, Number(next.slideshow_interval_seconds || 5)));
  next.gallery_zoom = Math.max(60, Math.min(150, Number(next.gallery_zoom || 100)));
  next.review_timeout_seconds = Math.max(5, Math.min(60, Number(next.review_timeout_seconds || 10)));
  next.copies_timeout_seconds = Math.max(3, Math.min(30, Number(next.copies_timeout_seconds || 7)));
  next.supabase_url = String(next.supabase_url || '').trim().replace(/\/+$/, '');
  next.supabase_anon_key = String(next.supabase_anon_key || '').trim();
  next.supabase_bucket = String(next.supabase_bucket || 'espejo-fotos').trim();

  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('No se pudo guardar config en localStorage:', err);
  }
  return next;
}

export function isCloudEnabled(cfg) {
  return Boolean(cfg && cfg.supabase_url && cfg.supabase_anon_key);
}

export function getAlbumPageUrl(cfg, eventId = '', photoId = '') {
  const override = String(cfg.public_album_base_url || '').trim().replace(/\/+$/, '');
  let base;
  if (override) {
    base = override.endsWith('.html') ? override : `${override}/album.html`;
  } else {
    const dir = window.location.href.split('?')[0].split('#')[0].replace(/\/[^/]*$/, '/');
    base = `${dir}album.html`;
  }
  const params = new URLSearchParams();
  params.set('event', eventId || cfg.event_id || PRESET.event_id);
  if (photoId) params.set('photo', photoId);
  return `${base}?${params.toString()}`;
}

// ============================================================================
// IndexedDB Local Store
// ============================================================================

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('events')) {
        db.createObjectStore('events', { keyPath: 'event_id' });
      }
      if (!db.objectStoreNames.contains('photos')) {
        const store = db.createObjectStore('photos', { keyPath: 'id' });
        store.createIndex('event_id', 'event_id', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function idbReq(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

async function createThumbnailDataUrl(framedDataUrl, maxW = 480, maxH = 720) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(framedDataUrl);
    img.src = framedDataUrl;
  });
}

export async function ensureEventRecord(eventId, name, subtitle) {
  const db = await openDB();
  const tx = db.transaction('events', 'readwrite');
  const store = tx.objectStore('events');
  const existing = await idbReq(store.get(eventId));
  const record = {
    event_id: eventId,
    name: name || existing?.name || PRESET.event_name,
    subtitle: subtitle !== undefined ? subtitle : existing?.subtitle || PRESET.event_subtitle,
    created_at: existing?.created_at || new Date().toISOString(),
  };
  await idbReq(store.put(record));
  return record;
}

// ============================================================================
// Supabase REST + Storage Helpers (Pure fetch, zero build needed)
// ============================================================================

function sbHeaders(cfg, extra = {}) {
  const key = (cfg.supabase_anon_key || '').trim();
  const headers = {
    apikey: key,
    ...extra,
  };
  // New Supabase publishable keys (sb_publishable_...) are NOT JWTs and must only be sent in `apikey`.
  // Legacy anon keys (eyJ...) are JWTs and use both `apikey` and `Authorization: Bearer`.
  if (key && !key.startsWith('sb_publishable_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function testCloudConnection(cfg) {
  if (!isCloudEnabled(cfg)) {
    return { ok: false, message: 'Completá la URL y la Anon Key de Supabase primero.' };
  }
  const bucket = cfg.supabase_bucket || 'espejo-fotos';
  try {
    // 1. Test database table access (SELECT)
    const res = await fetch(`${cfg.supabase_url}/rest/v1/espejo_photos?select=id&limit=1`, {
      headers: sbHeaders(cfg),
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, message: `Error tabla Supabase (${res.status}): ${txt.slice(0, 140)}` };
    }

    // 2. Test Storage bucket upload + delete so we verify photos can actually be uploaded!
    const probePath = `_healthcheck/probe_${Date.now()}.txt`;
    const upRes = await fetch(`${cfg.supabase_url}/storage/v1/object/${bucket}/${probePath}`, {
      method: 'POST',
      headers: sbHeaders(cfg, { 'Content-Type': 'text/plain', 'x-upsert': 'true' }),
      body: new Blob(['ok'], { type: 'text/plain' }),
    });
    if (!upRes.ok) {
      const txt = await upRes.text().catch(() => '');
      return {
        ok: false,
        message: `Tabla OK, pero falló subida al bucket "${bucket}" (${upRes.status}): ${txt.slice(0, 140)}`,
      };
    }
    fetch(`${cfg.supabase_url}/storage/v1/object/${bucket}/${probePath}`, {
      method: 'DELETE',
      headers: sbHeaders(cfg),
    }).catch(() => {});

    return { ok: true, message: `Conexión exitosa (Tabla + Storage "${bucket}") — Álbum QR 4G/5G listo.` };
  } catch (err) {
    return { ok: false, message: `No se pudo conectar: ${err.message}` };
  }
}

async function uploadPhotoToSupabase(cfg, record, framedDataUrl, thumbDataUrl) {
  if (!isCloudEnabled(cfg)) return null;
  const bucket = cfg.supabase_bucket || 'espejo-fotos';
  const photoPath = `${record.event_id}/${record.filename}`;
  const thumbPath = `${record.event_id}/thumbs/${record.thumb_filename}`;

  const [photoBlob, thumbBlob] = await Promise.all([
    dataUrlToBlob(framedDataUrl),
    dataUrlToBlob(thumbDataUrl),
  ]);

  const upPhoto = await fetch(`${cfg.supabase_url}/storage/v1/object/${bucket}/${photoPath}`, {
    method: 'POST',
    headers: sbHeaders(cfg, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
    body: photoBlob,
  });
  if (!upPhoto.ok) {
    const detail = await upPhoto.text().catch(() => '');
    throw new Error(`Storage (${upPhoto.status}): ${detail.slice(0, 120)}`);
  }

  await fetch(`${cfg.supabase_url}/storage/v1/object/${bucket}/${thumbPath}`, {
    method: 'POST',
    headers: sbHeaders(cfg, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
    body: thumbBlob,
  }).catch(() => {});

  const publicUrl = `${cfg.supabase_url}/storage/v1/object/public/${bucket}/${photoPath}`;
  const publicThumbUrl = `${cfg.supabase_url}/storage/v1/object/public/${bucket}/${thumbPath}`;

  const rowRes = await fetch(`${cfg.supabase_url}/rest/v1/espejo_photos`, {
    method: 'POST',
    headers: sbHeaders(cfg, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    }),
    body: JSON.stringify({
      id: record.id,
      event_id: record.event_id,
      event_name: record.event_name,
      event_subtitle: record.event_subtitle,
      filename: record.filename,
      url: publicUrl,
      thumb_url: publicThumbUrl,
      frame_style: record.frame_style,
      copies_printed: record.copies_printed || 0,
      created_at: record.created_at,
    }),
  });
  if (!rowRes.ok) {
    const detail = await rowRes.text().catch(() => '');
    throw new Error(`Tabla (${rowRes.status}): ${detail.slice(0, 120)}`);
  }
  return { url: publicUrl, thumb_url: publicThumbUrl };
}

let _syncInFlight = false;
async function retryPendingCloudUploads(cfg, localPhotos) {
  if (_syncInFlight || !isCloudEnabled(cfg)) return;
  const pending = (localPhotos || []).filter(
    (p) => !p.cloud_synced && typeof p.url === 'string' && p.url.startsWith('data:')
  );
  if (!pending.length) return;
  _syncInFlight = true;
  try {
    for (const p of pending.slice(0, 5)) {
      try {
        const cloud = await uploadPhotoToSupabase(cfg, p, p.url, p.thumb_url || p.url);
        if (cloud) {
          const updated = {
            ...p,
            cloud_url: cloud.url,
            cloud_thumb_url: cloud.thumb_url,
            cloud_synced: true,
            cloud_error: '',
          };
          const db = await openDB();
          const tx = db.transaction('photos', 'readwrite');
          await idbReq(tx.objectStore('photos').put(updated));
        }
      } catch (err) {
        console.warn('Reintento de subida a Supabase falló:', p.id, err);
        break;
      }
    }
  } finally {
    _syncInFlight = false;
  }
}

// ============================================================================
// Public Unified Photo & Event Operations
// ============================================================================

export async function saveCapturedPhoto(cfg, { framedDataUrl, frameStyle }) {
  const eventId = cfg.event_id || PRESET.event_id;
  await ensureEventRecord(eventId, cfg.event_name, cfg.event_subtitle);

  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/[-:T.Z]/g, '')
    .slice(0, 14);
  const rand = Math.random().toString(16).slice(2, 8);
  const id = `${stamp}_${rand}`;
  const filename = `foto_${id}.jpg`;
  const thumb_filename = `thumb_${id}.jpg`;
  const thumbDataUrl = await createThumbnailDataUrl(framedDataUrl);

  const record = {
    id,
    event_id: eventId,
    event_name: cfg.event_name || PRESET.event_name,
    event_subtitle: cfg.event_subtitle || PRESET.event_subtitle,
    filename,
    thumb_filename,
    frame_style: frameStyle || PRESET.frame_style,
    created_at: now.toISOString(),
    copies_printed: 0,
    url: framedDataUrl,
    thumb_url: thumbDataUrl,
    cloud_synced: false,
    cloud_error: '',
  };

  // 1. Always save locally first (instant & offline-safe)
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  await idbReq(tx.objectStore('photos').put(record));

  // 2. Sync to Supabase Cloud if configured
  if (isCloudEnabled(cfg)) {
    try {
      const cloud = await uploadPhotoToSupabase(cfg, record, framedDataUrl, thumbDataUrl);
      if (cloud) {
        record.cloud_url = cloud.url;
        record.cloud_thumb_url = cloud.thumb_url;
        record.cloud_synced = true;
        record.cloud_error = '';
        const tx2 = db.transaction('photos', 'readwrite');
        await idbReq(tx2.objectStore('photos').put(record));
      }
    } catch (err) {
      record.cloud_error = err?.message || String(err);
      console.warn('Guardado local OK, pero falló sincronización a Supabase:', err);
    }
  }

  return record;
}

export async function recordPhotoPrint(cfg, photoId, copies) {
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  const store = tx.objectStore('photos');
  const existing = await idbReq(store.get(photoId));
  let newTotal = copies;
  if (existing) {
    existing.copies_printed = Number(existing.copies_printed || 0) + Number(copies);
    newTotal = existing.copies_printed;
    await idbReq(store.put(existing));
  }

  if (isCloudEnabled(cfg)) {
    fetch(`${cfg.supabase_url}/rest/v1/espejo_photos?id=eq.${encodeURIComponent(photoId)}`, {
      method: 'PATCH',
      headers: sbHeaders(cfg, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ copies_printed: newTotal }),
    }).catch(() => {});
  }
  return existing || { id: photoId, copies_printed: newTotal };
}

export async function deletePhotoRecord(cfg, photoId, eventId = '') {
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  const store = tx.objectStore('photos');
  const existing = await idbReq(store.get(photoId));
  if (existing) {
    await idbReq(store.delete(photoId));
  }

  if (isCloudEnabled(cfg)) {
    const ev = eventId || existing?.event_id || cfg.event_id;
    const fname = existing?.filename || `foto_${photoId}.jpg`;
    const tname = existing?.thumb_filename || `thumb_${photoId}.jpg`;
    const bucket = cfg.supabase_bucket || 'espejo-fotos';

    await Promise.allSettled([
      fetch(`${cfg.supabase_url}/rest/v1/espejo_photos?id=eq.${encodeURIComponent(photoId)}`, {
        method: 'DELETE',
        headers: sbHeaders(cfg),
      }),
      fetch(`${cfg.supabase_url}/storage/v1/object/${bucket}/${ev}/${fname}`, {
        method: 'DELETE',
        headers: sbHeaders(cfg),
      }),
      fetch(`${cfg.supabase_url}/storage/v1/object/${bucket}/${ev}/thumbs/${tname}`, {
        method: 'DELETE',
        headers: sbHeaders(cfg),
      }),
    ]);
  }
  return true;
}

export async function listEvents(cfg) {
  await ensureEventRecord(cfg.event_id, cfg.event_name, cfg.event_subtitle);

  const db = await openDB();
  const tx = db.transaction(['events', 'photos'], 'readonly');
  const localEvents = (await idbReq(tx.objectStore('events').getAll())) || [];
  const localPhotos = (await idbReq(tx.objectStore('photos').getAll())) || [];

  const byEvent = new Map();
  const seenPhotoIds = new Set();

  // Pull cloud events if configured
  if (isCloudEnabled(cfg)) {
    try {
      const res = await fetch(
        `${cfg.supabase_url}/rest/v1/espejo_photos?select=id,event_id,event_name,event_subtitle,copies_printed,created_at&order=created_at.desc`,
        { headers: sbHeaders(cfg) }
      );
      if (res.ok) {
        const rows = await res.json();
        for (const row of rows) {
          seenPhotoIds.add(row.id);
          if (!byEvent.has(row.event_id)) {
            byEvent.set(row.event_id, {
              event_id: row.event_id,
              name: row.event_name || row.event_id,
              subtitle: row.event_subtitle || PRESET.event_subtitle,
              photo_count: 0,
              total_prints: 0,
              created_at: row.created_at,
            });
          }
          const ev = byEvent.get(row.event_id);
          ev.photo_count += 1;
          ev.total_prints += Number(row.copies_printed || 0);
        }
      }
    } catch {
      // Fall through to local IndexedDB merge
    }
  }

  // Merge local events and any unsynced local photos so nothing is hidden
  for (const ev of localEvents) {
    if (!byEvent.has(ev.event_id)) {
      byEvent.set(ev.event_id, {
        ...ev,
        photo_count: 0,
        total_prints: 0,
      });
    }
  }
  for (const p of localPhotos) {
    if (seenPhotoIds.has(p.id)) continue;
    // Skip local copies that were already synced previously and later deleted from cloud
    if (isCloudEnabled(cfg) && p.cloud_synced) continue;
    if (!byEvent.has(p.event_id)) {
      byEvent.set(p.event_id, {
        event_id: p.event_id,
        name: p.event_name || p.event_id,
        subtitle: p.event_subtitle || PRESET.event_subtitle,
        photo_count: 0,
        total_prints: 0,
        created_at: p.created_at,
      });
    }
    const ev = byEvent.get(p.event_id);
    ev.photo_count += 1;
    ev.total_prints += Number(p.copies_printed || 0);
  }

  if (!byEvent.has(cfg.event_id)) {
    byEvent.set(cfg.event_id, {
      event_id: cfg.event_id,
      name: cfg.event_name,
      subtitle: cfg.event_subtitle,
      photo_count: 0,
      total_prints: 0,
      created_at: new Date().toISOString(),
    });
  }

  return Array.from(byEvent.values()).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
}

export async function getEventPhotos(cfg, eventId) {
  const targetEvent = eventId || cfg.event_id || PRESET.event_id;

  const db = await openDB();
  const tx = db.transaction(['events', 'photos'], 'readonly');
  const ev = await idbReq(tx.objectStore('events').get(targetEvent));
  const idx = tx.objectStore('photos').index('event_id');
  const localPhotos = ((await idbReq(idx.getAll(targetEvent))) || []).sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );

  // Pull cloud photos when configured, and merge with any unsynced local photos so photos never disappear on refresh
  if (isCloudEnabled(cfg)) {
    try {
      const res = await fetch(
        `${cfg.supabase_url}/rest/v1/espejo_photos?event_id=eq.${encodeURIComponent(targetEvent)}&order=created_at.desc`,
        { headers: sbHeaders(cfg) }
      );
      if (res.ok) {
        const rows = await res.json();
        const cloudById = new Map();
        const merged = [];

        for (const r of rows) {
          cloudById.set(r.id, r);
          merged.push({
            ...r,
            url: r.url,
            thumb_url: r.thumb_url || r.url,
            cloud_synced: true,
          });
        }

        // Keep any locally captured photos that haven't finished uploading to cloud yet, and retry syncing them
        const unsyncedLocal = localPhotos.filter((p) => !cloudById.has(p.id) && !p.cloud_synced);
        for (const p of unsyncedLocal) {
          merged.push(p);
        }
        if (unsyncedLocal.length) {
          retryPendingCloudUploads(cfg, unsyncedLocal);
        }

        merged.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        const first = rows[0] || merged[0];
        return {
          event_id: targetEvent,
          name: first?.event_name || (targetEvent === cfg.event_id ? cfg.event_name : targetEvent),
          subtitle: first?.event_subtitle || (targetEvent === cfg.event_id ? cfg.event_subtitle : PRESET.event_subtitle),
          photo_count: merged.length,
          total_prints: merged.reduce((sum, r) => sum + Number(r.copies_printed || 0), 0),
          source: unsyncedLocal.length && !rows.length ? 'local' : 'cloud',
          photos: merged,
        };
      }
    } catch {
      // Fallback to IndexedDB below
    }
  }

  return {
    event_id: targetEvent,
    name: ev?.name || cfg.event_name || PRESET.event_name,
    subtitle: ev?.subtitle || cfg.event_subtitle || PRESET.event_subtitle,
    photo_count: localPhotos.length,
    total_prints: localPhotos.reduce((sum, p) => sum + Number(p.copies_printed || 0), 0),
    source: 'local',
    photos: localPhotos,
  };
}
