# pc-flipping-guide

![CI](https://github.com/raafae-sj/pc-flipping-guide/actions/workflows/ci.yml/badge.svg)

A practical guide to **buying parts, building, testing and selling PCs**, written from my own experience flipping PCs. It also works as a guide for building your very first PC for yourself.

It comes with three small command-line tools (plain Node.js, no dependencies) that automate the boring and risky parts:

| Tool | What it does |
|------|--------------|
| `flip slip` | Generates the purchase slip from a build file, so you never retype specs |
| `flip psu` | Checks a power supply against a PSU tier list before you sell it |
| `flip budget` | Checks your GPU and CPU/board/RAM/cooler spend against the guide's budget splits |

## The guide

1. [Basics: terms, workloads, where to learn performance](docs/01-basics.md)
2. [Budget and risk](docs/02-budget.md)
3. [Sourcing and securing deals](docs/03-sourcing.md)
4. [What to look for in each part](docs/04-parts.md)
5. [Testing](docs/05-testing.md)
6. [Listing and selling](docs/06-listing-and-selling.md)

## Try the tools

Needs Node.js 18 or newer.

```bash
git clone https://github.com/raafae-sj/pc-flipping-guide.git
cd pc-flipping-guide

# Print a purchase slip (warns if the PSU is a risk)
node bin/flip.js slip examples/build-i5-4690k.json

# Check a PSU. Exit code 1 means "do not sell this"
node bin/flip.js psu EVGA N1 500

# Does a 900 build with 300 on the GPU and 270 on CPU+board+RAM+cooler follow the splits?
node bin/flip.js budget 900 300 270

npm test
```

A build file looks like [this](examples/build-i5-4690k.json): specs for the slip, optional PSU details for the check, and your support line.

## About the PSU data

`data/psu-tiers.json` is a **small hand-picked subset** of the [Cultists Network PSU Tier List](https://cultists.network/140/psu-tier-list/) (rev. 17.0g), shared under its CC BY-NC-SA 4.0 licence. See [data/LICENSE-psu-data.md](data/LICENSE-psu-data.md). The full list, its footnotes and newer revisions are the authority. A PSU that isn't in the subset is treated as Tier E until you look it up.

## Licence

Code and guide text: MIT. PSU data: CC BY-NC-SA 4.0 (see above).

## Author

Raafae Saeed-Jaan · raafae@raafaeindustries.com · [LinkedIn](https://linkedin.com/in/raafae-sj)
