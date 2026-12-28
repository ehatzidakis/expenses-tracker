# Electricity usage

Date: 2026-12-28 · Status: agreed; built for Firestore, tested with a private local copy · Size: project

## Why

The app already holds the electricity expenses, but only as my share in euros. The user also keeps
kWh, billing dates, provider and program on paper, and wants a clear view of power use over the
years and of what each provider and program really cost.

## Goals

- An Electricity page with headline figures, a chart, comparisons and the list of bills.
- Older bills are included even though the app has no expenses for those months.
- Provider **and program** are kept for every bill.
- Bills can be added, edited, deleted and exported.

## Non-goals (for now)

- Linking a bill to a transaction. The form only offers the last electricity expense's total.
- Going live. The database rule has to be in the console first.

## Anti-goals

- Changing any month, budget, average or Splitz figure. No existing service reads the bills.
- Real figures in the repository, which is publicly readable. Tests use made-up bills.

## Approaches

- **A. Own page behind the Energy row, own data (picked).** No new tab; the bills stay independent.
- **B. Extra fields on electricity transactions.** One entry point, but transactions hold my share,
  belong to a month, and don't exist for older bills. Dropped.
- **C. A sixth tab.** Too prominent for something opened about once a month. Dropped.

## Data

`ElectricityBill`: `from`, `to` (ISO dates as printed), `kwh`, `powerCost` (energy only, or null),
`totalCost` (the whole bill, or null), `provider`, `program`. All are whole-household figures.

- **Days are worked out, never stored.** The last day counts, unless another bill starts that day:
  one provider prints the shared day on both bills, the other doesn't.
- **Missing prices** are left out of price averages, never counted as zero.
- **Where it lives:** the `electricityBills` collection, owner only. The rule is in
  `firestore.rules`, marked as not live yet. Saves bump the sync marker like every other save.
- **Test copy:** until the rule is live, the local dev server reads
  `scripts/data-fix/electricity-bills.json` (git-ignored) instead. Changes made there stay in that
  browser, and the page says so. A production build contains neither the file nor its figures.
- **Moving in:** a local script writes the JSON file's bills to Firestore once, after the rule is in.

## The page

Opened by tapping **Energy** in Overview › Typical costs; Back returns there. Top to bottom:

1. **Headline:** kWh per day and power price per kWh over the last 12 months (the 365 days ending
   with the newest bill), each with its change from the 12 months before when those are covered.
2. **Chart:** one column per bill, switched between **kWh** (per day), **Cost** and **€/kWh**
   (power only). Columns are coloured by provider with a key. Cost stacks power and other charges
   by strength of the same colour. Tapping a column shows that bill's details above the chart.
3. **By year:** kWh, average per day and total cost. A bill crossing New Year is split by its days.
   A year without full coverage says which dates it covers.
4. **By program:** one row per provider and program: dates, bills, power €/kWh, whole-bill €/kWh and
   kWh per day.
5. **Bills:** newest first, with dates, days, kWh, power and total.
6. **Logged expenses:** the list the Energy row opens today, so nothing is lost. Labelled as
   my share, since the rest of the page is the whole household.

**Adding and editing** happen in a bottom sheet: "Add bill" at the top of the page, or a tap on a
bill. A new bill starts the day after the last one, with the same provider and program. A bill may
share one boundary day with its neighbour but not overlap it further.

Euro figures blur in stealth mode. The kiosk has no route to the page.

## Look

DESIGN.md applies. Two new chart colours tell providers apart, blue `#6a94dc` and plum `#b5688f`;
they pass the colour-blind and contrast checks on the walnut ground and avoid the no-yellow rule.
A provider keeps its colour everywhere, and names always sit beside it.

## Left to the builder

Exact spacing, the empty state's wording, and whether the bills list is paged.
