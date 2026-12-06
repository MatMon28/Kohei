import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider, useFocus } from '../src/context/FocusContext';
import type { AppState } from '../src/types';

function makeInitialState(): AppState {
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
  };
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <AppProvider initial={makeInitialState()}>
      <FocusProvider>{children}</FocusProvider>
    </AppProvider>
  );
}

describe('FocusContext timer launches', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('preserves existing counter.count and challenge state when launching Tabata or Countdown while Training Mode is active', async () => {
    const { result } = renderHook(() => useFocus(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current).toBeTruthy());

    act(() => {
      result.current.enterFocusMode();
    });
    expect(result.current.session.active).toBe(true);

    act(() => {
      result.current.toggleTool('counter');
      result.current.incrementCounter();
      result.current.incrementCounter();
      result.current.toggleTool('challenge');
      result.current.updateChallengeSetup((prev) => ({ ...prev, title: 'Stick test' }));
    });
    act(() => {
      result.current.startChallenge();
    });

    expect(result.current.session.counter.count).toBe(2);
    expect(result.current.session.challenge.step).toBe('LIVE');
    expect(result.current.session.challenge.setup.title).toBe('Stick test');

    act(() => {
      result.current.launchTabataInFocus({ workSeconds: 30, restSeconds: 15, rounds: 4, prepSeconds: 5 });
    });

    expect(result.current.session.timer.mode).toBe('TABATA');
    expect(result.current.session.toolOpen.timer).toBe(true);
    expect(result.current.session.toolOpen.counter).toBe(true);
    expect(result.current.session.toolOpen.challenge).toBe(true);
    expect(result.current.session.counter.count).toBe(2);
    expect(result.current.session.challenge.step).toBe('LIVE');
    expect(result.current.session.challenge.setup.title).toBe('Stick test');

    act(() => {
      result.current.launchCountdownInFocus(45);
    });

    expect(result.current.session.timer.mode).toBe('COUNTDOWN');
    expect(result.current.session.timer.cdDurationMs).toBe(45_000);
    expect(result.current.session.counter.count).toBe(2);
    expect(result.current.session.challenge.step).toBe('LIVE');
    expect(result.current.session.challenge.setup.title).toBe('Stick test');
  });
});
