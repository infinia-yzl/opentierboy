export function skippedLast(queue: readonly string[], skipped: readonly string[]): string[] {
  const inQueue = new Set(queue);
  const moved = skipped.filter(id => inQueue.has(id));
  const later = new Set(moved);
  return [...queue.filter(id => !later.has(id)), ...moved];
}

export function withSkip(skipped: readonly string[], id: string): string[] {
  return [...skipped.filter(other => other !== id), id];
}
