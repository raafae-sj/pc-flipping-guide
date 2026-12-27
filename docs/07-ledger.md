# 7. Tracking stock, cost and profit with `flip`

The ledger answers the questions a reseller actually has: *What did I pay? What's sitting in stock? What did each build really make me, after overheads and fees? How long did it take to sell?*

It works for **your own first build too**. A build with no sale price just tracks total spend against your budget.

Everything lives in one file, `data/ledger.json` (or whatever `$FLIP_DATA` points to). It is not committed to git, so your costs stay private. Back it up like any other file.

## The model

- **Part:** type, brand, model, what you paid, source, seller, condition, date, status
  (`in-stock`, `installed`, `sold`, `scrapped`)
- **Build:** a list of parts, test results (stress pass/fail and FPS per game), list price, sale price, fees, sold date
- **Overhead:** thermal paste, cables, fuel and so on. Tie it to one build, or leave it **shared** and it's split equally across your sold builds.

Prices are in pounds. Dates are `YYYY-MM-DD` and default to today.

## A full run through

```bash
# 1. Record parts as you buy them
node bin/flip.js part add --type cpu --brand Intel --model i5-4690K --price 40 --source Marketplace --seller Sam --condition used
node bin/flip.js part add --type gpu --brand MSI --model "RTX 3060" --price 150 --source eBay
node bin/flip.js part add --type motherboard --brand MSI --model "B660M" --price 60 --source eBay
node bin/flip.js part add --type ram --brand Corsair --model "Vengeance 16GB" --price 30 --source eBay
node bin/flip.js part add --type cooler --brand "Cooler Master" --model "212" --price 15 --source eBay
node bin/flip.js part add --type case --brand Fractal --model "Pop Air" --price 40 --source eBay
node bin/flip.js part add --type psu --brand Corsair --model "RMx 750" --watts 750 --price 60 --source eBay

# 2. Group parts into a build (the PSU is checked against the tier list automatically)
node bin/flip.js build create "i5 gaming PC" --parts 1,2,3,4,5,6,7

# 3. Record your tests
node bin/flip.js build test 1 --stress pass --fps "GTA=55,Fortnite=70"

# 4. List it (refused if the PSU is Tier F, unless you pass --force)
node bin/flip.js build list-price 1 350

# 5. Print the slip straight from the build, no retyping
node bin/flip.js build slip 1 --contact "Facebook Messenger" --support-days 7

# 6. Record overheads, then the sale
node bin/flip.js overhead add --desc "Thermal paste" --cost 6
node bin/flip.js sell 1 --price 340 --fees 17

# 7. See where you stand
node bin/flip.js stock
node bin/flip.js report
```

## Commands

| Command | What it does |
|---------|--------------|
| `part add` / `part list` / `part scrap` | Record, view and write off parts |
| `build create` | Group in-stock parts into a build and run the PSU check |
| `build test` | Store stress-test result and FPS numbers |
| `build list-price` | Set the asking price. Blocked for a Tier F PSU |
| `build slip` | Print the purchase slip from the build's parts |
| `build budget <id> <total>` | Own-build mode: spend vs total budget and vs the GPU and CPU/board/RAM/cooler splits |
| `sell` | Record the sale price, fees and date |
| `overhead add` | Record a cost, shared or tied to a build |
| `stock` | Parts on hand, unsold builds, value at cost |
| `report` | Profit, margin and days to sell per build, plus totals |
| `compare` | Buy vs outsource vs build yourself |

## How profit is calculated

```
cost   = parts + overheads for that build + its share of shared overheads
profit = sale price - fees - cost
margin = profit / sale price
```

- Shared overheads are split equally across **sold** builds, so they land on the builds that earned the money.
- Scrapped parts are shown separately as **write-offs** and are not deducted from per-build profit. Count them yourself when judging how you're really doing.

## Buy vs outsource

```bash
node bin/flip.js compare "used combo=80" "separate parts=95" "pay a builder=60" "build myself=40:3" --hourly 10
```

Each option is `name=cash` or `name=cash:hours`. With `--hourly`, your own time is priced in, so building something yourself isn't automatically the cheapest. It works for repairs, 3D printing or anything else, not just PCs.

## Your first own build

```bash
node bin/flip.js build budget 1 800
```

It adds up what you paid for the GPU and for CPU + motherboard + RAM + cooler, and compares them with the splits from [the parts guide](04-parts.md): GPU about 1/4 to 1/3 of the budget, the rest of the core about 1/3 to 2/5. It also shows your total against the budget.
