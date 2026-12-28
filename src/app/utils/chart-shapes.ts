/** A plain rectangle: a column's lower part, under another segment. */
export function rect(x: number, y: number, w: number, h: number): string {
  if (h <= 0) return '';
  return `M${x},${y}H${x + w}V${y + h}H${x}Z`;
}

/**
 * A column with 4px rounded corners on its data end and a square foot on the baseline.
 * 'up' rounds the top (the column rises from the baseline); 'down' rounds the bottom.
 */
export function column(x: number, y: number, w: number, h: number, direction: 'up' | 'down'): string {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  if (direction === 'up') {
    return [
      `M${x},${y + h}`,
      `V${y + r}`,
      `Q${x},${y} ${x + r},${y}`,
      `H${x + w - r}`,
      `Q${x + w},${y} ${x + w},${y + r}`,
      `V${y + h}`,
      'Z',
    ].join(' ');
  }
  return [
    `M${x},${y}`,
    `V${y + h - r}`,
    `Q${x},${y + h} ${x + r},${y + h}`,
    `H${x + w - r}`,
    `Q${x + w},${y + h} ${x + w},${y + h - r}`,
    `V${y}`,
    'Z',
  ].join(' ');
}
