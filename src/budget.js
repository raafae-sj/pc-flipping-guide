/** Rules of thumb from the guide: GPU 1/4 to 1/3 of budget; CPU+board+RAM+cooler 1/3 to 2/5. */
export const RULES = {
  gpu: { min: 1 / 4, max: 1 / 3, label: 'GPU' },
  core: { min: 1 / 3, max: 2 / 5, label: 'CPU + motherboard + RAM + cooler' },
};

export function budgetCheck({ budget, gpu, core }) {
  if (![budget, gpu, core].every((n) => Number.isFinite(n) && n >= 0) || budget <= 0) {
    throw new Error('budget must be > 0 and gpu/core must be non-negative numbers');
  }
  const rows = Object.entries({ gpu, core }).map(([key, spend]) => {
    const { min, max, label } = RULES[key];
    const share = spend / budget;
    const verdict = share < min ? 'under' : share > max ? 'over' : 'within';
    return { key, label, spend, share, min, max, verdict, range: [budget * min, budget * max] };
  });
  const remaining = budget - gpu - core;
  return { budget, rows, remaining, overBudget: remaining < 0 };
}

export function formatBudget(result) {
  const pct = (n) => `${(n * 100).toFixed(0)}%`;
  const money = (n) => n.toFixed(0);
  const lines = result.rows.map(
    (r) =>
      `${r.verdict === 'within' ? '✓' : '!'} ${r.label}: ${money(r.spend)} (${pct(r.share)}), target ${pct(r.min)}-${pct(r.max)} = ${money(r.range[0])}-${money(r.range[1])} -> ${r.verdict}`
  );
  lines.push(`Left for case, PSU, storage and extras: ${money(result.remaining)}${result.overBudget ? '  (OVER BUDGET)' : ''}`);
  return lines.join('\n');
}
