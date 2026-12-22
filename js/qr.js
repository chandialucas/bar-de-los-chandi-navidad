/**
 * Client-side QR code PNG data-URL generator (zero backend required).
 * Uses vendored qrcode.min.js (loaded via <script src="./js/qrcode.min.js">).
 */

export function generateQrDataUrl(text, size = 240) {
  if (typeof window.qrcode !== 'function') {
    return '';
  }
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();

  const count = qr.getModuleCount();
  const margin = 2;
  const totalModules = count + margin * 2;
  const scale = Math.max(2, Math.floor(size / totalModules));
  const canvasSize = totalModules * scale;

  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FAF7F0';
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  ctx.fillStyle = '#140D08';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
      }
    }
  }
  return canvas.toDataURL('image/png');
}
