# Category What if: design

Approved 2026-12-18. Size: small change.

## Intent

While browsing Overview › All time, the owner sees a category's monthly average, such as
"€206 (+€17)", and wonders what the coming months would have to look like to bring it down, or
what spending €50, then €100, then nothing would do to it. What if answers both.

## Goals

- A "What if" button inside an opened category in Overview › All time opens a sheet with a plan:
  one row per month, starting with the current one.
- Each row has an amount, the average once that month ends, and the change that month alone makes.
  The change means the same as the bracket on the category row.
- Amounts are typed, or moved to the next €10 with − and +. Everything updates at once.
- A month can't go below what is already recorded for it. The current month starts there.
- "Add a month" copies the amount above it, up to 12 months. The last month can be removed.
- A closing line gives the average at the end and how it compares with now.
- **Aim for** works backwards: pick the budget, the average from before the last month raised it, or
  a typed amount, and the listed months get the equal amount needed, in whole euros rounded down.
  It is recalculated when a month is added or removed, and ends when an amount is changed by hand.
- If the aim can't be met in the listed months, they drop to the lowest possible, with a line saying
  what that reaches and how many months it takes at least.

## Non-goals

Saving plans, changing budgets or real numbers, and planning several categories together.

## Constraints

- Same maths as the category row: finished months only, whole euros. No new Firebase reads.
- Clearing the aim brings back the amounts typed before it.
- Amounts follow stealth mode. Page zoom stays locked. Targets are at least 44px.

## Approaches

1. **A sheet opened from the category (picked).** The question comes up while looking at a category.
2. A fourth Overview tab. Only worth it for planning several categories at once.
