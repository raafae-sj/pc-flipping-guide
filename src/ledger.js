import { assessPsu } from './psu.js';
import { budgetCheck } from './budget.js';
import { renderSlip } from './slip.js';

export const PART_TYPES = ['cpu', 'motherboard', 'ram', 'gpu', 'psu', 'case', 'storage', 'cooler', 'fan', 'other'];
const CORE_TYPES = ['cpu', 'motherboard', 'ram', 'cooler']; // the "core" bucket in the budget guide

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);
const r2 = (n) => Math.round(n * 100) / 100;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

function needStr(v, name) {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`${name} is required`);
  return v.trim();
}
function needNum(v, name) {
  const n = Number(v);
  if (v === undefined || v === true || v === '' || !Number.isFinite(n) || n < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return n;
}
function needDate(v) {
  const d = v ?? today();
  if (typeof d !== 'string' || !DATE_RE.test(d) || Number.isNaN(Date.parse(d))) {
    throw new Error(`date must be YYYY-MM-DD, got ${d}`);
  }
  return d;
}

export const emptyLedger = () => ({ nextId: { part: 1, build: 1, overhead: 1 }, parts: [], builds: [], overheads: [] });

const find = (list, id, what) => {
  const item = list.find((x) => x.id === Number(id));
  if (!item) throw new Error(`No ${what} with id ${id}`);
  return item;
};
export const getPart = (l, id) => find(l.parts, id, 'part');
export const getBuild = (l, id) => find(l.builds, id, 'build');

/* ---------- parts ---------- */

export function addPart(l, input) {
  const type = String(input.type ?? '').toLowerCase();
  if (!PART_TYPES.includes(type)) throw new Error(`type must be one of: ${PART_TYPES.join(', ')}`);
  const part = {
    id: l.nextId.part++,
    type,
    brand: input.brand ? String(input.brand).trim() : '',
    model: needStr(input.model, 'model'),
    buyPrice: needNum(input.price, 'price'),
    source: input.source ? String(input.source).trim() : '',
    seller: input.seller ? String(input.seller).trim() : '',
    condition: input.condition ? String(input.condition).trim() : '',
    date: needDate(input.date),
    status: 'in-stock',
    buildId: null,
  };
  if (input.watts !== undefined) part.watts = needNum(input.watts, 'watts');
  if (input.releaseYear !== undefined) part.releaseYear = needNum(input.releaseYear, 'releaseYear');
  if (input.storageYears !== undefined) part.storageYears = needNum(input.storageYears, 'storageYears');
  l.parts.push(part);
  return part;
}

export function scrapPart(l, id) {
  const p = getPart(l, id);
  if (p.status !== 'in-stock') throw new Error(`Part ${p.id} is ${p.status}; only in-stock parts can be scrapped`);
  p.status = 'scrapped';
  return p;
}

export const partLabel = (p) => `${p.brand} ${p.model}`.trim();

/* ---------- builds ---------- */

function psuCheckFor(l, build) {
  const psu = build.partIds.map((id) => getPart(l, id)).find((p) => p.type === 'psu');
  if (!psu) return null;
  const hasGpu = build.partIds.some((id) => getPart(l, id).type === 'gpu');
  return assessPsu(
    { brand: psu.brand, model: psu.model, watts: psu.watts },
    { discreteGpu: hasGpu, releaseYear: psu.releaseYear, storageYears: psu.storageYears }
  );
}
export const buildPsuCheck = psuCheckFor;

export function createBuild(l, { name, partIds, date }) {
  const ids = [...new Set((partIds ?? []).map(Number))];
  if (!ids.length) throw new Error('A build needs at least one part');
  const parts = ids.map((id) => getPart(l, id));
  const unavailable = parts.filter((p) => p.status !== 'in-stock');
  if (unavailable.length) {
    throw new Error(unavailable.map((p) => `part ${p.id} is ${p.status}`).join(', ') + '; only in-stock parts can go into a build');
  }
  const build = {
    id: l.nextId.build++,
    name: needStr(name, 'name'),
    partIds: ids,
    createdDate: needDate(date),
    listPrice: null,
    salePrice: null,
    fees: 0,
    soldDate: null,
    tests: { stress: null, fps: {} },
  };
  parts.forEach((p) => {
    p.status = 'installed';
    p.buildId = build.id;
  });
  l.builds.push(build);
  return { build, psu: psuCheckFor(l, build) };
}

export function recordTest(l, buildId, { stress, fps }) {
  const b = getBuild(l, buildId);
  if (stress !== undefined) {
    if (!['pass', 'fail'].includes(stress)) throw new Error('stress must be "pass" or "fail"');
    b.tests.stress = stress;
  }
  if (fps) {
    for (const [game, v] of Object.entries(fps)) b.tests.fps[game] = needNum(v, `fps for ${game}`);
  }
  return b;
}

/** Parse "GTA=60,Fortnite=90" into { GTA: 60, Fortnite: 90 }. */
export function parseFps(text) {
  const out = {};
  for (const pair of String(text).split(',').map((s) => s.trim()).filter(Boolean)) {
    const [game, v] = pair.split('=');
    if (!game || v === undefined) throw new Error(`Bad fps entry "${pair}". Use Game=60,Other=90`);
    out[game.trim()] = Number(v);
  }
  return out;
}

export function setListPrice(l, buildId, price, { force = false } = {}) {
  const b = getBuild(l, buildId);
  if (b.soldDate) throw new Error(`Build ${b.id} is already sold`);
  const psu = psuCheckFor(l, b);
  if (psu?.status === 'block' && !force) {
    throw new Error(`Refusing to list: PSU is Tier ${psu.tier} (${psu.reasons.join('; ')}). Replace it, or pass --force.`);
  }
  b.listPrice = needNum(price, 'price');
  return { build: b, psu };
}

export function sellBuild(l, buildId, { price, fees = 0, date }) {
  const b = getBuild(l, buildId);
  if (b.soldDate) throw new Error(`Build ${b.id} is already sold`);
  // Validate everything first so a rejected sale never leaves the build half-updated.
  const salePrice = needNum(price, 'price');
  const saleFees = needNum(fees, 'fees');
  const soldDate = needDate(date);
  if (Date.parse(soldDate) < Date.parse(b.createdDate)) throw new Error('Sold date is before the build was created');
  b.salePrice = salePrice;
  b.fees = saleFees;
  b.soldDate = soldDate;
  b.partIds.forEach((id) => {
    getPart(l, id).status = 'sold';
  });
  return b;
}

/* ---------- overheads ---------- */

export function addOverhead(l, { description, cost, buildId, date }) {
  const o = {
    id: l.nextId.overhead++,
    description: needStr(description, 'description'),
    cost: needNum(cost, 'cost'),
    date: needDate(date),
    buildId: null,
  };
  if (buildId !== undefined) o.buildId = getBuild(l, buildId).id;
  l.overheads.push(o);
  return o;
}

/* ---------- slips ---------- */

const inferGpuBrand = (p) => {
  const text = `${p.brand} ${p.model}`.toLowerCase();
  if (/nvidia|geforce|gtx|rtx/.test(text)) return 'nvidia';
  if (/amd|radeon|\brx\b/.test(text)) return 'amd';
  if (/intel|\barc\b/.test(text)) return 'intel';
  return '';
};

/** Group identical labels: ["8GB DDR3","8GB DDR3"] -> "2x 8GB DDR3". */
const groupLabels = (labels) => {
  const counts = new Map();
  labels.forEach((x) => counts.set(x, (counts.get(x) ?? 0) + 1));
  return [...counts].map(([x, n]) => (n > 1 ? `${n}x ${x}` : x)).join(' + ');
};

export function buildSpecs(l, build) {
  const parts = build.partIds.map((id) => getPart(l, id));
  const of = (type) => groupLabels(parts.filter((p) => p.type === type).map(partLabel));
  const gpu = parts.find((p) => p.type === 'gpu');
  return {
    gpuBrand: gpu ? inferGpuBrand(gpu) : '',
    specs: {
      cpu: of('cpu'),
      motherboard: of('motherboard'),
      ram: of('ram'),
      gpu: of('gpu'),
      psu: of('psu'),
      case: of('case'),
      ...(of('storage') ? { storage: of('storage') } : {}),
    },
  };
}

export function buildSlip(l, buildId, seller = {}) {
  const b = getBuild(l, buildId);
  const { specs, gpuBrand } = buildSpecs(l, b);
  return renderSlip({ gpuBrand, specs, seller });
}

/* ---------- money ---------- */

export const partsCost = (l, b) => r2(sum(b.partIds.map((id) => getPart(l, id).buyPrice)));

/** First-own-build mode: check a build's spend against a total budget and the guide's splits. */
export function ownBuildBudget(l, buildId, budget) {
  const b = getBuild(l, buildId);
  const parts = b.partIds.map((id) => getPart(l, id));
  const gpu = sum(parts.filter((p) => p.type === 'gpu').map((p) => p.buyPrice));
  const core = sum(parts.filter((p) => CORE_TYPES.includes(p.type)).map((p) => p.buyPrice));
  const total = sum(parts.map((p) => p.buyPrice));
  return { check: budgetCheck({ budget, gpu, core }), total: r2(total), remaining: r2(budget - total), overBudget: total > budget };
}

export function stock(l) {
  const inStock = l.parts.filter((p) => p.status === 'in-stock');
  const unsold = l.builds.filter((b) => !b.soldDate);
  const byType = {};
  inStock.forEach((p) => {
    byType[p.type] = byType[p.type] ?? { count: 0, value: 0 };
    byType[p.type].count += 1;
    byType[p.type].value = r2(byType[p.type].value + p.buyPrice);
  });
  return {
    partsInStock: inStock.length,
    partsValue: r2(sum(inStock.map((p) => p.buyPrice))),
    byType,
    unsoldBuilds: unsold.map((b) => ({
      id: b.id,
      name: b.name,
      cost: partsCost(l, b),
      listPrice: b.listPrice,
      tested: b.tests.stress,
    })),
    unsoldBuildsCost: r2(sum(unsold.map((b) => partsCost(l, b)))),
  };
}

/**
 * Profit report. Shared overheads (not tied to a build) are split equally across sold builds.
 * Scrapped parts are reported as write-offs and are NOT deducted from per-build profit.
 */
export function report(l) {
  const sold = l.builds.filter((b) => b.soldDate);
  const sharedPool = sum(l.overheads.filter((o) => o.buildId === null).map((o) => o.cost));
  const sharedEach = sold.length ? sharedPool / sold.length : 0;

  const rows = sold.map((b) => {
    const parts = partsCost(l, b);
    const direct = sum(l.overheads.filter((o) => o.buildId === b.id).map((o) => o.cost));
    const cost = parts + direct + sharedEach;
    const profit = b.salePrice - b.fees - cost;
    return {
      id: b.id,
      name: b.name,
      parts: r2(parts),
      overheads: r2(direct + sharedEach),
      cost: r2(cost),
      revenue: b.salePrice,
      fees: b.fees,
      profit: r2(profit),
      margin: b.salePrice > 0 ? profit / b.salePrice : 0,
      daysToSell: Math.round((Date.parse(b.soldDate) - Date.parse(b.createdDate)) / 86400000),
    };
  });

  const revenue = sum(rows.map((r) => r.revenue));
  const profit = sum(rows.map((r) => r.profit));
  return {
    rows,
    totals: {
      builds: rows.length,
      revenue: r2(revenue),
      profit: r2(profit),
      margin: revenue > 0 ? profit / revenue : 0,
      avgDaysToSell: rows.length ? r2(sum(rows.map((r) => r.daysToSell)) / rows.length) : 0,
    },
    writeOffs: r2(sum(l.parts.filter((p) => p.status === 'scrapped').map((p) => p.buyPrice))),
    unallocatedOverheads: sold.length ? 0 : r2(sharedPool),
  };
}

/* ---------- buy vs outsource ---------- */

/** Options look like "used combo=80", "pay a builder=60:0", "build myself=40:3" (cost[:hours]). */
export function compareOptions(options, hourly = 0) {
  if (!options.length) throw new Error('Give at least two options like "name=cost" or "name=cost:hours"');
  const rows = options.map((o) => {
    const i = o.lastIndexOf('=');
    if (i < 1) throw new Error(`Bad option "${o}". Use name=cost or name=cost:hours`);
    const [cost, hours = '0'] = o.slice(i + 1).split(':');
    const c = needNum(cost, `cost in "${o}"`);
    const h = needNum(hours, `hours in "${o}"`);
    return { name: o.slice(0, i).trim(), cost: c, hours: h, total: r2(c + h * hourly) };
  });
  rows.sort((a, b) => a.total - b.total);
  rows.forEach((r) => (r.extraVsBest = r2(r.total - rows[0].total)));
  return rows;
}
