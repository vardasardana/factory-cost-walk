import { fmt } from './ui3d.js';

// Loads public/data/*.json and checks them. Bad entries are skipped and reported (never crash).
export async function loadData() {
  const report = { errors: [], skipped: 0 };
  const get = async (f) => { const r = await fetch(`./data/${f}?v=${Date.now()}`); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
  const [cfg, q] = await Promise.all([get('config.json'), get('questions.json')]);
  const err = (m) => report.errors.push(m);
  const cats = q.categories || [];
  const rooms = ['store', 'machine', 'office'];
  q.items = (q.items || []).filter((it, i) => {
    const bad = [];
    if (!it.id) bad.push('id'); if (!rooms.includes(it.room)) bad.push('room'); if (!cats.includes(it.answer)) bad.push('answer not a category');
    if (!(Number(it.amount) > 0)) bad.push('amount'); if (!it.title) bad.push('title');
    if (bad.length) { err(`items[${i}] skipped: ${bad.join(', ')}`); report.skipped++; return false; }
    return true;
  });
  // totals by category and cost-sheet figures
  const tot = Object.fromEntries(cats.map((c) => [c, 0]));
  q.items.forEach((it) => { tot[it.answer] += Number(it.amount); });
  const [DM, DL, DE, FO, OA, SD] = cats.map((c) => tot[c]);
  const units = q.company.units, price = q.company.selling_price;
  const prime = DM + DL + DE, works = prime + FO, cop = works + OA, cos = cop + SD;
  const figures = { 'Prime cost': prime, 'Works cost': works, 'Cost of production': cop, 'Cost of sales': cos, 'Cost per bicycle': cos / units, Profit: units * price - cos };
  q.totals = { tot, prime, works, cop, cos, perUnit: cos / units, sales: units * price, profit: units * price - cos };
  q.costsheet.steps = (q.costsheet.steps || []).filter((s, i) => {
    const bad = [];
    if (!Array.isArray(s.options) || s.options.length < 2) bad.push('options'); else if (!s.options.includes(s.answer)) bad.push('answer not in options');
    if (figures[s.line] !== undefined && figures[s.line] !== s.value) bad.push(`value ${s.value} ≠ computed ${figures[s.line]}`);
    if (s.answer && s.value && !s.answer.includes(fmt(s.value).slice(1))) bad.push('answer text does not show the value');
    if (bad.length) { err(`costsheet.steps[${i}] (${s.line}) skipped: ${bad.join(', ')}`); report.skipped++; return false; }
    return true;
  });
  const A = q.abc;
  const sumAct = A.activities.reduce((a, b) => a + b.cost, 0);
  if (sumAct !== A.overhead_total) err(`abc: activity costs ${sumAct} ≠ overhead_total ${A.overhead_total}`);
  A.activities = A.activities.filter((a, i) => {
    const bad = [];
    if (!a.options.includes(a.driver)) bad.push('driver not in options'); if (!Array.isArray(a.counts) || a.counts.length !== 2) bad.push('counts');
    if (bad.length) { err(`abc.activities[${i}] skipped: ${bad.join(', ')}`); report.skipped++; return false; }
    return true;
  });
  A.questions = A.questions.filter((s, i) => { if (!s.options.includes(s.answer)) { err(`abc.questions[${i}] skipped: answer not in options`); report.skipped++; return false; } return true; });
  // computed ABC figures
  const hours = A.products.reduce((a, p) => a + p.units * p.dlh_per_unit, 0);
  const rate = A.overhead_total / hours;
  A.calc = A.products.map((p, pi) => {
    const abcOH = A.activities.reduce((s, a) => s + (a.cost / (a.counts[0] + a.counts[1])) * a.counts[pi], 0);
    const trad = rate * p.dlh_per_unit; const abcU = abcOH / p.units;
    return { name: p.name, trad, abc: abcU, fullTrad: p.direct_cost + trad, fullABC: p.direct_cost + abcU, price: p.price };
  });
  A.rate = rate;
  if (report.errors.length) console.warn('[Factory Cost Walk] data check:\n' + report.errors.join('\n'));
  return { cfg, q, report };
}
