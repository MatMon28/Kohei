import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { getExpandedKeysSnapshot, subscribeExpandedKeys } from './expandedStore';

export type TileGridSpan = 1 | 2;

/**
 * Walks ordered visible tile keys in a 2-column grid (`grid-cols-2`) using a 2-column cursor:
 * - Any expanded tile takes `2` (`col-span-2`) and resets `col = 0`.
 * - Any collapsed tile landing at `col === 0` that would sit alone on its row
 *   (last visible tile, or immediately followed by an expanded tile) takes `2` and resets `col = 0`.
 * - Otherwise the collapsed tile takes `1` (`col-span-1`) and flips `col` (`0 ↔ 1`).
 */
export function computeTileGridSpans(
  keys: readonly string[],
  expanded: ReadonlySet<string> | ((key: string) => boolean),
): Record<string, TileGridSpan> {
  const isExpanded = typeof expanded === 'function' ? expanded : (key: string) => expanded.has(key);
  const spans: Record<string, TileGridSpan> = {};
  let col: 0 | 1 = 0;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (isExpanded(key)) {
      spans[key] = 2;
      col = 0;
      continue;
    }
    const nextKey = keys[i + 1];
    const sitsAlone = col === 0 && (nextKey === undefined || isExpanded(nextKey));
    if (sitsAlone) {
      spans[key] = 2;
      col = 0;
    } else {
      spans[key] = 1;
      col = col === 0 ? 1 : 0;
    }
  }

  return spans;
}

/** Subscribes to expanded state for the given tile keys and returns the currently expanded subset. */
export function useExpandedTileSet(
  keys: readonly string[],
  forceExpandedKeys?: ReadonlySet<string>,
): ReadonlySet<string> {
  const keysSignature = keys.join('\0');
  const stableKeys = useMemo(
    () => (keysSignature === '' ? [] : keysSignature.split('\0')),
    [keysSignature],
  );
  const subscribe = useCallback(
    (listener: () => void) => subscribeExpandedKeys(stableKeys, listener),
    [stableKeys],
  );
  const mask = useSyncExternalStore(
    subscribe,
    () => getExpandedKeysSnapshot(stableKeys),
    () => '0'.repeat(stableKeys.length),
  );

  return useMemo(() => {
    const out = new Set<string>();
    for (let i = 0; i < stableKeys.length; i++) {
      if (mask[i] === '1' || forceExpandedKeys?.has(stableKeys[i])) {
        out.add(stableKeys[i]);
      }
    }
    return out;
  }, [stableKeys, mask, forceExpandedKeys]);
}

/** Reactive helper returning `1 | 2` column spans for ordered visible tile keys in a 2-column grid. */
export function useTileGridSpans(
  keys: readonly string[],
  forceExpandedKeys?: ReadonlySet<string>,
): Record<string, TileGridSpan> {
  const expandedSet = useExpandedTileSet(keys, forceExpandedKeys);
  return useMemo(() => computeTileGridSpans(keys, expandedSet), [keys, expandedSet]);
}
