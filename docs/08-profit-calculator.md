# 8. Estimating profit before you buy: `flip profit`

Use `flip profit` to estimate what you will actually make after purchase costs, upgrades, repairs, travel, postage and selling fees. All amounts are entered in GBP.

```bash
node bin/flip.js profit --buy 220 --sell 350 --parts 25 --travel 8 --fee-rate 12.8
```

Available options:

- `--buy` and `--sell` are required.
- `--parts` covers replacement parts and upgrades.
- `--repairs` covers repair and cleaning costs.
- `--travel` covers collection or travel costs.
- `--postage` covers delivery costs.
- `--other` covers any additional costs.
- `--fee-rate` is the selling-platform fee as a percentage.
- `--fixed-fees` adds any fixed selling fees.

Optional costs and fees default to zero. The report shows estimated net profit or loss, ROI, profit margin and the break-even sale price. Check the actual fee rules for the platform you use before relying on the estimate.

## Estimate vs actuals

- **`flip profit` is the "should I buy this?" tool.** Run it before you commit money. The break-even price tells you the lowest you can sell for without losing money.
- **The [ledger](07-ledger.md) (`flip report`) is the "what did I really make?" tool.** It works from the costs and sale prices you recorded.

The two measure slightly differently: `profit` reports ROI (profit divided by everything you spent) as well as margin, while the ledger reports margin and days to sell.
