# Category What if Implementation Plan

**Goal:** Try out the coming months' spending in a category and see what each does to its average.

**Architecture:** Pure maths in `src/app/utils/what-if.ts`; one sheet component over it; a button in the opened all-time category.

**Spec:** `docs/superpowers/specs/2026-12-18-category-what-if-design.md`. Built in one session (approved: "write it up and build it").

## Global Constraints

- Branch `category-what-if`. Commit only when the user asks. Never delete commented-out code.
- The starting average must equal the category row's. No new Firebase reads.

## Review Focus

- A record that already exists for a future month counts towards that month's minimum. Task 1.
- An aim no month can reach (such as €0) says so instead of counting months forever. Task 1.
- A new month added while an aim is on recalculates it. Task 2.
- Clearing a field, a comma as decimal, or typing below what is spent. Task 2.
- A category without a finished month has no average, so no button. Task 3.

### Task 1: Maths — `what-if.ts`, `what-if.spec.ts`

- `whatIfBase(expenses, category, now?)` → `{ total, count, recorded: Map<'YYYY-MM', number> }`, finished months in `total` and `count`, the rest in `recorded`.
- `planAverages(base, amounts)` → `{ average, change }[]`, whole euros.
- `amountsForAim(base, minimums, aim)` → `number[] | null`; months above the equal share keep their minimum; null when out of reach.
- `monthsToReach(base, minimumAt, aim)` → `number | null`, up to 12.
- `monthKeyAfter(key, months)`.

### Task 2: Sheet content — `components/category-what-if/category-what-if.ts` and spec

### Task 3: Button in `category-breakdown-details.ts`, DESIGN.md, PRODUCT.md, full suite, build, 390px check, fresh review
