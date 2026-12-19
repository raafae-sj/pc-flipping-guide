import { partLabel, getPart } from './ledger.js';

const pad = (s, n) => String(s ?? '').padEnd(n);
const money = (n) => (n === null || n === undefined ? '-' : `${n < 0 ? '-' : ''}£${Math.abs(n).toFixed(2)}`);
const pct = (n) => `${(n * 100).toFixed(1)}%`;

export function formatParts(parts) {
  if (!parts.length) return 'No parts.';
  const rows = parts.map((p) => [p.id, p.type, partLabel(p), money(p.buyPrice), p.source, p.condition, p.status + (p.buildId ? ` (build ${p.buildId})` : '')]);
  return table(['ID', 'TYPE', 'PART', 'PAID', 'SOURCE', 'COND', 'STATUS'], rows);
}

export function formatBuilds(l) {
  if (!l.builds.length) return 'No builds.';
  const rows = l.builds.map((b) => [
    b.id,
    b.name,
    b.partIds.length,
    money(b.partIds.reduce((a, id) => a + getPart(l, id).buyPrice, 0)),
    b.tests.stress ?? 'untested',
    money(b.listPrice),
    b.soldDate ? `sold ${money(b.salePrice)}` : 'unsold',
  ]);
  return table(['ID', 'NAME', 'PARTS', 'COST', 'STRESS', 'LISTED', 'STATE'], rows);
}

export function formatStock(s) {
  const lines = [`Parts in stock: ${s.partsInStock} (worth ${money(s.partsValue)} at cost)`];
  for (const [type, v] of Object.entries(s.byType)) lines.push(`  ${pad(type, 12)} ${v.count} x, ${money(v.value)}`);
  lines.push('', `Unsold builds: ${s.unsoldBuilds.length} (${money(s.unsoldBuildsCost)} at cost)`);
  s.unsoldBuilds.forEach((b) => lines.push(`  #${b.id} ${b.name}: cost ${money(b.cost)}, listed ${money(b.listPrice)}, ${b.tested ?? 'untested'}`));
  return lines.join('\n');
}

export function formatReport(r) {
  if (!r.rows.length) {
    return 'No sold builds yet.' + (r.unallocatedOverheads ? `\nShared overheads so far: ${money(r.unallocatedOverheads)}` : '');
  }
  const rows = r.rows.map((x) => [x.id, x.name, money(x.cost), money(x.revenue), money(x.fees), money(x.profit), pct(x.margin), `${x.daysToSell}d`]);
  const t = r.totals;
  return [
    table(['ID', 'BUILD', 'COST', 'SOLD FOR', 'FEES', 'PROFIT', 'MARGIN', 'TO SELL'], rows),
    '',
    `Builds sold: ${t.builds}   Revenue: ${money(t.revenue)}   Profit: ${money(t.profit)}   Margin: ${pct(t.margin)}   Avg days to sell: ${t.avgDaysToSell}`,
    `Scrapped parts (write-offs, not deducted above): ${money(r.writeOffs)}`,
  ].join('\n');
}

export function formatCompare(rows, hourly) {
  const out = rows.map((r) => [r.name, money(r.cost), r.hours ? `${r.hours}h` : '-', money(r.total), r.extraVsBest ? `+${money(r.extraVsBest)}` : 'cheapest']);
  return table(['OPTION', 'CASH', 'YOUR TIME', hourly ? `TOTAL @ ${money(hourly)}/h` : 'TOTAL', 'VS BEST'], out);
}

export function formatPsu(psu) {
  return [`PSU tier ${psu.tier} -> ${psu.status.toUpperCase()}`, ...psu.reasons.map((x) => `  - ${x}`)].join('\n');
}

function table(headers, rows) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length)));
  const line = (cells) => cells.map((c, i) => pad(c, widths[i])).join('  ').trimEnd();
  return [line(headers), ...rows.map(line)].join('\n');
}
