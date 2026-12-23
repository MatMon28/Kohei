import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachMusicStrip } from '../src/components/coach/CoachMusicStrip';
import { TrimSilenceModal } from '../src/components/modals/TrimSilenceModal';
import { emptyState } from '../src/context/appStorage';
import { en } from '../src/i18n/en';
import type { AppState } from '../src/types';
import { extractWaveformPeaksFromChannel } from '../src/utils/musicWaveform';

const {
  mockMutate,
  mockPauseForPreview,
  mockAddMark,
  mockDeleteMark,
  mockSeek,
  mockOpenModal,
} = vi.hoisted(() => ({
  mockMutate: vi.fn(),
  mockPauseForPreview: vi.fn(),
  mockAddMark: vi.fn(),
  mockDeleteMark: vi.fn(),
  mockSeek: vi.fn(),
  mockOpenModal: vi.fn(),
}));

let mockAppState: AppState;

function makeSeedState(): AppState {
  const base = emptyState();
  const now = '2026-12-20T10:00:00.000Z';
  return {
    ...base,
    coachMusicTracks: [
      {
        id: 'tr-1',
        title: 'Floor Upbeat',
        mimeType: 'audio/wav',
        durationSeconds: 20,
        sizeBytes: 40000,
        createdAt: now,
      },
    ],
    coachMusicAssignments: [
      {
        id: 'as-1',
        trackId: 'tr-1',
        targetType: 'GYMNAST',
        targetId: 'ath-1',
        trimStartSec: 1,
        trimEndSec: 18,
        leadInSilenceSec: 1.5,
        startBeep: true,
        marks: [
          { id: 'mk-1', timeSec: 4, label: 'Opening pose' },
        ],
        isPrimary: true,
        archived: false,
        order: 0,
        addedAt: now,
      },
    ],
  };
}

vi.mock('../src/context/AppContext', () => {
  const makeCtx = () => ({
    state: mockAppState,
    mutate: (updater: (prev: AppState) => AppState) => {
      mockMutate(updater);
      mockAppState = updater(mockAppState);
    },
    activeTab: 'training',
    openModal: mockOpenModal,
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
    effectiveTimeSec: 6,
  }),
  useCoachMusic: () => ({
    queue: {
      contextLabel: 'Gold Group',
      currentIndex: 0,
      items: [
        {
          assignmentId: 'as-1',
          trackId: 'tr-1',
          title: 'Floor Upbeat',
          targetLabel: 'Sofia',
          durationSeconds: 20,
          leadInSilenceSec: 1.5,
          startBeep: true,
          trimStartSec: 1,
          trimEndSec: 18,
          marks: [{ id: 'mk-1', timeSec: 4, label: 'Opening pose' }],
        },
      ],
    },
    currentItem: {
      assignmentId: 'as-1',
      trackId: 'tr-1',
      title: 'Floor Upbeat',
      targetLabel: 'Sofia',
      durationSeconds: 20,
      leadInSilenceSec: 1.5,
      startBeep: true,
      trimStartSec: 1,
      trimEndSec: 18,
      marks: [{ id: 'mk-1', timeSec: 4, label: 'Opening pose' }],
    },
    status: 'paused',
    isPlaying: false,
    effectiveDurationSec: 19.95,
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
    pauseForPreview: mockPauseForPreview,
    closeWidget: vi.fn(),
    next: vi.fn(),
    prev: vi.fn(),
    seek: mockSeek,
    jumpToQueueIndex: vi.fn(),
    reorderQueue: vi.fn(),
    addMarkToCurrent: mockAddMark,
    deleteMarkFromCurrent: mockDeleteMark,
    archiveCurrentAssignment: vi.fn(),
  }),
}));

vi.mock('../src/storage/audioStore', () => ({
  getAudioBlob: vi.fn(async () => null),
  getNativeAudioFileUri: vi.fn(async () => null),
}));

const audioPlaySpy = vi.fn(() => Promise.resolve());
const audioPauseSpy = vi.fn();
const origAudio = globalThis.Audio;

beforeEach(() => {
  mockAppState = makeSeedState();
  mockMutate.mockReset();
  mockPauseForPreview.mockReset();
  mockAddMark.mockReset();
  mockDeleteMark.mockReset();
  mockSeek.mockReset();
  mockOpenModal.mockReset();
  audioPlaySpy.mockClear();
  audioPauseSpy.mockClear();

  class FakeAudio {
    preload = 'auto';
    src = '';
    currentTime = 0;
    duration = 20;
    paused = true;
    addEventListener = vi.fn();
    removeEventListener = vi.fn();
    play = () => {
      this.paused = false;
      return audioPlaySpy();
    };
    pause = () => {
      this.paused = true;
      audioPauseSpy();
    };
  }
  globalThis.Audio = FakeAudio as unknown as typeof Audio;
});

afterEach(() => {
  cleanup();
  globalThis.Audio = origAudio;
});

describe('Coach Music Workbench & Full Player Marks Drawer', () => {
  it('extracts normalized waveform peaks preserving quiet vs loud passages', () => {
    const samples = new Float32Array(1600);
    // Quiet first half, loud second half
    for (let i = 0; i < 800; i += 1) samples[i] = 0.05 * Math.sin(i * 0.2);
    for (let i = 800; i < 1600; i += 1) samples[i] = 0.9 * Math.sin(i * 0.2);

    const peaks = extractWaveformPeaksFromChannel(samples, 16);
    expect(peaks).toHaveLength(16);
    expect(peaks.every((p) => p >= 0.12 && p <= 1)).toBe(true);
    const firstAvg = peaks.slice(0, 8).reduce((a, b) => a + b, 0) / 8;
    const secondAvg = peaks.slice(8).reduce((a, b) => a + b, 0) / 8;
    expect(secondAvg).toBeGreaterThan(firstAvg * 3);

    // Pure silence falls back gracefully to calm flat bars
    const silent = extractWaveformPeaksFromChannel(new Float32Array(400), 12);
    expect(silent).toHaveLength(12);
    expect(silent.every((p) => p === 0.14)).toBe(true);
  });

  it('supports working Play/Pause, inline title edit, Intro/Trim/Marks tabs, Reset session, and Save in TrimSilenceModal', () => {
    const onClose = vi.fn();
    render(<TrimSilenceModal assignmentId="as-1" onClose={onClose} />);

    // Editable title at the top + fork caption
    const titleInput = screen.getByLabelText(en.music.songTitle) as HTMLInputElement;
    expect(titleInput.value).toBe('Floor Upbeat');
    expect(screen.getByText(en.music.forkNotice)).toBeTruthy();

    // Reset button is initially disabled
    const resetBtn = screen.getByRole('button', { name: en.music.resetChangesTitle }) as HTMLButtonElement;
    expect(resetBtn.disabled).toBe(true);

    // Play -> Pause toggles reliably
    const playBtn = screen.getByRole('button', { name: en.music.play });
    fireEvent.click(playBtn);
    const pauseBtn = screen.getByRole('button', { name: en.music.pause });
    expect(pauseBtn).toBeTruthy();
    fireEvent.click(pauseBtn);
    expect(audioPauseSpy).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.music.play })).toBeTruthy();

    // Edit title, Intro silence, and Marks
    fireEvent.change(titleInput, { target: { value: 'Floor Finale' } });
    expect(resetBtn.disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: en.music.tabIntro }));
    fireEvent.click(screen.getByRole('button', { name: '3s' }));
    expect(screen.getByText('+3.0s')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: `${en.music.tabMarks} (1)` }));
    const markInput = screen.getByPlaceholderText(en.music.markPlaceholder);
    fireEvent.change(markInput, { target: { value: 'Dance pass' } });
    fireEvent.submit(markInput.closest('form')!);
    expect(screen.getByText('Dance pass')).toBeTruthy();
    expect(screen.getByRole('button', { name: `${en.music.tabMarks} (2)` })).toBeTruthy();

    // Reset restores all edits made in this session
    fireEvent.click(resetBtn);
    expect(titleInput.value).toBe('Floor Upbeat');
    expect(screen.queryByText('Dance pass')).toBeNull();
    expect(screen.getByRole('button', { name: `${en.music.tabMarks} (1)` })).toBeTruthy();
    expect(resetBtn.disabled).toBe(true);

    // Re-apply an edit + mark nudge and Save
    fireEvent.change(titleInput, { target: { value: 'Floor Saved' } });
    fireEvent.click(screen.getByRole('button', { name: en.music.nudgeMarkForward }));
    fireEvent.click(screen.getByRole('button', { name: en.common.save }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockAppState.coachMusicTracks[0].title).toBe('Floor Saved');
    expect(mockAppState.coachMusicAssignments[0].marks).toEqual([
      { id: 'mk-1', timeSec: 4.5, label: 'Opening pose' },
    ]);
  });

  it('hides beep/silence zone colors in Full Player and toggles on-demand Marks drawer with direct add and no Manage button', () => {
    const { container } = render(<CoachMusicStrip />);

    // Full Player scrub bar does NOT show colored beep or silence zones
    expect(container.querySelector('.kh-music-zone-beep')).toBeNull();
    expect(container.querySelector('.kh-music-zone-silence')).toBeNull();

    // Marks drawer starts closed
    expect(screen.queryByText('Opening pose')).toBeNull();
    const toggleBtn = screen.getByRole('button', { name: en.music.toggleMarks });
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(toggleBtn.textContent).toContain('1');

    // Open Marks drawer -> shows direct add input, jump pill, and NO Manage button
    act(() => {
      fireEvent.click(toggleBtn);
    });
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Opening pose')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /manage/i })).toBeNull();

    // Direct add from the player stamps at current playhead (6s)
    const labelInput = screen.getByPlaceholderText(en.music.markPlaceholder);
    fireEvent.change(labelInput, { target: { value: 'Tumble pass' } });
    fireEvent.submit(labelInput.closest('form')!);
    expect(mockAddMark).toHaveBeenCalledWith('Tumble pass', 6);
  });
});
