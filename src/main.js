import './style.css';
import { Engine } from './engine.js';
import { buildWorld, ROOMS } from './world.js';
import { Game } from './game.js';
import { loadData } from './data.js';
import { unlockAudio, sfx, startHum, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const ROOM_TITLES = Object.fromEntries(Object.entries(ROOMS).map(([k, v]) => [k, v.title]));

let wakeLock = null;
async function keepAwake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (_) {} }

async function askGyro() {
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function') {
    try { return (await DOE.requestPermission()) === 'granted'; } catch (_) { return false; }
  }
  return true;
}

const hud = {
  update(g) {
    $('room').textContent = ROOM_TITLES[g.room] || '';
    $('score').textContent = `★ ${g.score}`;
    const q = g.q; let p = '';
    if (g.room === 'store' || g.room === 'machine') { const it = q.items.filter((i) => i.room === g.room); p = `Costs tagged: ${it.filter((i) => g.tags[i.id]).length}/${it.length}`; }
    if (g.room === 'office') p = `Cost sheet lines: ${g.sheetDone}/${q.costsheet.steps.length}`;
    if (g.room === 'abc') p = `Drivers: ${Object.keys(g.actDone).length}/${q.abc.activities.length} · Board: ${g.abcQDone}/${q.abc.questions.length}`;
    $('prog').textContent = p;
  },
  dialog() {},
  finished() {},
  askName(s) {
    if (engine.vr) setVR(false);
    $('nameSummary').textContent = `Score ${s.score}/${s.max} · Accuracy ${s.accuracy}% · Time ${Math.floor(s.timeSec / 60)} min ${s.timeSec % 60} s`;
    $('saved').textContent = ''; $('namebox').classList.remove('hidden');
  },
};

let engine, game, data;

function setVR(on) {
  engine.setVR(on);
  $('hud').classList.toggle('hidden', on);
  $('exitvr').classList.toggle('hidden', !on);
  if (on) {
    const el = document.documentElement;
    const fs = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fs) Promise.resolve(fs.call(el)).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  } else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  checkRotate();
}
function checkRotate() { $('rotate').classList.toggle('hidden', !(engine?.vr && window.innerHeight > window.innerWidth)); }
window.addEventListener('resize', checkRotate);

async function begin(vr) {
  if (game.started) return;
  document.activeElement?.blur?.();
  unlockAudio(); startHum(); keepAwake();
  await askGyro();
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (vr) setVR(true);
  engine.setFacing(0);
  game.start();
}

async function boot() {
  try { await Promise.all(['600 40px Fredoka', '400 40px "Atkinson Hyperlegible"', '700 40px "Atkinson Hyperlegible"'].map((f) => document.fonts.load(f))); } catch (_) {}
  data = await loadData();
  engine = new Engine($('c'), data.cfg);
  engine.onHoverSound = () => sfx.hover();
  const groups = buildWorld(engine.scene, engine.renderer);
  game = new Game(engine, data, groups, hud);
  hud.update(game);
  $('loading').textContent = '';
  if (data.report.errors.length) { const n = $('datanote'); n.classList.remove('hidden'); n.textContent = `Instructor note: ${data.report.errors.length} problem(s) in the question file. ${data.report.skipped} item(s) skipped. Open the browser console for details.`; }
  $('go').onclick = () => begin(false);
  $('govr').onclick = () => begin(true);
  $('vrbtn').onclick = async () => { unlockAudio(); await askGyro(); setVR(true); };
  $('exitvr').onclick = () => setVR(false);
  $('snd').onclick = () => { setMuted(!isMuted()); $('snd').textContent = isMuted() ? '🔇' : '🔊'; };
  $('skipName').onclick = () => $('namebox').classList.add('hidden');
  $('saveName').onclick = () => saveResult(($('nm').value || '').trim());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && game.started) keepAwake(); });
  window.__FCW = { engine, game, data, ready: true, setVR };
}

async function saveResult(name) {
  const s = game.result; if (!s) return;
  const rec = { name: name || 'Anonymous', class_code: new URLSearchParams(location.search).get('section') || data.cfg.class_code, ...s, at: new Date().toISOString() };
  try { const all = JSON.parse(localStorage.getItem('fcw_results') || '[]'); all.push(rec); localStorage.setItem('fcw_results', JSON.stringify(all.slice(-50))); } catch (_) {}
  // Optional shared leaderboard (same Apps Script pattern as the Accounting Arcade). Off while LEADERBOARD_URL is empty.
  if (data.cfg.LEADERBOARD_URL) { try { await fetch(data.cfg.LEADERBOARD_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ game: 'factory-cost-walk', ...rec }) }); } catch (_) {} }
  $('saved').textContent = `Saved on this phone ✓ ${name ? '(' + name + ')' : ''}`;
}

boot().catch((e) => { console.error(e); $('loading').textContent = 'Could not load the game: ' + e.message; });
