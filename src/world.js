import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { canvasTexture, makeLabel, C } from './ui3d.js';
import { box, cyl, at, mat, bicycle, tree, blobShadow } from './models.js';

export const ROOMS = {
  gate: { center: new THREE.Vector3(0, 0, 0), title: 'Factory Gate', outdoor: true },
  store: { center: new THREE.Vector3(40, 0, 0), title: 'Raw Material Store & Dispatch', accent: C.orange, w: 18, d: 16, wall: '#d9cbb6' },
  machine: { center: new THREE.Vector3(80, 0, 0), title: 'Machine Shop', accent: C.blue, w: 18, d: 16, wall: '#b9c4cf' },
  office: { center: new THREE.Vector3(120, 0, 0), title: 'Costing Office', accent: C.pink, w: 16, d: 14, wall: '#efe4d6' },
  abc: { center: new THREE.Vector3(160, 0, 0), title: 'ABC Hall', accent: C.green, w: 24, d: 22, wall: '#cfe0d2' },
  results: { center: new THREE.Vector3(210, 0, 0), title: 'Dispatch Yard', outdoor: true },
};
export const ORDER = ['gate', 'store', 'machine', 'office', 'abc', 'results'];

// position on a circle around the room centre; theta measured clockwise from straight ahead (-Z)
export function polar(room, theta, r, y = 0) {
  const c = ROOMS[room].center; const t = (theta * Math.PI) / 180;
  return new THREE.Vector3(c.x + Math.sin(t) * r, y, c.z - Math.cos(t) * r);
}
export function faceYaw(theta) { return (-theta * Math.PI) / 180; }

function noiseTex(base, speck, n, w = 512, extra) {
  const t = canvasTexture(w, w, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, w);
    for (let i = 0; i < n; i++) { g.fillStyle = speck[i % speck.length]; g.globalAlpha = 0.05 + Math.random() * 0.12; const s = 1 + Math.random() * 3; g.fillRect(Math.random() * w, Math.random() * w, s, s); }
    g.globalAlpha = 1; if (extra) extra(g, w);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

let floorTex, wallTexCache = {};
function floorMaterial(w, d) {
  if (!floorTex) floorTex = noiseTex('#9a9ea6', ['#ffffff', '#3a3f48', '#c7c2b8'], 9000, 512, (g, s) => { g.strokeStyle = 'rgba(40,40,50,0.25)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s); });
  const t = floorTex.clone(); t.needsUpdate = true; t.repeat.set(w / 4, d / 4);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
}
function wallMaterial(color, accent, w) {
  const key = color + accent;
  if (!wallTexCache[key]) {
    wallTexCache[key] = canvasTexture(512, 512, (g) => {
      g.fillStyle = color; g.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 32) { g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(x, 0, 6, 512); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 8, 0, 3, 512); }
      g.fillStyle = accent; g.fillRect(0, 380, 512, 30);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 470, 512, 42);
    });
    wallTexCache[key].wrapS = THREE.RepeatWrapping;
  }
  const t = wallTexCache[key].clone(); t.needsUpdate = true; t.repeat.set(w / 4, 1);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}

function safetyLines(g, w, d) {
  const m = mat(C.yellow, { rough: 0.6 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.25, 48), m); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.015; g.add(ring);
  const strip = (x, z, sw, sd) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), m); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.014, z); g.add(s); };
  strip(0, -d / 2 + 1, w - 2, 0.1); strip(0, d / 2 - 1, w - 2, 0.1); strip(-w / 2 + 1, 0, 0.1, d - 2); strip(w / 2 - 1, 0, 0.1, d - 2);
}

function buildRoom(key) {
  const R = ROOMS[key]; const g = new THREE.Group(); g.position.copy(R.center);
  const { w, d } = R; const H = 7;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d, w, d), floorMaterial(w, d)); floor.rotation.x = -Math.PI / 2; g.add(floor);
  safetyLines(g, w, d);
  const walls = [[0, -d / 2, 0, w], [0, d / 2, Math.PI, w], [-w / 2, 0, Math.PI / 2, d], [w / 2, 0, -Math.PI / 2, d]];
  walls.forEach(([x, z, ry, len]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H, Math.ceil(len / 2), 3), wallMaterial(R.wall, R.accent, len)); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m); });
  // ceiling + trusses + skylights
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d, w / 2, d / 2), mat('#4a5266')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
  for (let x = -w / 2 + 2; x <= w / 2 - 2; x += 4) {
    g.add(at(box(0.18, 0.3, d, '#5b6475', { metal: 0.6, rough: 0.5 }), x, H - 0.4, 0));
    const lamp = at(box(0.5, 0.08, 2.4, '#fff6dd', { emissive: 1.4 }), x, H - 0.6, -d / 4); g.add(lamp);
    const lamp2 = lamp.clone(); lamp2.position.z = d / 4; g.add(lamp2);
  }
  // high windows on side walls
  for (let z = -d / 2 + 2.5; z < d / 2 - 1; z += 3.5) {
    [-w / 2 + 0.02, w / 2 - 0.02].forEach((x) => { const win = at(box(0.02, 1.0, 2.4, '#bfe6ff', { emissive: 0.9 }), x, 5.4, z); g.add(win); });
  }
  // title sign on the front wall
  const sign = makeLabel(R.title.toUpperCase(), { size: 80, bg: R.accent, color: '#ffffff', width: Math.min(w - 2, 9), radius: 30 });
  sign.position.set(0, 4.7, -d / 2 + 0.05); g.add(sign);
  // pillars
  [[-w / 2 + 0.6, -d / 2 + 0.6], [w / 2 - 0.6, -d / 2 + 0.6], [-w / 2 + 0.6, d / 2 - 0.6], [w / 2 - 0.6, d / 2 - 0.6]].forEach(([x, z]) => g.add(at(box(0.6, H, 0.6, '#7d8796'), x, H / 2, z)));
  return g;
}

function buildOutdoor(key) {
  const R = ROOMS[key]; const g = new THREE.Group(); g.position.copy(R.center);
  const ground = new THREE.Mesh(new THREE.RingGeometry(0.01, 30, 48, 20), new THREE.MeshStandardMaterial({ map: (() => { const t = noiseTex('#7fae6a', ['#5e8f4c', '#9cc485', '#ffffff'], 7000); t.repeat.set(10, 10); return t; })(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; g.add(ground);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(4, 30, 2, 30), new THREE.MeshStandardMaterial({ map: (() => { const t = noiseTex('#c9b79a', ['#a8957a', '#e6d7bf'], 6000); t.repeat.set(1, 8); return t; })(), roughness: 1 }));
  path.rotation.x = -Math.PI / 2; path.position.set(0, 0.01, -5); g.add(path);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.3; const r = 13 + (i % 3) * 3; if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) < 0) continue; const t = tree(3 + (i % 4) * 0.7); t.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); g.add(t); }
  return g;
}

function buildGateExtras(g) {
  // factory facade
  const fac = new THREE.Group(); fac.position.set(0, 0, -15);
  fac.add(at(box(24, 7, 1, '#c8553d', { rough: 0.9 }), 0, 3.5, 0));
  for (let x = -10; x <= 10; x += 4) if (Math.abs(x) > 2) fac.add(at(box(2.2, 1.6, 0.1, '#bfe6ff', { emissive: 0.5 }), x, 4.4, 0.52));
  fac.add(at(box(4.4, 4.2, 0.1, '#3a4150'), 0, 2.1, 0.52));
  for (let i = 0; i < 3; i++) { const ch = at(cyl(0.45, 0.6, 5, '#8a6a5a'), -8 + i * 1.5, 9, -0.5); fac.add(ch); }
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1), mat('#000')); roof.visible = false; fac.add(roof);
  const sign = makeLabel('PEDALWALA CYCLES LTD', { size: 96, bg: C.paper, color: C.ink, width: 11, border: C.orange, radius: 40 }); sign.position.set(0, 6.0, 0.6); fac.add(sign);
  const sub = makeLabel('Ludhiana · since 1987', { size: 56, color: '#ffffff', width: 6 }); sub.position.set(0, 4.95, 0.56); fac.add(sub);
  g.add(fac);
  // gate posts + arch
  [-2.6, 2.6].forEach((x) => g.add(at(box(0.6, 3.6, 0.6, '#e8dcc6'), x, 1.8, -7.5)));
  g.add(at(box(6, 0.5, 0.5, C.blue), 0, 3.8, -7.5));
  // giant bicycle sculpture
  const b = bicycle({ frame: C.orange, scale: 2.2 }); b.position.set(-6, 0.3, -6); b.rotation.y = 0.5; g.add(b);
  g.add(at(box(3, 0.3, 1.2, '#e8dcc6'), -6, 0.15, -6, 0.5));
  const b2 = bicycle({ frame: C.sky, scale: 1 }); b2.position.set(5, 0, -4); b2.rotation.y = -0.8; g.add(b2);
}

function buildYardExtras(g) {
  const flags = [C.orange, C.sky, C.green, C.yellow, C.blue, C.red, C.pink];
  for (let i = 0; i < 18; i++) { const x = -8 + i * 0.95; const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 3), mat(flags[i % flags.length])); f.position.set(x, 4.4 - Math.sin((i / 17) * Math.PI) * 0.7, -6); f.rotation.x = Math.PI; g.add(f); }
  [-8.5, 8.5].forEach((x) => g.add(at(cyl(0.08, 0.08, 4.8, '#555'), x, 2.4, -6)));
  for (let i = 0; i < 5; i++) { const b = bicycle({ frame: flags[i], scale: 1 }); b.position.set(-5 + i * 2.5, 0, -8); b.rotation.y = 0.2; g.add(b); }
  const truck = new THREE.Group(); truck.add(at(box(5, 2.4, 2.2, C.blue), 0, 1.6, 0), at(box(1.6, 1.8, 2.1, '#f3f3f3'), 3.3, 1.3, 0)); [-1.6, 1.6, 3.3].forEach((x) => [1.1, -1.1].forEach((z) => { const w = at(cyl(0.45, 0.45, 0.3, '#1d2230'), x, 0.45, z); w.rotation.x = Math.PI / 2; truck.add(w); }));
  truck.position.set(9, 0, -2); truck.rotation.y = -1.2; g.add(truck);
}

function buildABCExtras(g) {
  // Roadster line: long conveyor on the left with identical bicycles
  const conv = new THREE.Group(); conv.position.set(-8.5, 0, 0);
  conv.add(at(box(1.4, 0.9, 16, '#3d4a5c', { metal: 0.4, rough: 0.6 }), 0, 0.45, 0));
  conv.add(at(box(1.2, 0.05, 16, '#1d2230'), 0, 0.92, 0));
  for (let z = -7; z <= 7; z += 1.4) { const b = bicycle({ frame: C.red, scale: 0.8 }); b.position.set(0, 0.92, z); b.rotation.y = Math.PI / 2; conv.add(b); }
  const l1 = makeLabel('ROADSTER LINE · 2,000 units', { size: 54, bg: C.red, color: '#fff', width: 4.2 }); l1.position.set(0, 2.6, 0); l1.rotation.y = Math.PI / 2; conv.add(l1);
  g.add(conv); conv.userData.conveyor = true;
  // Custom Racer bay on the right: a few unique bikes on stands
  const bay = new THREE.Group(); bay.position.set(8.5, 0, 0);
  const cols = [C.sky, C.pink, C.yellow];
  cols.forEach((c, i) => { bay.add(at(box(1.0, 0.5, 1.0, '#e8dcc6'), 0, 0.25, -3 + i * 3)); const b = bicycle({ frame: c, scale: 0.9 }); b.position.set(0, 0.5, -3 + i * 3); b.rotation.y = -Math.PI / 2 + 0.4; bay.add(b); bay.add(at(blobShadow(0.7), 0, 0.51, -3 + i * 3)); });
  const l2 = makeLabel('CUSTOM RACER BAY · 200 units', { size: 54, bg: C.sky, color: C.ink, width: 4.2 }); l2.position.set(0, 2.6, 0); l2.rotation.y = -Math.PI / 2; bay.add(l2);
  g.add(bay);
}

function buildOfficeExtras(g) {
  // desks and chairs for atmosphere
  for (let i = 0; i < 3; i++) {
    const x = -4 + i * 4, z = 4.5;
    g.add(at(box(1.6, 0.06, 0.8, '#8b5a2b'), x, 0.78, z));
    g.add(at(box(0.06, 0.78, 0.7, '#5c3b1c'), x - 0.75, 0.39, z), at(box(0.06, 0.78, 0.7, '#5c3b1c'), x + 0.75, 0.39, z));
    g.add(at(box(0.5, 0.06, 0.5, C.blue), x, 0.5, z + 0.7), at(box(0.5, 0.6, 0.06, C.blue), x, 0.8, z + 0.95));
  }
  // plant
  const pot = at(cyl(0.3, 0.22, 0.5, C.orange), 6, 0.25, -5); g.add(pot);
  const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), mat('#2f8f4e', { flat: true })); leaf.position.set(6, 1.0, -5); g.add(leaf);
}

export function buildWorld(scene, renderer) {
  if (renderer) { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose(); }
  scene.background = new THREE.Color('#9fd3f5');
  scene.fog = new THREE.Fog('#bfe3f7', 40, 140);
  // sky dome with gradient
  const skyTex = canvasTexture(16, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#2f7fc1'); gr.addColorStop(0.45, '#8fcaf0'); gr.addColorStop(0.55, '#fbe3c4'); gr.addColorStop(1, '#fbe3c4'); g.fillStyle = gr; g.fillRect(0, 0, 16, 256); });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false }));
  sky.position.set(100, 0, 0); scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6b7a8f, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(30, 60, 40); scene.add(sun);
  const groups = {};
  for (const key of ORDER) {
    const g = ROOMS[key].outdoor ? buildOutdoor(key) : buildRoom(key);
    if (key === 'gate') buildGateExtras(g);
    if (key === 'results') buildYardExtras(g);
    if (key === 'abc') buildABCExtras(g);
    if (key === 'office') buildOfficeExtras(g);
    scene.add(g); groups[key] = g;
  }
  return groups;
}
