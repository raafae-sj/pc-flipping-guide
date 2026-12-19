import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../data/psu-tiers.json', import.meta.url), 'utf8'));
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "SuperNOVA 650 G3" -> "g3", "600B" -> "b", "P750GM" -> "pgm". Watt figures are removed. */
export function seriesKey(model) {
  const noWatts = String(model ?? '').replace(/\d{3,4}\s*w?(?=\D|$)/gi, ' ');
  return norm(noWatts).replace(/^supernova/, '');
}

/** Find the list entry matching brand + model (+ wattage when the entry is wattage-specific). */
export function lookupPsu({ brand, model, watts }) {
  const key = seriesKey(model);
  return (
    data.entries.find(
      (e) =>
        norm(e.brand) === norm(brand) &&
        e.keys.includes(key) &&
        (e.minWatts === undefined || (watts !== undefined && watts >= e.minWatts)) &&
        (e.maxWatts === undefined || (watts !== undefined && watts <= e.maxWatts))
    ) ?? null
  );
}

const SEVERITY = { ok: 0, warn: 1, block: 2 };

/**
 * Assess a PSU for resale.
 *  - Tier A-C: ok.  D: only OK for builds without a discrete GPU.  E: warn.  F: block.
 *  - Not on the checked list: treated as Tier E until looked up (the list's own default).
 *  - Released more than 12 years ago: Tier F.  Sat unused for more than 3 years: Tier E.
 */
export function assessPsu(psu, { discreteGpu = true, releaseYear, storageYears, now = new Date().getFullYear() } = {}) {
  const entry = lookupPsu(psu);
  let tier = entry?.tier ?? 'E';
  let status = 'ok';
  const reasons = [];

  const raise = (s) => {
    if (SEVERITY[s] > SEVERITY[status]) status = s;
  };

  if (!entry) {
    reasons.push('Not on the checked list. Treated as Tier E until you look it up on the full tier list.');
    raise('warn');
  } else if (entry.note) {
    reasons.push(entry.note);
  }

  if (tier === 'F') raise('block');
  if (tier === 'E') raise('warn');
  if (tier === 'D' && discreteGpu) {
    reasons.push('Tier D is only suitable for builds without a discrete GPU.');
    raise('warn');
  }

  if (releaseYear !== undefined && now - releaseYear > 12) {
    tier = 'F';
    reasons.push(`Released ${now - releaseYear} years ago. Anything over 12 years is Tier F on the list.`);
    raise('block');
  }
  if (storageYears !== undefined && storageYears > 3) {
    if (tier < 'E') tier = 'E';
    reasons.push('Unused or stored for over 3 years. Capacitors age quickly when unused, so the list rates it Tier E.');
    raise('warn');
  }

  return { tier, status, reasons, matched: Boolean(entry) };
}
