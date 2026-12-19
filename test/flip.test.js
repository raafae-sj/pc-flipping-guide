import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seriesKey, lookupPsu, assessPsu } from '../src/psu.js';
import { budgetCheck } from '../src/budget.js';
import { renderSlip } from '../src/slip.js';

test('seriesKey strips wattage and brand prefixes', () => {
  assert.equal(seriesKey('600B'), 'b');
  assert.equal(seriesKey('SuperNOVA 650 G3'), 'g3');
  assert.equal(seriesKey('P750GM'), 'pgm');
  assert.equal(seriesKey('RMx 750'), 'rmx');
});

test('wattage decides between EVGA B entries', () => {
  assert.equal(lookupPsu({ brand: 'EVGA', model: '600B', watts: 600 }).tier, 'E');
  assert.equal(lookupPsu({ brand: 'evga', model: '700 B', watts: 700 }).tier, 'C');
  assert.equal(lookupPsu({ brand: 'EVGA', model: 'B', watts: undefined }), null);
});

test('tier F blocks, tier E warns, tier A passes', () => {
  assert.equal(assessPsu({ brand: 'EVGA', model: 'N1', watts: 500 }).status, 'block');
  assert.equal(assessPsu({ brand: 'EVGA', model: '600B', watts: 600 }).status, 'warn');
  assert.equal(assessPsu({ brand: 'Corsair', model: 'RMx 750', watts: 750 }).status, 'ok');
});

test('unknown PSU is treated as tier E', () => {
  const r = assessPsu({ brand: 'EVGA', model: '450W', watts: 450 });
  assert.equal(r.tier, 'E');
  assert.equal(r.matched, false);
  assert.equal(r.status, 'warn');
});

test('tier D is fine without a discrete GPU but warns with one', () => {
  const psu = { brand: 'EVGA', model: '450 BT', watts: 450 };
  assert.equal(assessPsu(psu, { discreteGpu: false }).status, 'ok');
  assert.equal(assessPsu(psu, { discreteGpu: true }).status, 'warn');
});

test('age rules: over 12 years blocks, over 3 years in storage warns', () => {
  const rmx = { brand: 'Corsair', model: 'RMx', watts: 750 };
  assert.equal(assessPsu(rmx, { releaseYear: 2010, now: 2026 }).status, 'block');
  const stored = assessPsu(rmx, { storageYears: 4 });
  assert.equal(stored.status, 'warn');
  assert.equal(stored.tier, 'E');
});

test('budgetCheck flags spend outside the guide splits', () => {
  const r = budgetCheck({ budget: 900, gpu: 300, core: 270 });
  assert.equal(r.rows[0].verdict, 'within'); // 33.3%
  assert.equal(r.rows[1].verdict, 'under'); // 30%
  assert.equal(r.remaining, 330);
  assert.throws(() => budgetCheck({ budget: 0, gpu: 1, core: 1 }));
});

test('renderSlip fills specs, picks the driver line, and rejects missing specs', () => {
  const slip = renderSlip({
    gpuBrand: 'nvidia',
    specs: { cpu: 'C', motherboard: 'M', ram: 'R', gpu: 'G', psu: 'P', case: 'K' },
    seller: { contact: 'Messenger', supportDays: 7 },
  });
  assert.match(slip, /CPU: C/);
  assert.match(slip, /nvidia\.com\/drivers/);
  assert.match(slip, /7 days of support/);
  assert.throws(() => renderSlip({ specs: { cpu: 'C' } }), /Missing specs/);
});
