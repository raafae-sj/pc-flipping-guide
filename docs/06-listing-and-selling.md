# 6. Listing and selling

## Marketing

1. Take **high-quality photos in good lighting**, with and without the side panel on.
2. Write out the **full specs**, and include benchmark numbers and what it can handle.
3. Most buyers want a gaming PC, so market it as one.
4. Price against **similarly specced** PCs that are actually selling.
5. Include information your customers care about.
6. Reply professionally: full sentences, no abbreviations.
7. Follow up politely. A friendly reminder is fine.
8. Be friendly and answer questions in detail.

## At the meetup

1. Agree the time and place, then arrive a few minutes early.
2. Be ready for the common questions:
   - Specs
   - Upgradability ("could I replace parts for a specific use?")
   - Seeing inside: take the side panel off
3. Answer professionally, thank them, and **count the money**.
4. Tell them you're happy to help with any issues afterwards.
5. **No negotiating at the meetup.** The price is the price you agreed.

## The purchase slip

Give every buyer a slip with the full specs and setup steps, so they can set the PC up and so they have a record of what they bought.

Generate it from a build in your [ledger](07-ledger.md) with `flip build slip <id>`, or from a standalone build file so you never retype specs:

```
node bin/flip.js slip examples/build-ryzen-3600.json
```

The generator checks the PSU first and warns you if it's Tier E or lower, and exits with code 1 for a Tier F PSU so a script can stop before the build is listed.

## Support and returns

Say clearly on the slip what you're offering, for example how many days of support. Set `seller.supportDays` and `seller.contact` in the build file and they're printed for you. If you sell regularly in the UK, check what consumer law means for you as a trader rather than as a private seller.
