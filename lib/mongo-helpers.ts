/**
 * Builds a MongoDB filter matching a user's media item regardless of whether
 * `id` was historically stored as a number or string.
 */
export function buildMediaItemFilter(
  userId: string,
  id: number | string,
  type?: string
): Record<string, unknown> {
  const numericId = Number(id);
  const idVariants: (number | string)[] = Number.isFinite(numericId)
    ? Array.from(new Set<number | string>([numericId, String(numericId)]))
    : [id];

  const filter: Record<string, unknown> = {
    userId,
    id: idVariants.length > 1 ? { $in: idVariants } : idVariants[0],
  };

  if (type === 'movie' || type === 'tv') {
    filter.type = type;
  }

  return filter;
}

export function normalizeMediaId(id: number | string): number | string {
  const numericId = Number(id);
  return Number.isFinite(numericId) ? numericId : id;
}
