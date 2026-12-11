import { useCallback, useLayoutEffect, useRef, useState } from 'react';

function cloneFallback<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (value instanceof Set) {
    const out = new Set<unknown>();
    for (const item of value) out.add(cloneFallback(item));
    return out as T;
  }
  if (value instanceof Map) {
    const out = new Map<unknown, unknown>();
    for (const [k, v] of value) out.set(cloneFallback(k), cloneFallback(v));
    return out as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneFallback(item)) as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = cloneFallback(v);
  }
  return out as T;
}

function structuredCloneSafe<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      return cloneFallback(value);
    }
  }
  return cloneFallback(value);
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime());
  if (a instanceof Date || b instanceof Date) return false;
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false;
    for (const item of a) {
      if (!b.has(item)) return false;
    }
    return true;
  }
  if (a instanceof Set || b instanceof Set) return false;
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a) {
      if (!b.has(k) || !deepEqual(v, b.get(k))) return false;
    }
    return true;
  }
  if (a instanceof Map || b instanceof Map) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(recB, key) || !deepEqual(recA[key], recB[key])) return false;
  }
  return true;
}

/**
 * Tracks whether a modal's draft state differs from its initial snapshot on mount.
 * Pass `dirty` into `<Modal unsaved={{ dirty, onSave, canSave }} />` to show a
 * 3-action Save / Discard / Cancel confirmation before discarding edits.
 */
export function useUnsavedGuard<T>(current: T): { dirty: boolean; resetBaseline: (next?: T) => void } {
  const [baseline, setBaseline] = useState<T>(() => structuredCloneSafe(current));
  const latestRef = useRef(current);
  useLayoutEffect(() => {
    latestRef.current = current;
  });
  const resetBaseline = useCallback((...args: [next?: T]) => {
    const target = args.length > 0 ? args[0] : latestRef.current;
    setBaseline(structuredCloneSafe(target as T));
  }, []);
  return {
    dirty: !deepEqual(current, baseline),
    resetBaseline,
  };
}
