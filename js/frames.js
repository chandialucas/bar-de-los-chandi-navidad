/**
 * 10x15 cm (4x6" @ 300 DPI = 1200x1800 px) customizable photo frame compositor
 * for Bar de los Chandi — Neón 80s/90s & Edición Navideña (100% Web).
 */

export const PRINT_W = 1200;
export const PRINT_H = 1800;

export const CHANDI_LOGO_NEON_URL = './assets/chandi_logo_neon.png';
export const CHANDI_LOGO_NAVIDAD_URL = './assets/chandi_logo_navidad.png';
export const CHANDI_FRAME_NEON_URL = './assets/frames/chandi_marco_neon.png';
export const CHANDI_FRAME_NAVIDAD_URL = './assets/frames/chandi_marco_navidad.png';

// Exact transparent inner photo window inside the 1200x1800 PNG frames (with 4px bleed under inner neon tube)
const FRAME_WINDOW = { x: 208, y: 310, w: 784, h: 1004 };

const imageCache = new Map();

function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, p);
  return p;
}

function drawCoverImage(ctx, source, dx, dy, dw, dh, mirror = false) {
  const sw = source.videoWidth || source.width;
  const sh = source.videoHeight || source.height;
  if (!sw || !sh) return;

  const targetRatio = dw / dh;
  const srcRatio = sw / sh;
  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;

  if (srcRatio > targetRatio) {
    cropW = sh * targetRatio;
    sx = (sw - cropW) / 2;
  } else {
    cropH = sw / targetRatio;
    sy = (sh - cropH) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, dw, dh);
  } else {
    ctx.drawImage(source, sx, sy, cropW, cropH, dx, dy, dw, dh);
  }
  ctx.restore();
}

function drawNeonLines(ctx, w, h, primary = '#00E5FF', secondary = '#FF2A9D') {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = primary;
  ctx.shadowColor = primary;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 5;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  ctx.strokeStyle = secondary;
  ctx.shadowColor = secondary;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, w - 96, h - 96);
  ctx.restore();
}

export async function composePhoto10x15(source, config) {
  const mirrorOutput = !config.unmirror_output;

  const canvas = document.createElement('canvas');
  canvas.width = PRINT_W;
  canvas.height = PRINT_H;
  const ctx = canvas.getContext('2d');

  const isNavidad = config.theme_edition === 'navidad';
  const style = config.frame_style || (isNavidad ? 'chandi-navidad' : 'chandi-neon');
  const title = (config.event_name || 'BAR DE LOS CHANDI').trim();
  const subtitle = (
    config.event_subtitle ||
    (isNavidad ? 'FELICES FIESTAS • COMPARTIENDO CON AMIGOS' : 'UN LUGAR PARA COMPARTIR CON AMIGOS • 80s & 90s')
  ).trim();

  if (style === 'chandi-neon' || style === 'chandi-navidad') {
    const frameUrl = style === 'chandi-navidad' ? CHANDI_FRAME_NAVIDAD_URL : CHANDI_FRAME_NEON_URL;
    const frameImg = await loadImage(frameUrl);

    ctx.fillStyle = '#080716';
    ctx.fillRect(0, 0, PRINT_W, PRINT_H);

    // Draw guest photo fitted crisply inside the transparent neon window
    drawCoverImage(ctx, source, FRAME_WINDOW.x, FRAME_WINDOW.y, FRAME_WINDOW.w, FRAME_WINDOW.h, mirrorOutput);

    if (frameImg) {
      ctx.drawImage(frameImg, 0, 0, PRINT_W, PRINT_H);
    } else {
      // Fallback neon frame if PNG didn't load
      drawCoverImage(ctx, source, 0, 0, PRINT_W, PRINT_H, mirrorOutput);
      drawNeonLines(
        ctx,
        PRINT_W,
        PRINT_H,
        style === 'chandi-navidad' ? '#FF2E54' : '#00E5FF',
        style === 'chandi-navidad' ? '#00FF85' : '#FF2A9D'
      );
    }
  } else if (style === 'chandi-vinyl') {
    // Full-bleed photo with bottom dark neon bar + circular vinyl logo + retro equalizer
    drawCoverImage(ctx, source, 0, 0, PRINT_W, PRINT_H, mirrorOutput);

    const botGrad = ctx.createLinearGradient(0, PRINT_H - 520, 0, PRINT_H);
    botGrad.addColorStop(0, 'rgba(7, 6, 20, 0)');
    botGrad.addColorStop(0.42, 'rgba(7, 6, 20, 0.8)');
    botGrad.addColorStop(0.82, 'rgba(7, 6, 20, 0.96)');
    botGrad.addColorStop(1, 'rgba(5, 4, 14, 1)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, PRINT_H - 520, PRINT_W, 520);

    const pColor = isNavidad ? '#FF2E54' : '#00E5FF';
    const sColor = isNavidad ? '#00FF85' : '#FF2A9D';
    drawNeonLines(ctx, PRINT_W, PRINT_H, pColor, sColor);

    const logoImg = await loadImage(isNavidad ? CHANDI_LOGO_NAVIDAD_URL : CHANDI_LOGO_NEON_URL);
    if (logoImg) {
      const sz = 250;
      ctx.save();
      ctx.shadowColor = pColor;
      ctx.shadowBlur = 24;
      ctx.drawImage(logoImg, (PRINT_W - sz) / 2, PRINT_H - 445, sz, sz);
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = sColor;
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 56px "Orbitron", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(title.toUpperCase(), PRINT_W / 2, PRINT_H - 135, PRINT_W - 180);

    if (subtitle) {
      ctx.shadowColor = '#FFD166';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#FFD166';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`✦  ${subtitle.toUpperCase()}  ✦`, PRINT_W / 2, PRINT_H - 86, PRINT_W - 190);
    }
    ctx.restore();
  } else if (style === 'custom' && config.custom_frame_data_url) {
    drawCoverImage(ctx, source, 0, 0, PRINT_W, PRINT_H, mirrorOutput);
    const customImg = await loadImage(config.custom_frame_data_url);
    if (customImg) ctx.drawImage(customImg, 0, 0, PRINT_W, PRINT_H);
  } else {
    // 'none' — full-bleed clean photo
    drawCoverImage(ctx, source, 0, 0, PRINT_W, PRINT_H, mirrorOutput);
  }

  return {
    framedDataUrl: canvas.toDataURL('image/jpeg', 0.93),
    canvas,
  };
}
