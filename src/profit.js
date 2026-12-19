/**
 * Profit calculator for a PC flip.
 * All money values are in the user's local currency (the guide examples use GBP).
 */
const COST_FIELDS = ["purchase", "parts", "repairs", "travel", "postage", "other"];

function validAmount(value, name) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return value;
}

export function calculateProfit({
  buy,
  sell,
  parts = 0,
  repairs = 0,
  travel = 0,
  postage = 0,
  other = 0,
  feeRate = 0,
  fixedFees = 0,
}) {
  const values = { buy, sell, parts, repairs, travel, postage, other, fixedFees };
  for (const [name, value] of Object.entries(values)) {
    validAmount(value, name);
  }
  if (buy <= 0) throw new Error("buy must be greater than 0");
  if (sell <= 0) throw new Error("sell must be greater than 0");
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate >= 100) {
    throw new Error("feeRate must be at least 0 and less than 100");
  }

  const extraCosts = parts + repairs + travel + postage + other;
  const totalCostsBeforeFees = buy + extraCosts;
  const platformFees = (sell * feeRate) / 100 + fixedFees;
  const totalCosts = totalCostsBeforeFees + platformFees;
  const netProfit = sell - totalCosts;
  const grossProfit = sell - buy;
  const roi = totalCosts > 0 ? (netProfit / totalCosts) * 100 : 0;
  const margin = (netProfit / sell) * 100;
  const breakEvenSale = (totalCostsBeforeFees + fixedFees) / (1 - feeRate / 100);

  return {
    buy,
    sell,
    parts,
    repairs,
    travel,
    postage,
    other,
    extraCosts,
    feeRate,
    fixedFees,
    platformFees,
    totalCostsBeforeFees,
    totalCosts,
    grossProfit,
    netProfit,
    roi,
    margin,
    breakEvenSale,
    profitable: netProfit > 0,
  };
}

const gbp = (amount) => new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
}).format(amount);

export function formatProfit(result) {
  const sign = result.netProfit > 0 ? "+" : "";
  const status = result.netProfit > 0
    ? "PROFIT"
    : result.netProfit < 0
      ? "LOSS"
      : "BREAK-EVEN";

  return [
    "PC FLIP PROFIT REPORT",
    "---------------------",
    `Sale price:             ${gbp(result.sell)}`,
    "",
    "COSTS",
    `PC purchase:            ${gbp(result.buy)}`,
    `Parts / upgrades:       ${gbp(result.parts)}`,
    `Repairs:                ${gbp(result.repairs)}`,
    `Travel / collection:    ${gbp(result.travel)}`,
    `Postage / delivery:     ${gbp(result.postage)}`,
    `Other costs:            ${gbp(result.other)}`,
    `Platform fees:          ${gbp(result.platformFees)}`,
    `Total costs:            ${gbp(result.totalCosts)}`,
    "",
    "RESULT",
    `Gross profit (before extras and fees): ${gbp(result.grossProfit)}`,
    `Net ${status.toLowerCase()}:                 ${sign}${gbp(result.netProfit)}`,
    `Return on investment:  ${result.roi.toFixed(1)}%`,
    `Profit margin:         ${result.margin.toFixed(1)}%`,
    `Break-even sale price: ${gbp(result.breakEvenSale)}`,
    "",
    result.profitable
      ? "This flip is profitable based on the figures entered."
      : result.netProfit < 0
        ? "This flip is currently loss-making based on the figures entered."
        : "This flip breaks even based on the figures entered.",
    "Estimates only: enter all costs and check the actual selling-platform fees.",
  ].join("\n");
}
