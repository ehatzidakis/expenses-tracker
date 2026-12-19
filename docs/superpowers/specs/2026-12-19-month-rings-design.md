# Month card with two rings: design

Approved 2026-12-19. Size: small change.

## Intent

The month card on Budget › Month shows spent, saved and how the month is going. The owner wants
the two amounts stacked on the left as equals, and two rings on the right in place of the bar, so
budget spent and month gone can be compared at a glance.

## Goals

- Left: "spent this month" over "saved this month", both figures in exactly the same size.
- Right: two concentric rings, both filling clockwise from the top.
  - Outer: budget spent. Ember, and cherry when over budget, like every budget bar.
  - Inner: month gone, today included. Cream, the colour that already marks today on the bars.
- Inside the rings: the date ("Sat 19th", no month name) over the days left. Past months say
  "Closed"; future ones say "Not started" over their length.
- The card takes no more height than the one it replaces, or as little more as possible.

## Non-goals

Changing the maths, the category rows, or the trips and one-offs views.

## Constraints

- Amounts still blur in stealth mode and shrink together when long.
- The "waiting for review" line stays full width at the bottom.
- The rings grow in once over 700ms, as the bar did; reduced motion is respected.
- One spoken description covers both rings.

## Approaches

1. **Two rings, budget outside and month inside (picked).** Comparable at a glance.
2. One ring for budget spent, with the date as text only. Loses month gone.
3. Keep the bar and only restack the amounts. Not what the sketch asks for, and taller.

## Both looks are kept

After trying it on the phone, the owner kept both. The bar version stays as it was, the rings are a
separate component that inherits its inputs and maths, and a switch in Settings, "Rings on the
month card", picks between them. The choice is saved on the device, like stealth mode. Rings show
until someone turns them off.

## Design rule

DESIGN.md bans donut charts, meaning part-of-whole category charts. The rings are progress gauges
and are listed there as the one exception.
