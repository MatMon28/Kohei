import { haptic } from './haptics';

/** Session-only inverse operations. Capture only the removed record, never a whole live state. */
export const UNDO_REMOVAL_MS = 2000;

type Options = { scope?: symbol; onExpire?: () => void; scheduled?: boolean; label?: string; profileId?: string };
export type Removal = { id: number; undo: () => void; timer: ReturnType<typeof setTimeout> } & Options;
let sequence = 0;
let pending: readonly Removal[] = [];
let activeUndoProfileId: string | undefined;
const listeners = new Set<() => void>();

export function setActiveUndoProfileId(profileId: string | undefined): void {
  activeUndoProfileId = profileId;
}

export function subscribeToRemovals(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const getRemovals = () => pending;
const emit = () => listeners.forEach((listener) => listener());

function take(id: number) {
  const removal = pending.find((item) => item.id === id);
  if (!removal) return;
  clearTimeout(removal.timer);
  pending = pending.filter((item) => item.id !== id);
  emit();
  return removal;
}

export function offerRemovalUndo(undo: () => void, options: Options = {}): number {
  const id = ++sequence;
  const profileId = options.profileId ?? activeUndoProfileId;
  const timer = setTimeout(() => take(id)?.onExpire?.(), UNDO_REMOVAL_MS);
  pending = [{ ...options, profileId, id, undo, timer }, ...pending];
  haptic('warning');
  emit();
  return id;
}

export function undoRemoval(id: number) {
  const item = take(id);
  if (!item) return;
  if (item.profileId !== undefined && activeUndoProfileId !== undefined && item.profileId !== activeUndoProfileId) {
    return;
  }
  haptic('success');
  item.undo();
}

/** Dismisses the undo window immediately without undoing; runs `onExpire`. */
export function dismissRemoval(id: number) {
  take(id)?.onExpire?.();
}

export function clearRemovalScope(scope: symbol) {
  pending.filter((item) => item.scope === scope).forEach((item) => take(item.id));
}

/** Clears all pending undo entries (e.g. on profile switch or reset), optionally running `onExpire` hooks. */
export function clearAllRemovals(runExpire = false): void {
  const copy = [...pending];
  for (const item of copy) {
    const taken = take(item.id);
    if (runExpire) taken?.onExpire?.();
  }
}
