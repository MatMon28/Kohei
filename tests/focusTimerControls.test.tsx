import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachTimerCard } from '../src/components/coach/widgets/CoachTimerCard';
import { FocusChallengeWidget } from '../src/components/focus/FocusChallengeWidget';
import { FocusCounterWidget } from '../src/components/focus/FocusCounterWidget';
import { FocusTimerWidget } from '../src/components/focus/FocusTimerWidget';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { PrepSetRunner } from '../src/components/prep/PrepSetRunner';
import { AppProvider, useApp } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider, useCoachWidgets } from '../src/context/CoachWidgetsContext';
import { FocusProvider, useFocus } from '../src/context/FocusContext';
import type { AppState } from '../src/types';
import type { PrepRunnerItem } from '../src/utils/prep';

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
    const tabataTabs = screen.getAllByRole('tab', { name: 'Tabata' });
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
      fireEvent.click(screen.getByRole('tab', { name: 'Timer' }));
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
      fireEvent.click(screen.getByRole('tab', { name: 'Tabata' }));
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
    const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
    const indicator = container.querySelector('.kh-swipe-tabs-indicator') as HTMLElement;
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
    expect(screen.getByRole('tab', { name: 'Sum' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: 'Add 1 (0)', hidden: true })).toBeTruthy();

    // Tapping Total opens keypad; short swipe back to Tap (+1) does not open keypad
    const totalZone = screen.getByRole('button', { name: 'Add value (0)' });
    act(() => {
      dispatchPointer(totalZone, 'pointerdown', 2, 120, 100);
      dispatchPointer(totalZone, 'pointermove', 2, 176, 100);
      dispatchPointer(totalZone, 'pointerup', 2, 176, 100);
      fireEvent.click(totalZone, { detail: 1 });
    });

    expect(screen.getByRole('tab', { name: 'Tap (+1)' }).getAttribute('aria-selected')).toBe('true');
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

    expect(screen.getByRole('tab', { name: 'Timer' }).getAttribute('aria-selected')).toBe('true');
  });

  it('marks inactive SwipeTabs panes inert and aria-hidden in FocusCounterWidget and FocusTimerWidget', () => {
    const { container: counterContainer } = render(<FocusCounterWidget size="HALF" />, { wrapper: AthleteWrapper });
    const counterPanes = counterContainer.querySelectorAll('.kh-swipe-tabs-pane');
    expect(counterPanes.length).toBe(2);
    expect(counterPanes[0].hasAttribute('inert')).toBe(false);
    expect(counterPanes[0].getAttribute('aria-hidden')).toBe('false');
    expect(counterPanes[1].hasAttribute('inert')).toBe(true);
    expect(counterPanes[1].getAttribute('aria-hidden')).toBe('true');

    cleanup();

    const { container: timerContainer } = render(<FocusTimerWidget size="HALF" />, { wrapper: AthleteWrapper });
    const timerPanes = timerContainer.querySelectorAll('.kh-swipe-tabs-pane');
    expect(timerPanes.length).toBe(3);
    expect(timerPanes[0].hasAttribute('inert')).toBe(false);
    expect(timerPanes[1].hasAttribute('inert')).toBe(true);
    expect(timerPanes[2].hasAttribute('inert')).toBe(true);
  });

  it('opens TabataSetupModal from HALF size without expanding to FULL, updates Early-start bell, and saves config', () => {
    function HalfSizeProbe() {
      const { session } = useFocus();
      return (
        <div>
          <div data-testid="timer-size">{session.toolSize.timer}</div>
          <div data-testid="early-start">{String(session.timer.tabataConfig.earlyStartSeconds ?? 0)}</div>
          <FocusTimerWidget size={session.toolSize.timer} />
        </div>
      );
    }

    render(<HalfSizeProbe />, { wrapper: AthleteWrapper });
    expect(screen.getByTestId('timer-size').textContent).toBe('HALF');

    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: 'Tabata' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Tabata setup' }));
    });

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByTestId('timer-size').textContent).toBe('HALF');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: '3s' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('early-start').textContent).toBe('3');
    expect(screen.getByTestId('timer-size').textContent).toBe('HALF');
  });

  it('hides Full view button in FocusWidgetHeader when coexistCompact is true', () => {
    const { rerender } = render(<FocusTimerWidget size="HALF" coexistCompact />, { wrapper: AthleteWrapper });
    expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull();

    rerender(<FocusChallengeWidget size="HALF" coexistCompact />);
    expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull();
  });

  it('opens NumericKeypadModal on Edit time in TIMED Challenge mode and labels Strip Play/Pause button', () => {
    function TimedChallengeProbe() {
      const focus = useFocus();
      return (
        <div>
          <button
            type="button"
            onClick={() => {
              focus.updateChallengeSetup((prev) => ({ ...prev, mode: 'TIMED' }));
            }}
          >
            Set Timed
          </button>
          <button type="button" onClick={() => focus.startChallenge()}>
            Launch Challenge Probe
          </button>
          <FocusChallengeWidget size="HALF" />
          <FocusChallengeWidget size="STRIP" />
        </div>
      );
    }

    render(<TimedChallengeProbe />, { wrapper: AthleteWrapper });
    act(() => {
      fireEvent.click(screen.getByText('Set Timed'));
    });
    act(() => {
      fireEvent.click(screen.getByText('Launch Challenge Probe'));
    });

    // Strip Play/Pause button has accessible name 'Start'
    const startButtons = screen.getAllByRole('button', { name: 'Start' });
    expect(startButtons.length).toBeGreaterThanOrEqual(2);

    // Tapping Edit time opens NumericKeypadModal
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Edit time' }));
    });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows UndoRemovalNotice and restores removed Countdown preset, Tabata preset, and SUM Counter entry', () => {
    render(
      <div>
        <FocusTimerWidget size="HALF" />
        <FocusCounterWidget size="HALF" />
        <UndoRemovalNotice floating />
      </div>,
      { wrapper: AthleteWrapper },
    );

    // 1. Countdown preset removal + Undo
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: 'Timer' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'More presets' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove 30s' }));
    });
    expect(screen.queryByRole('button', { name: '30s' })).toBeNull();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    });
    expect(screen.getByRole('button', { name: '30s' })).toBeTruthy();

    // 2. Tabata preset deletion + Undo
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: 'Tabata' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'More presets' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete Core 40/20' }));
    });
    expect(screen.queryByText('Core 40/20')).toBeNull();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    });
    expect(screen.getByText('Core 40/20')).toBeTruthy();

    // 3. SUM Counter entry removal + Undo
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: 'Sum' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Add value (0)' }));
    });
    const dialog = screen.getByRole('dialog');
    act(() => {
      fireEvent.click(dialog.querySelector('button[aria-label="1"]') ?? screen.getByRole('button', { name: '1' }));
      fireEvent.click(dialog.querySelector('button[aria-label="5"]') ?? screen.getByRole('button', { name: '5' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    });
    expect(screen.getByRole('button', { name: 'Remove #1' })).toBeTruthy();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove #1' }));
    });
    expect(screen.queryByRole('button', { name: 'Remove #1' })).toBeNull();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    });
    expect(screen.getByRole('button', { name: 'Remove #1' })).toBeTruthy();
  });

  it('preserves existing counter.count and live challenge state when launching Tabata or Countdown in Focus Mode', async () => {
    const { result } = renderHook(() => useFocus(), { wrapper: AthleteWrapper });

    await waitFor(() => expect(result.current.session).toBeDefined());

    act(() => {
      result.current.enterFocusMode();
    });
    expect(result.current.session.active).toBe(true);

    act(() => {
      result.current.toggleTool('counter');
      result.current.incrementCounter();
      result.current.incrementCounter();
      result.current.toggleTool('challenge');
      result.current.updateChallengeSetup((prev) => ({ ...prev, fixedAttemptsCount: 7 }));
    });
    act(() => {
      result.current.startChallenge();
    });

    expect(result.current.session.counter.count).toBe(2);
    expect(result.current.session.challenge.step).toBe('LIVE');
    expect(result.current.session.challenge.setup.fixedAttemptsCount).toBe(7);

    act(() => {
      result.current.launchTabataInFocus({ workSeconds: 30, restSeconds: 15, rounds: 4, prepSeconds: 5 });
    });

    expect(result.current.session.timer.mode).toBe('TABATA');
    expect(result.current.session.toolOpen).toEqual({ timer: true, counter: true, challenge: true });
    expect(result.current.session.counter.count).toBe(2);
    expect(result.current.session.challenge.step).toBe('LIVE');
    expect(result.current.session.challenge.setup.fixedAttemptsCount).toBe(7);

    act(() => {
      result.current.launchCountdownInFocus(45);
    });

    expect(result.current.session.timer.mode).toBe('COUNTDOWN');
    expect(result.current.session.timer.cdDurationMs).toBe(45_000);
    expect(result.current.session.counter.count).toBe(2);
    expect(result.current.session.challenge.step).toBe('LIVE');
    expect(result.current.session.challenge.setup.fixedAttemptsCount).toBe(7);
  });

  it('restores a cleared marked set in PrepSetRunner when clicking Undo', () => {
    const initialItems: PrepRunnerItem[] = [
      {
        id: 'ex1',
        name: 'Hollow hold',
        sets: [{ holdSeconds: 30, status: 'DONE' }],
      },
    ];

    function RunnerProbe() {
      const [items, setItems] = useState<PrepRunnerItem[]>(initialItems);
      return (
        <div>
          <div data-testid="set-status">{items[0].sets?.[0]?.status ?? 'UNMARKED'}</div>
          <PrepSetRunner items={items} onChange={setItems} tone="PB" sourceKey="test-runner" />
          <UndoRemovalNotice floating />
        </div>
      );
    }

    render(<RunnerProbe />, { wrapper: AthleteWrapper });
    expect(screen.getByTestId('set-status').textContent).toBe('DONE');

    // Expand exercise row to reveal the Trash2 clear button for set #1
    act(() => {
      fireEvent.click(screen.getByText('Hollow hold'));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    });
    expect(screen.getByTestId('set-status').textContent).toBe('UNMARKED');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    });
    expect(screen.getByTestId('set-status').textContent).toBe('DONE');
  });
});
