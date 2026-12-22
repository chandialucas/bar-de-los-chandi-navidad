/**
 * 100% Web 10x15 cm (100mm x 150mm) multi-copy silent print engine.
 * Works silently on Windows 10 Epson L1250 when Chrome/Edge is opened with --kiosk-printing,
 * or opens the crisp 10x15 print dialog in regular browser mode.
 */

const PRINT_W = 1200;
const PRINT_H = 1800;

function ensurePrintContainer() {
  let el = document.getElementById('print-sheet-container');
  if (!el) {
    el = document.createElement('div');
    el.id = 'print-sheet-container';
    el.className = 'print-sheet-container';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

/**
 * Print `copies` exact 10x15 cm pages using CSS @page { size: 100mm 150mm; margin: 0; }.
 */
export async function printPhotoWeb10x15(imageSrc, copies = 1, simulate = false) {
  const count = Math.max(1, Math.min(10, Number(copies || 1)));
  if (simulate) {
    await new Promise((r) => setTimeout(r, 450));
    return {
      ok: true,
      simulated: true,
      copies: count,
      message: `Simulación completada: ${count} ${count === 1 ? 'copia' : 'copias'} 10×15 cm (Epson L1250).`,
    };
  }

  const container = ensurePrintContainer();
  container.innerHTML = '';

  const decodePromises = [];
  for (let i = 0; i < count; i++) {
    const page = document.createElement('div');
    page.className = 'print-page';
    const img = document.createElement('img');
    img.src = imageSrc;
    img.alt = '';
    page.appendChild(img);
    container.appendChild(page);
    decodePromises.push(
      img.decode
        ? img.decode().catch(() => {})
        : new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
          })
    );
  }

  await Promise.all(decodePromises);
  await new Promise((r) => setTimeout(r, 80));

  window.print();

  // Clean print DOM after printing finishes
  setTimeout(() => {
    container.innerHTML = '';
  }, 1200);

  return {
    ok: true,
    simulated: false,
    copies: count,
    message: `Enviando ${count} ${count === 1 ? 'copia' : 'copias'} 10×15 cm a tu Epson L1250.`,
  };
}

/**
 * Generate a crisp 10x15 cm Bar de los Chandi neon test card purely in canvas.
 */
export async function generateTestCardDataUrl(eventName = 'BAR DE LOS CHANDI', themeEdition = 'neon') {
  const isNavidad = themeEdition === 'navidad';
  const canvas = document.createElement('canvas');
  canvas.width = PRINT_W;
  canvas.height = PRINT_H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#070614';
  ctx.fillRect(0, 0, PRINT_W, PRINT_H);

  ctx.strokeStyle = isNavidad ? '#FF2E54' : '#00E5FF';
  ctx.lineWidth = 6;
  ctx.strokeRect(30, 30, PRINT_W - 60, PRINT_H - 60);

  ctx.strokeStyle = isNavidad ? '#00FF85' : '#FF2A9D';
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 50, PRINT_W - 100, PRINT_H - 100);

  await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, (PRINT_W - 360) / 2, 120, 360, 360);
      resolve();
    };
    img.onerror = resolve;
    img.src = isNavidad ? './assets/chandi_logo_navidad.png' : './assets/chandi_logo_neon.png';
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F4F7FF';
  ctx.font = '700 54px "Orbitron", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(eventName.toUpperCase(), PRINT_W / 2, 575, PRINT_W - 160);

  ctx.fillStyle = isNavidad ? '#FFD166' : '#00E5FF';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PRUEBA DE IMPRESIÓN 10 × 15 cm (4 × 6")', PRINT_W / 2, 650);

  ctx.fillStyle = '#F4F7FF';
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('IMPRESORA: EPSON L1250 WiFi — VERTICAL 10×15 cm', PRINT_W / 2, 725);
  ctx.fillText(`FECHA: ${new Date().toLocaleString()}`, PRINT_W / 2, 780);
  ctx.fillText('Papel Fotográfico 10×15 cm • Sin bordes • Impresión directa', PRINT_W / 2, 850);

  const swatches = [
    ['#00AEEF', 'C'],
    ['#EC008C', 'M'],
    ['#FFF200', 'Y'],
    ['#181411', 'K'],
    ['#39FF14', 'NEÓN'],
    ['#FF2A9D', 'CHANDI'],
  ];
  const sw = 148;
  const startX = (PRINT_W - (sw * swatches.length + 20 * (swatches.length - 1))) / 2;
  swatches.forEach(([color, label], idx) => {
    const x = startX + idx * (sw + 20);
    const y = 1160;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, sw, 180);
    ctx.strokeStyle = '#F4F7FF';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, sw, 180);
    ctx.fillStyle = '#00E5FF';
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(label, x + sw / 2, y + 225);
  });

  return canvas.toDataURL('image/jpeg', 0.95);
}
