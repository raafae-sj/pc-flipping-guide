import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/ledger.js';

function seeded() {
  const l = L.emptyLedger();
  const add = (o) => L.addPart(l, { date: '2026-12-01', ...o });
  add({ type: 'cpu', brand: 'Intel', model: 'i5-4690K', price: 40 });
  add({ type: 'motherboard', brand: 'MSI', model: 'Z97-G55 SLI', price: 30 });
  add({ type: 'ram', brand: 'Kingston', model: '8GB DDR3', price: 10 });
  add({ type: 'ram', brand: 'Kingston', model: '8GB DDR3', price: 10 });
  add({ type: 'gpu', brand: 'AMD', model: 'Radeon HD 7870', price: 35 });
  add({ type: 'psu', brand: 'Corsair', model: 'RMx 750', watts: 750, price: 60 });
  add({ type: 'case', brand: 'NZXT', model: 'H500', price: 45 });
  return l;
}

test('addPart validates input and assigns separate id sequences', () => {
  const l = L.emptyLedger();
  assert.throws(() => L.addPart(l, { type: 'toaster', model: 'x', price: 1 }), /type must be one of/);
  assert.throws(() => L.addPart(l, { type: 'cpu', model: '', price: 1 }), /model is required/);
  assert.throws(() => L.addPart(l, { type: 'cpu', model: 'x', price: -5 }), /non-negative/);
  assert.throws(() => L.addPart(l, { type: 'cpu', model: 'x', price: 1, date: '01/12/2026' }), /YYYY-MM-DD/);
  const p = L.addPart(l, { type: 'cpu', model: 'x', price: 1 });
  L.createBuild(l, { name: 'b', partIds: [p.id] });
  assert.equal(l.builds[0].id, 1); // builds count from 1 independently of parts
});

test('createBuild moves parts to installed and rejects reuse', () => {
  const l = seeded();
  const { build } = L.createBuild(l, { name: 'one', partIds: [1, 2, 3, 4, 5, 6, 7], date: '2026-12-02' });
  assert.ok(l.parts.every((p) => p.status === 'installed' && p.buildId === build.id));
  assert.throws(() => L.createBuild(l, { name: 'two', partIds: [1] }), /installed/);
  assert.throws(() => L.createBuild(l, { name: 'x', partIds: [] }), /at least one part/);
  assert.throws(() => L.createBuild(l, { name: 'x', partIds: [999] }), /No part with id 999/);
});

test('slip specs group identical parts and infer the GPU brand', () => {
  const l = seeded();
  L.createBuild(l, { name: 'one', partIds: [1, 2, 3, 4, 5, 6, 7] });
  const slip = L.buildSlip(l, 1, { contact: 'Messenger', supportDays: 7 });
  assert.match(slip, /RAM: 2x Kingston 8GB DDR3/);
  assert.match(slip, /amd\.com\/support/);
  assert.match(slip, /7 days of support/);
});

test('listing is refused for a Tier F PSU unless forced', () => {
  const l = L.emptyLedger();
  const p = L.addPart(l, { type: 'psu', brand: 'EVGA', model: 'N1', watts: 500, price: 10 });
  L.createBuild(l, { name: 'bad', partIds: [p.id] });
  assert.throws(() => L.setListPrice(l, 1, 100), /Refusing to list/);
  assert.equal(L.setListPrice(l, 1, 100, { force: true }).build.listPrice, 100);
});

test('recordTest stores stress result and fps', () => {
  const l = seeded();
  L.createBuild(l, { name: 'one', partIds: [1] });
  L.recordTest(l, 1, { stress: 'pass', fps: L.parseFps('GTA=55, Fortnite=70') });
  assert.equal(l.builds[0].tests.stress, 'pass');
  assert.deepEqual(l.builds[0].tests.fps, { GTA: 55, Fortnite: 70 });
  assert.throws(() => L.recordTest(l, 1, { stress: 'maybe' }), /pass.*fail/);
  assert.throws(() => L.parseFps('GTA'), /Bad fps entry/);
});

test('report: profit, margin, days to sell and shared overhead allocation', () => {
  const l = seeded();
  L.createBuild(l, { name: 'one', partIds: [1, 2, 3, 4, 5, 6, 7], date: '2026-12-02' }); // parts cost 230
  L.addOverhead(l, { description: 'Thermal paste', cost: 6, date: '2026-12-02' }); // shared
  L.addOverhead(l, { description: 'Fuel', cost: 4, buildId: 1, date: '2026-12-10' }); // direct
  L.sellBuild(l, 1, { price: 400, fees: 20, date: '2026-12-12' });
  const r = L.report(l);
  const row = r.rows[0];
  assert.equal(row.cost, 240); // 230 + 4 + 6
  assert.equal(row.profit, 140); // 400 - 20 - 240
  assert.equal(row.margin, 140 / 400);
  assert.equal(row.daysToSell, 10);
  assert.equal(r.totals.profit, 140);
});

test('shared overhead is split across sold builds only', () => {
  const l = L.emptyLedger();
  for (const name of ['a', 'b']) {
    const p = L.addPart(l, { type: 'cpu', model: name, price: 50, date: '2026-12-01' });
    L.createBuild(l, { name, partIds: [p.id], date: '2026-12-01' });
  }
  L.addOverhead(l, { description: 'Zip ties', cost: 10, date: '2026-12-01' });
  L.sellBuild(l, 1, { price: 100, date: '2026-12-02' });
  assert.equal(L.report(l).rows[0].cost, 60); // all 10 lands on the only sold build
  L.sellBuild(l, 2, { price: 100, date: '2026-12-03' });
  assert.deepEqual(L.report(l).rows.map((r) => r.cost), [55, 55]);
});

test('cannot sell twice, before creation, or with bad numbers', () => {
  const l = seeded();
  L.createBuild(l, { name: 'one', partIds: [1], date: '2026-12-05' });
  assert.throws(() => L.sellBuild(l, 1, { price: 50, date: '2026-12-01' }), /before the build/);
  assert.throws(() => L.sellBuild(l, 1, { price: 'abc' }), /non-negative/);
  L.sellBuild(l, 1, { price: 50, date: '2026-12-06' });
  assert.throws(() => L.sellBuild(l, 1, { price: 50 }), /already sold/);
});

test('scrapping: only in-stock parts, and reported as write-offs', () => {
  const l = seeded();
  L.createBuild(l, { name: 'one', partIds: [1] });
  assert.throws(() => L.scrapPart(l, 1), /installed/);
  L.scrapPart(l, 2);
  assert.equal(L.report(l).writeOffs, 30);
  assert.equal(L.stock(l).partsInStock, 5);
});

test('stock summarises in-stock parts and unsold builds', () => {
  const l = seeded();
  L.createBuild(l, { name: 'one', partIds: [1, 2] });
  const s = L.stock(l);
  assert.equal(s.partsInStock, 5);
  assert.equal(s.partsValue, 160);
  assert.equal(s.unsoldBuilds[0].cost, 70);
  assert.equal(s.byType.ram.count, 2);
});

test('ownBuildBudget uses real part prices against the guide splits', () => {
  const l = seeded();
  L.createBuild(l, { name: 'mine', partIds: [1, 2, 3, 4, 5, 6, 7] });
  const r = L.ownBuildBudget(l, 1, 460);
  assert.equal(r.total, 230);
  assert.equal(r.remaining, 230);
  assert.equal(r.check.rows[0].spend, 35); // gpu
  assert.equal(r.check.rows[1].spend, 90); // cpu + board + 2 ram
  assert.equal(L.ownBuildBudget(l, 1, 200).overBudget, true);
});

test('compareOptions ranks by cash plus valued time', () => {
  const rows = L.compareOptions(['used combo=80', 'build myself=40:3', 'builder=60'], 10);
  assert.deepEqual(rows.map((r) => r.name), ['builder', 'build myself', 'used combo']);
  assert.equal(rows[0].extraVsBest, 0);
  assert.equal(rows[1].extraVsBest, 10);
  assert.throws(() => L.compareOptions(['nonsense']), /Bad option/);
});
