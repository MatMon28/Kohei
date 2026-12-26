import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoachPlanView } from '../src/components/coach/CoachPlanView';
import { Collapse } from '../src/components/common/Collapse';
import { ToggleIconTooltip } from '../src/components/common/ToggleIconTooltip';
import { ModalHost } from '../src/components/modals/ModalHost';
import { PlanView } from '../src/components/plan/PlanView';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { buildCoachDemoState } from '../src/data/coachDemoData';
import type { AppState } from '../src/types';
import { todayKey } from '../src/utils/dates';
import { weekDaysOf, weekStartOf } from '../src/utils/planning';
import { useTileCollapseResize } from '../src/utils/tileCollapseResize';

function makeGymnastPlanState(): AppState {
  const base = emptyState();
  const monday = weekStartOf(todayKey(), true);
  const week = weekDaysOf(monday);
  return {
    ...base,
    profile: {
      id: 'p1',
      role: 'GYMNAST',
      name: 'Kohei',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    dayPlans: [
      {
        date: week[0],
        isRest: false,
        sessions: [{
          id: 's1',
          name: 'Morning',
          durationMinutes: 90,
          blocks: [{
            id: 'b1',
            kind: 'APPARATUS',
            apparatus: 'FX',
            minutes: 30,
            routines: [],
            skills: [],
          }],
        }],
      },
    ],
  };
}

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

describe('Plan & Coach Plan circular icon toolbars with hold-to-peek tooltips', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders Gymnast Plan icon-only circle buttons inline on the right of Day by day / Weekly and peeks labels on hold without firing click', async () => {
    vi.useFakeTimers();
    const state = makeGymnastPlanState();
    const { container } = render(
      <AppProvider initial={state}>
        <FocusProvider>
          <PlanView />
          <ModalHost />
          <ToggleIconTooltip />
        </FocusProvider>
      </AppProvider>,
    );

    const modeEl = container.querySelector('[data-tour-id="gymnast-plan-mode"]')!;
    const templatesEl = container.querySelector('[data-tour-id="gymnast-plan-templates"]')!;
    expect(modeEl.parentElement).toBe(templatesEl.parentElement);
    expect(modeEl.parentElement?.className).toContain('justify-between');

    const myPlansBtn = screen.getByRole('button', { name: 'My plans' });
    const saveWeekBtn = screen.getByRole('button', { name: 'Save week as plan' });
    const copyBtn = screen.getByRole('button', { name: 'Copy past week' });

    for (const [btn, label] of [
      [myPlansBtn, 'My plans'],
      [saveWeekBtn, 'Save week as plan'],
      [copyBtn, 'Copy past week'],
    ] as const) {
      expect(btn.className).toContain('kh-icon-btn');
      expect(btn.textContent?.trim()).toBe('');
      expect(btn.getAttribute('data-toggle-hold-label')).toBe(label);
      expect(btn.getAttribute('title')).toBe(label);
    }

    // Hold for 350ms -> tooltip appears, and releasing + click does NOT open the modal
    fireEvent.pointerDown(myPlansBtn, { pointerId: 1, button: 0, isPrimary: true, pointerType: 'touch' });
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByRole('tooltip').textContent).toBe('My plans');

    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(myPlansBtn, { detail: 1 });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();

    // Quick tap (< 350ms) triggers the action normally
    vi.useRealTimers();
    fireEvent.pointerDown(myPlansBtn, { pointerId: 2, button: 0, isPrimary: true, pointerType: 'touch' });
    fireEvent.pointerUp(window, { pointerId: 2 });
    fireEvent.click(myPlansBtn, { detail: 1 });
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('renders Coach Plan icon-only circle buttons with hold-to-peek labels and suppresses click after hold', () => {
    vi.useFakeTimers();
    const state = buildCoachDemoState({
      ...emptyState(),
      profile: {
        id: 'coach-1',
        role: 'COACH',
        name: 'Coach',
        discipline: 'MAG',
        category: 'SENIOR',
        language: 'en',
        onboardingCompleted: true,
      },
    });
    const { container } = render(
      <AppProvider initial={state}>
        <FocusProvider>
          <CoachPlanView />
          <ModalHost />
          <ToggleIconTooltip />
        </FocusProvider>
      </AppProvider>,
    );

    const actionsRow = container.querySelector('[data-tour-id="coach-plan-actions"]')!;
    const buttons = Array.from(actionsRow.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.length).toBeGreaterThanOrEqual(3);

    for (const btn of buttons) {
      expect(btn.className).toContain('kh-icon-btn');
      expect(btn.textContent?.trim()).toBe('');
      expect(btn.getAttribute('data-toggle-hold-label')).toBeTruthy();
      expect(btn.getAttribute('aria-label')).toBe(btn.getAttribute('data-toggle-hold-label'));
      expect(btn.getAttribute('title')).toBe(btn.getAttribute('data-toggle-hold-label'));
    }

    const copyBtn = screen.getByRole('button', { name: 'Copy past week' });
    fireEvent.pointerDown(copyBtn, { pointerId: 3, button: 0, isPrimary: true, pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByRole('tooltip').textContent).toBe('Copy past week');

    fireEvent.pointerUp(window, { pointerId: 3 });
    fireEvent.click(copyBtn, { detail: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('useTileCollapseResize & Collapse instant mode', () => {
  it('immediately unmounts Collapse children and marks data-instant when closing with instant=true', () => {
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <div>
          <button type="button" onClick={() => setOpen(false)}>Close</button>
          <Collapse open={open} instant={!open}>
            <span>Inner body</span>
          </Collapse>
        </div>
      );
    }

    const { container } = render(<Harness />);
    expect(screen.getByText('Inner body')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    const collapseEl = container.querySelector('.kh-collapse')!;
    expect(collapseEl.getAttribute('data-open')).toBe('false');
    expect(collapseEl.getAttribute('data-instant')).toBe('true');
    expect(screen.queryByText('Inner body')).toBeNull();
  });

  it('animates a resizing ghost uniformly from full-width rect to left or right half-row rect and restores visibility on finish', () => {
    const capturedCalls: Array<{ keyframes: Keyframe[]; options: KeyframeAnimationOptions }> = [];
    let latestAnim: { onfinish: (() => void) | null; oncancel: (() => void) | null; cancel: ReturnType<typeof vi.fn> } | null = null;

    const origAnimate = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = vi.fn(function (
      this: HTMLElement,
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      capturedCalls.push({
        keyframes: Array.isArray(keyframes) ? keyframes : [],
        options: typeof options === 'object' && options ? options : {},
      });
      latestAnim = { onfinish: null, oncancel: null, cancel: vi.fn() };
      return latestAnim as unknown as Animation;
    }) as unknown as typeof HTMLElement.prototype.animate;

    try {
      let tileRect = makeRect(0, 76, 360, 300);
      const gridRect = makeRect(0, 0, 360, 500);

      function ResizeHarness() {
        const ref = useRef<HTMLElement | null>(null);
        const [expanded, setExpanded] = useState(true);
        const isGridCard = !expanded;
        useTileCollapseResize(ref, { isGridCard, expanded });
        return (
          <div data-testid="grid">
            <section ref={ref} data-testid="tile" className="kh-tile relative">
              <button type="button" onClick={() => setExpanded(false)}>Collapse</button>
            </section>
          </div>
        );
      }

      render(<ResizeHarness />);
      const grid = screen.getByTestId('grid');
      const tile = screen.getByTestId('tile');

      vi.spyOn(grid, 'getBoundingClientRect').mockImplementation(() => gridRect);
      vi.spyOn(tile, 'getBoundingClientRect').mockImplementation(() => tileRect);

      // Capture live full-width geometry on pointerdown right before collapsing into the right column
      fireEvent.pointerDown(tile);
      tileRect = makeRect(185, 0, 175, 116);
      fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));

      expect(capturedCalls).toHaveLength(1);
      expect(capturedCalls[0].keyframes).toEqual([
        { left: '-185px', top: '76px', width: '360px', height: '300px' },
        { left: '0px', top: '0px', width: '175px', height: '116px' },
      ]);
      expect(tile.style.visibility).toBe('hidden');
      expect(tile.querySelector('[data-tile-resize-ghost="true"]')).toBeTruthy();

      // Completing the animation removes the ghost and restores visibility cleanly
      act(() => {
        latestAnim?.onfinish?.();
      });
      expect(tile.style.visibility).toBe('');
      expect(tile.querySelector('[data-tile-resize-ghost="true"]')).toBeNull();
    } finally {
      HTMLElement.prototype.animate = origAnimate;
    }
  });
});
