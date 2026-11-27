// Phone portrait (touch) check: start, gate, tap an object by touch, dialog fits the screen.
import { chromium } from 'playwright-core';
const BASE = process.argv[2] || 'http://localhost:4180/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
const p = await ctx.newPage(); const errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await p.goto(BASE); await p.waitForFunction(() => window.__FCW?.ready, null, { timeout: 60000 });
await p.screenshot({ path: 'shots/phone_start.png' });
await p.tap('#go'); await p.waitForTimeout(1200);
await p.screenshot({ path: 'shots/phone_gate.png' });
// tap the "To Store" arrow by touch
const pt = async (fn) => p.evaluate((src) => { const { game, engine } = window.__FCW; const t = eval(src)(game, engine); const v = t.getWorldPosition(t.position.clone()); v.project(engine.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, fn.toString());
let s = await pt((g) => g.botTarget());
await p.evaluate(() => { const e = window.__FCW.engine; e.pitch = -0.5; }); await p.waitForTimeout(200);
s = await pt((g) => g.botTarget());
await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(1600);
console.log('room after tapping arrow:', await p.evaluate(() => window.__FCW.game.room));
await p.waitForTimeout(400);
s = await pt((g) => g.botTarget());
await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(900);
console.log('dialog open after tapping item:', await p.evaluate(() => !!window.__FCW.game.dialogOpen));
await p.evaluate(() => { const d = window.__FCW.game.dialogOpen; window.__FCW.engine.aimAt(d.grp.getWorldPosition(d.grp.position.clone())); }); await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/phone_question.png' });
console.log('errors:', errs.length ? errs.join('\n') : 'none');
await b.close();
