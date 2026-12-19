import { assessPsu } from './psu.js';

const REQUIRED = ['cpu', 'motherboard', 'ram', 'gpu', 'psu', 'case'];

const DRIVER_LINES = {
  nvidia: 'Install the latest graphics driver from nvidia.com/drivers.',
  amd: 'Install the latest graphics driver from amd.com/support.',
  intel: 'Install the latest graphics driver from intel.com/support.',
};

/** Build the plain-text purchase slip from a build record. Throws if specs are missing. */
export function renderSlip(build) {
  const missing = REQUIRED.filter((k) => !build.specs?.[k]);
  if (missing.length) throw new Error(`Missing specs: ${missing.join(', ')}`);

  const s = build.specs;
  const brand = String(build.gpuBrand ?? '').toLowerCase();
  const driver = DRIVER_LINES[brand] ?? 'Install the latest graphics driver from your GPU maker\'s website.';
  const seller = build.seller ?? {};

  const lines = [
    'Thank you for purchasing this PC! Here\'s some information about it and steps to set it up.',
    '',
    'Computer Specs',
    '',
    `CPU: ${s.cpu}`,
    `Motherboard: ${s.motherboard}`,
    `RAM: ${s.ram}`,
    `Graphics Card: ${s.gpu}`,
    ...(s.storage ? [`Storage: ${s.storage}`] : []),
    `Power Supply: ${s.psu}`,
    `Case: ${s.case}`,
    '',
    'Setup Steps',
    '',
    '1. Boot up the PC and complete Windows setup, creating your account.',
    `2. ${driver}`,
    '',
  ];

  const support = [];
  if (seller.supportDays) support.push(`Sold as tested, with ${seller.supportDays} days of support.`);
  if (seller.contact) support.push(`If you need any assistance, contact me through ${seller.contact}.`);
  lines.push(...support);

  return lines.join('\n').trimEnd() + '\n';
}

/** Run the PSU check for a build record, if it carries structured PSU details. */
export function checkBuildPsu(build) {
  if (!build.psuDetail) return null;
  return assessPsu(build.psuDetail, { discreteGpu: build.discreteGpu !== false, ...build.psuChecks });
}
