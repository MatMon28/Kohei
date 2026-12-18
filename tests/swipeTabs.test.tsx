import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageSwiper } from '../src/components/common/PageSwiper';
import { SwipeTabs } from '../src/components/common/SwipeTabs';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function dispatchPointer(el: Element, type: string, pointerId: number, clientX: number, clientY: number, timeStamp?: number) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
  Object.defineProperty(ev, 'pointerId', { value: pointerId });
  Object.defineProperty(ev, 'isPrimary', { value: true });
  if (timeStamp !== undefined) {
    Object.defineProperty(ev, 'timeStamp', { value: timeStamp });
  }
  el.dispatchEvent(ev);
}

type TwoTab = 'ROUTINE' | 'SKILL';

function TabsHarness({
  initial = 'ROUTINE' as TwoTab,
  onAction,
}: {
  initial?: TwoTab;
  onAction?: (tab: TwoTab) => void;
}) {
  const [tab, setTab] = useState<TwoTab>(initial);
  return (
    <SwipeTabs
      value={tab}
      onChange={setTab}
      label="Mode"
      options={[
        { value: 'ROUTINE', label: 'Routine' },
        { value: 'SKILL', label: 'Skill' },
      ]}
      renderPane={(paneTab) => (
        <div>
          <button type="button" onClick={() => onAction?.(paneTab)}>
            Action {paneTab}
          </button>
          <input aria-label={`Input ${paneTab}`} defaultValue="" />
          <div data-no-tab-swipe>
            <button type="button">Protected {paneTab}</button>
          </div>
          <div
            data-testid={`hscroll-${paneTab}`}
            style={{ overflowX: 'auto', width: '100px' }}
          >
            Scrollable {paneTab}
          </div>
        </div>
      )}
    />
  );
}

function PageWithSwipeTabsHarness() {
  const [page, setPage] = useState<'training' | 'routines' | 'plan'>('routines');
  return (
    <main>
      <div data-testid="active-page">{page}</div>
      <PageSwiper
        tabs={['training', 'routines', 'plan']}
        active={page}
        onChange={setPage}
        render={(p) => (
          p === 'routines' ? <TabsHarness /> : <div>Page {p}</div>
        )}
      />
    </main>
  );
}

describe('SwipeTabs', () => {
  it('switches tabs on horizontal swipe left and right while updating rail and indicator', () => {
    const { container } = render(<TabsHarness />);

    const viewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    const pill = container.querySelector('.kh-swipe-tabs-pill') as HTMLElement;
    const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
    const indicator = container.querySelector('.kh-swipe-tabs-indicator') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');
    expect(viewport.dataset.swipeCanPrev).toBe('false');
    expect(viewport.dataset.swipeCanNext).toBe('true');

    const actionBtn = screen.getByRole('button', { name: 'Action ROUTINE' });

    // Start dragging left: locks after 6px and tracks live drag
    act(() => {
      dispatchPointer(actionBtn, 'pointerdown', 1, 240, 100, 10);
      dispatchPointer(actionBtn, 'pointermove', 1, 210, 101, 30);
    });

    expect(pill.getAttribute('data-dragging')).toBe('true');
    expect(rail.getAttribute('data-dragging')).toBe('true');
    expect(rail.style.transform).not.toBe('translate3d(0%, 0, 0)');
    expect(indicator.style.transform).not.toBe('translate3d(0%, 0, 0)');

    // Complete swipe left (> 14% of 360px = ~50px) -> switches to SKILL
    act(() => {
      dispatchPointer(actionBtn, 'pointermove', 1, 170, 102, 60);
      dispatchPointer(actionBtn, 'pointerup', 1, 170, 102, 70);
    });

    expect(pill.getAttribute('data-dragging')).toBeNull();
    expect(rail.getAttribute('data-dragging')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Skill' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('false');
    expect(viewport.dataset.swipeCanPrev).toBe('true');
    expect(viewport.dataset.swipeCanNext).toBe('false');

    // Swipe right on SKILL -> switches back to ROUTINE
    const skillBtn = screen.getByRole('button', { name: 'Action SKILL' });
    act(() => {
      dispatchPointer(skillBtn, 'pointerdown', 2, 120, 100, 100);
      dispatchPointer(skillBtn, 'pointermove', 2, 190, 101, 140);
      dispatchPointer(skillBtn, 'pointerup', 2, 190, 101, 150);
    });

    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');
    expect(viewport.dataset.swipeCanPrev).toBe('false');
    expect(viewport.dataset.swipeCanNext).toBe('true');
  });

  it('yields to PageSwiper on edge swipes inside [data-page-viewport] without locking', () => {
    const { container } = render(
      <div data-page-viewport>
        <TabsHarness initial="ROUTINE" />
      </div>,
    );

    const viewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    const actionRoutine = screen.getByRole('button', { name: 'Action ROUTINE' });

    // At tab 0, swipe right (dx > 0) -> must not lock SwipeTabs
    act(() => {
      dispatchPointer(actionRoutine, 'pointerdown', 1, 100, 100, 10);
      dispatchPointer(actionRoutine, 'pointermove', 1, 170, 101, 30);
    });
    expect(rail.getAttribute('data-dragging')).toBeNull();
    expect(rail.style.transform).toMatch(/^translate3d\(0%, 0(?:px)?, 0(?:px)?\)$/);
    act(() => {
      dispatchPointer(actionRoutine, 'pointerup', 1, 170, 101, 40);
    });

    // Switch to last tab via pill tap, then swipe left (dx < 0) -> must not lock SwipeTabs
    fireEvent.click(screen.getByRole('tab', { name: 'Skill' }));
    expect(screen.getByRole('tab', { name: 'Skill' }).getAttribute('aria-selected')).toBe('true');

    const actionSkill = screen.getByRole('button', { name: 'Action SKILL' });
    act(() => {
      dispatchPointer(actionSkill, 'pointerdown', 2, 240, 100, 50);
      dispatchPointer(actionSkill, 'pointermove', 2, 160, 101, 70);
    });
    expect(rail.getAttribute('data-dragging')).toBeNull();
    expect(rail.style.transform).toMatch(/^translate3d\(-100%, 0(?:px)?, 0(?:px)?\)$/);
    act(() => {
      dispatchPointer(actionSkill, 'pointerup', 2, 160, 101, 80);
    });
  });

  it('hands off edge swipes directly to PageSwiper to change main pages', () => {
    const { container } = render(<PageWithSwipeTabsHarness />);
    const pageViewport = container.querySelector('[data-page-viewport]') as HTMLElement;
    const tabViewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    Object.defineProperty(pageViewport, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(tabViewport, 'clientWidth', { configurable: true, value: 320 });

    expect(screen.getByTestId('active-page').textContent).toBe('routines');

    // Inside SwipeTabs on tab 0 (ROUTINE), swipe left -> switches inner tab to SKILL, NOT main page
    const routineAction = screen.getByRole('button', { name: 'Action ROUTINE' });
    act(() => {
      dispatchPointer(routineAction, 'pointerdown', 1, 240, 100, 10);
      dispatchPointer(routineAction, 'pointermove', 1, 160, 100, 30);
      dispatchPointer(routineAction, 'pointerup', 1, 160, 100, 40);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('routines');
    expect(screen.getByRole('tab', { name: 'Skill' }).getAttribute('aria-selected')).toBe('true');

    // Now at rightmost tab (SKILL), swipe left -> hands off to PageSwiper -> switches to 'plan'
    const skillAction = screen.getByRole('button', { name: 'Action SKILL' });
    act(() => {
      dispatchPointer(skillAction, 'pointerdown', 2, 240, 100, 100);
      dispatchPointer(skillAction, 'pointermove', 2, 160, 100, 120);
      dispatchPointer(skillAction, 'pointerup', 2, 160, 100, 130);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('plan');
  });

  it('hands off left-edge swipe at tab 0 to PageSwiper to move to previous main page', () => {
    const { container } = render(<PageWithSwipeTabsHarness />);
    const pageViewport = container.querySelector('[data-page-viewport]') as HTMLElement;
    const tabViewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    Object.defineProperty(pageViewport, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(tabViewport, 'clientWidth', { configurable: true, value: 320 });

    expect(screen.getByTestId('active-page').textContent).toBe('routines');
    const routineAction = screen.getByRole('button', { name: 'Action ROUTINE' });
    act(() => {
      dispatchPointer(routineAction, 'pointerdown', 1, 100, 100, 10);
      dispatchPointer(routineAction, 'pointermove', 1, 180, 100, 30);
      dispatchPointer(routineAction, 'pointerup', 1, 180, 100, 40);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('training');
  });

  it('applies 0.25x rubber-band resistance at edges outside PageSwiper (modal mode)', () => {
    const { container } = render(<TabsHarness initial="ROUTINE" />);
    const viewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    const btn = screen.getByRole('button', { name: 'Action ROUTINE' });
    act(() => {
      dispatchPointer(btn, 'pointerdown', 1, 100, 100, 10);
      dispatchPointer(btn, 'pointermove', 1, 186, 100, 30);
    });

    // pull = 86 - 6 = 80; progress = -(80 * 0.9 / 360) * 0.25 = -0.05 -> rail translate3d(5%, 0, 0)
    expect(rail.getAttribute('data-dragging')).toBe('true');
    expect(rail.style.transform).toMatch(/^translate3d\(5%, 0(?:px)?, 0(?:px)?\)$/);

    act(() => {
      dispatchPointer(btn, 'pointerup', 1, 186, 100, 40);
    });
    expect(rail.style.transform).toMatch(/^translate3d\(0%, 0(?:px)?, 0(?:px)?\)$/);
    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');
  });

  it('blocks synthetic click after a swipe while allowing normal taps', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const { container } = render(<TabsHarness onAction={onAction} />);
    const viewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    const btn = screen.getByRole('button', { name: 'Action ROUTINE' });

    // Normal tap triggers action
    act(() => {
      dispatchPointer(btn, 'pointerdown', 1, 150, 100, 10);
      dispatchPointer(btn, 'pointerup', 1, 150, 100, 20);
      fireEvent.click(btn, { detail: 1 });
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenLastCalledWith('ROUTINE');

    // Horizontal swipe across the button blocks the subsequent synthetic click (within 180ms)
    act(() => {
      dispatchPointer(btn, 'pointerdown', 2, 240, 100, 100);
      dispatchPointer(btn, 'pointermove', 2, 170, 101, 130);
      dispatchPointer(btn, 'pointerup', 2, 170, 101, 140);
      fireEvent.click(btn, { detail: 1 });
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: 'Skill' }).getAttribute('aria-selected')).toBe('true');

    // Even a delayed synthetic click before 180ms is swallowed
    act(() => {
      vi.advanceTimersByTime(100);
      fireEvent.click(btn, { detail: 1 });
    });
    expect(onAction).toHaveBeenCalledTimes(1);

    // After 180ms (or after a new tap), clicking works again
    act(() => {
      vi.advanceTimersByTime(100);
      const skillBtn = screen.getByRole('button', { name: 'Action SKILL' });
      dispatchPointer(skillBtn, 'pointerdown', 3, 150, 100, 400);
      dispatchPointer(skillBtn, 'pointerup', 3, 150, 100, 410);
      fireEvent.click(skillBtn, { detail: 1 });
    });
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenLastCalledWith('SKILL');
  });

  it('switches tabs on pill click and updates aria-selected', () => {
    render(<TabsHarness />);
    const routinePill = screen.getByRole('tab', { name: 'Routine' });
    const skillPill = screen.getByRole('tab', { name: 'Skill' });

    expect(routinePill.getAttribute('aria-selected')).toBe('true');
    expect(skillPill.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(skillPill);
    expect(routinePill.getAttribute('aria-selected')).toBe('false');
    expect(skillPill.getAttribute('aria-selected')).toBe('true');

    fireEvent.click(routinePill);
    expect(routinePill.getAttribute('aria-selected')).toBe('true');
    expect(skillPill.getAttribute('aria-selected')).toBe('false');
  });

  it('supports WAI-ARIA tablist keyboard navigation (ArrowRight, ArrowLeft, Home, End)', () => {
    render(<TabsHarness />);
    const routineTab = screen.getByRole('tab', { name: 'Routine' });
    const skillTab = screen.getByRole('tab', { name: 'Skill' });
    expect(screen.getByRole('tablist')).toBeTruthy();

    fireEvent.keyDown(routineTab, { key: 'ArrowRight' });
    expect(skillTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(skillTab, { key: 'ArrowLeft' });
    expect(routineTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(routineTab, { key: 'End' });
    expect(skillTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(skillTab, { key: 'Home' });
    expect(routineTab.getAttribute('aria-selected')).toBe('true');
  });

  it('does not swipe when dragging on pill bar, inputs, [data-no-tab-swipe], or scrollable children', () => {
    const { container } = render(<TabsHarness />);
    const viewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    // Drag starting on pill bar
    const skillPill = screen.getByRole('tab', { name: 'Skill' });
    act(() => {
      dispatchPointer(skillPill, 'pointerdown', 1, 240, 20, 10);
      dispatchPointer(skillPill, 'pointermove', 1, 160, 20, 30);
      dispatchPointer(skillPill, 'pointerup', 1, 160, 20, 40);
    });
    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');

    // Drag starting on input
    const input = screen.getByLabelText('Input ROUTINE');
    act(() => {
      dispatchPointer(input, 'pointerdown', 2, 240, 100, 50);
      dispatchPointer(input, 'pointermove', 2, 160, 100, 70);
      dispatchPointer(input, 'pointerup', 2, 160, 100, 80);
    });
    expect(rail.getAttribute('data-dragging')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');

    // Drag starting inside [data-no-tab-swipe]
    const protectedBtn = screen.getByRole('button', { name: 'Protected ROUTINE' });
    act(() => {
      dispatchPointer(protectedBtn, 'pointerdown', 3, 240, 100, 90);
      dispatchPointer(protectedBtn, 'pointermove', 3, 160, 100, 110);
      dispatchPointer(protectedBtn, 'pointerup', 3, 160, 100, 120);
    });
    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');

    // Drag starting on horizontally scrollable child that can scroll left (dx < 0)
    const hscroll = screen.getByTestId('hscroll-ROUTINE');
    Object.defineProperty(hscroll, 'clientWidth', { configurable: true, value: 100 });
    Object.defineProperty(hscroll, 'scrollWidth', { configurable: true, value: 260 });
    Object.defineProperty(hscroll, 'scrollLeft', { configurable: true, value: 0 });
    act(() => {
      dispatchPointer(hscroll, 'pointerdown', 4, 240, 100, 130);
      dispatchPointer(hscroll, 'pointermove', 4, 160, 100, 150);
      dispatchPointer(hscroll, 'pointerup', 4, 160, 100, 160);
    });
    expect(screen.getByRole('tab', { name: 'Routine' }).getAttribute('aria-selected')).toBe('true');
  });

  it('hands off PageSwiper swipe on horizontally scrollable containers only at edges and yields while dragging a schedule block', () => {
    function ScrollGridHarness() {
      const [page, setPage] = useState<'training' | 'schedule' | 'plan'>('schedule');
      return (
        <main>
          <div data-testid="active-page">{page}</div>
          <PageSwiper
            tabs={['training', 'schedule', 'plan']}
            active={page}
            onChange={setPage}
            render={(p) =>
              p === 'schedule' ? (
                <div data-testid="scroll-grid" style={{ overflowX: 'auto', width: '360px' }}>
                  <div data-testid="grid-cell">Block</div>
                </div>
              ) : (
                <div>Page {p}</div>
              )
            }
          />
        </main>
      );
    }

    const { container } = render(<ScrollGridHarness />);
    const pageViewport = container.querySelector('[data-page-viewport]') as HTMLElement;
    const grid = screen.getByTestId('scroll-grid');
    const cell = screen.getByTestId('grid-cell');
    Object.defineProperty(pageViewport, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(grid, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(grid, 'scrollWidth', { configurable: true, value: 720 });

    // Middle scroll position: neither direction should swipe the page
    Object.defineProperty(grid, 'scrollLeft', { configurable: true, value: 180 });
    act(() => {
      dispatchPointer(cell, 'pointerdown', 1, 240, 100, 10);
      dispatchPointer(cell, 'pointermove', 1, 140, 100, 30);
      dispatchPointer(cell, 'pointerup', 1, 140, 100, 40);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('schedule');

    act(() => {
      dispatchPointer(cell, 'pointerdown', 2, 100, 100, 60);
      dispatchPointer(cell, 'pointermove', 2, 200, 100, 80);
      dispatchPointer(cell, 'pointerup', 2, 200, 100, 90);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('schedule');

    // Left edge (scrollLeft = 0): swipe left still scrolls grid; swipe right switches to previous page
    Object.defineProperty(grid, 'scrollLeft', { configurable: true, value: 0 });
    act(() => {
      dispatchPointer(cell, 'pointerdown', 3, 240, 100, 110);
      dispatchPointer(cell, 'pointermove', 3, 140, 100, 130);
      dispatchPointer(cell, 'pointerup', 3, 140, 100, 140);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('schedule');

    // Active schedule block drag blocks page swipe even at the left edge
    document.documentElement.classList.add('kh-schedule-dragging');
    try {
      act(() => {
        dispatchPointer(cell, 'pointerdown', 4, 100, 100, 160);
        dispatchPointer(cell, 'pointermove', 4, 200, 100, 180);
        dispatchPointer(cell, 'pointerup', 4, 200, 100, 190);
      });
      expect(screen.getByTestId('active-page').textContent).toBe('schedule');
    } finally {
      document.documentElement.classList.remove('kh-schedule-dragging');
    }

    act(() => {
      dispatchPointer(cell, 'pointerdown', 5, 100, 100, 210);
      dispatchPointer(cell, 'pointermove', 5, 200, 100, 230);
      dispatchPointer(cell, 'pointerup', 5, 200, 100, 240);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('training');

    // Return to schedule, scroll to right edge (scrollLeft = 360): swipe left switches to next page
    act(() => {
      dispatchPointer(pageViewport, 'pointerdown', 6, 240, 100, 260);
      dispatchPointer(pageViewport, 'pointermove', 6, 140, 100, 280);
      dispatchPointer(pageViewport, 'pointerup', 6, 140, 100, 290);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('schedule');

    const scheduleGrid = screen.getByTestId('scroll-grid');
    const scheduleCell = screen.getByTestId('grid-cell');
    Object.defineProperty(scheduleGrid, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(scheduleGrid, 'scrollWidth', { configurable: true, value: 720 });
    Object.defineProperty(scheduleGrid, 'scrollLeft', { configurable: true, value: 360 });
    act(() => {
      dispatchPointer(scheduleCell, 'pointerdown', 7, 240, 100, 310);
      dispatchPointer(scheduleCell, 'pointermove', 7, 140, 100, 330);
      dispatchPointer(scheduleCell, 'pointerup', 7, 140, 100, 340);
    });
    expect(screen.getByTestId('active-page').textContent).toBe('plan');
  });
});
