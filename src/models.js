import * as THREE from 'three';
import { makeLabel, C, canvasTexture, roundRect } from './ui3d.js';

const matCache = new Map();
export function mat(color, { metal = 0, rough = 0.8, emissive = 0, flat = false } = {}) {
  const key = [color, metal, rough, emissive, flat].join('|');
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: emissive ? color : 0x000000, emissiveIntensity: emissive, flatShading: flat }));
  }
  return matCache.get(key);
}
export function box(w, h, d, color, o) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, o)); return m; }
export function cyl(rt, rb, h, color, o, seg = 24) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, o)); }
export function sph(r, color, o) { return new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color, o)); }
export function at(m, x, y, z, ry = 0) { m.position.set(x, y, z); m.rotation.y = ry; return m; }

let shadowTex;
export function blobShadow(r = 0.8) {
  if (!shadowTex) shadowTex = canvasTexture(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; return m;
}

// people
export function person({ shirt = '#0072B2', skin = '#c68a5c', hat = null, mask = false, clipboard = false, pose = 0 } = {}) {
  const g = new THREE.Group();
  const legs = [-0.1, 0.1].map((x) => at(cyl(0.075, 0.07, 0.8, '#2b3245'), x, 0.4, 0));
  const body = at(new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.42, 6, 16), mat(shirt)), 0, 1.12, 0);
  const head = at(sph(0.16, skin), 0, 1.62, 0);
  const armL = at(new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.48, 4, 8), mat(shirt)), -0.29, 1.12, 0.05);
  const armR = armL.clone(); armR.position.x = 0.29;
  armL.rotation.x = -0.6 - pose; armR.rotation.x = -0.6 - pose;
  g.add(...legs, body, head, armL, armR);
  if (hat) { const h = at(new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(hat, { rough: 0.4 })), 0, 1.66, 0); const brim = at(cyl(0.22, 0.22, 0.02, hat), 0, 1.67, 0.03); g.add(h, brim); }
  if (mask) { const mk = at(box(0.3, 0.3, 0.08, '#2b2f3a', { rough: 0.3, metal: 0.4 }), 0, 1.64, 0.15); const vis = at(box(0.2, 0.07, 0.02, '#56B4E9', { emissive: 0.6 }), 0, 1.66, 0.2); g.add(mk, vis); }
  else { const eyes = [-0.055, 0.055].map((x) => at(sph(0.022, '#1d2230'), x, 1.65, 0.145)); g.add(...eyes); }
  if (clipboard) { const cb = at(box(0.26, 0.34, 0.02, '#8b5a2b'), 0.05, 1.12, 0.32); cb.rotation.x = -0.5; const pp = at(box(0.22, 0.28, 0.005, '#ffffff'), 0.05, 1.125, 0.335); pp.rotation.x = -0.5; g.add(cb, pp); }
  g.add(blobShadow(0.45));
  return g;
}

export function bicycle({ frame = C.red, scale = 1 } = {}) {
  const g = new THREE.Group();
  const wheel = (x) => { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 10, 32), mat('#1d2230', { rough: 0.6 })); w.position.set(x, 0.36, 0); const hub = at(cyl(0.03, 0.03, 0.08, '#cccccc', { metal: 0.8, rough: 0.3 }), x, 0.36, 0); hub.rotation.x = Math.PI / 2; g.add(w, hub); for (let i = 0; i < 6; i++) { const sp = at(cyl(0.005, 0.005, 0.64, '#bbbbbb', { metal: 0.7 }), x, 0.36, 0); sp.rotation.z = (i * Math.PI) / 6; g.add(sp); } };
  wheel(-0.52); wheel(0.52);
  const tube = (a, b, r = 0.025) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); const len = A.distanceTo(B); const m = cyl(r, r, len, frame, { rough: 0.35, metal: 0.3 }, 12); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); };
  const BB = [0, 0.36, 0], ST = [-0.12, 0.85, 0], HT = [0.42, 0.88, 0], RW = [-0.52, 0.36, 0], FW = [0.52, 0.36, 0];
  tube(BB, ST); tube(ST, HT); tube(BB, HT); tube(BB, RW, 0.018); tube(ST, RW, 0.018); tube(HT, FW, 0.022);
  tube(HT, [0.38, 1.02, 0], 0.02); tube([0.38, 1.02, -0.22], [0.38, 1.02, 0.22], 0.018);
  const seat = at(box(0.22, 0.05, 0.12, '#1d2230'), -0.14, 0.92, 0); g.add(seat);
  g.scale.setScalar(scale);
  return g;
}

export function tree(h = 3) {
  const g = new THREE.Group();
  g.add(at(cyl(0.12, 0.16, h * 0.45, '#7a5232'), 0, h * 0.22, 0));
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.33, 0), mat('#2f8f4e', { flat: true }));
  c.position.y = h * 0.62; g.add(c);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.22, 0), mat('#3aa65d', { flat: true }));
  c2.position.set(h * 0.12, h * 0.85, 0.1); g.add(c2);
  g.add(blobShadow(h * 0.3));
  return g;
}

function signOn(g, text, { y = 2.2, w = 1.4, size = 46, bg = '#ffffff', color = C.ink, z = 0, border = null } = {}) {
  const l = makeLabel(text, { size, bg, color, width: w, border }); l.position.set(0, y, z); g.add(l); return l;
}

// ---- costed objects ----
export const MODELS = {
  coils() {
    const g = new THREE.Group();
    g.add(at(box(2.0, 0.14, 1.2, '#a0703c'), 0, 0.07, 0));
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 16, 40), mat('#9aa3ad', { metal: 0.85, rough: 0.35 }));
      t.position.set(-0.6 + i * 0.6, 0.62, 0); g.add(t);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.165, 6, 40, 0.25), mat(C.blue));
      band.position.copy(t.position); band.rotation.z = 1.2; g.add(band);
    }
    for (let i = 0; i < 6; i++) { const tb = at(cyl(0.04, 0.04, 2.2, '#b8c0c8', { metal: 0.9, rough: 0.25 }, 12), -0.6 + (i % 3) * 0.08, 0.22 + Math.floor(i / 3) * 0.08, 0.75); tb.rotation.z = Math.PI / 2; g.add(tb); }
    g.add(blobShadow(1.3));
    return g;
  },
  rentboard() {
    const g = new THREE.Group();
    g.add(at(box(0.08, 2.0, 0.08, '#555'), -0.7, 1.0, 0), at(box(0.08, 2.0, 0.08, '#555'), 0.7, 1.0, 0));
    g.add(at(box(1.9, 1.15, 0.06, '#2b3245'), 0, 1.75, 0));
    const l = makeLabel('FACTORY SHED\nRent: ₹60,000 per month', { size: 70, bg: C.paper, width: 1.8, color: C.ink, border: C.orange }); l.position.set(0, 1.75, 0.035); g.add(l);
    const house = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.22, 4), mat(C.orange)); house.position.set(0, 2.45, 0); house.rotation.y = Math.PI / 4; g.add(house);
    g.add(blobShadow(0.9));
    return g;
  },
  van() {
    const g = new THREE.Group();
    g.add(at(box(2.6, 1.3, 1.4, C.orange, { rough: 0.45 }), -0.3, 1.05, 0));
    g.add(at(box(1.0, 1.0, 1.36, '#f3f3f3', { rough: 0.4 }), 1.45, 0.9, 0));
    g.add(at(box(0.05, 0.5, 1.2, '#56B4E9', { emissive: 0.2, rough: 0.1 }), 1.96, 1.1, 0));
    [[-1.1, 0.7], [1.3, 0.7], [-1.1, -0.7], [1.3, -0.7]].forEach(([x, z]) => { const w = at(cyl(0.32, 0.32, 0.22, '#1d2230'), x, 0.32, z); w.rotation.x = Math.PI / 2; g.add(w); });
    const l = makeLabel('PEDALWALA\nTo dealers', { size: 58, color: '#ffffff', width: 2.3 }); l.position.set(-0.3, 1.1, 0.71); g.add(l);
    g.add(blobShadow(1.8));
    return g;
  },
  commission() {
    const g = new THREE.Group();
    g.add(at(box(0.06, 1.0, 0.06, '#666'), -0.75, 0.5, 0), at(box(0.06, 1.0, 0.06, '#666'), 0.75, 0.5, 0));
    const tex = canvasTexture(900, 600, (c) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, 900, 600);
      c.fillStyle = C.ink; c.font = '600 54px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('SALES TEAM · OCTOBER', 450, 80);
      const bars = [140, 220, 180, 260]; const names = ['Aman', 'Ritu', 'Javed', 'Simran'];
      bars.forEach((b, i) => { c.fillStyle = [C.sky, C.green, C.pink, C.orange][i]; c.fillRect(110 + i * 180, 470 - b, 120, b); c.fillStyle = C.ink; c.font = '36px "Atkinson Hyperlegible", sans-serif'; c.fillText(names[i], 170 + i * 180, 520); });
      c.font = '700 44px "Atkinson Hyperlegible", sans-serif'; c.fillStyle = C.red; c.fillText('Commission paid: ₹30,000', 450, 580);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.07), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    board.position.set(0, 1.55, 0.03); g.add(at(box(1.7, 1.17, 0.05, '#cfd4dc'), 0, 1.55, 0), board);
    g.add(blobShadow(0.9));
    return g;
  },
  welder() {
    const g = new THREE.Group();
    g.add(at(box(1.6, 0.08, 0.9, '#4a5160', { metal: 0.6, rough: 0.4 }), 0.2, 0.85, 0.55));
    [[-0.5, 0.2], [0.9, 0.2], [-0.5, 0.9], [0.9, 0.9]].forEach(([x, z]) => g.add(at(box(0.06, 0.85, 0.06, '#333'), x, 0.42, z)));
    const f = bicycle({ frame: C.sky, scale: 0.7 }); f.position.set(0.2, 0.9, 0.55); f.rotation.x = -Math.PI / 2; f.rotation.z = 0; f.rotation.y = 0; g.add(f);
    const p = person({ shirt: C.blue, mask: true, pose: 0.4 }); p.position.set(0.2, 0, -0.15); g.add(p);
    const sparks = new THREE.Group(); sparks.position.set(0.25, 0.95, 0.4);
    for (let i = 0; i < 10; i++) { const s = sph(0.015, C.yellow, { emissive: 2 }); sparks.add(s); }
    sparks.userData.spark = true; g.add(sparks);
    const light = new THREE.PointLight(0xffb347, 0.0, 3); light.position.copy(sparks.position); g.add(light); sparks.userData.light = light;
    g.add(blobShadow(1.0));
    return g;
  },
  royalty() {
    const g = new THREE.Group();
    const e = (x, rz) => { const l = at(box(0.05, 1.8, 0.05, '#7a5232'), x, 0.85, 0); l.rotation.z = rz; g.add(l); };
    e(-0.4, -0.15); e(0.4, 0.15);
    g.add(at(box(1.25, 0.95, 0.05, '#c9a227', { metal: 0.6, rough: 0.35 }), 0, 1.4, 0.05));
    const l = makeLabel('PATENT LICENCE\nGearwise Patents Pvt Ltd\n₹250 for every bicycle made', { size: 44, bg: '#fffdf2', width: 1.12, color: '#3b2f12', border: '#c9a227' }); l.position.set(0, 1.4, 0.085); g.add(l);
    const seal = at(cyl(0.09, 0.09, 0.02, C.red), 0.42, 1.05, 0.09); seal.rotation.x = Math.PI / 2; g.add(seal);
    g.add(blobShadow(0.6));
    return g;
  },
  meter() {
    const g = new THREE.Group();
    g.add(at(box(1.2, 2.2, 0.12, '#cfd4dc'), 0, 1.1, -0.1));
    g.add(at(box(0.7, 0.9, 0.25, '#7d8796', { metal: 0.4, rough: 0.5 }), 0, 1.6, 0.05));
    const dial = at(cyl(0.2, 0.2, 0.03, '#ffffff'), 0, 1.7, 0.19); dial.rotation.x = Math.PI / 2; g.add(dial);
    const needle = at(box(0.015, 0.17, 0.01, C.red), 0, 1.75, 0.21); needle.rotation.z = -0.6; g.add(needle); needle.userData.needle = true;
    const bolt = makeLabel('⚡ kWh', { size: 40, color: C.ink, width: 0.5 }); bolt.position.set(0, 1.38, 0.18); g.add(bolt);
    for (let i = 0; i < 3; i++) g.add(at(cyl(0.03, 0.03, 1.15, ['#1d2230', C.red, C.yellow][i]), -0.15 + i * 0.15, 0.58, 0.05));
    const l = makeLabel('MAIN METER\nall machines & lights', { size: 46, bg: C.yellow, width: 1.2 }); l.position.set(0, 2.35, 0); g.add(l);
    return g;
  },
  press() {
    const g = new THREE.Group();
    g.add(at(box(1.6, 0.6, 1.2, '#3d4a5c', { metal: 0.5, rough: 0.5 }), 0, 0.3, 0));
    g.add(at(box(0.4, 2.4, 0.5, '#4f6178', { metal: 0.5, rough: 0.45 }), -0.5, 1.5, -0.2));
    g.add(at(box(1.4, 0.5, 0.7, '#4f6178', { metal: 0.5, rough: 0.45 }), 0.0, 2.5, -0.05));
    const ram = at(cyl(0.12, 0.12, 0.9, '#c0c6cf', { metal: 0.9, rough: 0.2 }), 0.25, 1.8, 0.05); g.add(ram); ram.userData.ram = true;
    g.add(at(box(1.2, 0.08, 0.9, '#E69F00'), 0.15, 0.65, 0.05));
    for (let i = 0; i < 5; i++) g.add(at(box(0.16, 0.12, 0.02, i % 2 ? '#1d2230' : C.yellow), -0.4 + i * 0.2, 0.15, 0.61));
    const l = makeLabel('TUBE BENDING PRESS\nDepreciation for October: ₹30,000', { size: 46, bg: '#ffffff', width: 1.6, border: C.blue }); l.position.set(0.1, 3.15, 0); g.add(l);
    g.add(blobShadow(1.2));
    return g;
  },
  supervisor() {
    const g = new THREE.Group();
    const p = person({ shirt: '#f2f2f2', hat: C.yellow, clipboard: true, skin: '#a8714a', pose: 0.2 }); g.add(p);
    const badge = makeLabel('SUPERVISOR', { size: 44, bg: C.green, color: '#fff', width: 0.8 }); badge.position.set(0, 2.05, 0); g.add(badge);
    return g;
  },
  files() {
    const g = new THREE.Group();
    g.add(at(box(1.6, 0.06, 0.8, '#8b5a2b'), 0, 0.78, 0));
    [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]].forEach(([x, z]) => g.add(at(box(0.06, 0.78, 0.06, '#5c3b1c'), x, 0.39, z)));
    for (let i = 0; i < 5; i++) g.add(at(box(0.32, 0.06, 0.44, [C.sky, C.orange, C.green, C.pink, C.blue][i]), -0.4, 0.84 + i * 0.065, 0.05, i * 0.08));
    const lap = at(box(0.5, 0.025, 0.34, '#2b3245', { metal: 0.6, rough: 0.3 }), 0.35, 0.83, 0.05); g.add(lap);
    const scr = at(box(0.5, 0.32, 0.02, '#2b3245', { metal: 0.6, rough: 0.3 }), 0.35, 0.99, -0.12); scr.rotation.x = -0.25; g.add(scr);
    const glow = at(box(0.46, 0.28, 0.005, C.sky, { emissive: 0.7 }), 0.35, 0.99, -0.108); glow.rotation.x = -0.25; g.add(glow);
    g.add(at(box(0.6, 1.4, 0.55, '#9aa3ad', { metal: 0.4 }), -1.25, 0.7, -0.1));
    const l = makeLabel('HEAD OFFICE\nAudit fee invoice\nStaff salary sheet', { size: 46, bg: '#ffffff', width: 1.4, border: C.pink }); l.position.set(0, 1.85, -0.2); g.add(l);
    g.add(blobShadow(1.1));
    return g;
  },
  // ABC hall stations
  setup() {
    const g = new THREE.Group();
    g.add(at(box(1.3, 1.1, 1.0, '#4f6178', { metal: 0.5, rough: 0.45 }), 0, 0.55, 0));
    const chuck = at(cyl(0.25, 0.25, 0.3, '#c0c6cf', { metal: 0.9, rough: 0.2 }), 0, 1.25, 0); g.add(chuck); chuck.userData.spin = true;
    const wrench = at(box(0.5, 0.07, 0.03, C.orange), 0.4, 1.5, 0.3); wrench.rotation.z = 0.6; g.add(wrench);
    const p = person({ shirt: C.pink, hat: C.orange, pose: 0.5 }); p.position.set(-0.9, 0, 0.3); p.rotation.y = 0.9; g.add(p);
    const l = makeLabel('BATCH CHANGE-OVER', { size: 34, bg: C.orange, color: '#fff', width: 1.2 }); l.position.set(0, 2.0, 0); g.add(l);
    g.add(blobShadow(1.0));
    return g;
  },
  inspect() {
    const g = new THREE.Group();
    g.add(at(box(1.5, 0.06, 0.8, '#ffffff'), 0, 0.85, 0));
    [[-0.68, -0.32], [0.68, -0.32], [-0.68, 0.32], [0.68, 0.32]].forEach(([x, z]) => g.add(at(box(0.05, 0.85, 0.05, '#999'), x, 0.42, z)));
    const lens = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 10, 30), mat('#333', { metal: 0.6 })); lens.position.set(0.3, 1.25, 0); g.add(lens);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.15, 30), new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.45, roughness: 0.05 })); glass.position.copy(lens.position); g.add(glass);
    const handle = at(cyl(0.025, 0.03, 0.3, '#333'), 0.42, 1.0, 0); handle.rotation.z = 0.7; g.add(handle);
    const b = bicycle({ frame: C.green, scale: 0.55 }); b.position.set(-0.3, 0.88, 0); g.add(b);
    const p = person({ shirt: C.green, pose: 0.3 }); p.position.set(0.2, 0, -0.75); g.add(p);
    const l = makeLabel('QUALITY CHECK', { size: 34, bg: C.green, color: '#fff', width: 1.1 }); l.position.set(0, 2.1, 0); g.add(l);
    g.add(blobShadow(0.9));
    return g;
  },
  forklift() {
    const g = new THREE.Group();
    g.add(at(box(1.2, 0.7, 0.9, C.yellow, { rough: 0.5 }), 0, 0.55, 0));
    g.add(at(box(0.08, 1.4, 0.08, '#333'), 0.4, 1.2, 0.35), at(box(0.08, 1.4, 0.08, '#333'), 0.4, 1.2, -0.35), at(box(0.06, 0.06, 0.9, '#333'), -0.4, 1.9, 0));
    [[-0.4, 0.35], [-0.4, -0.35]].forEach(([x, z]) => g.add(at(box(0.06, 1.4, 0.06, '#333'), x, 1.2, z)));
    g.add(at(box(0.08, 2.0, 0.6, '#555'), 0.68, 1.0, 0));
    const forks = new THREE.Group(); forks.position.set(1.0, 0.5, 0);
    forks.add(at(box(0.7, 0.05, 0.12, '#555'), 0, 0, 0.2), at(box(0.7, 0.05, 0.12, '#555'), 0, 0, -0.2), at(box(0.7, 0.4, 0.7, '#a0703c'), 0, 0.25, 0));
    g.add(forks); forks.userData.lift = true;
    [[-0.35, 0.47], [0.35, 0.47], [-0.35, -0.47], [0.35, -0.47]].forEach(([x, z]) => { const w = at(cyl(0.2, 0.2, 0.15, '#1d2230'), x, 0.2, z); w.rotation.x = Math.PI / 2; g.add(w); });
    const l = makeLabel('PARTS MOVES', { size: 34, bg: C.blue, color: '#fff', width: 1.0 }); l.position.set(0, 2.35, 0); g.add(l);
    g.add(blobShadow(1.0));
    return g;
  },
};

export function animateModels(root, t) {
  root.traverse((o) => {
    const u = o.userData;
    if (u.spark) {
      const on = Math.sin(t * 9) > -0.2;
      o.children.forEach((s, i) => { const a = i * 2.4 + t * 6; s.visible = on; s.position.set(Math.cos(a) * 0.12 * ((i % 3) + 1) / 3, Math.abs(Math.sin(a * 1.3)) * 0.18, Math.sin(a) * 0.1); });
      if (u.light) u.light.intensity = on ? 2 + Math.random() * 2 : 0;
    }
    if (u.needle) o.rotation.z = -0.6 + Math.sin(t * 0.7) * 0.15;
    if (u.ram) o.position.y = 1.65 + Math.max(0, Math.sin(t * 1.4)) * 0.3;
    if (u.spin) o.rotation.y = t * 3;
    if (u.lift) o.position.y = 0.5 + (Math.sin(t * 0.8) * 0.5 + 0.5) * 0.6;
  });
}
