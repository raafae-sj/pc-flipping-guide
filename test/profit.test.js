import test from "node:test";
import assert from "node:assert/strict";
import { calculateProfit, formatProfit } from "../src/profit.js";

test("calculates net profit including percentage and fixed fees", () => {
  const result = calculateProfit({
    buy: 200,
    sell: 350,
    parts: 20,
    travel: 10,
    feeRate: 10,
    fixedFees: 2,
  });

  assert.equal(result.totalCostsBeforeFees, 230);
  assert.equal(result.platformFees, 37);
  assert.equal(result.totalCosts, 267);
  assert.equal(result.netProfit, 83);
  assert.equal(result.grossProfit, 150);
  assert.equal(result.profitable, true);
});

test("calculates a loss correctly", () => {
  const result = calculateProfit({ buy: 300, sell: 250, postage: 10 });
  assert.equal(result.netProfit, -60);
  assert.equal(result.profitable, false);
});

test("calculates break-even sale price after percentage fees", () => {
  const result = calculateProfit({ buy: 200, sell: 300, feeRate: 10 });
  assert.equal(result.breakEvenSale, 200 / 0.9);
});

test("rejects missing or invalid required values", () => {
  assert.throws(() => calculateProfit({ sell: 300 }), /buy/);
  assert.throws(() => calculateProfit({ buy: -1, sell: 300 }), /buy/);
  assert.throws(() => calculateProfit({ buy: 100, sell: 300, feeRate: 101 }), /feeRate/);
});

test("formats a readable report", () => {
  const report = formatProfit(calculateProfit({ buy: 100, sell: 200 }));
  assert.match(report, /PC FLIP PROFIT REPORT/);
  assert.match(report, /Net profit/);
  assert.match(report, /Break-even sale price/);
});
