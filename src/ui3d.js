import * as THREE from 'three';

export const C = {
  orange: '#E69F00', sky: '#56B4E9', green: '#009E73', yellow: '#F0E442',
  blue: '#0072B2', red: '#D55E00', pink: '#CC79A7', ink: '#1d2230', paper: '#FFF8EC', grey: '#8a93a6',
};
export const HEAD = '600 {s}px Fredoka, "Atkinson Hyperlegible", "Noto Sans", sans-serif';
export const BODY = '{w} {s}px "Atkinson Hyperlegible", Fredoka, "Noto Sans", sans-serif';
const font = (tpl, s, w = 400) => tpl.replace('{s}', s).replace('{w}', w);
export const PX_PER_M = 520;

export function fmt(n) { return '₹' + Number(n).toLocaleString('en-IN'); }

export function wrap(g, text, maxW) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export { rr as roundRect };

function texFrom(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = texFrom(c); t.userData = { canvas: c, g };
  return t;
}

function planeMesh(tex, wm, hm, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: opts.double ? THREE.DoubleSide : THREE.FrontSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), mat);
  return m;
}

// Text panel: title + paragraphs, auto height. Returns mesh with userData.h (metres)
export function makePanel({ width = 2.2, title = '', titleColor = C.ink, accent = C.orange, body = [], bodySize = 40, titleSize = 58, bg = C.paper, icon = '', align = 'left' }) {
  const W = Math.round(width * PX_PER_M); const pad = 44;
  const meas = document.createElement('canvas').getContext('2d');
  meas.font = font(BODY, bodySize);
  const paras = (Array.isArray(body) ? body : [body]).map((p) => wrap(meas, p, W - pad * 2));
  meas.font = font(HEAD, titleSize);
  const tlines = title ? wrap(meas, (icon ? icon + '  ' : '') + title, W - pad * 2) : [];
  const lh = bodySize * 1.32, th = titleSize * 1.15;
  let H = pad + 14 + tlines.length * th + (tlines.length ? 18 : 0);
  paras.forEach((p) => { H += p.length * lh + 14; });
  H = Math.round(H + pad - 6);
  const tex = canvasTexture(W, H, (g) => {
    g.fillStyle = 'rgba(0,0,0,0.0)'; g.clearRect(0, 0, W, H);
    rr(g, 0, 0, W, H, 34); g.fillStyle = bg; g.fill();
    g.fillStyle = accent; rr(g, 0, 0, W, 16, 8); g.fill();
    g.lineWidth = 6; g.strokeStyle = 'rgba(29,34,48,0.18)'; rr(g, 3, 3, W - 6, H - 6, 32); g.stroke();
    let y = pad + 14;
    g.textBaseline = 'top'; g.textAlign = align; const x = align === 'center' ? W / 2 : pad;
    g.font = font(HEAD, titleSize); g.fillStyle = titleColor;
    tlines.forEach((l) => { g.fillText(l, x, y); y += th; });
    if (tlines.length) y += 18;
    g.font = font(BODY, bodySize); g.fillStyle = C.ink;
    paras.forEach((p) => { p.forEach((l) => { g.fillText(l, x, y); y += lh; }); y += 14; });
  });
  const m = planeMesh(tex, width, H / PX_PER_M);
  m.userData.h = H / PX_PER_M; m.userData.w = width;
  return m;
}

// Gaze/tap button with hover state
export function makeButton({ w = 1.0, h = 0.26, label = '', color = C.blue, text = '#fff', size = 40, icon = '' }) {
  const W = Math.round(w * PX_PER_M), H = Math.round(h * PX_PER_M);
  const draw = (hover) => (g) => {
    g.clearRect(0, 0, W, H);
    rr(g, 4, 4, W - 8, H - 8, H * 0.28);
    g.fillStyle = hover ? '#ffffff' : color; g.fill();
    g.lineWidth = hover ? 10 : 5; g.strokeStyle = hover ? color : 'rgba(0,0,0,0.25)'; g.stroke();
    g.fillStyle = hover ? C.ink : text; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = size; g.font = font(HEAD, s);
    const full = (icon ? icon + ' ' : '') + label;
    const lines0 = wrap(g, full, W - 40);
    let lines = lines0;
    while ((lines.length > 2 || lines.some((l) => g.measureText(l).width > W - 30)) && s > 22) { s -= 2; g.font = font(HEAD, s); lines = wrap(g, full, W - 40); }
    const lh = s * 1.12; let y = H / 2 - ((lines.length - 1) * lh) / 2 + 2;
    lines.forEach((l) => { g.fillText(l, W / 2, y); y += lh; });
  };
  const t0 = canvasTexture(W, H, draw(false)); const t1 = canvasTexture(W, H, draw(true));
  const m = planeMesh(t0, w, h);
  m.userData.label = label;
  m.userData.onHover = (on) => { m.material.map = on ? t1 : t0; m.scale.setScalar(on ? 1.05 : 1); m.position.z = on ? 0.01 : 0; };
  return m;
}

// Simple sign/label (no background unless bg)
export function makeLabel(text, { size = 64, color = C.ink, bg = null, width = 2, pad = 24, headFont = true, radius = 24, border = null, double = false } = {}) {
  const meas = document.createElement('canvas').getContext('2d');
  meas.font = headFont ? font(HEAD, size) : font(BODY, size, 700);
  const W = Math.round(width * PX_PER_M);
  const lines = String(text).split('\n').flatMap((p) => wrap(meas, p, W - pad * 2));
  const lh = size * 1.18; const H = Math.round(lines.length * lh + pad * 2);
  const tex = canvasTexture(W, H, (g) => {
    if (bg) { rr(g, 0, 0, W, H, radius); g.fillStyle = bg; g.fill(); if (border) { g.lineWidth = 8; g.strokeStyle = border; rr(g, 4, 4, W - 8, H - 8, radius); g.stroke(); } }
    g.font = meas.font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, W / 2, pad + lh * (i + 0.5)));
  });
  const m = planeMesh(tex, width, H / PX_PER_M, { double });
  m.userData.h = H / PX_PER_M;
  return m;
}

export function redrawTexture(mesh, draw) {
  const t = mesh.material.map; const { canvas, g } = t.userData;
  g.clearRect(0, 0, canvas.width, canvas.height); draw(g, canvas.width, canvas.height); t.needsUpdate = true;
}
