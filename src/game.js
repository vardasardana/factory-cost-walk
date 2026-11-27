import * as THREE from 'three';
import { makePanel, makeButton, makeLabel, canvasTexture, redrawTexture, roundRect, fmt, C, HEAD, BODY } from './ui3d.js';
import { MODELS, animateModels, box, at, blobShadow } from './models.js';
import { ROOMS, ORDER, polar, faceYaw } from './world.js';
import { sfx } from './audio.js';

const F = (tpl, s, w = 400) => tpl.replace('{s}', s).replace('{w}', w);
const NEXT_NAME = { gate: 'Store', store: 'Machine Shop', machine: 'Costing Office', office: 'ABC Hall', abc: 'Results' };
const PREV_NAME = { store: 'Factory Gate', machine: 'Store', office: 'Machine Shop', abc: 'Costing Office' };

export class Game {
  constructor(engine, data, groups, hud) {
    this.E = engine; this.q = data.q; this.cfg = data.cfg; this.report = data.report; this.groups = groups; this.hud = hud;
    this.room = 'gate'; this.score = 0; this.answers = []; this.tags = {}; this.sheetDone = 0; this.actDone = {}; this.abcQDone = 0;
    this.dialogOpen = null; this.started = false; this.t0 = 0; this.t1 = 0; this.markers = []; this.arrows = {}; this.seenABCIntro = false;
    this.maxScore = (this.q.items.length + this.q.costsheet.steps.length + this.q.abc.activities.length + this.q.abc.questions.length) * this.cfg.points_correct;
    this._build();
    engine.onFrame.push((dt, t) => this._frame(dt, t));
  }

  // ---------- building ----------
  _proxyFor(obj, pad = 0.15) {
    obj.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(obj); const size = new THREE.Vector3(); const c = new THREE.Vector3();
    bb.getSize(size); bb.getCenter(c);
    const m = new THREE.Mesh(new THREE.BoxGeometry(size.x + pad, size.y + pad, size.z + pad), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    m.position.copy(c); return { proxy: m, top: bb.max.y, center: c };
  }

  _marker(pos) {
    const tex = canvasTexture(256, 256, (g) => {
      g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.fillStyle = C.orange; g.fill();
      g.lineWidth = 14; g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = '#fff'; g.font = F(HEAD, 170); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 128, 140);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    m.position.copy(pos); m.userData.baseY = pos.y; this.E.scene.add(m); this.markers.push(m); return m;
  }

  _place(roomKey, model, theta, r) {
    const g = MODELS[model](); const p = polar(roomKey, theta, r); g.position.copy(p); g.rotation.y = faceYaw(theta);
    this.E.scene.add(g); return g;
  }

  _build() {
    const E = this.E, q = this.q;
    // classification items
    const byRoom = { store: [], machine: [], office: [] };
    q.items.forEach((it) => byRoom[it.room].push(it));
    const spread = (n) => (n === 1 ? [-70] : Array.from({ length: n }, (_, i) => -66 + (132 * i) / (n - 1)));
    for (const room of ['store', 'machine']) {
      const angs = spread(byRoom[room].length);
      byRoom[room].forEach((it, i) => this._makeItem(it, angs[i], it.model === 'van' ? 5.2 : 4.3));
    }
    byRoom.office.forEach((it, i) => this._makeItem(it, -72 + i * 20, 3.6));
    // cost sheet board
    this._buildSheetBoard();
    // ABC stations + board
    const actAngles = [-70, -35, 0];
    q.abc.activities.forEach((a, i) => this._makeStation(a, actAngles[i] ?? -70 + i * 30, i === 2 ? 5 : 4.4));
    this._buildABCBoard();
    // gate briefing board
    const brief = makePanel({ width: 2.9, title: `${q.company.name}`, icon: '🚲', body: q.briefing, bodySize: 50, titleSize: 72, accent: C.orange });
    brief.position.copy(polar('gate', 0, 3.2, 1.8)); brief.rotation.y = 0; E.scene.add(brief);
    [-1, 1].forEach((sx) => { const st = box(0.08, 1.75, 0.08, '#555'); st.position.copy(polar('gate', 0, 3.3, 0.6)); st.position.x += sx * 1.2; E.scene.add(st); });
    // arrows
    ORDER.forEach((room, i) => {
      if (room === 'results') return;
      this.arrows[room] = this._makeArrow(room, 'next', `To ${NEXT_NAME[room]}`, () => this.go(ORDER[i + 1]));
      if (i > 0) this._makeArrow(room, 'back', `Back to ${PREV_NAME[room]}`, () => this.go(ORDER[i - 1]));
    });
    this._refreshArrows();
  }

  _makeItem(it, theta, r) {
    const g = this._place(it.room, it.model, theta, r);
    const { proxy, top, center } = this._proxyFor(g);
    this.E.scene.add(proxy);
    proxy.userData = { kind: 'item', id: it.id, onSelect: () => this.openItem(it) };
    this.E.register(proxy);
    it._marker = this._marker(new THREE.Vector3(center.x, top + 0.35, center.z));
    it._group = g;
  }

  _makeStation(a, theta, r) {
    const g = this._place('abc', a.model, theta, r);
    const { proxy, top, center } = this._proxyFor(g);
    this.E.scene.add(proxy); this.stationGroups = this.stationGroups || []; this.stationGroups.push(g);
    proxy.userData = { kind: 'station', id: a.id, onSelect: () => this.openStation(a) };
    this.E.register(proxy);
    a._marker = this._marker(new THREE.Vector3(center.x, top + 0.35, center.z));
  }

  _makeArrow(room, dir, text, onGo) {
    const theta = dir === 'next' ? 0 : 180; const r = 2.1;
    const g = new THREE.Group(); g.position.copy(polar(room, theta, r)); g.rotation.y = faceYaw(theta);
    const shape = new THREE.Shape(); shape.moveTo(0, 0.55); shape.lineTo(0.5, 0.0); shape.lineTo(0.22, 0.0); shape.lineTo(0.22, -0.5); shape.lineTo(-0.22, -0.5); shape.lineTo(-0.22, 0.0); shape.lineTo(-0.5, 0.0); shape.closePath();
    const color = dir === 'next' ? C.green : C.sky;
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.03; // tip points away from player (-Z local)
    g.add(mesh);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
    const label = makeLabel(text, { size: 46, bg: color === C.green ? C.green : C.blue, color: '#fff', width: 1.5 }); label.position.set(0, 0.62, -0.25); label.rotation.x = -0.35; g.add(label);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    proxy.position.set(0, 0.4, -0.1); g.add(proxy);
    this.E.scene.add(g);
    const A = { g, mesh, ring, label, proxy, dir, room, text, locked: false, color };
    proxy.userData = { kind: 'arrow', dir, room, onSelect: () => { if (A.locked) { sfx.locked(); return; } sfx.whoosh(); onGo(); }, onHover: (on) => { g.scale.setScalar(on ? 1.08 : 1); } };
    this.E.register(proxy);
    g.userData.arrow = A; return A;
  }

  _setArrowLock(A, locked) {
    if (A.locked === locked) return; A.locked = locked;
    const col = locked ? '#8a93a6' : A.color;
    A.mesh.material.color.set(col); A.mesh.material.emissive.set(col); A.ring.material.color.set(col);
    const txt = locked ? 'Finish this room to go on' : A.text;
    redrawTexture(A.label, (g, W, H) => { roundRect(g, 0, 0, W, H, 24); g.fillStyle = locked ? '#5d6475' : C.green; g.fill(); g.font = F(HEAD, 46); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2); });
  }

  _officeTagged() { return this.q.items.filter((i) => i.room === 'office').every((i) => this.tags[i.id]); }

  roomDone(room) {
    const q = this.q;
    if (room === 'gate') return true;
    if (room === 'store' || room === 'machine') return q.items.filter((i) => i.room === room).every((i) => this.tags[i.id]);
    if (room === 'office') return q.items.filter((i) => i.room === 'office').every((i) => this.tags[i.id]) && this.sheetDone >= q.costsheet.steps.length;
    if (room === 'abc') return q.abc.activities.every((a) => this.actDone[a.id]) && this.abcQDone >= q.abc.questions.length;
    return true;
  }

  _refreshArrows() { for (const [room, A] of Object.entries(this.arrows)) this._setArrowLock(A, !this.roomDone(room)); }

  // ---------- dialogs ----------
  dialog({ title, body = [], options = ['Continue'], cols = 1, accent = C.orange, titleColor = C.ink, icon = '', kind = 'info', answer = null, at: fixed = null, bodySize = 40 }) {
    return new Promise((resolve) => {
      const E = this.E; const grp = new THREE.Group();
      const width = cols === 2 ? 2.25 : 2.1;
      const panel = makePanel({ width, title, body, accent, titleColor, icon, bodySize, titleSize: 54 });
      const bh = 0.25, gap = 0.07; const rows = Math.ceil(options.length / cols);
      const bw = cols === 2 ? (width - gap) / 2 : width;
      const total = panel.userData.h + 0.1 + rows * bh + (rows - 1) * gap;
      let y = total / 2 - panel.userData.h / 2; panel.position.y = y; grp.add(panel);
      y = total / 2 - panel.userData.h - 0.1 - bh / 2;
      const btns = [];
      options.forEach((opt, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const b = makeButton({ w: bw, h: bh, label: opt, color: kind === 'question' ? C.blue : C.green, size: cols === 2 ? 36 : 40 });
        b.position.set(cols === 2 ? (col === 0 ? -(bw + gap) / 2 : (bw + gap) / 2) : 0, y - row * (bh + gap), 0.005);
        b.userData.dialog = grp; b.userData.kind = 'button'; b.userData.armAt = performance.now() + 700; b.userData.correct = opt === answer;
        b.userData.onSelect = () => { sfx.select(); close(opt); };
        grp.add(b); E.register(b); btns.push(b);
      });
      const cam = new THREE.Vector3(); E.camera.getWorldPosition(cam);
      if (fixed) { grp.position.copy(fixed.pos); grp.rotation.y = fixed.yaw; }
      else {
        const yaw = E.currentYaw();
        const dist = E.camera.aspect < 1 ? 2.7 : 2.3;
        grp.position.set(cam.x - Math.sin(yaw) * dist, 1.5, cam.z - Math.cos(yaw) * dist); grp.rotation.y = yaw;
      }
      if (grp.position.y - total / 2 < 0.15) grp.position.y = 0.15 + total / 2;
      E.scene.add(grp);
      E.filter = (m) => m.userData.dialog === grp;
      grp.updateMatrixWorld(true);
      const under = E._pick(new THREE.Vector2(0, 0)); if (under) E.fuseLock = under; // never auto-fire a button that appears under the gaze
      this.dialogOpen = { grp, btns, kind, answer };
      this.hud.dialog(true);
      const close = (opt) => {
        btns.forEach((b) => E.unregister(b)); E.scene.remove(grp); E.filter = null; this.dialogOpen = null; this.hud.dialog(false);
        grp.traverse((o) => { if (o.material) { o.material.map?.dispose(); o.material.dispose(); } o.geometry?.dispose(); });
        setTimeout(() => resolve(opt), 60);
      };
    });
  }

  async ask({ title, body, options, answer, explain, cols = 1, section, id, at, accent }) {
    this._askId = id;
    const pick = await this.dialog({ title, body, options, cols, kind: 'question', answer, at, accent });
    const ok = pick === answer;
    if (ok) { this.score += this.cfg.points_correct; sfx.good(); } else sfx.bad();
    this.answers.push({ section, id, picked: pick, correct: answer, ok });
    this.hud.update(this);
    const fb = [explain];
    if (!ok) fb.unshift(`Correct answer: ${answer}.`);
    await this.dialog({ title: ok ? 'Correct' : 'Not quite', icon: ok ? '✓' : '✗', titleColor: ok ? C.green : C.red, accent: ok ? C.green : C.red, body: fb, options: ['Continue'], at });
    return ok;
  }

  // ---------- interactions ----------
  async openItem(it) {
    if (this.busy) return; this.busy = true;
    try {
      if (this.tags[it.id]) {
        const t = this.tags[it.id];
        await this.dialog({ title: it.title, body: [`${fmt(it.amount)} · ${it.answer}`, `Your tag: ${t.picked} ${t.ok ? '✓' : '✗'}`] });
        return;
      }
      const ok = await this.ask({ title: it.title, body: [it.text, `Amount: ${fmt(it.amount)}`, 'What type of cost is this?'], options: this.q.categories, answer: it.answer, explain: it.explain, cols: 2, section: 'tag', id: it.id });
      this.tags[it.id] = { picked: this.answers[this.answers.length - 1].picked, ok };
      this._tagMarker(it, ok);
      if (it.room === 'office') { this._drawSheet(); this.sheetMarker.visible = this._officeTagged(); }
      this._refreshArrows(); this.hud.update(this);
    } finally { this.busy = false; }
  }

  _tagMarker(it, ok) {
    const m = it._marker; const lines = [it.answer, fmt(it.amount)];
    const W = 640, H = 220;
    const tex = canvasTexture(W, H, (g) => {
      roundRect(g, 6, 6, W - 12, H - 12, 40); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 12; g.strokeStyle = ok ? C.green : C.red; g.stroke();
      g.fillStyle = ok ? C.green : C.red; g.font = F(HEAD, 64); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(ok ? '✓' : '✗', 30, H / 2);
      g.fillStyle = C.ink; g.textAlign = 'center'; let s = 46; g.font = F(HEAD, s); while (g.measureText(lines[0]).width > W - 150 && s > 26) { s -= 2; g.font = F(HEAD, s); }
      g.fillText(lines[0], W / 2 + 40, 78); g.font = F(BODY, 50, 700); g.fillText(lines[1], W / 2 + 40, 150);
    });
    m.material.map.dispose(); m.material.map = tex; m.geometry.dispose(); m.geometry = new THREE.PlaneGeometry(1.3, 1.3 * H / W);
  }

  _buildSheetBoard() {
    const W = 1400, H = 1180;
    const tex = canvasTexture(W, H, () => {});
    const wm = 3.2, hm = wm * H / W;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    const theta = -14, r = 3.7;
    const p = polar('office', theta, r, 0.45 + hm / 2); board.position.copy(p); board.rotation.y = faceYaw(theta);
    const frame = box(wm + 0.14, hm + 0.14, 0.06, '#5b6475', { metal: 0.5, rough: 0.4 }); frame.position.copy(p); frame.rotation.y = board.rotation.y;
    frame.translateZ(-0.04);
    const legs = [-1, 1].map((s) => { const l = box(0.08, 0.5 + hm, 0.08, '#5b6475'); l.position.copy(polar('office', theta, r + 0.05, (0.5 + hm) / 2)); l.rotation.y = board.rotation.y; l.translateX(s * (wm / 2 + 0.03)); return l; });
    this.E.scene.add(frame, board, ...legs);
    board.userData = { kind: 'sheet', onSelect: () => this.openSheet() };
    this.E.register(board);
    this.sheetBoard = board;
    this.sheetMarker = this._marker(new THREE.Vector3(p.x, p.y + hm / 2 + 0.35, p.z)); this.sheetMarker.visible = false;
    this.sheetDialogAt = { pos: polar('office', 36, 2.5, 1.5), yaw: faceYaw(36) };
    this._drawSheet();
  }

  _drawSheet() {
    const q = this.q, T = q.totals, cats = q.categories, steps = q.costsheet.steps;
    const solved = (line) => steps.slice(0, this.sheetDone).some((s) => s.line === line);
    const officeTagged = q.items.filter((i) => i.room === 'office').every((i) => this.tags[i.id]);
    const next = steps[this.sheetDone]?.line;
    const rows = [
      ['Direct material', T.tot[cats[0]]], ['Direct labour', T.tot[cats[1]]], ['Direct expenses', T.tot[cats[2]]],
      ['PRIME COST', T.prime, 'Prime cost'], ['Add: Factory overhead', T.tot[cats[3]]], ['WORKS COST', T.works, 'Works cost'],
      ['Add: Office & admin overhead', T.tot[cats[4]]], ['COST OF PRODUCTION', T.cop, 'Cost of production'],
      ['Add: Selling & distribution overhead', T.tot[cats[5]]], ['COST OF SALES', T.cos, 'Cost of sales'],
      [`Cost per bicycle (÷ ${q.company.units})`, T.perUnit, 'Cost per bicycle'], [`Sales (${q.company.units} × ${fmt(q.company.selling_price)})`, T.sales], ['PROFIT', T.profit, 'Profit'],
    ];
    redrawTexture(this.sheetBoard, (g, W, H) => {
      g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, W, H);
      g.fillStyle = C.pink; g.fillRect(0, 0, W, 18);
      g.fillStyle = C.ink; g.font = F(HEAD, 66); g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(`Cost Sheet · ${q.company.period}`, 50, 85);
      g.font = F(BODY, 38); g.fillStyle = '#4a5160'; g.fillText(`${q.company.name} · ${q.company.units} ${q.company.product}s`, 50, 145);
      let y = 215; const rh = 70;
      rows.forEach(([label, val, key]) => {
        const isTotal = !!key; const known = !isTotal ? (officeTagged || label.startsWith('Sales')) : solved(key);
        if (key && key === next && officeTagged) { g.fillStyle = 'rgba(230,159,0,0.22)'; g.fillRect(30, y - rh / 2 + 4, W - 60, rh - 8); }
        if (isTotal) { g.fillStyle = 'rgba(29,34,48,0.06)'; g.fillRect(30, y - rh / 2 + 4, W - 60, rh - 8); }
        g.font = isTotal ? F(HEAD, 46) : F(BODY, 44); g.fillStyle = C.ink; g.textAlign = 'left'; g.fillText(label, 50, y);
        g.textAlign = 'right'; g.font = isTotal ? F(HEAD, 50) : F(BODY, 46, 700);
        g.fillStyle = known ? (isTotal ? C.blue : C.ink) : '#9aa0ad';
        g.fillText(known ? fmt(val).replace('₹', '₹ ') : '?', W - 50, y);
        y += rh;
      });
    });
  }

  async openSheet() {
    if (this.busy) return;
    const q = this.q;
    if (!q.items.filter((i) => i.room === 'office').every((i) => this.tags[i.id])) { sfx.locked(); return; }
    if (this.sheetDone >= q.costsheet.steps.length) return;
    this.busy = true;
    try {
      if (this.sheetDone === 0) await this.dialog({ title: 'Costing board', body: [q.costsheet.intro], at: this.sheetDialogAt });
      while (this.sheetDone < q.costsheet.steps.length) {
        const s = q.costsheet.steps[this.sheetDone];
        await this.ask({ title: 'Cost sheet', body: [s.q], options: s.options, answer: s.answer, explain: s.explain, section: 'sheet', id: s.line, at: this.sheetDialogAt, accent: C.pink });
        this.sheetDone++; this._drawSheet();
      }
      this.sheetMarker.visible = false;
      this._refreshArrows(); this.hud.update(this);
    } finally { this.busy = false; }
  }

  _buildABCBoard() {
    const W = 1400, H = 1000; const tex = canvasTexture(W, H, () => {});
    const wm = 3.2, hm = wm * H / W; const theta = 48, r = 3.9;
    const p = polar('abc', theta, r, 0.45 + hm / 2);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    board.position.copy(p); board.rotation.y = faceYaw(theta);
    const frame = box(wm + 0.14, hm + 0.14, 0.06, '#2f6b4f'); frame.position.copy(p); frame.rotation.y = board.rotation.y; frame.translateZ(-0.04);
    const legs = [-1, 1].map((s) => { const l = box(0.08, 0.5 + hm, 0.08, '#2f6b4f'); l.position.copy(polar('abc', theta, r + 0.05, (0.5 + hm) / 2)); l.rotation.y = board.rotation.y; l.translateX(s * (wm / 2 + 0.03)); return l; });
    this.E.scene.add(frame, board, ...legs);
    board.userData = { kind: 'abcboard', onSelect: () => this.openABCBoard() };
    this.E.register(board); this.abcBoard = board;
    this.abcMarker = this._marker(new THREE.Vector3(p.x, p.y + hm / 2 + 0.35, p.z)); this.abcMarker.visible = false;
    this.abcDialogAt = { pos: polar('abc', 8, 2.5, 1.5), yaw: faceYaw(8) };
    this._drawABC();
  }

  _drawABC() {
    const A = this.q.abc; const [R, X] = A.calc; const allQ = this.abcQDone >= A.questions.length;
    redrawTexture(this.abcBoard, (g, W, H) => {
      g.fillStyle = '#f4fbf6'; g.fillRect(0, 0, W, H); g.fillStyle = C.green; g.fillRect(0, 0, W, 18);
      g.fillStyle = C.ink; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(HEAD, 62); g.fillText('Overhead per unit', 50, 85);
      const cx = [50, 560, 990]; let y = 190;
      g.font = F(HEAD, 42); g.fillStyle = '#4a5160'; ['Product', 'Labour-hour method', 'ABC'].forEach((h, i) => g.fillText(h, cx[i], y));
      y += 80;
      [[R, 0], [X, 1]].forEach(([p, i]) => {
        g.fillStyle = i ? 'rgba(86,180,233,0.18)' : 'rgba(213,94,0,0.12)'; g.fillRect(30, y - 34, W - 60, 68);
        g.fillStyle = C.ink; g.font = F(HEAD, 46); g.fillText(p.name, cx[0], y);
        g.font = F(BODY, 46, 700); g.fillText(fmt(p.trad), cx[1], y);
        g.fillStyle = allQ ? C.blue : '#9aa0ad'; g.fillText(allQ ? fmt(p.abc) : '?', cx[2], y);
        y += 80;
      });
      y += 20; g.font = F(HEAD, 42); g.fillStyle = '#4a5160'; g.fillText('Activity rates', 50, y); y += 62;
      g.font = F(BODY, 40);
      A.activities.forEach((a) => {
        const d = this.actDone[a.id]; const n = a.counts[0] + a.counts[1];
        g.fillStyle = d ? C.ink : '#9aa0ad';
        g.fillText(d ? `${a.title}: ${fmt(a.cost)} ÷ ${n} = ${fmt(a.cost / n)} per ${a.driver.replace('Number of ', '').replace(/s$/, '')}` : `${a.title}: ?`, 50, y); y += 58;
      });
      if (allQ) {
        y += 20; g.font = F(HEAD, 42); g.fillStyle = '#4a5160'; g.fillText('Full cost per unit (labour-hour → ABC)', 50, y); y += 62; g.font = F(BODY, 40, 700);
        [R, X].forEach((p) => { const pr = p.price - p.fullABC; g.fillStyle = C.ink; g.fillText(`${p.name}: ${fmt(p.fullTrad)} → ${fmt(p.fullABC)}   price ${fmt(p.price)}   ${pr >= 0 ? 'profit' : 'loss'} ${fmt(Math.abs(pr))}`, 50, y); y += 58; });
      }
    });
  }

  async openStation(a) {
    if (this.busy) return;
    if (this.actDone[a.id]) { this.busy = true; try { await this.dialog({ title: a.title, body: [a.text, `Driver: ${a.driver}`] }); } finally { this.busy = false; } return; }
    this.busy = true;
    try {
      await this.ask({ title: a.title, body: [a.text, 'Which cost driver should charge this activity to products?'], options: a.options, answer: a.driver, explain: a.explain, section: 'abc', id: a.id, accent: C.green });
      this.actDone[a.id] = true; a._marker.visible = false; this._drawABC();
      if (this.q.abc.activities.every((x) => this.actDone[x.id])) this.abcMarker.visible = true;
      this._refreshArrows(); this.hud.update(this);
    } finally { this.busy = false; }
  }

  async openABCBoard() {
    if (this.busy) return; const A = this.q.abc;
    if (!A.activities.every((x) => this.actDone[x.id])) { sfx.locked(); return; }
    if (this.abcQDone >= A.questions.length) return;
    this.busy = true;
    try {
      while (this.abcQDone < A.questions.length) {
        const s = A.questions[this.abcQDone];
        await this.ask({ title: 'ABC board', body: [s.q], options: s.options, answer: s.answer, explain: s.explain, section: 'abc', id: 'abcq' + this.abcQDone, at: this.abcDialogAt, accent: C.green });
        this.abcQDone++; this._drawABC();
      }
      this.abcMarker.visible = false; this._refreshArrows(); this.hud.update(this);
    } finally { this.busy = false; }
  }

  // ---------- movement ----------
  async go(room) {
    if (this.busy) return; this.busy = true;
    try {
      const R = ROOMS[room];
      await this.E.teleport(new THREE.Vector3(R.center.x, 0, R.center.z), 0);
      this.room = room; this.hud.update(this);
      if (room === 'office') this.sheetMarker.visible = this._officeTagged() && this.sheetDone < this.q.costsheet.steps.length;
      if (room === 'abc' && !this.seenABCIntro) { this.seenABCIntro = true; this.busy = false; await this.dialog({ title: 'ABC Hall', body: this.q.abc.intro, accent: C.green, bodySize: 38 }); }
      if (room === 'results') { this.busy = false; this.finish(); }
    } finally { this.busy = false; }
  }

  start() {
    this.started = true; this.t0 = performance.now(); this.hud.update(this);
  }

  summary() {
    const sec = (s) => { const a = this.answers.filter((x) => x.section === s); return { right: a.filter((x) => x.ok).length, n: a.length }; };
    const n = this.answers.length, right = this.answers.filter((x) => x.ok).length;
    return { score: this.score, max: this.maxScore, accuracy: n ? Math.round((100 * right) / n) : 0, right, n, timeSec: Math.round(((this.t1 || performance.now()) - this.t0) / 1000), tag: sec('tag'), sheet: sec('sheet'), abc: sec('abc') };
  }

  finish() {
    if (this.t1) return; this.t1 = performance.now(); sfx.fanfare();
    const s = this.summary(); this.result = s;
    const mm = String(Math.floor(s.timeSec / 60)), ss = String(s.timeSec % 60).padStart(2, '0');
    const panel = makePanel({ width: 2.8, title: 'Shift complete!', icon: '🏁', accent: C.green, titleSize: 76, bodySize: 52, body: [
      `Score: ${s.score} / ${s.max}`, `Accuracy: ${s.accuracy}% (${s.right} of ${s.n})`, `Time: ${mm} min ${ss} s`,
      `Cost tags ${s.tag.right}/${s.tag.n} · Cost sheet ${s.sheet.right}/${s.sheet.n} · ABC ${s.abc.right}/${s.abc.n}`,
    ] });
    panel.position.copy(polar('results', 0, 3.2, 2.0)); this.E.scene.add(panel); this.resultPanel = panel;
    const mk = (label, x, color, fn) => { const b = makeButton({ w: 1.25, h: 0.28, label, color }); b.position.copy(polar('results', 0, 3.15, 2.0 - panel.userData.h / 2 - 0.25)); b.position.x += x; b.userData = { ...b.userData, kind: 'button', onSelect: fn, armAt: performance.now() + 900 }; this.E.scene.add(b); this.E.register(b); return b; };
    mk('Play again', -0.68, C.blue, () => location.reload());
    mk('Add my name', 0.68, C.green, () => this.hud.askName(s));
    this.hud.update(this); this.hud.finished(s);
  }

  // ---------- per frame ----------
  _frame(dt, t) {
    const cam = new THREE.Vector3(); this.E.camera.getWorldPosition(cam);
    for (const m of this.markers) { m.position.y = m.userData.baseY + Math.sin(t * 2 + m.position.x) * 0.06; m.lookAt(cam.x, m.position.y, cam.z); }
    const g = this.groups[this.room]; if (g) animateModels(g, t);
    // animate item models in current room
    this.q.items.forEach((it) => { if (it.room === this.room) animateModels(it._group, t); });
    if (this.room === 'abc') (this.stationGroups || []).forEach((o) => animateModels(o, t));
  }

  // ---------- test / bot helpers ----------
  botTarget(wrong = new Set()) {
    if (this.dialogOpen) {
      const d = this.dialogOpen;
      if (d.kind === 'question') {
        const bad = d.btns.find((b) => !b.userData.correct);
        const good = d.btns.find((b) => b.userData.correct);
        return wrong.has(this._askId) && bad ? bad : good;
      }
      return d.btns[0];
    }
    const room = this.room; const q = this.q;
    const find = (pred) => [...this.E.interactives].find(pred);
    if (['store', 'machine', 'office'].includes(room)) {
      const it = q.items.find((i) => i.room === room && !this.tags[i.id]);
      if (it) { this._pendingId = it.id; return find((m) => m.userData.kind === 'item' && m.userData.id === it.id); }
    }
    if (room === 'office' && this.sheetDone < q.costsheet.steps.length) { this._pendingId = q.costsheet.steps[this.sheetDone].line; return this.sheetBoard; }
    if (room === 'abc') {
      const a = q.abc.activities.find((x) => !this.actDone[x.id]);
      if (a) { this._pendingId = a.id; return find((m) => m.userData.kind === 'station' && m.userData.id === a.id); }
      if (this.abcQDone < q.abc.questions.length) { this._pendingId = 'abcq' + this.abcQDone; return this.abcBoard; }
    }
    if (room === 'results') return null;
    return find((m) => m.userData.kind === 'arrow' && m.userData.dir === 'next' && m.userData.room === room);
  }
}
