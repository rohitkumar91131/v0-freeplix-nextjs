/**
 * Deterministic ordering helper for watchlist items.
 * Items with explicit numeric `order` sort ascending (0, 1, 2, ...).
 * Unordered items (legacy or newly inserted without an order field) sort
 * ahead of ordered items by `addedAt` descending so brand-new additions appear first.
 */
export function sortWatchlistItems<T extends { order?: number; addedAt?: number }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aHas = typeof a.order === 'number' && Number.isFinite(a.order);
    const bHas = typeof b.order === 'number' && Number.isFinite(b.order);
    if (aHas && bHas) {
      if (a.order! !== b.order!) return a.order! - b.order!;
    } else if (aHas !== bHas) {
      return aHas ? 1 : -1;
    }
    return (b.addedAt ?? 0) - (a.addedAt ?? 0);
  });
}

/**
 * Assigns clean sequential `order` indices (0, 1, 2, ...) to an ordered list.
 */
export function withSequentialOrder<T extends { order?: number }>(items: T[]): T[] {
  return items.map((item, index) => ({
    ...item,
    order: index,
  }));
}
