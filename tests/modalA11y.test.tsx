import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { Modal } from '../src/components/common/Modal';
import type { AppState } from '../src/types';

function makeInitial(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p_modal_a11y',
      role: 'GYMNAST',
      name: 'Taylor',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
  };
}

describe('Modal stacked focusCoexist & inert restoration', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    document.documentElement.classList.remove('kh-sheet-open');
  });

  it('keeps #root interactive for focusCoexist modals, shifts inert onto #root for stacked blocking modals, and restores correctly on pop', () => {
    const host = document.createElement('div');
    host.id = 'root';
    document.body.appendChild(host);

    const onCloseBase = vi.fn();
    const onCloseStacked = vi.fn();
    const initial = makeInitial();

    const { rerender } = render(
      <AppProvider initial={initial}>
        <main data-testid="main-el" />
        <Modal title="Base Coexist" focusCoexist onClose={onCloseBase}>
          <p>Focus log</p>
        </Modal>
      </AppProvider>,
      { container: host },
    );

    const main = document.querySelector('main')!;
    expect(host.hasAttribute('inert')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(true);
    const coexistDialog = document.querySelector('[role="dialog"]');
    expect(coexistDialog?.getAttribute('aria-modal')).toBeNull();

    // Push a non-coexist modal on top
    rerender(
      <AppProvider initial={initial}>
        <main data-testid="main-el" />
        <Modal title="Base Coexist" focusCoexist onClose={onCloseBase}>
          <p>Focus log</p>
        </Modal>
        <Modal title="Stacked Blocking" onClose={onCloseStacked}>
          <p>Blocking dialog</p>
        </Modal>
      </AppProvider>,
    );

    expect(host.hasAttribute('inert')).toBe(true);
    expect(main.hasAttribute('inert')).toBe(false);
    const dialogs = document.querySelectorAll('[role="dialog"]');
    expect(dialogs[1]?.getAttribute('aria-modal')).toBe('true');

    // Pop the stacked modal -> returns to focusCoexist-only inert state (#root active, <main> inert)
    rerender(
      <AppProvider initial={initial}>
        <main data-testid="main-el" />
        <Modal title="Base Coexist" focusCoexist onClose={onCloseBase}>
          <p>Focus log</p>
        </Modal>
      </AppProvider>,
    );

    expect(host.hasAttribute('inert')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(true);

    // Pop the last modal -> removes inert from both #root and <main>
    rerender(
      <AppProvider initial={initial}>
        <main data-testid="main-el" />
      </AppProvider>,
    );

    expect(host.hasAttribute('inert')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(false);
  });
});
