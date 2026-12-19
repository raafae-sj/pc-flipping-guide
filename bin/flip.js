#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseArgs } from '../src/args.js';
import { renderSlip, checkBuildPsu } from '../src/slip.js';
import { assessPsu } from '../src/psu.js';
import { budgetCheck, formatBudget } from '../src/budget.js';
import { calculateProfit, formatProfit } from '../src/profit.js';
import { loadLedger, saveLedger } from '../src/store.js';
import * as L from '../src/ledger.js';
import { formatParts, formatBuilds, formatStock, formatReport, formatCompare, formatPsu } from '../src/report-format.js';

const USAGE = `flip: PC flipping and building toolkit

Checks (no ledger needed)
  flip psu <brand> <model> [watts] [--no-gpu]   check a PSU against the tier list subset
  flip budget <total> <gpu> <core>              check spend against the guide's budget splits
  flip slip <build.json>                        print a purchase slip from a build file
  flip compare "<name>=<cost>[:<hours>]" ... [--hourly 10]   buy vs outsource vs build yourself
  flip profit --buy 220 --sell 350 [--parts 25 --repairs 0 --travel 8 --postage 0 --other 0
              --fee-rate 12.8 --fixed-fees 0]   estimate profit, ROI, margin and break-even price BEFORE you buy

Ledger (stored in data/ledger.json, or the file named in $FLIP_DATA)
  flip part add --type cpu --model i5-4690K --price 40 [--brand Intel --source Marketplace
                --seller Sam --condition used --date 2026-12-01 --watts 600 --release-year 2014]
  flip part list [--status in-stock|installed|sold|scrapped]
  flip part scrap <partId>
  flip build create <name> --parts 1,2,3
  flip build list
  flip build test <buildId> [--stress pass|fail] [--fps "GTA=60,Fortnite=90"]
  flip build list-price <buildId> <price> [--force]
  flip build slip <buildId> [--contact "Facebook Messenger"] [--support-days 7]
  flip build budget <buildId> <totalBudget>     first-own-build mode: spend vs budget and splits
  flip sell <buildId> --price 350 [--fees 10 --date 2026-12-19]
  flip overhead add --desc "Thermal paste" --cost 6 [--build <buildId>]
  flip stock
  flip report

Prices are in pounds. Dates are YYYY-MM-DD (default: today).`;

const { positional, flags } = parseArgs(process.argv.slice(2));
const [cmd, sub, ...rest] = positional;
const needs = (v, what) => {
  if (v === undefined) throw new Error(`Missing ${what}. Run "flip" with no arguments for usage.`);
  return v;
};

/** Run a ledger change: load, apply, save, print. */
function mutate(fn) {
  const ledger = loadLedger();
  const out = fn(ledger);
  saveLedger(ledger);
  return out;
}

try {
  let exit = 0;

  if (!cmd || cmd === 'help' || flags.help) {
    console.log(USAGE);
  } else if (cmd === 'psu') {
    const args = [sub, ...rest];
    const [brand, model, watts] = args;
    needs(model, 'brand and model');
    const r = assessPsu({ brand, model, watts: watts ? Number(watts) : undefined }, { discreteGpu: !flags['no-gpu'] });
    console.log(formatPsu(r));
    exit = r.status === 'block' ? 1 : 0;
  } else if (cmd === 'budget') {
    const [budget, gpu, core] = [sub, ...rest].map(Number);
    console.log(formatBudget(budgetCheck({ budget, gpu, core })));
  } else if (cmd === 'slip') {
    const build = JSON.parse(await readFile(needs(sub, 'build file'), 'utf8'));
    const psu = checkBuildPsu(build);
    if (psu && psu.status !== 'ok') console.error(`WARNING before you sell this build:\n${formatPsu(psu)}\n`);
    console.log(renderSlip(build));
    exit = psu?.status === 'block' ? 1 : 0;
  } else if (cmd === 'profit') {
    if (positional.length > 1) throw new Error('profit takes options only, e.g. --buy 220 --sell 350');
    const optionMap = {
      buy: 'buy', sell: 'sell', parts: 'parts', repairs: 'repairs', travel: 'travel',
      postage: 'postage', other: 'other', 'fee-rate': 'feeRate', 'fixed-fees': 'fixedFees',
    };
    const unknown = Object.keys(flags).filter((k) => !(k in optionMap));
    if (unknown.length) throw new Error(`Unknown profit option: --${unknown[0]}`);
    const values = {};
    for (const [flag, key] of Object.entries(optionMap)) {
      if (flags[flag] === undefined) continue;
      if (flags[flag] === true) throw new Error(`Missing value for --${flag}`);
      const n = Number(flags[flag]);
      if (!Number.isFinite(n)) throw new Error(`--${flag} must be a number`);
      values[key] = n;
    }
    if (values.buy === undefined || values.sell === undefined) throw new Error('profit requires both --buy and --sell');
    console.log(formatProfit(calculateProfit(values)));
  } else if (cmd === 'compare') {
    const hourly = flags.hourly ? Number(flags.hourly) : 0;
    console.log(formatCompare(L.compareOptions([sub, ...rest].filter(Boolean), hourly), hourly));
  } else if (cmd === 'part' && sub === 'add') {
    const p = mutate((l) =>
      L.addPart(l, {
        type: flags.type, brand: flags.brand, model: flags.model, price: flags.price, source: flags.source,
        seller: flags.seller, condition: flags.condition, date: flags.date,
        watts: flags.watts, releaseYear: flags['release-year'], storageYears: flags['storage-years'],
      })
    );
    console.log(`Added part #${p.id}: ${L.partLabel(p)} (${p.type}) paid £${p.buyPrice.toFixed(2)}`);
  } else if (cmd === 'part' && sub === 'list') {
    const parts = loadLedger().parts.filter((p) => (flags.status ? p.status === flags.status : true));
    console.log(formatParts(parts));
  } else if (cmd === 'part' && sub === 'scrap') {
    const p = mutate((l) => L.scrapPart(l, needs(rest[0], 'part id')));
    console.log(`Scrapped part #${p.id}: ${L.partLabel(p)} (£${p.buyPrice.toFixed(2)} written off)`);
  } else if (cmd === 'build' && sub === 'create') {
    const name = needs(rest[0], 'build name');
    const ids = String(needs(flags.parts === true ? undefined : flags.parts, '--parts 1,2,3')).split(',').map((s) => s.trim());
    const { build, psu } = mutate((l) => L.createBuild(l, { name, partIds: ids, date: flags.date }));
    console.log(`Created build #${build.id}: ${build.name} with ${build.partIds.length} parts`);
    if (psu) console.log(formatPsu(psu));
    else console.log('No PSU part in this build yet, so no PSU check was run.');
  } else if (cmd === 'build' && sub === 'list') {
    console.log(formatBuilds(loadLedger()));
  } else if (cmd === 'build' && sub === 'test') {
    const b = mutate((l) =>
      L.recordTest(l, needs(rest[0], 'build id'), {
        stress: flags.stress === true ? undefined : flags.stress,
        fps: flags.fps && flags.fps !== true ? L.parseFps(flags.fps) : undefined,
      })
    );
    console.log(`Build #${b.id} tests: stress ${b.tests.stress ?? 'not run'}; FPS ${JSON.stringify(b.tests.fps)}`);
  } else if (cmd === 'build' && sub === 'list-price') {
    const { build, psu } = mutate((l) => L.setListPrice(l, needs(rest[0], 'build id'), needs(rest[1], 'price'), { force: Boolean(flags.force) }));
    console.log(`Build #${build.id} listed at £${build.listPrice.toFixed(2)}`);
    if (psu && psu.status !== 'ok') console.log(`Note:\n${formatPsu(psu)}`);
  } else if (cmd === 'build' && sub === 'slip') {
    const supportDays = flags['support-days'] && flags['support-days'] !== true ? Number(flags['support-days']) : undefined;
    const contact = flags.contact && flags.contact !== true ? flags.contact : undefined;
    const l = loadLedger();
    const b = L.getBuild(l, needs(rest[0], 'build id'));
    const psu = L.buildPsuCheck(l, b);
    if (psu && psu.status !== 'ok') console.error(`WARNING before you sell this build:\n${formatPsu(psu)}\n`);
    console.log(L.buildSlip(l, b.id, { contact, supportDays }));
    exit = psu?.status === 'block' ? 1 : 0;
  } else if (cmd === 'build' && sub === 'budget') {
    const r = L.ownBuildBudget(loadLedger(), needs(rest[0], 'build id'), Number(needs(rest[1], 'total budget')));
    console.log(formatBudget(r.check));
    console.log(`Total spent: £${r.total.toFixed(2)}; ${r.overBudget ? 'OVER budget by' : 'left in budget:'} £${Math.abs(r.remaining).toFixed(2)}`);
  } else if (cmd === 'sell') {
    const b = mutate((l) => L.sellBuild(l, needs(sub, 'build id'), { price: flags.price, fees: flags.fees ?? 0, date: flags.date }));
    console.log(`Build #${b.id} sold for £${b.salePrice.toFixed(2)} on ${b.soldDate}. Run "flip report" for profit.`);
  } else if (cmd === 'overhead' && sub === 'add') {
    const o = mutate((l) => L.addOverhead(l, { description: flags.desc, cost: flags.cost, buildId: flags.build, date: flags.date }));
    console.log(`Added overhead #${o.id}: ${o.description} £${o.cost.toFixed(2)}${o.buildId ? ` (build ${o.buildId})` : ' (shared across sold builds)'}`);
  } else if (cmd === 'stock') {
    console.log(formatStock(L.stock(loadLedger())));
  } else if (cmd === 'report') {
    console.log(formatReport(L.report(loadLedger())));
  } else {
    console.error(`Unknown command: ${positional.join(' ')}\n`);
    console.error(USAGE);
    exit = 2;
  }
  process.exit(exit);
} catch (e) {
  console.error(`Error: ${e.message}`);
  process.exit(2);
}
