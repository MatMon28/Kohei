import { useCallback, useState } from 'react';

/**
 * Tracks whether a modal's draft state differs from its initial snapshot on mount.
 * Pass `dirty` into `<Modal unsaved={{ dirty, onSave, canSave }} />` to show a
 * 3-action Save / Discard / Cancel confirmation before discarding edits.
 */
export function useUnsavedGuard<T>(current: T): { dirty: boolean; resetBaseline: (next?: T) => void } {
  const [baseline, setBaseline] = useState(() => JSON.stringify(current));
  const serialized = JSON.stringify(current);
  const resetBaseline = useCallback((next?: T) => {
    setBaseline(JSON.stringify(next));
  }, []);
  return {
    dirty: serialized !== baseline,
    resetBaseline,
  };
}
