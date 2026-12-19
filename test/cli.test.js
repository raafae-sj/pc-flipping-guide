import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadLedger, saveLedger } from '../src/store.js';
import { emptyLedger } from '../src/ledger.js';
import { parseArgs } from '../src/args.js';

const cli = new URL('../bin/flip.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let dir, file;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'flip-'));
  file = join(dir, 'ledger.json');
});
after(() => rmSync(dir, { recursive: true, force: true }));

const run = (...args) => spawnSync('node', [cli, ...args], { env: { ...process.env, FLIP_DATA: file }, encoding: 'utf8' });

test('parseArgs separates positionals and flags', () => {
  const { positional, flags } = parseArgs(['build', 'create', 'My PC', '--parts', '1,2', '--force']);
  assert.deepEqual(positional, ['build', 'create', 'My PC']);
  assert.deepEqual(flags, { parts: '1,2', force: true });
});

test('store: missing file gives an empty ledger, save/load round-trips, junk is rejected', () => {
  const p = join(dir, 'store.json');
  assert.deepEqual(loadLedger(p), emptyLedger());
  const l = emptyLedger();
  l.nextId.part = 7;
  saveLedger(l, p);
  assert.equal(loadLedger(p).nextId.part, 7);
  assert.equal(existsSync(p + '.tmp'), false); // atomic write leaves no temp file
  saveLedger({ nope: true }, join(dir, 'junk.json'));
  assert.throws(() => loadLedger(join(dir, 'junk.json')), /not a valid ledger/);
});

test('end to end: buy, build, test, list, sell, report', () => {
  const add = (type, model, price, extra = []) =>
    run('part', 'add', '--type', type, '--model', model, '--price', String(price), '--date', '2026-12-01', ...extra);
  assert.equal(add('cpu', 'Ryzen 5 3600', 70).status, 0);
  assert.equal(add('psu', 'RMx 650', 60, ['--brand', 'Corsair', '--watts', '650']).status, 0);

  const created = run('build', 'create', 'Ryzen box', '--parts', '1,2', '--date', '2026-12-02');
  assert.equal(created.status, 0);
  assert.match(created.stdout, /PSU tier A -> OK/);

  assert.equal(run('build', 'test', '1', '--stress', 'pass', '--fps', 'GTA=60').status, 0);
  assert.equal(run('build', 'list-price', '1', '300').status, 0);
  assert.equal(run('sell', '1', '--price', '280', '--fees', '10', '--date', '2026-12-09').status, 0);

  const rep = run('report');
  assert.equal(rep.status, 0);
  assert.match(rep.stdout, /£140\.00/); // 280 - 10 - 130 cost
  assert.match(rep.stdout, /7d/);
  assert.ok(JSON.parse(readFileSync(file, 'utf8')).builds[0].soldDate);
});

test('errors exit non-zero with a message and leave the ledger untouched', () => {
  const before = readFileSync(file, 'utf8');
  const r = run('part', 'add', '--type', 'cpu', '--model', 'x', '--price', 'abc');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /non-negative/);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.equal(run('nonsense').status, 2);
});

test('a Tier F PSU is refused at listing and exits non-zero for slips', () => {
  const add = (type, model, extra = []) =>
    run('part', 'add', '--type', type, '--model', model, '--price', '10', '--date', '2026-12-01', ...extra);
  add('psu', 'N1', ['--brand', 'EVGA', '--watts', '500']); // part 3
  add('cpu', 'Test CPU');
  add('motherboard', 'Test board');
  add('ram', '8GB DDR4');
  add('gpu', 'GTX 1050', ['--brand', 'Nvidia']);
  add('case', 'Test case');
  assert.equal(run('build', 'create', 'Bad PSU', '--parts', '3,4,5,6,7,8', '--date', '2026-12-02').status, 0);

  const listed = run('build', 'list-price', '2', '100');
  assert.equal(listed.status, 2);
  assert.match(listed.stderr, /Refusing to list/);

  const slip = run('build', 'slip', '2');
  assert.equal(slip.status, 1);
  assert.match(slip.stderr, /PSU tier F -> BLOCK/);
  assert.match(slip.stdout, /Graphics Card: Nvidia GTX 1050/);

  assert.equal(run('build', 'list-price', '2', '100', '--force').status, 0);
});

test('profit: estimates a flip and rejects bad input', () => {
  const ok = run('profit', '--buy', '220', '--sell', '350', '--parts', '25', '--travel', '8', '--fee-rate', '12.8');
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /Platform fees:\s+£44\.80/);
  assert.match(ok.stdout, /Net profit:\s+\+£52\.20/);
  assert.match(ok.stdout, /Break-even sale price: £290\.14/);

  assert.match(run('profit', '--sell', '350').stderr, /requires both --buy and --sell/);
  assert.match(run('profit', '--buy', 'abc', '--sell', '350').stderr, /must be a number/);
  assert.match(run('profit', '--buy', '100', '--sell', '200', '--bogus', '1').stderr, /Unknown profit option: --bogus/);
  assert.match(run('profit', '--buy', '100', '--sell').stderr, /Missing value for --sell/);
  assert.match(run('profit', '220', '350').stderr, /options only/);
  assert.equal(run('profit', '--buy', '100', '--sell', '200', '--fee-rate', '100').status, 2);
});

test('profit: a losing flip is reported as a loss', () => {
  const r = run('profit', '--buy', '300', '--sell', '250', '--postage', '10');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /loss-making/);
});
