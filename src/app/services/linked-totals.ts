/** One linked transaction's share of its trip or grouped one-off. */
export interface LinkedEntry {
  category: string;
  amount: number;
}

/**
 * The change a save makes to a linked adjustment: its `amount` and its per-category
 * `categoryTotals`, keyed by Firestore field path. Pass what the transaction was (null when it is
 * new) and what it becomes (null when it is deleted). Changes that net to nothing are left out.
 */
export function linkedTotalsDelta(
  removed: LinkedEntry | null,
  added: LinkedEntry | null,
): Record<string, number> {
  const delta: Record<string, number> = {};
  const add = (key: string, value: number) => {
    delta[key] = (delta[key] ?? 0) + value;
  };

  if (removed) {
    add('amount', -removed.amount);
    add(`categoryTotals.${removed.category}`, -removed.amount);
  }
  if (added) {
    add('amount', added.amount);
    add(`categoryTotals.${added.category}`, added.amount);
  }

  for (const key of Object.keys(delta)) {
    if (Math.abs(delta[key]) < 0.005) delete delta[key];
  }
  return delta;
}
