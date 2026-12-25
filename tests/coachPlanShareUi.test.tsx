// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachImportPlanModal } from '../src/components/coach/modals/CoachImportPlanModal';
import { CoachShareChooserModal } from '../src/components/coach/modals/CoachShareChooserModal';
import { CoachSharePlanModal } from '../src/components/coach/modals/CoachSharePlanModal';
import { AppProvider, useAppState } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { en } from '../src/i18n/en';
import { consumeSharedPlanErrorFlag } from '../src/utils/coachPlanShareIntake';
import type {
  AppState,
  CoachGroup,
  CoachPlannedSession,
  PrepCategory,
  PrepPlan,
  SharedPlanBundle,
} from '../src/types';
import { SHARED_PLAN_FORMAT, SHARED_PLAN_VERSION } from '../src/types';
import { fmt } from '../src/utils/search';

const {
  mockCanShareFile,
  mockSaveLocalFile,
  mockShareLocalFile,
  mockShareLinkText,
} = vi.hoisted(() => ({
  mockCanShareFile: vi.fn(),
  mockSaveLocalFile: vi.fn(),
  mockShareLocalFile: vi.fn(),
  mockShareLinkText: vi.fn(),
}));

vi.mock('../src/utils/fileExport', () => ({
  canShareFile: mockCanShareFile,
  saveLocalFile: mockSaveLocalFile,
  shareLocalFile: mockShareLocalFile,
  shareLinkText: mockShareLinkText,
  formatBytes: (n: number) => `${n} B`,
  withSize: (text: string, bytes: number) => `${text} (${bytes} B)`,
}));

const NOW = '2026-12-20T10:00:00.000Z';
const WEEK_START = '2026-12-21'; // Monday
const MON = '2026-12-21';
const WED = '2026-12-23';

function makeCoachState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Coach Marco',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    ...overrides,
  };
}

function makeGroup(overrides: Partial<CoachGroup> = {}): CoachGroup {
  return {
    id: 'grp-1',
    name: 'Senior MAG',
    discipline: 'MAG',
    categoryIds: [],
    tone: 'FX',
    coachIds: [],
    trainingDays: ['mon', 'wed'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [],
    updatedAt: NOW,
    ...overrides,
  };
}

function makeSession(groupId: string, notes?: string): CoachPlannedSession {
  return {
    id: `sess-${groupId}`,
    groupId,
    name: 'Afternoon',
    isRest: false,
    startTime: '16:00',
    endTime: '17:00',
    blocks: [
      {
        id: `blk-${groupId}-1`,
        kind: 'APPARATUS',
        activity: 'FX',
        startTime: '16:00',
        endTime: '17:00',
        minutes: 60,
        splitBySubgroup: false,
        ...(notes !== undefined ? { notes } : {}),
      },
    ],
  };
}

function makeIncompressibleText(length: number): string {
  let seed = 1337;
  let out = '';
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    out += String.fromCharCode(33 + (seed % 94));
  }
  return out;
}

function makeIncomingBundle(): SharedPlanBundle {
  const customCat: PrepCategory = {
    id: 'cat-prehab',
    nameEn: 'Prehab',
    nameIt: 'Prevenzione',
    icon: 'SHIELD',
    tone: 'CORAL',
    isBuiltin: false,
    order: 0,
  };
  const prepPlan: PrepPlan = {
    id: 'prep-core',
    categoryId: 'cat-prehab',
    name: 'Core Stability',
    mode: 'SIMPLE',
    items: [{ id: 'ex-1', name: 'Hollow Hold', reps: 30 }],
    isArchived: false,
    updatedAt: NOW,
  };

  return {
    format: SHARED_PLAN_FORMAT,
    version: SHARED_PLAN_VERSION,
    kind: 'COACH_PLAN',
    exportedAt: NOW,
    scope: 'MULTI_DAY',
    sourceWeekStart: WEEK_START,
    group: {
      name: 'Guest Squad',
      discipline: 'MAG',
      tone: 'VT',
      startTime: '16:00',
      endTime: '18:00',
      subgroups: [],
    },
    days: [
      {
        weekday: 'mon',
        sourceDate: MON,
        isRest: false,
        sessions: [
          {
            id: 'src-sess-mon',
            groupId: 'src-grp',
            name: 'Monday Session',
            isRest: false,
            startTime: '16:00',
            endTime: '17:00',
            blocks: [
              {
                id: 'src-blk-prep',
                kind: 'PREP',
                activity: 'cat-prehab',
                prepPlanId: 'prep-core',
                startTime: '16:00',
                endTime: '16:30',
                minutes: 30,
                splitBySubgroup: false,
                title: 'Core Circuit',
              },
            ],
          },
        ],
      },
      {
        weekday: 'wed',
        sourceDate: WED,
        isRest: false,
        sessions: [
          {
            id: 'src-sess-wed',
            groupId: 'src-grp',
            name: 'Wednesday Session',
            isRest: false,
            startTime: '16:00',
            endTime: '17:00',
            blocks: [
              {
                id: 'src-blk-fx',
                kind: 'APPARATUS',
                activity: 'FX',
                startTime: '16:00',
                endTime: '17:00',
                minutes: 60,
                splitBySubgroup: false,
              },
            ],
          },
        ],
      },
    ],
    places: [],
    coaches: [],
    prepCategories: [customCat],
    prepPlans: [prepPlan],
  };
}

function StateObserver({ onChange }: { onChange: (state: AppState) => void }) {
  const { state } = useAppState();
  useEffect(() => {
    onChange(state);
  }, [state, onChange]);
  return null;
}

describe('Coach plan share UI modals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanShareFile.mockReturnValue(false);
    mockSaveLocalFile.mockResolvedValue({ bytes: 512 });
    mockShareLocalFile.mockResolvedValue({ bytes: 512 });
    mockShareLinkText.mockResolvedValue({ shared: false, copied: true });
  });

  it('CoachShareChooserModal renders Link and PDF options and fires callbacks', () => {
    const onShareLink = vi.fn();
    const onSharePdf = vi.fn();

    render(
      <AppProvider initial={makeCoachState()}>
        <CoachShareChooserModal
          eyebrow="Schedule"
          onShareLink={onShareLink}
          onSharePdf={onSharePdf}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    const linkBtn = screen.getByRole('button', {
      name: new RegExp(en.coach.share.asLinkTitle),
    });
    const pdfBtn = screen.getByRole('button', {
      name: new RegExp(en.coach.share.asPdfTitle),
    });

    fireEvent.click(linkBtn);
    expect(onShareLink).toHaveBeenCalledTimes(1);

    fireEvent.click(pdfBtn);
    expect(onSharePdf).toHaveBeenCalledTimes(1);
  });

  it('CoachSharePlanModal defaults scope from initialDate, shows link controls, and falls back to file export when too large', async () => {
    const group = makeGroup();
    const state = makeCoachState({
      coachGroups: [group],
      coachDayPlans: [
        {
          id: `${MON}:${group.id}`,
          date: MON,
          groupId: group.id,
          isRest: false,
          sessions: [makeSession(group.id, 'Focus on landings')],
          updatedAt: NOW,
        },
      ],
    });

    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: clipboardWrite },
    });

    // With initialDate -> defaults to DAY
    const first = render(
      <AppProvider initial={state}>
        <CoachSharePlanModal
          initialGroupId={group.id}
          initialWeekStart={WEEK_START}
          initialDate={MON}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    expect(
      screen.getByRole('button', { name: en.coach.share.scopeDay }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: en.coach.share.scopeWeek }).getAttribute('aria-pressed'),
    ).toBe('false');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: en.coach.share.shareLinkBtn })).toBeTruthy();
      expect(screen.getByRole('button', { name: en.coach.share.copyLinkBtn })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: en.coach.share.copyLinkBtn }));
    await waitFor(() => {
      expect(clipboardWrite).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('status').textContent).toContain(en.coach.share.copiedNotice);
    });
    expect(String(clipboardWrite.mock.calls[0][0])).toMatch(/#plan=KP1U?:|kohei:\/\/plan\?p=KP1U?:/);

    fireEvent.click(screen.getByRole('button', { name: en.coach.share.shareLinkBtn }));
    await waitFor(() => {
      expect(mockShareLinkText).toHaveBeenCalledTimes(1);
    });

    first.unmount();

    // Without initialDate -> defaults to WEEK; incompressible notes exceed link size limit -> file export fallback
    const hugeState = makeCoachState({
      coachGroups: [group],
      coachDayPlans: [
        {
          id: `${MON}:${group.id}`,
          date: MON,
          groupId: group.id,
          isRest: false,
          sessions: [makeSession(group.id, makeIncompressibleText(6500))],
          updatedAt: NOW,
        },
      ],
    });

    render(
      <AppProvider initial={hugeState}>
        <CoachSharePlanModal
          initialGroupId={group.id}
          initialWeekStart={WEEK_START}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    expect(
      screen.getByRole('button', { name: en.coach.share.scopeWeek }).getAttribute('aria-pressed'),
    ).toBe('true');

    await waitFor(() => {
      expect(screen.getByText(en.coach.share.tooLargeNotice)).toBeTruthy();
      expect(screen.getByRole('button', { name: en.coach.share.shareFileBtn })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: en.coach.share.copyLinkBtn })).toBeNull();
  });

  it('CoachImportPlanModal defaults to temporary group, keeps Advanced collapsed, and imports Prep plans inline', async () => {
    const savedGroup = makeGroup({ id: 'grp-saved', name: 'Other Group' });
    const bundle = makeIncomingBundle();
    let latestState = makeCoachState({ coachGroups: [savedGroup] });
    const onImported = vi.fn();
    const onClose = vi.fn();

    render(
      <AppProvider initial={latestState}>
        <StateObserver onChange={(s) => { latestState = s; }} />
        <CoachImportPlanModal
          initialBundle={bundle}
          defaultWeekStart={WEEK_START}
          onImported={onImported}
          onClose={onClose}
        />
      </AppProvider>,
    );

    const tempLabel = `${bundle.group.name} (${en.coach.share.temporarySuffix})`;
    const tempChip = screen.getByRole('button', { name: tempLabel });
    expect(tempChip.getAttribute('aria-pressed')).toBe('true');

    const advancedBtn = screen.getByRole('button', { name: en.coach.share.advancedLabel });
    expect(advancedBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('switch', { name: en.coach.share.saveToMyPlans })).toBeNull();
    expect(screen.queryByText(en.coach.share.saveToPrepLibrary)).toBeNull();

    const ctaLabel = fmt(en.coach.share.importAction, { name: tempLabel });
    fireEvent.click(screen.getByRole('button', { name: ctaLabel }));

    await waitFor(() => {
      expect(onImported).toHaveBeenCalledTimes(1);
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    const createdTemp = latestState.coachGroups.find((g) => g.isTemporary);
    expect(createdTemp?.name).toBe('Guest Squad');
    expect(latestState.prepPlans).toHaveLength(0);

    const importedMon = latestState.coachDayPlans.find(
      (d) => d.date === MON && d.groupId === createdTemp?.id,
    );
    const block = importedMon?.sessions[0]?.blocks[0];
    expect(block?.prepPlanId).toBeUndefined();
    expect(block?.inlinePrepPlan?.name).toBe('Core Stability');
  });

  it('CoachImportPlanModal pre-selects exact group match, expands Advanced options, and saves Prep plan to library when enabled', async () => {
    const exactGroup = makeGroup({ id: 'grp-exact', name: 'Guest Squad' });
    const bundle = makeIncomingBundle();
    let latestState = makeCoachState({ coachGroups: [exactGroup] });
    const onImported = vi.fn();

    render(
      <AppProvider initial={latestState}>
        <StateObserver onChange={(s) => { latestState = s; }} />
        <CoachImportPlanModal
          initialBundle={bundle}
          defaultWeekStart={WEEK_START}
          onImported={onImported}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    const exactChip = screen.getByRole('button', {
      name: new RegExp(`${exactGroup.name}.*${en.coach.share.exactMatchTag}`),
    });
    expect(exactChip.getAttribute('aria-pressed')).toBe('true');

    const advancedBtn = screen.getByRole('button', { name: en.coach.share.advancedLabel });
    expect(advancedBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(advancedBtn);
    expect(advancedBtn.getAttribute('aria-expanded')).toBe('true');

    expect(
      screen.getByRole('switch', { name: en.coach.share.saveToMyPlans }).getAttribute('aria-checked'),
    ).toBe('false');
    expect(screen.getByText(en.coach.share.saveToPrepLibrary)).toBeTruthy();
    expect(screen.getByRole('button', { name: en.coach.share.applyRecurring })).toBeTruthy();

    const prepSwitch = screen.getByRole('switch', { name: 'Core Stability' });
    expect(prepSwitch.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(prepSwitch);
    expect(prepSwitch.getAttribute('aria-checked')).toBe('true');

    const ctaLabel = fmt(en.coach.share.importAction, { name: exactGroup.name });
    fireEvent.click(screen.getByRole('button', { name: ctaLabel }));

    await waitFor(() => {
      expect(onImported).toHaveBeenCalledTimes(1);
    });

    expect(latestState.coachGroups.some((g) => g.isTemporary)).toBe(false);
    expect(latestState.prepPlans).toHaveLength(1);
    const savedPlan = latestState.prepPlans[0];
    expect(savedPlan.name).toBe('Core Stability');
    expect(savedPlan.groupIds).toEqual([exactGroup.id]);

    const importedMon = latestState.coachDayPlans.find(
      (d) => d.date === MON && d.groupId === exactGroup.id,
    );
    const block = importedMon?.sessions[0]?.blocks[0];
    expect(block?.prepPlanId).toBe(savedPlan.id);
    expect(block?.inlinePrepPlan).toBeUndefined();
  });

  it('CoachImportPlanModal Reorder mode renders 7-day slots and moves cleared day to Unassigned days', () => {
    const bundle = makeIncomingBundle();

    render(
      <AppProvider initial={makeCoachState()}>
        <CoachImportPlanModal
          initialBundle={bundle}
          defaultWeekStart={WEEK_START}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    const reorderBtn = screen.getByRole('button', { name: en.coach.share.reorderBtn });
    expect(reorderBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(reorderBtn);

    const dialog = screen.getByRole('dialog');
    const slots = dialog.querySelectorAll('[data-drop-weekday]');
    expect(slots).toHaveLength(7);
    expect(screen.queryByText(en.coach.share.unassignedDays)).toBeNull();

    const clearButtons = screen.getAllByRole('button', { name: en.coach.share.clearDaySlot });
    expect(clearButtons).toHaveLength(2);
    fireEvent.click(clearButtons[0]);

    const unassignedHeading = screen.getByText(en.coach.share.unassignedDays);
    const unassignedSection = unassignedHeading.parentElement?.parentElement;
    expect(unassignedSection).toBeTruthy();
    expect(
      within(unassignedSection as HTMLElement).getByText(en.plan.weekdays.mon),
    ).toBeTruthy();
  });

  it('consumes ?import-plan=error query flag and cleans the URL', () => {
    window.history.replaceState({}, '', '/?import-plan=error&keep=1#hash');
    expect(consumeSharedPlanErrorFlag()).toBe(true);
    expect(window.location.search).toBe('?keep=1');
    expect(window.location.hash).toBe('#hash');
    expect(consumeSharedPlanErrorFlag()).toBe(false);
    window.history.replaceState({}, '', '/');
  });
});
