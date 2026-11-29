/**
 * Fractional page position while a swipe is in flight (2.4 = 40 % of the way from tab 2 to tab 3).
 * `null` = at rest. The tab pill subscribes to it so its indicator follows the finger without re-rendering React.
 */
let position: number | null = null;
const listeners = new Set<() => void>();

export const getPagePosition = (): number | null => position;

export function setPagePosition(next: number | null): void {
  if (next === position) return;
  position = next;
  listeners.forEach((listener) => listener());
}

export function subscribePagePosition(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
