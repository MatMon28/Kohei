import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachSchedulePdfModal } from '../src/components/coach/modals/CoachSchedulePdfModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { en } from '../src/i18n/en';
import type { AppState, CoachGroup, CoachRecurringPlan, PrepTone } from '../src/types';

const { mockCanShareFile, mockSaveLocalFile, mockShareLocalFile } = vi.hoisted(() => ({
  mockCanShareFile: vi.fn(),
  mockSaveLocalFile: vi.fn(),
  mockShareLocalFile: vi.fn(),
}));

vi.mock('../src/utils/fileExport', () => ({
  canShareFile: mockCanShareFile,
  saveLocalFile: mockSaveLocalFile,
  shareLocalFile: mockShareLocalFile,
  formatBytes: (n: number) => `${n} B`,
  withSize: (text: string, bytes: number) => `${text} (${bytes} B)`,
}));

const MON = '2026-12-07';

function makeGroup(id: string, name: string, tone: PrepTone): CoachGroup {
  return {
    id,
    name,
    discipline: 'MAG',
    categoryIds: [],
    tone,
    coachIds: [],
    trainingDays: ['mon', 'wed'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [],
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeRecurringPlan(groupId: string): CoachRecurringPlan {
  return {
    id: `${groupId}:mon`,
    groupId,
    weekday: 'mon',
    isRest: false,
    updatedAt: '2026-12-01T00:00:00.000Z',
    sessions: [
      {
        id: `sess-${groupId}`,
        groupId,
        name: 'Afternoon session',
        isRest: false,
        startTime: '16:00',
        endTime: '18:00',
        blocks: [
          {
            id: `blk-${groupId}-1`,
            kind: 'APPARATUS',
            activity: 'FX',
            startTime: '16:00',
            endTime: '17:00',
            minutes: 60,
            splitBySubgroup: false,
            notes: 'Tumbling drills',
          },
          {
            id: `blk-${groupId}-2`,
            kind: 'APPARATUS',
            activity: 'PH',
            startTime: '17:00',
            endTime: '18:00',
            minutes: 60,
            splitBySubgroup: false,
          },
        ],
      },
    ],
  };
}

function makeCoachState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Marco',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    coachGroups: [
      makeGroup('g1', 'Junior MAG', 'FX'),
      makeGroup('g2', 'Senior MAG', 'VT'),
    ],
    coachRecurringPlans: [makeRecurringPlan('g1')],
  };
}

describe('CoachSchedulePdfModal', () => {
  beforeEach(() => {
    localStorage.clear();
    mockCanShareFile.mockReturnValue(false);
    mockSaveLocalFile.mockResolvedValue({ bytes: 2048 });
    mockShareLocalFile.mockResolvedValue({ bytes: 2048 });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('prefills mode, date, and group selection and defaults all switches to false', () => {
    render(
      <AppProvider initial={makeCoachState()}>
        <CoachSchedulePdfModal
          initialMode="WEEK"
          initialDate={MON}
          initialGroupIds={['g1']}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    expect(screen.getByRole('button', { name: en.coach.pdf.weekOption }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: en.coach.pdf.dayOption }).getAttribute('aria-pressed')).toBe('false');

    expect(screen.getByRole('button', { name: 'Junior MAG' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Senior MAG' }).getAttribute('aria-pressed')).toBe('false');

    expect(screen.getByRole('switch', { name: en.coach.pdf.hideDate }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('switch', { name: en.coach.pdf.showRestDays }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('switch', { name: en.coach.pdf.includeLocation }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('switch', { name: en.coach.pdf.includeCoach }).getAttribute('aria-checked')).toBe('false');

    // Only 1 group is prefilled, so separate-per-group toggle stays hidden.
    expect(screen.queryByRole('switch', { name: en.coach.pdf.separatePerGroup })).toBeNull();
  });

  it('shows weekly-only switches in WEEK mode (with 2+ groups) and hides them in DAY mode', () => {
    render(
      <AppProvider initial={makeCoachState()}>
        <CoachSchedulePdfModal
          initialMode="WEEK"
          initialDate={MON}
          initialGroupIds={[]}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    // Empty initialGroupIds falls back to selecting all groups.
    expect(screen.getByRole('button', { name: 'Junior MAG' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Senior MAG' }).getAttribute('aria-pressed')).toBe('true');

    const separateSwitch = screen.getByRole('switch', { name: en.coach.pdf.separatePerGroup });
    const restSwitch = screen.getByRole('switch', { name: en.coach.pdf.showRestDays });
    expect(separateSwitch.getAttribute('aria-checked')).toBe('false');
    expect(restSwitch.getAttribute('aria-checked')).toBe('false');

    // Switching to DAY hides weekly-only switches.
    fireEvent.click(screen.getByRole('button', { name: en.coach.pdf.dayOption }));
    expect(screen.queryByRole('switch', { name: en.coach.pdf.separatePerGroup })).toBeNull();
    expect(screen.queryByRole('switch', { name: en.coach.pdf.showRestDays })).toBeNull();
  });

  it('updates live summary stats and disables export when all groups are cleared', () => {
    render(
      <AppProvider initial={makeCoachState()}>
        <CoachSchedulePdfModal
          initialMode="DAY"
          initialDate={MON}
          initialGroupIds={['g1', 'g2']}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    // g1 has 2 blocks (1 with notes), g2 has 0 blocks.
    expect(screen.getByText('2 groups · 2 rotations · 1 linked plans')).toBeTruthy();

    const exportBtn = screen.getByRole('button', { name: en.coach.pdf.generateBtn }) as HTMLButtonElement;
    expect(exportBtn.disabled).toBe(false);

    // Clear all groups -> export disabled & empty summary shown.
    fireEvent.click(screen.getByRole('button', { name: en.common.clearAll }));
    expect(exportBtn.disabled).toBe(true);
    expect(screen.getByText(en.coach.pdf.summaryNoRotations)).toBeTruthy();

    // Select all groups again -> export re-enabled.
    fireEvent.click(screen.getByRole('button', { name: en.common.selectAll }));
    expect(exportBtn.disabled).toBe(false);
    expect(screen.getByText('2 groups · 2 rotations · 1 linked plans')).toBeTruthy();
  });

  it('calls saveLocalFile directly when sharing is not available', async () => {
    render(
      <AppProvider initial={makeCoachState()}>
        <CoachSchedulePdfModal
          initialMode="DAY"
          initialDate={MON}
          initialGroupIds={['g1']}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: en.coach.pdf.generateBtn }));

    await waitFor(() => {
      expect(mockSaveLocalFile).toHaveBeenCalledTimes(1);
    });
    const [blob, filename] = mockSaveLocalFile.mock.calls[0] as [Blob, string];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBeGreaterThan(0);
    expect(filename).toBe(`kohei_schedule_${MON}.pdf`);

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain(en.coach.pdf.exported);
    });
  });

  it('opens SaveOrShareModal when sharing is supported and shares on tap', async () => {
    mockCanShareFile.mockReturnValue(true);

    render(
      <AppProvider initial={makeCoachState()}>
        <CoachSchedulePdfModal
          initialMode="WEEK"
          initialDate={MON}
          initialGroupIds={['g1']}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: en.coach.pdf.generateBtn }));

    await waitFor(() => {
      expect(screen.getByText(en.backup.saveOrShareTitle)).toBeTruthy();
    });
    expect(mockSaveLocalFile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.backup.shareOption) }));

    await waitFor(() => {
      expect(mockShareLocalFile).toHaveBeenCalledTimes(1);
    });
    const [blob, filename] = mockShareLocalFile.mock.calls[0] as [Blob, string];
    expect(blob).toBeInstanceOf(Blob);
    expect(filename).toBe(`kohei_schedule_week_${MON}.pdf`);
  });
});
