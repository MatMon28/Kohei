// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../src/components/common/Modal';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { CompetitionView } from '../src/components/competition/CompetitionView';
import {
  computeDisciplinePersonalBests,
  EventScoreGrid,
} from '../src/components/competition/EventScoreGrid';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { en } from '../src/i18n/en';
import type { Apparatus, AppState, Competition, CompetitionEvent, Routine, Skill } from '../src/types';

function makeEvent(
  apparatus: Apparatus,
  finalScore: number,
  overrides: Partial<CompetitionEvent> = {},
): CompetitionEvent {
  return {
    apparatus,
    dScore: 4.5,
    eScore: Number((finalScore - 4.5).toFixed(3)),
    neutralDeduction: 0,
    finalScore,
    fallCount: 0,
    routineMode: 'NONE',
    skillOverrides: [],
    ...overrides,
  };
}

function makeMeet(
  id: string,
  events: CompetitionEvent[],
  overrides: Partial<Competition> = {},
): Competition {
  return {
    id,
    name: `Meet ${id}`,
    date: '2026-03-15',
    discipline: 'WAG',
    category: 'SENIOR',
    competitionContext: 'INDIVIDUAL',
    events,
    allAroundTotal: events.reduce((s, e) => s + (e.finalScore ?? 0), 0),
    ...overrides,
  };
}

const defaultGridProps = {
  droppedApparatus: undefined as Apparatus | undefined,
  pbApparatusSet: new Set<Apparatus>(),
  meetExpanded: false,
  expandedApparatus: null as Apparatus | null,
  onToggleApparatus: vi.fn(),
  routines: [] as Routine[],
  profile: null,
  lang: 'en' as const,
  t: en,
  code: (ap: Apparatus) => ap,
  apparatusName: (ap: Apparatus) => ap,
  skillName: (skill: Skill) => skill.nameEn,
  resolveSkill: () => undefined,
};

describe('computeDisciplinePersonalBests', () => {
  it('returns bestAAMeetId as null when 0 or 1 meet exists', () => {
    expect(computeDisciplinePersonalBests([])).toEqual({
      pbByApparatus: new Map(),
      bestAAMeetId: null,
    });

    const single = makeMeet('m1', [
      makeEvent('VT', 12.5),
      makeEvent('UB', 11.8),
      makeEvent('BB', 12.1),
      makeEvent('FX', 12.3),
    ]);
    const res = computeDisciplinePersonalBests([single]);
    expect(res.bestAAMeetId).toBeNull();
    expect(res.pbByApparatus.get('VT')).toBe(12.5);
  });

  it('ignores dropped scores (AVANZATO_L1 individual UB/SB rule) and picks highest non-dropped score + bestAAMeetId', () => {
    const meetWithDrop = makeMeet(
      'm1',
      [
        makeEvent('VT', 13.0),
        makeEvent('UB', 11.5), // lower than SB -> dropped under AVANZATO_L1 individual
        makeEvent('SB', 12.0),
        makeEvent('BB', 12.4),
        makeEvent('FX', 12.6),
      ],
      {
        discipline: 'WAG',
        category: 'ALLIEVE',
        goldLevel: 'AVANZATO_L1',
        competitionContext: 'INDIVIDUAL',
      },
    );

    const meetWithoutDrop = makeMeet(
      'm2',
      [
        makeEvent('VT', 12.8),
        makeEvent('UB', 11.0), // lower than m1's dropped 11.5, but NOT dropped here
        makeEvent('BB', 12.9),
        makeEvent('FX', 12.2),
      ],
      {
        discipline: 'WAG',
        category: 'ALLIEVE',
        competitionContext: 'TEAM',
      },
    );

    const res = computeDisciplinePersonalBests([meetWithDrop, meetWithoutDrop]);
    expect(res.pbByApparatus.get('VT')).toBe(13.0);
    expect(res.pbByApparatus.get('UB')).toBe(11.0);
    expect(res.pbByApparatus.get('SB')).toBe(12.0);
    expect(res.pbByApparatus.get('BB')).toBe(12.9);
    expect(res.pbByApparatus.get('FX')).toBe(12.6);
    // meetWithDrop AA (excluding dropped UB) = 13.0 + 12.0 + 12.4 + 12.6 = 50.0
    // meetWithoutDrop AA = 12.8 + 11.0 + 12.9 + 12.2 = 48.9
    expect(res.bestAAMeetId).toBe('m1');
  });
});

describe('EventScoreGrid', () => {
  it('uses grid-cols-3 for 3 and 6 events, grid-cols-2 for 4 events, and grid-cols-1 when meetExpanded is true', () => {
    const threeEvents = [makeEvent('VT', 12.1), makeEvent('UB', 11.4), makeEvent('BB', 12.0)];
    const { container, rerender } = render(
      <EventScoreGrid {...defaultGridProps} events={threeEvents} />,
    );
    expect(container.firstElementChild?.className).toContain('grid-cols-3');

    const sixEvents = [
      makeEvent('FX', 12.1),
      makeEvent('PH', 11.4),
      makeEvent('SR', 12.0),
      makeEvent('VT', 12.5),
      makeEvent('PB', 11.9),
      makeEvent('HB', 12.2),
    ];
    rerender(<EventScoreGrid {...defaultGridProps} events={sixEvents} />);
    expect(container.firstElementChild?.className).toContain('grid-cols-3');

    const fourEvents = [
      makeEvent('VT', 12.1),
      makeEvent('UB', 11.4),
      makeEvent('BB', 12.0),
      makeEvent('FX', 12.3),
    ];
    rerender(<EventScoreGrid {...defaultGridProps} events={fourEvents} />);
    expect(container.firstElementChild?.className).toContain('grid-cols-2');

    rerender(<EventScoreGrid {...defaultGridProps} events={fourEvents} meetExpanded={true} />);
    expect(container.firstElementChild?.className).toContain('grid-cols-1');
  });

  it('compressed mode omits PB badge, shows Drop badge + line-through on dropped score, and shows chevron on each button', () => {
    const events = [
      makeEvent('VT', 13.1),
      makeEvent('UB', 10.5),
      makeEvent('BB', 12.2),
    ];
    render(
      <EventScoreGrid
        {...defaultGridProps}
        events={events}
        droppedApparatus="UB"
        pbApparatusSet={new Set<Apparatus>(['VT'])}
        meetExpanded={false}
      />,
    );

    expect(screen.queryByText(en.comp.pb)).toBeNull();
    expect(screen.getByText(en.comp.drop).textContent).toBe(en.comp.drop);
    expect(screen.getByText('10.500').textContent).toBe('10.500');
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('whole-meet expanded shows routine name, D/E chips (and V1/V2 for 2-vault finals), while hiding notes and fall pills', () => {
    const routines: Routine[] = [
      {
        id: 'r-bb',
        name: 'Beam Clean',
        discipline: 'WAG',
        category: 'SENIOR',
        apparatus: 'BB',
        isVault: false,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-01-01',
      },
      {
        id: 'r-vt1',
        name: 'Yurchenko Full',
        discipline: 'WAG',
        category: 'SENIOR',
        apparatus: 'VT',
        isVault: true,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-01-01',
      },
      {
        id: 'r-vt2',
        name: 'Tsukahara Layout',
        discipline: 'WAG',
        category: 'SENIOR',
        apparatus: 'VT',
        isVault: true,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-01-01',
      },
    ];
    const events: CompetitionEvent[] = [
      makeEvent('VT', 13.45, {
        vaults: [
          { dScore: 4.6, eScore: 8.9, neutralDeduction: 0, score: 13.5, vaultRoutineId: 'r-vt1' },
          { dScore: 4.4, eScore: 9.0, neutralDeduction: 0, score: 13.4, vaultRoutineId: 'r-vt2' },
        ],
      }),
      makeEvent('BB', 12.3, {
        routineId: 'r-bb',
        dScore: 4.7,
        eScore: 7.6,
        fallCount: 1,
        notes: 'Wobble on acro series',
      }),
    ];

    render(
      <EventScoreGrid
        {...defaultGridProps}
        events={events}
        routines={routines}
        meetExpanded={true}
      />,
    );

    expect(screen.getByText('Beam Clean')).toBeTruthy();
    expect(screen.getByText('Yurchenko Full · Tsukahara Layout')).toBeTruthy();
    expect(screen.getByText('V1')).toBeTruthy();
    expect(screen.getByText('13.500')).toBeTruthy();
    expect(screen.getByText('V2')).toBeTruthy();
    expect(screen.getByText('13.400')).toBeTruthy();
    expect(screen.getByText('D')).toBeTruthy();
    expect(screen.getByText('4.700')).toBeTruthy();
    expect(screen.getByText('E')).toBeTruthy();
    expect(screen.getByText('7.600')).toBeTruthy();

    expect(screen.queryByText('Wobble on acro series')).toBeNull();
    expect(screen.queryByText(en.comp.oneFall)).toBeNull();
  });

  it('tapping an apparatus tile expands it with 4-col breakdown, Note, PB badge, conditional fall pill, collapse on 2nd tap, and switch on another tap', () => {
    const events: CompetitionEvent[] = [
      makeEvent('VT', 13.2, {
        dScore: 4.6,
        eScore: 8.7,
        neutralDeduction: 0.1,
        fallCount: 0,
        notes: 'Stuck landing',
      }),
      makeEvent('BB', 11.4, {
        dScore: 4.5,
        eScore: 7.9,
        neutralDeduction: 0,
        fallCount: 2,
        notes: 'Fell on dismount',
      }),
    ];

    const onToggle = vi.fn();
    let expandedApparatus: Apparatus | null = null;

    const { rerender } = render(
      <EventScoreGrid
        {...defaultGridProps}
        events={events}
        pbApparatusSet={new Set<Apparatus>(['VT'])}
        expandedApparatus={expandedApparatus}
        onToggleApparatus={(ap) => {
          onToggle(ap);
          expandedApparatus = expandedApparatus === ap ? null : ap;
        }}
      />,
    );

    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[0]);
    expect(onToggle).toHaveBeenLastCalledWith('VT');

    rerender(
      <EventScoreGrid
        {...defaultGridProps}
        events={events}
        pbApparatusSet={new Set<Apparatus>(['VT'])}
        expandedApparatus={expandedApparatus}
        onToggleApparatus={(ap) => {
          onToggle(ap);
          expandedApparatus = expandedApparatus === ap ? null : ap;
        }}
      />,
    );

    const expandedVtBtn = screen.getAllByRole('button')[0];
    const expandedVtCard = expandedVtBtn.parentElement as HTMLElement;
    expect(expandedVtCard.className).toContain('col-span-full');
    expect(expandedVtBtn.getAttribute('aria-expanded')).toBe('true');

    // 4-column D / E / ND / Final breakdown
    expect(within(expandedVtCard).getByText('D')).toBeTruthy();
    expect(within(expandedVtCard).getByText('4.600')).toBeTruthy();
    expect(within(expandedVtCard).getByText('E')).toBeTruthy();
    expect(within(expandedVtCard).getByText('8.700')).toBeTruthy();
    expect(within(expandedVtCard).getByText(en.comp.ndShort)).toBeTruthy();
    expect(within(expandedVtCard).getByText('0.100')).toBeTruthy();
    expect(within(expandedVtCard).getByText(en.comp.finalShort)).toBeTruthy();
    expect(within(expandedVtCard).getByText('13.200')).toBeTruthy();

    // Note block & PB badge visible, fall pill absent for fallCount === 0
    expect(within(expandedVtCard).getByText(en.comp.note)).toBeTruthy();
    expect(within(expandedVtCard).getByText('Stuck landing')).toBeTruthy();
    expect(within(expandedVtBtn).getByText(en.comp.pb)).toBeTruthy();
    expect(expandedVtBtn.querySelector('svg.lucide-triangle-alert')).toBeNull();

    // Switch expansion to BB
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(onToggle).toHaveBeenLastCalledWith('BB');

    rerender(
      <EventScoreGrid
        {...defaultGridProps}
        events={events}
        pbApparatusSet={new Set<Apparatus>(['VT'])}
        expandedApparatus={expandedApparatus}
        onToggleApparatus={(ap) => {
          onToggle(ap);
          expandedApparatus = expandedApparatus === ap ? null : ap;
        }}
      />,
    );

    const [collapsedVtBtn, expandedBbBtn] = screen.getAllByRole('button');
    const expandedBbCard = expandedBbBtn.parentElement as HTMLElement;
    expect(collapsedVtBtn.getAttribute('aria-expanded')).toBe('false');
    expect(expandedBbBtn.getAttribute('aria-expanded')).toBe('true');
    expect(expandedBbCard.className).toContain('col-span-full');
    expect(within(expandedBbBtn).getByText('2 falls')).toBeTruthy();
    expect(within(expandedBbCard).getByText('Fell on dismount')).toBeTruthy();

    // Collapse on second tap
    fireEvent.click(expandedBbBtn);
    expect(onToggle).toHaveBeenLastCalledWith('BB');
    rerender(
      <EventScoreGrid
        {...defaultGridProps}
        events={events}
        pbApparatusSet={new Set<Apparatus>(['VT'])}
        expandedApparatus={expandedApparatus}
        onToggleApparatus={(ap) => {
          onToggle(ap);
          expandedApparatus = expandedApparatus === ap ? null : ap;
        }}
      />,
    );
    expect(screen.getAllByRole('button')[1].getAttribute('aria-expanded')).toBe('false');
  });
});

describe('CompetitionView integration', () => {
  function makeState(competitions: Competition[]): AppState {
    const base = emptyState();
    return {
      ...base,
      profile: {
        id: 'p-comp',
        role: 'GYMNAST',
        name: 'Giulia',
        discipline: 'WAG',
        category: 'SENIOR',
        language: 'en',
        onboardingCompleted: true,
      },
      competitions,
    };
  }

  it('filters meets by active discipline, orders newest first, shows AA PB badge on expand, and supports Confirm Delete + Undo', async () => {
    const olderWag = makeMeet('m-old', [makeEvent('VT', 12.5), makeEvent('FX', 12.0)], {
      name: 'Winter Open',
      date: '2026-01-15',
      discipline: 'WAG',
    });
    const bestWag = makeMeet('m-best', [makeEvent('VT', 13.4), makeEvent('FX', 13.1)], {
      name: 'Spring Nationals',
      date: '2026-04-20',
      discipline: 'WAG',
    });
    const otherMag = makeMeet('m-mag', [makeEvent('FX', 14.0)], {
      name: 'MAG Cup',
      date: '2026-05-01',
      discipline: 'MAG',
    });

    render(
      <AppProvider initial={makeState([olderWag, otherMag, bestWag])}>
        <CompetitionView />
        <ConfirmHost />
        <UndoRemovalNotice />
      </AppProvider>,
    );

    // MAG meet is hidden under WAG profile; WAG meets are ordered newest-first
    expect(screen.queryByText('MAG Cup')).toBeNull();
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Spring Nationals');
    expect(cards[1].textContent).toContain('Winter Open');

    // Expand best AA meet -> PB badges appear (AA + apparatus PBs); older meet has none
    fireEvent.click(within(cards[0]).getByRole('button', { name: /Spring Nationals/i }));
    expect(within(cards[0]).getAllByText(en.comp.pb).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(within(cards[1]).getByRole('button', { name: /Winter Open/i }));
    expect(within(cards[1]).queryAllByText(en.comp.pb)).toHaveLength(0);

    // Delete meet -> Confirm dialog -> removed -> Undo restores it
    fireEvent.click(within(cards[0]).getByRole('button', { name: en.common.delete }));
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: en.common.delete }));

    await waitFor(() => {
      expect(screen.queryByText('Spring Nationals')).toBeNull();
    });

    fireEvent.click(await screen.findByRole('button', { name: en.common.undo }));
    expect(screen.getByText('Spring Nationals').textContent).toBe('Spring Nationals');
  });
});
