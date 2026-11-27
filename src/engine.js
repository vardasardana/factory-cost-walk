import * as THREE from 'three';

// Look + gaze + Cardboard stereo engine (works on Android Chrome and iPhone Safari; no WebXR needed)
const ZEE = new THREE.Vector3(0, 0, 1);
const Q_SCREEN = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const DEG = Math.PI / 180;

export class Engine {
  constructor(canvas, cfg) {
    this.cfg = cfg;
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(cfg.normal_fov || 70, 1, 0.05, 900);
    this.rig = new THREE.Group();
    this.rig.add(this.camera);
    this.camera.position.set(0, 1.6, 0);
    this.scene.add(this.rig);
    this.stereo = new THREE.StereoCamera();
    this.stereo.aspect = 0.5;
    this.stereo.eyeSep = cfg.eye_separation || 0.064;
    this.vr = false;
    this.yaw = 0; this.pitch = 0; this.yawOffset = 0;
    this.gyro = null; this.gyroActive = false;
    this.interactives = new Set();
    this.filter = null; // function(obj) -> bool : restricts which interactives are live (modal dialogs)
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 40;
    this.hover = null; this.hoverStart = 0; this.fuseLock = null;
    this.busy = false; // during teleport
    this.listeners = [];
    this._t0 = performance.now(); this._last = this._t0;
    this.onFrame = [];
    this._buildReticle();
    this._buildFade();
    this._bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 300));
    r.setAnimationLoop(() => this._tick());
  }

  _buildReticle() {
    const g = new THREE.Group();
    const mk = (geo, color, op) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, depthWrite: false }));
      m.renderOrder = 1000; return m;
    };
    this.retDot = mk(new THREE.RingGeometry(0.0, 0.009, 24), 0xffffff, 0.95);
    this.retRing = mk(new THREE.RingGeometry(0.016, 0.022, 32), 0xffffff, 0.75);
    this.retFuse = mk(new THREE.RingGeometry(0.024, 0.036, 48, 1, Math.PI / 2, Math.PI * 2), 0xe69f00, 1);
    this.retFuse.scale.x = -1; // fill clockwise
    this.retFuse.geometry.setDrawRange(0, 0);
    g.add(this.retDot, this.retRing, this.retFuse);
    g.position.set(0, 0, -1.2);
    this.camera.add(g);
    this.reticle = g;
  }

  _buildFade() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    m.renderOrder = 2000;
    this.camera.add(m);
    this.fadeMesh = m;
  }

  _bindInput() {
    const c = this.canvas;
    let down = null;
    c.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, moved: 0, id: e.pointerId };
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
    });
    c.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
      down.lx = e.clientX; down.ly = e.clientY;
      down.moved += Math.abs(dx) + Math.abs(dy);
      if (this.vr && this.gyroActive) return; // in the headset the head does the looking
      const k = (this.camera.fov * DEG) / Math.max(200, c.clientHeight);
      if (this.gyroActive) this.yawOffset += dx * k;
      else { this.yaw += dx * k; this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -1.35, 1.35); }
    });
    const up = (e) => {
      if (!down || e.pointerId !== down.id) return;
      const tap = down.moved < 10 && performance.now() - down.t < 600;
      const pos = { x: e.clientX, y: e.clientY };
      down = null;
      if (!tap) return;
      if (this.vr) this.selectGaze();
      else this.selectAt(pos.x, pos.y);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => { down = null; });
    window.addEventListener('keydown', (e) => {
      const s = 0.12;
      if (e.key === 'ArrowLeft' || e.key === 'a') this.yaw += s;
      else if (e.key === 'ArrowRight' || e.key === 'd') this.yaw -= s;
      else if (e.key === 'ArrowUp' || e.key === 'w') this.pitch = Math.min(1.35, this.pitch + s);
      else if (e.key === 'ArrowDown' || e.key === 's') this.pitch = Math.max(-1.35, this.pitch - s);
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.selectGaze(); }
    });
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha == null && e.beta == null) return;
      this.gyro = { a: (e.alpha || 0) * DEG, b: (e.beta || 0) * DEG, g: (e.gamma || 0) * DEG };
      if (!this.gyroActive) { this.gyroActive = true; this._alignGyro(this.yaw); }
    });
  }

  screenAngle() {
    const o = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
    return (o || 0) * DEG;
  }

  _gyroQuat(out) {
    const { a, b, g } = this.gyro;
    out.setFromEuler(new THREE.Euler(b, a, -g, 'YXZ'));
    out.multiply(Q_SCREEN);
    out.multiply(new THREE.Quaternion().setFromAxisAngle(ZEE, -this.screenAngle()));
    return out;
  }

  _alignGyro(targetYaw) {
    if (!this.gyro) return;
    const q = this._gyroQuat(new THREE.Quaternion());
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.yawOffset = targetYaw - e.y;
  }

  setFacing(yaw) {
    this.yaw = yaw; this.pitch = 0;
    if (this.gyroActive) this._alignGyro(yaw);
  }

  currentYaw() {
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    return e.y;
  }

  aimAt(worldPos) { // used by keyboard bots / tests
    const cp = new THREE.Vector3(); this.camera.getWorldPosition(cp);
    const d = worldPos.clone().sub(cp);
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    this.gyroActive = false;
    this._updateLook();
  }

  setVR(on) {
    this.vr = on;
    this.camera.fov = on ? (this.cfg.stereo_fov || 80) : (this.cfg.normal_fov || 70);
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.camera.aspect = w / h;
    if (this.vr) this.camera.fov = this.cfg.stereo_fov || 80;
    else if (w < h) this.camera.fov = Math.min(110, (2 * Math.atan(Math.tan(31 * DEG) / (w / h))) / DEG); // portrait phone: keep ~62° across
    else this.camera.fov = this.cfg.normal_fov || 70;
    this.camera.updateProjectionMatrix();
  }

  add(obj) { this.scene.add(obj); return obj; }
  register(mesh) { this.interactives.add(mesh); return mesh; }
  unregister(mesh) { this.interactives.delete(mesh); if (this.hover === mesh) this._setHover(null); }

  _live() {
    const out = [];
    for (const m of this.interactives) {
      if (!m.userData.enabled && m.userData.enabled !== undefined) continue;
      let v = true, o = m; while (o) { if (!o.visible) { v = false; break; } o = o.parent; }
      if (!v) continue;
      if (this.filter && !this.filter(m)) continue;
      out.push(m);
    }
    return out;
  }

  _pick(ndc) {
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this._live(), false);
    return hits.length ? hits[0].object : null;
  }

  selectAt(x, y) {
    if (this.busy) return;
    const r = this.canvas.getBoundingClientRect();
    const m = this._pick(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1));
    if (m) this._fire(m);
  }

  selectGaze() {
    if (this.busy) return;
    const m = this._pick(new THREE.Vector2(0, 0));
    if (m) this._fire(m);
  }

  _fire(m) {
    if (performance.now() < (m.userData.armAt || 0)) return;
    this.fuseLock = m;
    const fn = m.userData.onSelect;
    if (fn) fn(m);
  }

  _setHover(m) {
    if (this.hover === m) return;
    if (this.hover && this.hover.userData.onHover) this.hover.userData.onHover(false);
    this.hover = m; this.hoverStart = performance.now();
    if (m && m.userData.onHover) m.userData.onHover(true);
    if (m && this.onHoverSound) this.onHoverSound();
  }

  async fade(to, ms) {
    const mat = this.fadeMesh.material; const from = mat.opacity; const t0 = performance.now();
    await new Promise((res) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        mat.opacity = from + (to - from) * k;
        if (k < 1) requestAnimationFrame(step); else res();
      };
      step();
    });
  }

  async teleport(pos, yaw) {
    if (this.busy) return;
    this.busy = true;
    const ms = this.cfg.fade_ms || 380;
    await this.fade(1, ms);
    this.rig.position.copy(pos);
    this.setFacing(yaw);
    this._setHover(null); this.fuseLock = null;
    await new Promise((r) => setTimeout(r, 120));
    await this.fade(0, ms);
    this.busy = false;
  }

  _updateLook() {
    const cam = this.camera;
    if (this.gyroActive && this.gyro) {
      const q = this._gyroQuat(new THREE.Quaternion());
      const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yawOffset);
      cam.quaternion.copy(qy.multiply(q));
    } else {
      cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    }
  }

  _tick() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    const t = (now - this._t0) / 1000;
    this._updateLook();
    for (const f of this.onFrame) f(dt, t);
    // gaze hover + fuse
    const m = this.busy ? null : this._pick(new THREE.Vector2(0, 0));
    this._setHover(m);
    if (this.fuseLock && this.fuseLock !== m) this.fuseLock = null;
    let k = 0;
    if (m && m !== this.fuseLock && performance.now() >= (m.userData.armAt || 0)) {
      k = (performance.now() - this.hoverStart) / (this.cfg.fuse_ms || 1700);
      if (k >= 1) { k = 0; this._fire(m); }
    }
    this.retFuse.geometry.setDrawRange(0, Math.round(Math.min(1, k) * 48) * 6);
    this.retFuse.material.side = THREE.DoubleSide;
    this.retRing.material.color.set(m ? 0xe69f00 : 0xffffff);
    this.retRing.scale.setScalar(m ? 1.35 : 1);
    this._render();
  }

  _render() {
    const r = this.renderer;
    const w = window.innerWidth, h = window.innerHeight;
    if (!this.vr) {
      r.setScissorTest(false);
      r.setViewport(0, 0, w, h);
      r.render(this.scene, this.camera);
      return;
    }
    this.scene.updateMatrixWorld();
    if (this.camera.parent === null) this.camera.updateMatrixWorld();
    this.stereo.update(this.camera);
    r.setScissorTest(true);
    r.setScissor(0, 0, w / 2, h); r.setViewport(0, 0, w / 2, h);
    r.render(this.scene, this.stereo.cameraL);
    r.setScissor(w / 2, 0, w / 2, h); r.setViewport(w / 2, 0, w / 2, h);
    r.render(this.scene, this.stereo.cameraR);
    r.setScissorTest(false);
  }
}
