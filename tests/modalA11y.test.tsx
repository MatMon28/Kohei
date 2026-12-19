import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeTopModal, Modal, PageUndoRemoval } from '../src/components/common/Modal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { translations } from '../src/i18n/translations';
import type { AppState } from '../src/types';
import { offerRemovalUndo } from '../src/utils/undoRemoval';

const en = translations.en;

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

describe('Modal accessibility, stacking, focus trap & unsaved guard', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    document.documentElement.classList.remove('kh-sheet-open');
    vi.restoreAllMocks();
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

  it('closes only the topmost stacked modal on Escape and via closeTopModal (Android Back)', () => {
    const onCloseBottom = vi.fn();
    const onCloseTop = vi.fn();
    const initial = makeInitial();

    const { rerender } = render(
      <AppProvider initial={initial}>
        <Modal title="Bottom" onClose={onCloseBottom}><p>Bottom</p></Modal>
        <Modal title="Top" onClose={onCloseTop}><p>Top</p></Modal>
      </AppProvider>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseTop).toHaveBeenCalledTimes(1);
    expect(onCloseBottom).not.toHaveBeenCalled();

    expect(closeTopModal()).toBe(true);
    expect(onCloseTop).toHaveBeenCalledTimes(2);
    expect(onCloseBottom).not.toHaveBeenCalled();

    rerender(
      <AppProvider initial={initial}>
        <Modal title="Bottom" onClose={onCloseBottom}><p>Bottom</p></Modal>
      </AppProvider>,
    );
    expect(closeTopModal()).toBe(true);
    expect(onCloseBottom).toHaveBeenCalledTimes(1);

    rerender(<AppProvider initial={initial}><div /></AppProvider>);
    expect(closeTopModal()).toBe(false);
  });

  it('traps Tab / Shift+Tab focus inside the modal and restores focus to trigger on close', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open Modal';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { unmount } = render(
      <AppProvider initial={makeInitial()}>
        <Modal title="Trap" onClose={vi.fn()}>
          <button type="button">First action</button>
          <button type="button">Last action</button>
        </Modal>
      </AppProvider>,
    );

    const dialog = screen.getByRole('dialog');
    const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'));
    // jsdom reports empty DOMRectList unless stubbed
    for (const btn of buttons) {
      vi.spyOn(btn, 'getClientRects').mockReturnValue([{ width: 40, height: 40 }] as unknown as DOMRectList);
    }

    const firstBtn = buttons[0];
    const lastBtn = buttons[buttons.length - 1];

    lastBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(firstBtn);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);

    unmount();
    expect(document.activeElement).toBe(trigger);
  });

  it('handles unsaved guard Save, Cancel, and canSave=false, and hides PageUndoRemoval while modal is open', () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    const initial = makeInitial();

    offerRemovalUndo(vi.fn(), { label: 'Deleted item' });

    const { rerender } = render(
      <AppProvider initial={initial}>
        <div data-testid="page-undo"><PageUndoRemoval /></div>
        <Modal title="Editor" onClose={onClose} unsaved={{ dirty: true, canSave: false, onSave }}>
          <p>Draft</p>
        </Modal>
      </AppProvider>,
    );

    // PageUndoRemoval hides while a modal is open (Modal renders its own internal Undo toast)
    expect(within(screen.getByTestId('page-undo')).queryByRole('button', { name: en.common.undo })).toBeNull();

    // Open unsaved guard -> Save button must be disabled when canSave=false; Cancel dismisses guard without closing modal
    fireEvent.click(screen.getByRole('button', { name: en.common.close }));
    expect(screen.getByText(en.confirm.discardTitle).textContent).toBe(en.confirm.discardTitle);
    const disabledSave = screen.getByRole('button', { name: en.common.save }) as HTMLButtonElement;
    expect(disabledSave.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: en.common.cancel }));
    expect(screen.queryByText(en.confirm.discardTitle)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // With canSave=true -> clicking Save triggers onSave and closes modal
    rerender(
      <AppProvider initial={initial}>
        <div data-testid="page-undo"><PageUndoRemoval /></div>
        <Modal title="Editor" onClose={onClose} unsaved={{ dirty: true, canSave: true, onSave }}>
          <p>Draft</p>
        </Modal>
      </AppProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: en.common.close }));
    fireEvent.click(screen.getByRole('button', { name: en.common.save }));
    expect(onSave).toHaveBeenCalledTimes(1);

    // Closing modal reveals PageUndoRemoval again
    act(() => {
      rerender(
        <AppProvider initial={initial}>
          <div data-testid="page-undo"><PageUndoRemoval /></div>
        </AppProvider>,
      );
    });
    expect(within(screen.getByTestId('page-undo')).getByRole('button', { name: en.common.undo }).textContent?.trim()).toBe(en.common.undo);
  });
});
