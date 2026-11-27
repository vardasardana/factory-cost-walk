// Serves a deliberately broken questions.json and checks the game still loads and reports the problems.
import { chromium } from 'playwright-core';
import fs from 'fs';
const q = JSON.parse(fs.readFileSync('public/data/questions.json', 'utf8'));
q.items[1].answer = 'Rent overhead';           // not a category -> item skipped
q.costsheet.steps[0].value = 700000;           // wrong arithmetic -> step skipped
q.abc.questions[0].answer = '₹9,999';          // answer not in options -> skipped
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1024, height: 640 } }); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route('**/data/questions.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(q) }));
await p.goto(process.argv[2] || 'http://localhost:4180/');
await p.waitForFunction(() => window.__FCW?.ready, null, { timeout: 60000 });
console.log(await p.textContent('#datanote'));
console.log(JSON.stringify(await p.evaluate(() => window.__FCW.data.report.errors)));
await p.screenshot({ path: 'shots/broken_data.png' });
console.log('page errors:', errs.length ? errs : 'none');
await b.close();
