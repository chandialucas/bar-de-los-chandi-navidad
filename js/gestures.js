/**
 * Real-time Hand Gesture Recognizer using MediaPipe HandLandmarker (100% Web CDN).
 * Bar de los Chandi edition — default real-time hand overlay:
 *  - 'neon-glove' : Electric 80s/90s dual-tube Neon Glove (cyan/magenta or festive red/green) + wrist equalizer
 *  - 'mj-glove'   : Shimmering silver/diamond sequin glove (Michael Jackson style)
 *  - 'thick'      : Bold luminous neon lines & glowing joints
 *  - 'classic'    : Fine minimalist neon skeleton lines
 *  - 'none'       : Hidden
 */

const MEDIAPIPE_VERSION = '0.10.18';
const CDN_BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`;
const CDN_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const CDN_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGER_CHAINS = [
  { pts: [1, 2, 3, 4], baseScale: 0.25, tipScale: 0.19 },
  { pts: [5, 6, 7, 8], baseScale: 0.23, tipScale: 0.165 },
  { pts: [9, 10, 11, 12], baseScale: 0.24, tipScale: 0.17 },
  { pts: [13, 14, 15, 16], baseScale: 0.225, tipScale: 0.16 },
  { pts: [17, 18, 19, 20], baseScale: 0.2, tipScale: 0.145 },
];

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerpPt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Draw a crisp 4-point diamond starburst sparkle (✨) at (x, y).
 */
function drawStarburst(ctx, x, y, radius, rotation, alpha, tint = '#FFFFFF') {
  if (alpha <= 0.04 || radius <= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = Math.min(1, alpha);

  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.15);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  halo.addColorStop(0.35, 'rgba(180, 245, 255, 0.45)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.15, 0, Math.PI * 2);
  ctx.fill();

  const inner = radius * 0.18;
  ctx.fillStyle = tint;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a tapered rounded capsule between two 2D points (for smooth articulated glove fingers).
 */
function drawTaperedCapsule(ctx, a, b, r1, r2, strokeOnly = false) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) {
    ctx.beginPath();
    ctx.arc(a.x, a.y, Math.max(r1, r2), 0, Math.PI * 2);
    if (strokeOnly) ctx.stroke();
    else ctx.fill();
    return;
  }
  const angle = Math.atan2(dy, dx);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);

  ctx.beginPath();
  ctx.moveTo(a.x + nx * r1, a.y + ny * r1);
  ctx.lineTo(b.x + nx * r2, b.y + ny * r2);
  ctx.arc(b.x, b.y, r2, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(a.x - nx * r1, a.y - ny * r1);
  ctx.arc(a.x, a.y, r1, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
  if (strokeOnly) ctx.stroke();
  else ctx.fill();
}

/**
 * Render an 80s/90s Electric Neon Glove anchored to the 21 MediaPipe hand landmarks:
 * translucent dark synthwave glove silhouette + glowing dual-tube neon contour (cyan/magenta
 * or festive red/green in Christmas mode) + animated 80s stereo equalizer wrist cuff + tip flares.
 */
export function renderNeonGlove(ctx, pts, gesture, nowMs = performance.now(), themeEdition = 'neon') {
  const wrist = pts[0];
  const indexMcp = pts[5];
  const middleMcp = pts[9];
  const pinkyMcp = pts[17];

  const palmWidth = Math.max(dist2D(indexMcp, pinkyMcp), dist2D(wrist, middleMcp) * 0.72, 26);
  const palmCenter = {
    x: (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) / 4,
    y: (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) / 4,
  };

  const isNavidad = themeEdition === 'navidad';
  let primaryNeon = isNavidad ? '#00FF85' : '#00E5FF';
  let secondaryNeon = isNavidad ? '#FF2E54' : '#FF2A9D';
  let highlightNeon = '#FFD166';

  if (gesture === 'THUMBS_UP') {
    primaryNeon = '#00FF88';
    secondaryNeon = '#5CE1FF';
    highlightNeon = '#C8FFE5';
  } else if (gesture === 'THUMBS_DOWN') {
    primaryNeon = '#FF2A6D';
    secondaryNeon = '#FF7A00';
    highlightNeon = '#FFD6E2';
  } else if (gesture === 'OPEN_PALM') {
    primaryNeon = isNavidad ? '#FF2E54' : '#FF2A9D';
    secondaryNeon = isNavidad ? '#00FF85' : '#00E5FF';
    highlightNeon = '#FFF0A8';
  }

  const t = nowMs * 0.001;
  const pulse = 0.85 + 0.15 * Math.sin(t * 6.0);

  // Wrist cuff geometry
  const axisX = middleMcp.x - wrist.x;
  const axisY = middleMcp.y - wrist.y;
  const axisLen = Math.hypot(axisX, axisY) || 1;
  const ux = axisX / axisLen;
  const uy = axisY / axisLen;
  const px = -uy;
  const py = ux;
  const cuffDrop = palmWidth * 0.28;
  const cuffHalfW = palmWidth * 0.45;
  const cuffCenter = { x: wrist.x - ux * cuffDrop, y: wrist.y - uy * cuffDrop };
  const cuffLeft = { x: cuffCenter.x + px * cuffHalfW, y: cuffCenter.y + py * cuffHalfW };
  const cuffRight = { x: cuffCenter.x - px * cuffHalfW, y: cuffCenter.y - py * cuffHalfW };
  const dLeftThumb = dist2D(cuffLeft, pts[1]);
  const dRightThumb = dist2D(cuffRight, pts[1]);
  const wristThumb = dLeftThumb <= dRightThumb ? cuffLeft : cuffRight;
  const wristPinky = dLeftThumb <= dRightThumb ? cuffRight : cuffLeft;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Dark translucent synthwave glove body so neon pops strongly over camera or photos
  const palmGrad = ctx.createRadialGradient(
    palmCenter.x,
    palmCenter.y,
    palmWidth * 0.1,
    palmCenter.x,
    palmCenter.y,
    palmWidth * 1.35
  );
  palmGrad.addColorStop(0, isNavidad ? 'rgba(22, 10, 24, 0.56)' : 'rgba(14, 10, 42, 0.56)');
  palmGrad.addColorStop(1, 'rgba(6, 5, 18, 0.68)');

  ctx.fillStyle = palmGrad;
  ctx.shadowColor = primaryNeon;
  ctx.shadowBlur = Math.max(18, palmWidth * 0.34) * pulse;

  const palmPoly = [wristThumb, pts[1], pts[2], pts[5], pts[9], pts[13], pts[17], wristPinky];
  ctx.beginPath();
  ctx.moveTo(palmPoly[0].x, palmPoly[0].y);
  for (let i = 1; i < palmPoly.length; i++) ctx.lineTo(palmPoly[i].x, palmPoly[i].y);
  ctx.closePath();
  ctx.fill();

  for (const chain of FINGER_CHAINS) {
    const indices = chain.pts;
    for (let i = 0; i < indices.length - 1; i++) {
      const f0 = i / (indices.length - 1);
      const f1 = (i + 1) / (indices.length - 1);
      const r0 = palmWidth * (chain.baseScale + (chain.tipScale - chain.baseScale) * f0) * 0.5;
      const r1 = palmWidth * (chain.baseScale + (chain.tipScale - chain.baseScale) * f1) * 0.5;
      drawTaperedCapsule(ctx, pts[indices[i]], pts[indices[i + 1]], r0, r1, false);
    }
  }

  // 2. Outer Glowing Neon Tube Outline (Palm + 5 Articulated Fingers)
  const drawGloveContour = (color, width, blur) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;

    ctx.beginPath();
    ctx.moveTo(palmPoly[0].x, palmPoly[0].y);
    for (let i = 1; i < palmPoly.length; i++) ctx.lineTo(palmPoly[i].x, palmPoly[i].y);
    ctx.closePath();
    ctx.stroke();

    for (const chain of FINGER_CHAINS) {
      const indices = chain.pts;
      for (let i = 0; i < indices.length - 1; i++) {
        const f0 = i / (indices.length - 1);
        const f1 = (i + 1) / (indices.length - 1);
        const r0 = palmWidth * (chain.baseScale + (chain.tipScale - chain.baseScale) * f0) * 0.48;
        const r1 = palmWidth * (chain.baseScale + (chain.tipScale - chain.baseScale) * f1) * 0.48;
        drawTaperedCapsule(ctx, pts[indices[i]], pts[indices[i + 1]], r0, r1, true);
      }
    }
  };

  // Outer magenta/secondary aura -> bright primary neon tube -> white hot glass core
  drawGloveContour(secondaryNeon, Math.max(6.5, palmWidth * 0.085), Math.max(22, palmWidth * 0.36) * pulse);
  drawGloveContour(primaryNeon, Math.max(3.6, palmWidth * 0.048), Math.max(12, palmWidth * 0.2));
  drawGloveContour('rgba(255, 255, 255, 0.92)', Math.max(1.5, palmWidth * 0.018), 4);

  // 3. Inner Neon Circuit Lines & Glowing Joint Nodes
  ctx.strokeStyle = secondaryNeon;
  ctx.shadowColor = secondaryNeon;
  ctx.shadowBlur = Math.max(10, palmWidth * 0.16);
  ctx.lineWidth = Math.max(2.4, palmWidth * 0.032);
  for (const chain of FINGER_CHAINS) {
    ctx.beginPath();
    ctx.moveTo(pts[chain.pts[0]].x, pts[chain.pts[0]].y);
    for (let i = 1; i < chain.pts.length; i++) {
      ctx.lineTo(pts[chain.pts[i]].x, pts[chain.pts[i]].y);
    }
    ctx.stroke();
  }

  // Knuckle neon arc
  const knuckles = [pts[2], pts[5], pts[9], pts[13], pts[17]];
  ctx.strokeStyle = primaryNeon;
  ctx.shadowColor = primaryNeon;
  ctx.lineWidth = Math.max(2.6, palmWidth * 0.036);
  ctx.beginPath();
  ctx.moveTo(knuckles[0].x, knuckles[0].y);
  for (let i = 1; i < knuckles.length; i++) ctx.lineTo(knuckles[i].x, knuckles[i].y);
  ctx.stroke();

  // Glowing neon fingertip rings & knuckle dots
  for (let i = 0; i < pts.length; i++) {
    const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    const isKnuckle = i === 5 || i === 9 || i === 13 || i === 17;
    if (!isTip && !isKnuckle) continue;
    const r = isTip ? Math.max(6.5, palmWidth * 0.085) : Math.max(4.2, palmWidth * 0.052);
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#FFFFFF' : primaryNeon;
    ctx.shadowColor = isTip ? primaryNeon : secondaryNeon;
    ctx.shadowBlur = isTip ? 18 : 10;
    ctx.fill();
  }

  // 4. Retro 80s Audio Equalizer Bars on the Wrist Cuff (5 animated neon bars!)
  const eqColors = isNavidad
    ? ['#00FF85', '#FFD166', '#FF2E54', '#FFD166', '#00FF85']
    : ['#00E5FF', '#5CE1FF', '#FFD166', '#FF2A9D', '#B624FF'];
  const barWidth = Math.max(3.5, palmWidth * 0.068);
  const maxBarH = palmWidth * 0.32;
  for (let b = 0; b < 5; b++) {
    const u = 0.16 + (b / 4) * 0.68;
    const base = lerpPt(wristThumb, wristPinky, u);
    const level = 0.35 + 0.65 * Math.abs(Math.sin(t * (5.2 + b * 1.1) + b * 1.4));
    const h = maxBarH * level;
    const tip = { x: base.x + ux * h, y: base.y + uy * h };
    ctx.strokeStyle = eqColors[b];
    ctx.shadowColor = eqColors[b];
    ctx.shadowBlur = 12;
    ctx.lineWidth = barWidth;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
  }

  // 5. Electric Neon Starburst Flares on fingertips & palm center
  const baseStarR = Math.max(9, palmWidth * 0.19);
  const flares = [
    { pt: pts[4], phase: 0.3, color: primaryNeon },
    { pt: pts[8], phase: 1.5, color: secondaryNeon },
    { pt: pts[12], phase: 2.8, color: highlightNeon },
    { pt: pts[16], phase: 4.1, color: primaryNeon },
    { pt: pts[20], phase: 5.3, color: secondaryNeon },
    { pt: palmCenter, phase: 0.8, color: highlightNeon },
  ];
  for (const fl of flares) {
    const wave = Math.sin(t * 4.8 + fl.phase);
    if (wave > 0.25) {
      drawStarburst(ctx, fl.pt.x, fl.pt.y, baseStarR * (0.55 + 0.55 * wave), t + fl.phase, 0.4 + 0.6 * wave, fl.color);
    }
  }

  ctx.restore();
}

/**
 * Render the shimmering Michael Jackson-style sequin/rhinestone glitter glove
 * anchored directly to the 21 mapped screen-space hand points.
 */
export function renderGlitterGlove(ctx, pts, gesture, nowMs = performance.now()) {
  const wrist = pts[0];
  const indexMcp = pts[5];
  const middleMcp = pts[9];
  const pinkyMcp = pts[17];

  const palmWidth = Math.max(dist2D(indexMcp, pinkyMcp), dist2D(wrist, middleMcp) * 0.72, 24);
  const palmCenter = {
    x: (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) / 4,
    y: (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) / 4,
  };

  // Subtle gesture-aware accent sheen (silver-white default, emerald for 👍, coral for 👎, champagne-gold for 🖐️)
  const accentGlow =
    gesture === 'THUMBS_UP'
      ? 'rgba(130, 235, 175, 0.72)'
      : gesture === 'THUMBS_DOWN'
        ? 'rgba(245, 138, 120, 0.72)'
        : gesture === 'OPEN_PALM'
          ? 'rgba(242, 212, 136, 0.78)'
          : 'rgba(225, 236, 255, 0.68)';

  const starTint =
    gesture === 'THUMBS_UP'
      ? '#D7FFE7'
      : gesture === 'THUMBS_DOWN'
        ? '#FFE0DA'
        : gesture === 'OPEN_PALM'
          ? '#FFF2CC'
          : '#FFFFFF';

  const t = nowMs * 0.001;

  // Wrist cuff corners extending slightly below landmark 0 along wrist->middleMcp axis
  const axisX = middleMcp.x - wrist.x;
  const axisY = middleMcp.y - wrist.y;
  const axisLen = Math.hypot(axisX, axisY) || 1;
  const ux = axisX / axisLen;
  const uy = axisY / axisLen;
  const px = -uy;
  const py = ux;
  const cuffDrop = palmWidth * 0.26;
  const cuffHalfW = palmWidth * 0.44;
  const cuffCenter = { x: wrist.x - ux * cuffDrop, y: wrist.y - uy * cuffDrop };
  const cuffLeft = { x: cuffCenter.x + px * cuffHalfW, y: cuffCenter.y + py * cuffHalfW };
  const cuffRight = { x: cuffCenter.x - px * cuffHalfW, y: cuffCenter.y - py * cuffHalfW };

  // Ensure cuffLeft aligns with thumb side (pts[1]) and cuffRight with pinky side (pts[17])
  const dLeftThumb = dist2D(cuffLeft, pts[1]);
  const dRightThumb = dist2D(cuffRight, pts[1]);
  const wristThumb = dLeftThumb <= dRightThumb ? cuffLeft : cuffRight;
  const wristPinky = dLeftThumb <= dRightThumb ? cuffRight : cuffLeft;

  ctx.save();

  // 1. Metallic pearl-silver satin glove base (palm + cuff + 5 articulated fingers)
  const baseGrad = ctx.createRadialGradient(
    palmCenter.x - palmWidth * 0.18,
    palmCenter.y - palmWidth * 0.18,
    palmWidth * 0.08,
    palmCenter.x,
    palmCenter.y,
    palmWidth * 1.45
  );
  baseGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  baseGrad.addColorStop(0.5, 'rgba(222, 228, 238, 0.86)');
  baseGrad.addColorStop(1, 'rgba(156, 166, 182, 0.84)');

  ctx.fillStyle = baseGrad;
  ctx.shadowColor = accentGlow;
  ctx.shadowBlur = Math.max(12, palmWidth * 0.24);

  // Palm + cuff polygon with smooth rounded contour
  const palmPoly = [wristThumb, pts[1], pts[2], pts[5], pts[9], pts[13], pts[17], wristPinky];
  ctx.beginPath();
  ctx.moveTo(palmPoly[0].x, palmPoly[0].y);
  for (let i = 1; i < palmPoly.length; i++) {
    ctx.lineTo(palmPoly[i].x, palmPoly[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // Smooth stroke around palm to round corners naturally
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(235, 240, 248, 0.85)';
  ctx.lineWidth = Math.max(4, palmWidth * 0.11);
  ctx.stroke();

  // Articulated fingers
  ctx.shadowBlur = Math.max(8, palmWidth * 0.16);
  for (const chain of FINGER_CHAINS) {
    const indices = chain.pts;
    for (let i = 0; i < indices.length - 1; i++) {
      const f0 = i / (indices.length - 1);
      const f1 = (i + 1) / (indices.length - 1);
      const r0 = palmWidth * (chain.baseScale + (chain.tipScale - chain.baseScale) * f0) * 0.52;
      const r1 = palmWidth * (chain.baseScale + (chain.tipScale - chain.baseScale) * f1) * 0.52;
      drawTaperedCapsule(ctx, pts[indices[i]], pts[indices[i + 1]], r0, r1);
    }
  }

  // Subtle metallic satin outline to define finger contours cleanly
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(95, 106, 124, 0.42)';
  ctx.lineWidth = Math.max(1.2, palmWidth * 0.018);
  for (const chain of FINGER_CHAINS) {
    ctx.beginPath();
    ctx.moveTo(pts[chain.pts[0]].x, pts[chain.pts[0]].y);
    for (let i = 1; i < chain.pts.length; i++) {
      ctx.lineTo(pts[chain.pts[i]].x, pts[chain.pts[i]].y);
    }
    ctx.stroke();
  }

  // 2. Shimmering Sequin / Rhinestone Grid anchored in hand-local coordinates
  const sequinR = Math.max(1.8, palmWidth * 0.036);
  let sequinId = 1;

  const drawSequin = (sx, sy, scale = 1) => {
    const id = sequinId++;
    const shimmer = 0.5 + 0.5 * Math.sin(t * (3.6 + (id % 5) * 0.7) + id * 1.93);
    const bright = shimmer > 0.78;
    const r = sequinR * scale * (bright ? 1.24 : 0.92);

    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    if (bright) {
      ctx.fillStyle = '#FFFFFF';
    } else if (id % 4 === 0) {
      ctx.fillStyle = 'rgba(244, 224, 174, 0.88)'; // subtle warm champagne-crystal facet
    } else if (id % 3 === 0) {
      ctx.fillStyle = 'rgba(205, 222, 245, 0.85)'; // cool diamond facet
    } else {
      ctx.fillStyle = 'rgba(242, 245, 250, 0.82)';
    }
    ctx.fill();

    ctx.strokeStyle = 'rgba(110, 122, 140, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  };

  // Palm sequins (barycentric rows between wrist edge and knuckle arch)
  const knucklePts = [pts[2], pts[5], pts[9], pts[13], pts[17]];
  for (let row = 0; row <= 4; row++) {
    const v = row / 4; // 0 = wrist cuff, 1 = knuckles
    const cols = row === 0 ? 5 : 6;
    for (let col = 0; col < cols; col++) {
      const u = cols === 1 ? 0.5 : col / (cols - 1);
      // Interpolate along wrist edge
      const basePt = lerpPt(wristThumb, wristPinky, u);
      // Interpolate along knuckle arch
      const kPos = u * (knucklePts.length - 1);
      const kIdx = Math.min(knucklePts.length - 2, Math.floor(kPos));
      const topPt = lerpPt(knucklePts[kIdx], knucklePts[kIdx + 1], kPos - kIdx);
      const p = lerpPt(basePt, topPt, 0.12 + v * 0.78);
      drawSequin(p.x, p.y, row === 0 ? 1.15 : 1.0);
    }
  }

  // Finger sequins along every bone segment (2 side-by-side rows on base, center gems to tip)
  for (const chain of FINGER_CHAINS) {
    const indices = chain.pts;
    for (let i = 0; i < indices.length - 1; i++) {
      const a = pts[indices[i]];
      const b = pts[indices[i + 1]];
      const segDx = b.x - a.x;
      const segDy = b.y - a.y;
      const segLen = Math.hypot(segDx, segDy) || 1;
      const nx = -segDy / segLen;
      const ny = segDx / segLen;
      const spread = palmWidth * (i === 0 ? 0.042 : 0.028);

      const steps = i === 0 ? 3 : 2;
      for (let s = 1; s <= steps; s++) {
        const frac = s / (steps + 0.35);
        const center = lerpPt(a, b, frac);
        if (i < 2) {
          drawSequin(center.x + nx * spread, center.y + ny * spread, 0.85);
          drawSequin(center.x - nx * spread, center.y - ny * spread, 0.85);
        } else {
          drawSequin(center.x, center.y, 0.88);
        }
      }
    }
    // Bright crystal gem on each fingertip
    const tip = pts[indices[indices.length - 1]];
    drawSequin(tip.x, tip.y, 1.12);
  }

  // Double rhinestone cuff trim along the wrist
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = Math.max(2, palmWidth * 0.025);
  ctx.beginPath();
  ctx.moveTo(wristThumb.x, wristThumb.y);
  ctx.lineTo(wristPinky.x, wristPinky.y);
  ctx.stroke();

  // 3. Twinkling Michael Jackson Diamond Starburst Sparkles (✨)
  const sparkleAnchors = [
    { pt: pts[4], phase: 0.2, scale: 1.05 },
    { pt: pts[8], phase: 1.4, scale: 1.25 },
    { pt: pts[12], phase: 2.7, scale: 1.15 },
    { pt: pts[16], phase: 3.9, scale: 0.95 },
    { pt: pts[20], phase: 5.1, scale: 1.0 },
    { pt: palmCenter, phase: 0.9, scale: 1.35 },
    { pt: lerpPt(wristThumb, wristPinky, 0.25), phase: 2.1, scale: 0.95 },
    { pt: lerpPt(wristThumb, wristPinky, 0.78), phase: 4.4, scale: 0.95 },
  ];

  const baseStarR = Math.max(9, palmWidth * 0.21);
  for (const sp of sparkleAnchors) {
    const wave = Math.sin(t * 4.2 + sp.phase);
    const pulse = Math.max(0, wave);
    if (pulse > 0.15) {
      const r = baseStarR * sp.scale * (0.45 + 0.65 * pulse);
      const rot = t * 0.8 + sp.phase;
      drawStarburst(ctx, sp.pt.x, sp.pt.y, r, rot, 0.35 + 0.65 * pulse, starTint);
    }
  }

  ctx.restore();
}

export function classifyHandLandmarks(lm, stage = 'all', mirrorX = true) {
  if (!lm || lm.length < 21) return null;

  const wrist = lm[0];
  const thumbCmc = lm[1];
  const thumbMcp = lm[2];
  const thumbIp = lm[3];
  const thumbTip = lm[4];

  const indexMcp = lm[5];
  const indexTip = lm[8];
  const middleMcp = lm[9];
  const ringMcp = lm[13];
  const pinkyMcp = lm[17];

  const palmSize = dist2D(wrist, middleMcp);
  if (palmSize < 0.025) return null;

  const isFingerExtended = (mcpIdx, pipIdx, tipIdx) => {
    const mcp = lm[mcpIdx];
    const pip = lm[pipIdx];
    const tip = lm[tipIdx];
    const dTipWrist = dist2D(tip, wrist);
    const dPipWrist = dist2D(pip, wrist);
    const dTipMcp = dist2D(tip, mcp);
    return dTipWrist > dPipWrist * 1.07 && dTipMcp > palmSize * 0.48;
  };

  const indexUp = isFingerExtended(5, 6, 8);
  const middleUp = isFingerExtended(9, 10, 12);
  const ringUp = isFingerExtended(13, 14, 16);
  const pinkyUp = isFingerExtended(17, 18, 20);

  const fourFingersUp = indexUp && middleUp && ringUp && pinkyUp;
  const noMainFingersUp = !indexUp && !middleUp && !ringUp && !pinkyUp;

  const thumbOutFromIndex = dist2D(thumbTip, indexMcp) > palmSize * 0.34;
  const thumbOutFromPinky = dist2D(thumbTip, pinkyMcp) > dist2D(thumbIp, pinkyMcp) * 1.01;
  const thumbStraight = dist2D(thumbTip, thumbCmc) > dist2D(thumbMcp, thumbCmc) * 1.32;
  const thumbExtended = thumbOutFromIndex && thumbOutFromPinky && thumbStraight;

  const screenX = (pt) => (mirrorX ? 1 - pt.x : pt.x);
  const indexOnlyExtended = indexUp && !middleUp && !ringUp && !pinkyUp;
  const indexDx = screenX(indexTip) - screenX(indexMcp);
  const indexDy = indexTip.y - indexMcp.y;
  const isPointingHorizontal =
    indexOnlyExtended &&
    Math.abs(indexDx) > palmSize * 0.38 &&
    Math.abs(indexDx) > Math.abs(indexDy) * 1.1;

  const knuckleMinY = Math.min(indexMcp.y, middleMcp.y, ringMcp.y, pinkyMcp.y);
  const knuckleMaxY = Math.max(indexMcp.y, middleMcp.y, ringMcp.y, pinkyMcp.y);
  const thumbVerticalUp =
    noMainFingersUp &&
    thumbTip.y < thumbIp.y - palmSize * 0.06 &&
    thumbTip.y < thumbMcp.y - palmSize * 0.16 &&
    thumbTip.y < knuckleMinY - palmSize * 0.05 &&
    thumbOutFromIndex;

  const thumbVerticalDown =
    noMainFingersUp &&
    thumbTip.y > thumbIp.y + palmSize * 0.06 &&
    thumbTip.y > thumbMcp.y + palmSize * 0.16 &&
    thumbTip.y > knuckleMaxY + palmSize * 0.03 &&
    thumbOutFromIndex;

  if (stage === 'slideshow') {
    if (fourFingersUp) return 'OPEN_PALM';
    if (thumbVerticalUp) return 'THUMBS_UP';
    if (isPointingHorizontal) return indexDx > 0 ? 'POINT_RIGHT' : 'POINT_LEFT';
    return null;
  }

  if (stage === 'idle' || stage === 'printing') {
    return fourFingersUp ? 'OPEN_PALM' : null;
  }

  if (stage === 'preview') {
    if (thumbVerticalUp) return 'THUMBS_UP';
    if (thumbVerticalDown) return 'THUMBS_DOWN';
    return null;
  }

  if (stage === 'copies') {
    if (thumbVerticalUp) return 'THUMBS_UP';
    if (thumbVerticalDown) return 'THUMBS_DOWN';
    if (fourFingersUp) return 'COUNT_4';
    if (indexUp && middleUp && ringUp && !pinkyUp) return 'COUNT_3';
    if (thumbExtended && indexUp && middleUp && !ringUp && !pinkyUp) return 'COUNT_3';
    if (indexUp && middleUp && !ringUp && !pinkyUp) return 'COUNT_2';
    if (indexUp && !middleUp && !ringUp && !pinkyUp) return 'COUNT_1';
    return null;
  }

  return null;
}

export class GestureEngine {
  constructor(videoEl, overlayCanvasEl, { onGestureFrame, onStatus, getStage }) {
    this.videoEl = videoEl;
    this.canvasEl = overlayCanvasEl;
    this.ctx = overlayCanvasEl.getContext('2d');
    this.onGestureFrame = onGestureFrame;
    this.onStatus = onStatus;
    this.getStage = getStage || (() => 'idle');

    this.landmarker = null;
    this.running = false;
    this.showLandmarks = true;
    this.handStyle = 'neon-glove'; // 'neon-glove' | 'mj-glove' | 'thick' | 'classic' | 'none'
    this.themeEdition = 'neon'; // 'neon' | 'navidad'
    this.mirrorOverlay = true;
    this.lastVideoTime = -1;
    this.rafId = null;
    this.history = [];
  }

  resetHistory() {
    this.history = [];
  }

  async init() {
    this.onStatus?.('loading', 'Cargando detector de gestos...');
    try {
      const visionModule = await import(CDN_BUNDLE);
      const { FilesetResolver, HandLandmarker } = visionModule;
      const vision = await FilesetResolver.forVisionTasks(CDN_WASM);

      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: CDN_MODEL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.52,
      });

      this.onStatus?.('ready', 'Gestos activos');
      return true;
    } catch (err) {
      console.error('Error inicializando MediaPipe HandLandmarker:', err);
      this.onStatus?.('error', 'Gestos no disponibles (usá teclado/táctil)');
      return false;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      this._tick(now);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._clearCanvas();
  }

  _clearCanvas() {
    if (this.canvasEl.width && this.canvasEl.height) {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
  }

  _tick(now) {
    if (!this.landmarker || this.videoEl.readyState < 2 || this.videoEl.videoWidth === 0) {
      this._clearCanvas();
      return;
    }

    if (this.videoEl.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = this.videoEl.currentTime;

    const rect = this.canvasEl.getBoundingClientRect();
    if (this.canvasEl.width !== Math.round(rect.width) || this.canvasEl.height !== Math.round(rect.height)) {
      this.canvasEl.width = Math.max(1, Math.round(rect.width));
      this.canvasEl.height = Math.max(1, Math.round(rect.height));
    }

    let results;
    try {
      results = this.landmarker.detectForVideo(this.videoEl, now);
    } catch {
      return;
    }

    this._clearCanvas();

    const stage = this.getStage();
    const hand = results?.landmarks?.[0] || null;
    const rawGesture = hand ? classifyHandLandmarks(hand, stage, this.mirrorOverlay) : null;

    this.history.push(rawGesture);
    if (this.history.length > 5) this.history.shift();

    const stableGesture = this._majorityGesture();

    if (hand && this.showLandmarks && this.handStyle !== 'none') {
      this._drawHand(hand, stableGesture, now);
    }

    this.onGestureFrame?.(stableGesture, Boolean(hand), now);
  }

  _majorityGesture() {
    const counts = new Map();
    for (const g of this.history) {
      if (!g) continue;
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    let best = null;
    let bestCount = 0;
    for (const [g, count] of counts.entries()) {
      if (count > bestCount) {
        best = g;
        bestCount = count;
      }
    }
    return bestCount >= 3 ? best : null;
  }

  _mapLandmarksToCanvas(landmarks) {
    const cw = this.canvasEl.width;
    const ch = this.canvasEl.height;
    const vw = this.videoEl.videoWidth;
    const vh = this.videoEl.videoHeight;
    if (!cw || !ch || !vw || !vh) return null;

    const videoRatio = vw / vh;
    const canvasRatio = cw / ch;
    let drawW = cw;
    let drawH = ch;
    let offsetX = 0;
    let offsetY = 0;

    if (videoRatio > canvasRatio) {
      drawH = ch;
      drawW = ch * videoRatio;
      offsetX = (cw - drawW) / 2;
    } else {
      drawW = cw;
      drawH = cw / videoRatio;
      offsetY = (ch - drawH) / 2;
    }

    return landmarks.map((pt) => {
      const nx = this.mirrorOverlay ? 1 - pt.x : pt.x;
      return {
        x: offsetX + nx * drawW,
        y: offsetY + pt.y * drawH,
      };
    });
  }

  _drawHand(landmarks, gesture, now) {
    const pts = this._mapLandmarksToCanvas(landmarks);
    if (!pts) return;

    if (this.handStyle === 'neon-glove') {
      renderNeonGlove(this.ctx, pts, gesture, now, this.themeEdition);
      return;
    }

    if (this.handStyle === 'mj-glove') {
      renderGlitterGlove(this.ctx, pts, gesture, now);
      return;
    }

    const strokeColor =
      gesture === 'THUMBS_UP'
        ? '#00FF88'
        : gesture === 'THUMBS_DOWN'
          ? '#FF2A6D'
          : this.themeEdition === 'navidad'
            ? '#FF2E54'
            : '#00E5FF';

    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (this.handStyle === 'thick') {
      const palmW = Math.max(dist2D(pts[5], pts[17]), 36);
      ctx.lineWidth = Math.max(7, palmW * 0.11);
      ctx.strokeStyle = strokeColor;
      ctx.shadowColor = strokeColor;
      ctx.shadowBlur = 18;
      ctx.globalAlpha = 0.9;

      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < pts.length; i++) {
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        const r = isTip ? Math.max(7.5, palmW * 0.085) : Math.max(4.8, palmW * 0.055);
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = strokeColor;
      ctx.shadowColor = strokeColor;
      ctx.shadowBlur = 10;
      ctx.globalAlpha = 0.85;

      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < pts.length; i++) {
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, isTip ? 5.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
