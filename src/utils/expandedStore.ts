import { useCallback, useSyncExternalStore } from 'react';
import { patchUiState, readUiState } from '../storage/uiState';

let expanded: Set<string> | null = null;
const keyListeners = new Map<string, Set<() => void>>();
const globalListeners = new Set<() => void>();

function getExpandedSet(): Set<string> {
  if (expanded === null) {
    expanded = new Set((readUiState().expandedTiles ?? []).filter((k) => !k.startsWith('training:')));
  }
  return expanded;
}

function persistExpanded(set: Set<string>): void {
  patchUiState({ expandedTiles: [...set].filter((k) => !k.startsWith('training:')) });
}

function notifyKey(key: string): void {
  const listeners = keyListeners.get(key);
  if (!listeners) return;
  for (const listener of listeners) listener();
}

function notifyGlobal(): void {
  for (const listener of globalListeners) listener();
}

export function isTileExpanded(key: string): boolean {
  return getExpandedSet().has(key);
}

export function setTileExpanded(key: string, open: boolean): void {
  const set = getExpandedSet();
  if (set.has(key) === open) return;
  if (open) set.add(key); else set.delete(key);
  persistExpanded(set);
  notifyKey(key);
}

export function setTilesExpandedMany(entries: Array<[string, boolean]>): void {
  const set = getExpandedSet();
  const changed: string[] = [];
  for (const [key, open] of entries) {
    if (set.has(key) === open) continue;
    if (open) set.add(key); else set.delete(key);
    changed.push(key);
  }
  if (changed.length === 0) return;
  persistExpanded(set);
  for (const key of changed) notifyKey(key);
}

export function clearTrainingTilesExpanded(): void {
  const set = getExpandedSet();
  const removed: string[] = [];
  for (const key of set) {
    if (key.startsWith('training:')) removed.push(key);
  }
  if (removed.length === 0) return;
  for (const key of removed) set.delete(key);
  persistExpanded(set);
  for (const key of removed) notifyKey(key);
}

export function toggleTileExpanded(key: string): void {
  const set = getExpandedSet();
  if (set.has(key)) set.delete(key); else set.add(key);
  persistExpanded(set);
  notifyKey(key);
}

export function resetExpandedTiles(): void {
  expanded = new Set();
  notifyGlobal();
}

export function useTileExpanded(key: string): boolean {
  const subscribe = useCallback((listener: () => void) => {
    let listeners = keyListeners.get(key);
    if (!listeners) {
      listeners = new Set();
      keyListeners.set(key, listeners);
    }
    listeners.add(listener);
    globalListeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) keyListeners.delete(key);
      globalListeners.delete(listener);
    };
  }, [key]);

  return useSyncExternalStore(
    subscribe,
    () => getExpandedSet().has(key),
    () => false,
  );
}
