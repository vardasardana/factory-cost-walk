// Play-through bot: aims the gaze at each target (real raycast) and presses Space (= Cardboard button).
// Usage: node tests/play.mjs [baseURL]
import { chromium } from 'playwright-core';
import fs from 'fs';
const BASE = process.argv[2] || 'http://localhost:4180/';
const OUT = process.env.OUT || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await p.goto(BASE);
await p.waitForFunction(() => window.__FCW?.ready, null, { timeout: 60000 });
await p.screenshot({ path: `${OUT}/00_start.png` });
await p.click('#go');
await p.waitForTimeout(1200);
const shot = async (name) => {
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${name}_normal.png` });
  await p.evaluate(() => window.__FCW.setVR(true)); await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/${name}_vr.png` });
  await p.evaluate(() => window.__FCW.setVR(false)); await p.waitForTimeout(300);
};
await shot('01_gate');
const WRONG = ['rent', 'Works cost', 'inspect'];
let steps = 0; let lastRoom = 'gate'; const roomShots = { gate: 1 }; let dialogShots = 0; let fuseTested = false;
const t0 = Date.now();
while (steps++ < 400) {
  const info = await p.evaluate((wrong) => {
    const { game, engine } = window.__FCW; const t = game.botTarget(new Set(wrong));
    if (!t) return null;
    const THREE_ = t.getWorldPosition ? t : null; const v = t.getWorldPosition(t.position.clone());
    engine.aimAt(v);
    return { room: game.room, kind: t.userData.kind, label: t.userData.label || t.userData.id || t.userData.dir || '', dialog: !!game.dialogOpen, dkind: game.dialogOpen?.kind };
  }, WRONG);
  if (!info) break;
  if (info.room !== lastRoom) {
    lastRoom = info.room;
    if (!roomShots[info.room]) { roomShots[info.room] = 1; await shot(`0${Object.keys(roomShots).length}_${info.room}`); }
  }
  if (info.dialog && info.dkind === 'question' && dialogShots < 6 && !roomShots[info.room + '_q']) {
    roomShots[info.room + '_q'] = 1; dialogShots++;
    await p.waitForTimeout(300);
    await shot(`q_${info.room}`);
  }
  await p.waitForTimeout(800);
  // re-aim (dialogs may have moved under VR toggle) and select
  await p.evaluate((wrong) => { const { game, engine } = window.__FCW; const t = game.botTarget(new Set(wrong)); if (t) engine.aimAt(t.getWorldPosition(t.position.clone())); }, WRONG);
  if (!fuseTested && info.kind === 'arrow' && info.room === 'gate') {
    // test gaze-fuse: wait without pressing
    fuseTested = true; await p.waitForTimeout(2600);
    const moved = await p.evaluate(() => window.__FCW.game.room);
    console.log('fuse test: room after waiting =', moved);
    continue;
  }
  await p.keyboard.press('Space');
  await p.waitForTimeout(info.kind === 'arrow' ? 1300 : 350);
  if (info.dialog && /Correct|Not quite/.test(info.label) === false && info.dkind !== 'question' && dialogShots < 8 && !roomShots[info.room + '_fb']) { /* feedback shot below */ }
  if (info.dialog && info.dkind === 'question' && !roomShots[info.room + '_fb']) { roomShots[info.room + '_fb'] = 1; await p.waitForTimeout(250); await p.evaluate(() => { const d = window.__FCW.game.dialogOpen; if (d) window.__FCW.engine.aimAt(d.grp.getWorldPosition(d.grp.position.clone())); }); await p.screenshot({ path: `${OUT}/fb_${info.room}.png` }); }
}
await p.waitForTimeout(1500);
const res = await p.evaluate(() => ({ room: window.__FCW.game.room, result: window.__FCW.game.result, answers: window.__FCW.game.answers }));
await shot('07_results');
// name entry
await p.evaluate(() => window.__FCW.game.hud.askName(window.__FCW.game.result));
await p.fill('#nm', 'Test Bot'); await p.click('#saveName'); await p.waitForTimeout(300);
await p.screenshot({ path: `${OUT}/08_name.png` });
const saved = await p.evaluate(() => localStorage.getItem('fcw_results'));
console.log('steps', steps, 'secs', Math.round((Date.now() - t0) / 1000));
console.log('final room', res.room, JSON.stringify(res.result));
console.log('wrong answers', JSON.stringify(res.answers.filter((a) => !a.ok)));
console.log('saved', saved);
console.log('CONSOLE ERRORS/WARNINGS:', errs.length ? '\n' + errs.join('\n') : 'none');
await b.close();
