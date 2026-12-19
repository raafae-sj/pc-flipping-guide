#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { renderSlip, checkBuildPsu } from '../src/slip.js';
import { assessPsu } from '../src/psu.js';
import { budgetCheck, formatBudget } from '../src/budget.js';

const USAGE = `Usage:
  flip slip <build.json>                       print the purchase slip (warns if the PSU is risky)
  flip psu <brand> <model> [watts] [--no-gpu]  check a PSU against the tier list subset
  flip budget <total> <gpu> <core>             check GPU and CPU/board/RAM/cooler spend against the guide's splits`;

const printPsu = (r) => {
  console.log(`PSU tier ${r.tier} -> ${r.status.toUpperCase()}`);
  r.reasons.forEach((x) => console.log(`  - ${x}`));
};

try {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'slip' && rest[0]) {
    const build = JSON.parse(await readFile(rest[0], 'utf8'));
    const psu = checkBuildPsu(build);
    if (psu && psu.status !== 'ok') {
      console.error('WARNING before you sell this build:');
      console.error(`PSU tier ${psu.tier} (${psu.status})`);
      psu.reasons.forEach((x) => console.error(`  - ${x}`));
      console.error('');
    }
    console.log(renderSlip(build));
    process.exit(psu?.status === 'block' ? 1 : 0);
  } else if (cmd === 'psu' && rest.length >= 2) {
    const noGpu = rest.includes('--no-gpu');
    const [brand, model, watts] = rest.filter((a) => a !== '--no-gpu');
    const r = assessPsu({ brand, model, watts: watts ? Number(watts) : undefined }, { discreteGpu: !noGpu });
    printPsu(r);
    process.exit(r.status === 'block' ? 1 : 0);
  } else if (cmd === 'budget' && rest.length === 3) {
    const [budget, gpu, core] = rest.map(Number);
    console.log(formatBudget(budgetCheck({ budget, gpu, core })));
  } else {
    console.log(USAGE);
    process.exit(cmd ? 2 : 0);
  }
} catch (e) {
  console.error(`Error: ${e.message}`);
  process.exit(2);
}
