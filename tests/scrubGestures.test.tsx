import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoachMusicStrip, timelineSecFromClientX } from '../src/components/coach/CoachMusicStrip';
import { InteractiveLineChart, indexFromClientX } from '../src/components/stats/charts';
import { en } from '../src/i18n/en';

const { mockSeek } = vi.hoisted(() => ({
  mockSeek: vi.fn(),
}));

vi.mock('../src/context/AppContext', () => {
  const makeCtx = () => ({
    state: {
      coachMusicTracks: [{ id: 'tr-1', title: 'Floor Routine', durationSeconds: 120, createdAt: '2026-01-01' }],
      coachMusicFolders: [],
      coachMusicAssignments: [],
      coachAthletes: [],
      coachGroups: [],
      prepPlans: [],
      settings: {},
    },
    activeTab: 'training',
    openModal: vi.fn(),
    t: en,
  });
  return {
    useApp: makeCtx,
    useAppState: makeCtx,
    useAppUi: makeCtx,
  };
});

vi.mock('../src/context/CoachMusicContext', () => ({
  useCoachMusicClock: () => ({
    delayRemainingSec: 0,
    effectiveTimeSec: 10,
  }),
  useCoachMusic: () => ({
    queue: {
      contextLabel: 'Morning Group',
      currentIndex: 0,
      items: [
        {
          assignmentId: 'as-1',
          trackId: 'tr-1',
          title: 'Floor Routine',
          targetLabel: 'Gymnast A',
          durationSeconds: 120,
          leadInSilenceSec: 0,
          trimStartSec: 0,
          trimEndSec: 120,
        },
      ],
    },
    currentItem: {
      assignmentId: 'as-1',
      trackId: 'tr-1',
      title: 'Floor Routine',
      targetLabel: 'Gymnast A',
      durationSeconds: 120,
      leadInSilenceSec: 0,
      trimStartSec: 0,
      trimEndSec: 120,
    },
    status: 'playing',
    isPlaying: true,
    delayRemainingSec: 0,
    effectiveTimeSec: 10,
    effectiveDurationSec: 120,
    cuedNextLabel: null,
    delayedStartEnabled: false,
    delayedStartSec: 5,
    widgetMode: 'full',
    setWidgetMode: vi.fn(),
    setDelayedStart: vi.fn(),
    playGymnast: vi.fn(),
    playPrepPlan: vi.fn(),
    playFolder: vi.fn(),
    togglePlayPause: vi.fn(),
    closeWidget: vi.fn(),
    next: vi.fn(),
    prev: vi.fn(),
    seek: mockSeek,
    jumpToQueueIndex: vi.fn(),
    swapCurrentGymnastSong: vi.fn(),
    swapQueueGymnastSong: vi.fn(),
    reorderQueue: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  mockSeek.mockReset();
});

function dispatchPointer(
  el: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: { pointerId?: number; clientX?: number; clientY?: number; pointerType?: string } = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    button: 0,
  });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(event, 'isPrimary', { value: true });
  Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'touch' });
  el.dispatchEvent(event);
}

const SAMPLE_BUCKETS = [
  { key: 'b1', label: 'Day 1', shortLabel: 'D1' },
  { key: 'b2', label: 'Day 2', shortLabel: 'D2' },
  { key: 'b3', label: 'Day 3', shortLabel: 'D3' },
  { key: 'b4', label: 'Day 4', shortLabel: 'D4' },
];

const SAMPLE_SERIES = [
  { id: 'fx', name: 'FX', tone: 'FX', values: [60, 70, 80, 90] },
];

describe('scrubGestures', () => {
  it('maps pointer X coordinates accurately to seconds and chart bucket indices', () => {
    expect(timelineSecFromClientX(50, { left: 50, width: 200 }, 120)).toBe(0);
    expect(timelineSecFromClientX(150, { left: 50, width: 200 }, 120)).toBe(60);
    expect(timelineSecFromClientX(300, { left: 50, width: 200 }, 120)).toBe(120);
    expect(timelineSecFromClientX(0, { left: 50, width: 200 }, 120)).toBe(0);

    expect(indexFromClientX(0, { left: 0, width: 300 }, 4)).toBe(0);
    expect(indexFromClientX(100, { left: 0, width: 300 }, 4)).toBe(1);
    expect(indexFromClientX(200, { left: 0, width: 300 }, 4)).toBe(2);
    expect(indexFromClientX(300, { left: 0, width: 300 }, 4)).toBe(3);
  });

  it('scrubs CoachMusicStrip timeline smoothly and commits seek only on pointerup', () => {
    const { container } = render(<CoachMusicStrip />);
    const timeline = container.querySelector('[data-music-timeline]') as HTMLElement;
    expect(timeline).toBeTruthy();

    Object.defineProperty(timeline, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 50, width: 200, top: 0, bottom: 32, right: 250, height: 32, x: 50, y: 0, toJSON: () => ({}) }),
    });

    // Initially displays 0:10
    expect(screen.getByText('0:10')).toBeTruthy();

    // Pointer down at 25% -> previews 0:30 without seeking yet
    act(() => {
      dispatchPointer(timeline, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 16 });
    });
    expect(screen.getByText('0:30')).toBeTruthy();
    expect(mockSeek).not.toHaveBeenCalled();

    // Drag to 75% -> previews 1:30 live and fill bar stays locked to cursor with no width transition lag
    act(() => {
      dispatchPointer(timeline, 'pointermove', { pointerId: 1, clientX: 200, clientY: 16 });
    });
    expect(screen.getByText('1:30')).toBeTruthy();
    const fillBar = timeline.querySelector<HTMLElement>('[style*="width: 75%"]');
    const cursorLine = timeline.querySelector<HTMLElement>('[style*="left: 75%"]');
    expect(fillBar).toBeTruthy();
    expect(cursorLine).toBeTruthy();
    expect(fillBar?.className).not.toContain('transition-');
    expect(mockSeek).not.toHaveBeenCalled();

    // Release -> seeks to 90s and restores live readout
    act(() => {
      dispatchPointer(timeline, 'pointerup', { pointerId: 1, clientX: 200, clientY: 16 });
    });
    expect(mockSeek).toHaveBeenCalledTimes(1);
    expect(mockSeek).toHaveBeenCalledWith(90);
    expect(screen.getByText('0:10')).toBeTruthy();

    // Pointercancel clears preview without calling seek again
    act(() => {
      dispatchPointer(timeline, 'pointerdown', { pointerId: 2, clientX: 150, clientY: 16 });
    });
    expect(screen.getByText('1:00')).toBeTruthy();
    act(() => {
      dispatchPointer(timeline, 'pointercancel', { pointerId: 2, clientX: 150, clientY: 16 });
    });
    expect(screen.getByText('0:10')).toBeTruthy();
    expect(mockSeek).toHaveBeenCalledTimes(1);
  });

  it('supports tap-to-toggle on InteractiveLineChart', () => {
    render(
      <InteractiveLineChart
        label="Routine Rate"
        series={SAMPLE_SERIES}
        buckets={SAMPLE_BUCKETS}
        min={0}
        max={100}
      />,
    );

    const day2Slice = screen.getByRole('button', { name: /Day 2/ });
    fireEvent.click(day2Slice);
    expect(screen.getByText('Day 2')).toBeTruthy();
    expect(screen.getByText('70%')).toBeTruthy();

    // Tapping the same slice again clears selection
    fireEvent.click(day2Slice);
    expect(screen.queryByText('Day 2')).toBeNull();
  });

  it('activates hold-and-drag scrubbing at 150 ms on InteractiveLineChart and keeps selection on release', () => {
    vi.useFakeTimers();
    const { container } = render(
      <InteractiveLineChart
        label="Routine Rate"
        series={SAMPLE_SERIES}
        buckets={SAMPLE_BUCKETS}
        min={0}
        max={100}
      />,
    );

    const plot = container.querySelector('[data-chart-plot]') as HTMLElement;
    Object.defineProperty(plot, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, width: 300, top: 0, bottom: 148, right: 300, height: 148, x: 0, y: 0, toJSON: () => ({}) }),
    });

    // Hold for 150ms at x=0 (Day 1)
    act(() => {
      dispatchPointer(plot, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 70 });
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByText('Day 1')).toBeTruthy();
    expect(screen.getByText('60%')).toBeTruthy();

    // Glide to x=100 (Day 2), x=200 (Day 3), x=300 (Day 4)
    act(() => {
      dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 100, clientY: 70 });
    });
    expect(screen.getByText('Day 2')).toBeTruthy();
    expect(screen.getByText('70%')).toBeTruthy();

    act(() => {
      dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 200, clientY: 70 });
    });
    expect(screen.getByText('Day 3')).toBeTruthy();
    expect(screen.getByText('80%')).toBeTruthy();

    act(() => {
      dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 300, clientY: 70 });
    });
    expect(screen.getByText('Day 4')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();

    // Release and synthetic click on slice 4 must NOT toggle selection off
    const day4Slice = screen.getByRole('button', { name: /Day 4/ });
    act(() => {
      dispatchPointer(plot, 'pointerup', { pointerId: 1, clientX: 300, clientY: 70 });
      fireEvent.click(day4Slice, { detail: 1 });
    });
    expect(screen.getByText('Day 4')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();
  });

  it('cancels hold-to-scrub on InteractiveLineChart if pointer moves > 8 px before 150 ms', () => {
    vi.useFakeTimers();
    const { container } = render(
      <InteractiveLineChart
        label="Routine Rate"
        series={SAMPLE_SERIES}
        buckets={SAMPLE_BUCKETS}
        min={0}
        max={100}
      />,
    );

    const plot = container.querySelector('[data-chart-plot]') as HTMLElement;
    Object.defineProperty(plot, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, width: 300, top: 0, bottom: 148, right: 300, height: 148, x: 0, y: 0, toJSON: () => ({}) }),
    });

    act(() => {
      dispatchPointer(plot, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 70 });
      dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 120, clientY: 70 });
      vi.advanceTimersByTime(200);
    });

    expect(screen.queryByText('Day 1')).toBeNull();
    expect(screen.queryByText('Day 2')).toBeNull();
  });
});
