import { useSyncExternalStore } from 'react';

export interface LiveClockStore {
  useClock: () => number;
  emit: (now: number) => void;
}

/** High-frequency clock store so only active time readouts re-render at 60fps. */
export function createLiveClockStore(): LiveClockStore {
  const listeners = new Set<() => void>();
  let currentNowMs = Date.now();

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const getSnapshot = () => currentNowMs;

  function useClock(): number {
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  }

  return {
    useClock,
    emit: (now: number) => {
      currentNowMs = now;
      listeners.forEach((listener) => listener());
    },
  };
}
