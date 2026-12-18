import { cleanup } from '@testing-library/react';
import { afterAll, afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

// Keep non-isolated jsdom worker threads clean between test files.
afterAll(() => {
  cleanup();
  localStorage.clear();
  document.body.innerHTML = '';
  document.body.style.cssText = '';
  document.head.innerHTML = '';
  const root = document.documentElement;
  for (const attr of Array.from(root.attributes)) {
    root.removeAttribute(attr.name);
  }
});
