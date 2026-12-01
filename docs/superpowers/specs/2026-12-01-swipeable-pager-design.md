# Swipeable month and trip pager

Date: 2026-12-01. Status: approved 2026-12-01. Size: small change.

## Intent

The pills between the pager's arrows can be scrolled by hand, as well as with the arrows. Today
the row only draws three items at a time, so there is nothing to scroll.

## Decided

- Swiping only looks. The selection and the page below change on a tap, an arrow or a calendar
  pick.
- The highlighted pill may scroll out of view.
- Build it on native scrolling (approach 1), with a year label where the year changes.

## Approaches

1. **Native scrolling strip (picked).** All items in one strip that scrolls sideways and snaps to
   a pill's left edge. It follows the finger with the phone's own momentum. Cost: pill widths and
   scroll position need care so the resting row does not change.
2. **Swipe to page.** Keep three pills and swap in the next three on a swipe. Smallest change, but
   the row does not follow the finger and a long flick moves only three items.
3. **Hand-built drag.** Full control, but it recreates momentum and edge bounce.

## Behaviour

- **At rest** the row looks as it does now: the selected pill with its whole name, up to 60% of
  the strip, and two idle pills sharing the rest. Three items or fewer fill the row and do not
  scroll.
- **Swiped:** idle pills keep that same width, so four or five show once the selected pill is off
  screen, and the last may be cut off.
- **Year label:** a small ink-3 "2025" in the strip before the first pill of an older year. It is
  not a button. If it falls inside the resting row (January selected), the third pill is cut off.
  Trips use the year of their start date.
- **Tap:** selects the pill. The tapped pill must not jump from under the finger when the old
  selected pill shrinks and the new one grows. If it does not fully fit once grown, the strip
  slides just far enough to show it.
- **Arrows** step from the selected item, wherever the strip has been swiped to, and slide the
  strip to the row today's paging rule gives. They are disabled at the ends of the list by
  selection, as now.
- **Calendar:** the pick leads the row, followed by the two before it, as now. The strip slides
  there.
- **Opening the tab** starts in position, with no slide. Slides are instant under reduced motion.

## Constraints

- The page stays locked: no page zoom and no sideways page drag. The strip contains its own
  overscroll. A vertical page scroll that starts on the strip still scrolls the page.
- The strip scrolls horizontally, so it also clips vertically: focus rings must not be cut off.
- The calendar panel stays outside the strip so it is not clipped.
- Screen readers keep the full names and the pressed state. The year label is hidden from them
  because month pills already say their year.
- No commented-out code is removed.

## Non-goals

Selecting by swiping, swiping the page to change month, and the one-offs filters.

## Touches

month-selector.component.ts, adjustment-selector.ts, pill-styles.ts, pager-window.ts, their specs,
and the pager paragraph in DESIGN.md with its sample in .impeccable/design.json. The two selectors
share the scrolling code rather than each having a copy.

## Left to the builder

How pill widths are worked out, how the shared scrolling code is packaged, and how it is tested.
Tap stability, momentum and snapping can only be confirmed on the iPhone, so that check comes
before merging.
