/** How wide an item wants to be. `wide` is two columns when three fit, otherwise half. */
export type Span = 'full' | 'half' | 'wide';

const units = (span: Span, perRow: number) => (span === 'full' ? perRow : span === 'wide' ? Math.min(2, perRow - 1) || 1 : 1);

/**
 * Pack already-filtered items into rows of `perRow` units on a 12-column grid.
 * Rows that end up short stretch their items to fill the row, so a gated item
 * disappearing never leaves a hole and an orphaned half item goes full width.
 */
export function layoutRows<T extends { span?: Span }>(items: readonly T[], perRow: number): { item: T; cols: number }[][] {
  const rows: { item: T; u: number }[][] = [];
  let row: { item: T; u: number }[] = [];
  let used = 0;
  for (const item of items) {
    const u = Math.min(perRow, units(item.span ?? 'half', perRow));
    if (used + u > perRow && row.length) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push({ item, u });
    used += u;
  }
  if (row.length) rows.push(row);

  return rows.map((r) => {
    const total = r.reduce((s, x) => s + x.u, 0);
    let left = 12;
    return r.map((x, i) => {
      const cols = i === r.length - 1 ? left : Math.round((12 * x.u) / total);
      left -= cols;
      return { item: x.item, cols };
    });
  });
}
