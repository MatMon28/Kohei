import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachTimerCard } from '../src/components/coach/widgets/CoachTimerCard';
import { FocusCounterWidget } from '../src/components/focus/FocusCounterWidget';
import { FocusTimerWidget } from '../src/components/focus/FocusTimerWidget';
import { AppProvider, useApp } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider, useCoachWidgets } from '../src/context/CoachWidgetsContext';
import { FocusProvider, useFocus } from '../src/context/FocusContext';
import type { AppState } from '../src/types';

function makeAthleteState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p1',
      role: 'GYMNAST',
      name: 'Alex',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    settings: {
      ...base.settings,
      focusTimerPresets: [30, 60, 120, 180],
      focusTabataPresets: [
        { id: 'tp1', name: 'Core 40/20', workSeconds: 40, restSeconds: 20, rounds: 4, prepSeconds: 10 },
        { id: 'tp2', name: 'Sprint 20/10', workSeconds: 20, restSeconds: 10, rounds: 8, prepSeconds: 5 },
        { id: 'tp3', name: 'Hold 30/30', workSeconds: 30, restSeconds: 30, rounds: 5, prepSeconds: 10 },
      ],
    },
  };
}

function makeCoachState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'c1',
      role: 'COACH',
      name: 'Coach Sam',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    settings: {
      ...base.settings,
      focusTimerPresets: [30, 60, 120],
      focusTabataPresets: [
        { id: 'tp1', name: 'Core 40/20', workSeconds: 40, restSeconds: 20, rounds: 4, prepSeconds: 10 },
        { id: 'tp2', name: 'Sprint 20/10', workSeconds: 20, restSeconds: 10, rounds: 8, prepSeconds: 5 },
      ],
    },
  };
}

function AthleteProbe() {
  const { state } = useApp();
  const focus = useFocus();
  return (
    <div>
      <div data-testid="last-tabata">{JSON.stringify(state.settings.focusLastTabataConfig ?? null)}</div>
      <div data-testid="focus-tabata">{JSON.stringify(focus.session.timer.tabataConfig)}</div>
      <button type="button" onClick={() => focus.setTabataConfig({ workSeconds: 45, restSeconds: 15, rounds: 6, prepSeconds: 5, earlyStartSeconds: 3 })}>
        Edit Tabata
      </button>
      <button type="button" onClick={() => focus.enterFocusMode()}>
        Enter Focus
      </button>
      <FocusTimerWidget size="HALF" />
    </div>
  );
}

function CoachProbe() {
  const { state } = useApp();
  const widgets = useCoachWidgets();
  return (
    <div>
      <div data-testid="coach-last-tabata">{JSON.stringify(state.settings.focusLastTabataConfig ?? null)}</div>
      <div data-testid="timer1-tabata">{JSON.stringify(widgets.timer1.tabataConfig)}</div>
      <div data-testid="timer2-tabata">{JSON.stringify(widgets.timer2.tabataConfig)}</div>
      <button
        type="button"
        onClick={() => widgets.setTabataConfig('timer1', { workSeconds: 50, restSeconds: 10, rounds: 5, prepSeconds: 3, earlyStartSeconds: 1 })}
      >
        Edit Timer1 Tabata
      </button>
      <CoachTimerCard slot="timer1" />
      <CoachTimerCard slot="timer2" />
    </div>
  );
}

function AthleteWrapper({ children }: { children: ReactNode }) {
  return (
    <AppProvider initial={makeAthleteState()}>
      <FocusProvider>{children}</FocusProvider>
    </AppProvider>
  );
}

function CoachWrapper({ children }: { children: ReactNode }) {
  return (
    <AppProvider initial={makeCoachState()}>
      <FocusProvider>
        <CoachMusicProvider>
          <CoachWidgetsProvider>{children}</CoachWidgetsProvider>
        </CoachMusicProvider>
      </FocusProvider>
    </AppProvider>
  );
}

describe('FocusTimerWidget & CoachTimerCard controls', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('persists unsaved Tabata edits to settings.focusLastTabataConfig in Athlete mode', async () => {
    render(<AthleteProbe />, { wrapper: AthleteWrapper });

    await waitFor(() => expect(screen.getByTestId('focus-tabata')).toBeTruthy());

    act(() => {
      fireEvent.click(screen.getByText('Edit Tabata'));
    });

    const saved = JSON.parse(screen.getByTestId('last-tabata').textContent || 'null');
    expect(saved).toEqual({
      workSeconds: 45,
      restSeconds: 15,
      rounds: 6,
      prepSeconds: 5,
      earlyStartSeconds: 3,
    });

    act(() => {
      fireEvent.click(screen.getByText('Enter Focus'));
    });

    const reEntered = JSON.parse(screen.getByTestId('focus-tabata').textContent || 'null');
    expect(reEntered).toEqual(saved);
  });

  it('shares Tabata config between Coach timer1 and timer2 and hides Auto-Rest while enabling Tabata presets', async () => {
    render(<CoachProbe />, { wrapper: CoachWrapper });

    await waitFor(() => expect(screen.getByTestId('timer1-tabata')).toBeTruthy());

    // Expand timer1 & timer2 from STRIP to HALF so full controls are visible
    const halfBtns = screen.getAllByRole('button', { name: 'Half screen' });
    act(() => {
      fireEvent.click(halfBtns[0]);
      fireEvent.click(halfBtns[1]);
    });

    // Coach timer2 is in COUNTDOWN mode and should not show Auto-Rest switch
    expect(screen.queryByRole('switch')).toBeNull();

    // Editing timer1 Tabata updates both timer1, timer2, and settings.focusLastTabataConfig
    act(() => {
      fireEvent.click(screen.getByText('Edit Timer1 Tabata'));
    });

    const expected = {
      workSeconds: 50,
      restSeconds: 10,
      rounds: 5,
      prepSeconds: 3,
      earlyStartSeconds: 1,
    };
    expect(JSON.parse(screen.getByTestId('coach-last-tabata').textContent || 'null')).toEqual(expected);
    expect(JSON.parse(screen.getByTestId('timer1-tabata').textContent || 'null')).toEqual(expected);
    expect(JSON.parse(screen.getByTestId('timer2-tabata').textContent || 'null')).toEqual(expected);

    // Switch timer1 to TABATA mode and verify Tabata presets are rendered
    const tabataTabs = screen.getAllByRole('button', { name: 'Tabata' });
    act(() => {
      fireEvent.click(tabataTabs[0]);
    });

    expect(screen.getAllByText('Core 40/20').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sprint 20/10').length).toBeGreaterThan(0);
  });

  it('re-compresses expanded Countdown and Tabata preset strips on Start and Reset', async () => {
    render(<AthleteProbe />, { wrapper: AthleteWrapper });

    // Switch to Countdown ('Timer')
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Timer' }));
    });

    // Auto-rest toggle is present in Athlete mode
    expect(screen.getByRole('switch')).toBeTruthy();

    // Expand Countdown presets via "..." button
    const expandCdBtn = screen.getByRole('button', { name: 'More presets' });
    expect(expandCdBtn.getAttribute('aria-expanded')).toBe('false');
    act(() => {
      fireEvent.click(expandCdBtn);
    });
    expect(screen.getByRole('button', { name: 'Collapse presets' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Custom' })).toBeTruthy();

    // Start countdown -> auto-compresses (and hides stopped controls while running), Reset -> stays compressed
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    });
    expect(screen.getByRole('button', { name: 'More presets' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Collapse presets' })).toBeNull();

    // Switch to Tabata (3 presets -> "..." shown when containerWidth === 0)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Tabata' }));
    });

    // Summary text like "40s / 20s · 4×" is removed
    expect(screen.queryByText(/40s \/ 20s/)).toBeNull();

    const expandTabBtn = screen.getByRole('button', { name: 'More presets' });
    act(() => {
      fireEvent.click(expandTabBtn);
    });
    expect(screen.getByRole('button', { name: 'Collapse presets' })).toBeTruthy();

    // Start Tabata -> Reset -> stays compressed
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    });
    expect(screen.getByRole('button', { name: 'More presets' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Collapse presets' })).toBeNull();
  });

  it('distinguishes horizontal swipe from tap in FocusCounterWidget without incrementing on swipe', async () => {
    const dispatchPointer = (el: Element, type: string, pointerId: number, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      el.dispatchEvent(ev);
    };

    const { container } = render(
      <div data-no-swipe>
        <FocusCounterWidget size="HALF" />
      </div>,
      { wrapper: AthleteWrapper },
    );

    const tapZone = screen.getByRole('button', { name: 'Add 1 (0)' });
    const viewport = tapZone.closest('.overflow-x-hidden') as HTMLElement;
    const rail = container.querySelector('.kh-swipe-rail') as HTMLElement;
    const indicator = container.querySelector('.kh-mode-pill-indicator') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    // Horizontal swipe starting directly on the +1 button drags rail & indicator live and ignores bubbling child lostpointercapture
    act(() => {
      dispatchPointer(tapZone, 'pointerdown', 1, 240, 100);
      dispatchPointer(tapZone, 'pointermove', 1, 220, 101);
      const childLost = new Event('lostpointercapture', { bubbles: true });
      Object.defineProperty(childLost, 'pointerId', { value: 1 });
      tapZone.dispatchEvent(childLost);
    });

    expect(rail.getAttribute('data-dragging')).toBe('true');
    expect(rail.style.transform).not.toBe('translate3d(0%, 0, 0)');
    expect(rail.style.transform).not.toBe('translate3d(-100%, 0, 0)');
    expect(indicator.style.transform).not.toBe('translate3d(0%, 0, 0)');
    expect(indicator.style.transform).not.toBe('translate3d(100%, 0, 0)');

    // A short ~55px swipe (matching PageSwiper threshold on 360px width) commits the switch without incrementing
    act(() => {
      dispatchPointer(tapZone, 'pointermove', 1, 185, 102);
      dispatchPointer(tapZone, 'pointerup', 1, 185, 102);
      fireEvent.click(tapZone, { detail: 1 });
    });

    expect(rail.getAttribute('data-dragging')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sum' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Add 1 (0)', hidden: true })).toBeTruthy();

    // Tapping Total opens keypad; short swipe back to Tap (+1) does not open keypad
    const totalZone = screen.getByRole('button', { name: 'Add value (0)' });
    act(() => {
      dispatchPointer(totalZone, 'pointerdown', 2, 120, 100);
      dispatchPointer(totalZone, 'pointermove', 2, 176, 100);
      dispatchPointer(totalZone, 'pointerup', 2, 176, 100);
      fireEvent.click(totalZone, { detail: 1 });
    });

    expect(screen.getByRole('button', { name: 'Tap (+1)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();

    // Real tap on +1 still increments normally
    act(() => {
      dispatchPointer(tapZone, 'pointerdown', 3, 150, 100);
      dispatchPointer(tapZone, 'pointerup', 3, 150, 100);
      fireEvent.click(tapZone, { detail: 1 });
    });
    expect(screen.getByRole('button', { name: 'Add 1 (1)' })).toBeTruthy();
  });

  it('swipes FocusTimerWidget across Stopwatch to Countdown inside [data-no-swipe] without starting Stopwatch', async () => {
    const dispatchPointer = (el: Element, type: string, pointerId: number, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      el.dispatchEvent(ev);
    };

    const { container } = render(
      <div data-no-swipe>
        <FocusTimerWidget size="HALF" />
      </div>,
      { wrapper: AthleteWrapper },
    );

    const stopwatchStage = container.querySelector('.kh-timer-stage-wrap') as HTMLElement;
    const viewport = stopwatchStage.closest('.overflow-x-hidden') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    act(() => {
      dispatchPointer(stopwatchStage, 'pointerdown', 4, 240, 100);
      dispatchPointer(stopwatchStage, 'pointermove', 4, 185, 100);
      dispatchPointer(stopwatchStage, 'pointerup', 4, 185, 100);
      fireEvent.click(stopwatchStage, { detail: 1 });
    });

    expect(screen.getByRole('button', { name: 'Timer' }).getAttribute('aria-pressed')).toBe('true');
  });
});
