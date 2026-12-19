import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterAll, afterEach } from 'vitest';
import { en } from '../src/i18n/en';
import { it } from '../src/i18n/it';
import { seedLocale } from '../src/i18n/loader';
import { clearAllRemovals, setActiveUndoProfileId } from '../src/utils/undoRemoval';

seedLocale('en', en);
seedLocale('it', it);

// jsdom's Blob does not survive fake-indexeddb's structured clone; Node's does (browsers have a native Blob).
globalThis.Blob = NodeBlob as unknown as typeof Blob;

// Node 25+ defines globalThis.localStorage as a getter that warns without --localstorage-file; inspect the descriptor first.
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const localStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const needsMemoryStorage =
  typeof window === 'undefined'
    ? !localStorageDesc || typeof localStorageDesc.get === 'function' || typeof (localStorageDesc.value as Storage | undefined)?.clear !== 'function'
    : typeof window.localStorage?.clear !== 'function';

if (needsMemoryStorage) {
  const memStorage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: memStorage,
    configurable: true,
    writable: true,
  });
  if (typeof window !== 'undefined' && typeof window.localStorage?.clear !== 'function') {
    Object.defineProperty(window, 'localStorage', {
      value: memStorage,
      configurable: true,
      writable: true,
    });
  }
}

// Keep non-isolated worker threads clean between tests and test files.
afterEach(() => {
  clearAllRemovals(false);
  setActiveUndoProfileId(undefined);
});

afterAll(() => {
  localStorage.clear();
});
