import { cleanup } from '@testing-library/react';
import { afterAll, afterEach } from 'vitest';
import { resetExpandedTiles } from '../src/utils/expandedStore';
import { clearAllRemovals, setActiveUndoProfileId } from '../src/utils/undoRemoval';

// Keep TestingLibrary failure DOM dumps concise so Lucide <svg> trees do not drown out assertion errors.
if (!process.env.DEBUG_PRINT_LIMIT) {
  process.env.DEBUG_PRINT_LIMIT = '1500';
}

// Stub jsdom no-ops that otherwise spam stderr with "Not implemented" warnings.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    writable: true,
    value: () => {},
  });
}
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollTo !== 'function') {
  Object.defineProperty(Element.prototype, 'scrollTo', {
    configurable: true,
    writable: true,
    value: () => {},
  });
}
if (typeof HTMLMediaElement !== 'undefined') {
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
    configurable: true,
    writable: true,
    value: () => {},
  });
}

function resetDomState() {
  cleanup();
  clearAllRemovals(false);
  setActiveUndoProfileId(undefined);
  resetExpandedTiles();
  localStorage.clear();
  const root = document.documentElement;
  for (const attr of Array.from(root.attributes)) {
    root.removeAttribute(attr.name);
  }
  root.style.cssText = '';
  document.body.style.cssText = '';
}

afterEach(() => {
  resetDomState();
});

// Keep non-isolated jsdom worker threads clean between test files.
afterAll(() => {
  resetDomState();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});
