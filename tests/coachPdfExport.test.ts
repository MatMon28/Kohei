import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { BUILTIN_PREP_CATEGORIES } from '../src/data/prepCategories';
import { translations } from '../src/i18n/translations';
import type {
  AppState,
  CoachDayPlan,
  CoachGroup,
  CoachPerson,
  CoachPlace,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepPlan,
} from '../src/types';
import {
  buildCoachSchedulePdf,
  coachSchedulePdfFilename,
} from '../src/utils/coachPdfExport';
import type { CoachPdfExportOptions } from '../src/utils/coachPdfModel';
import { formatDay } from '../src/utils/dates';

const MON = '2026-12-07';
const TUE = '2026-12-08';
const WED = '2026-12-09';

const CP1252_TO_CHAR: Readonly<Record<number, string>> = {
  0x80: '€',
  0x85: '…',
  0x91: '‘',
  0x92: '’',
  0x93: '“',
  0x94: '”',
  0x95: '•',
  0x96: '–',
  0x97: '—',
};

function decodeWinAnsiHex(hex: string): string {
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const byte = parseInt(hex.slice(i, i + 2), 16);
    out += CP1252_TO_CHAR[byte] ?? String.fromCharCode(byte);
  }
  return out;
}

function extractPdfTexts(pdfSource: string): string[] {
  const texts: string[] = [];
  const regex = /<([0-9A-Fa-f]*)>\s*Tj/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pdfSource)) !== null) {
    texts.push(decodeWinAnsiHex(match[1]));
  }
  return texts;
}

function countOccurrences(source: string, pattern: RegExp): number {
  const matches = source.match(pattern);
  return matches ? matches.length : 0;
}

async function readPdf(blob: Blob): Promise<{ raw: string; texts: string[] }> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const raw = new TextDecoder('latin1').decode(bytes);
  return { raw, texts: extractPdfTexts(raw) };
}

function makeGroup(
  id: string,
  name: string,
  tone: CoachGroup['tone'],
  overrides: Partial<CoachGroup> = {},
): CoachGroup {
  return {
    id,
    name,
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone,
    coachIds: ['coach_1'],
    defaultPlaceId: 'place_main',
    trainingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [
      { id: `${id}_a`, name: 'Group A', short: 'A', defaultCoachId: 'coach_1' },
      { id: `${id}_b`, name: 'Group B', short: 'B', defaultCoachId: 'coach_2' },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeBlock(
  id: string,
  startTime: string,
  endTime: string,
  overrides: Partial<CoachPlannedBlock> = {},
): CoachPlannedBlock {
  return {
    id,
    kind: 'APPARATUS',
    startTime,
    endTime,
    minutes: 60,
    splitBySubgroup: false,
    activity: 'FX',
    ...overrides,
  };
}

function makeSession(
  groupId: string,
  blocks: CoachPlannedBlock[],
  overrides: Partial<CoachPlannedSession> = {},
): CoachPlannedSession {
  return {
    id: `sess_${groupId}_${blocks[0]?.id ?? 'empty'}`,
    groupId,
    startTime: blocks[0]?.startTime ?? '16:00',
    endTime: blocks[blocks.length - 1]?.endTime ?? '18:00',
    name: 'Session',
    isRest: false,
    blocks,
    ...overrides,
  };
}

function makeDayPlan(
  groupId: string,
  date: string,
  blocks: CoachPlannedBlock[],
): CoachDayPlan {
  return {
    id: `${date}:${groupId}`,
    date,
    groupId,
    isRest: false,
    sessions: [makeSession(groupId, blocks)],
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  const coachPeople: CoachPerson[] = [
    {
      id: 'coach_1',
      name: 'Elena Rossi',
      initials: 'ER',
      role: 'Head',
      tone: 'FX',
      isMe: true,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'coach_2',
      name: 'Marco Bianchi',
      initials: 'MB',
      role: 'Assistant',
      tone: 'SR',
      isMe: false,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ];
  const coachPlaces: CoachPlace[] = [
    {
      id: 'place_main',
      name: 'Main Gym',
      tone: 'PB',
      order: 0,
    },
  ];
  return {
    ...base,
    settings: { ...base.settings, weekStartsOnMonday: true },
    prepCategories: BUILTIN_PREP_CATEGORIES,
    coachPeople,
    coachPlaces,
    ...overrides,
  };
}

describe('coachSchedulePdfFilename', () => {
  it('formats daily and weekly filenames with and without hideDate', () => {
    expect(
      coachSchedulePdfFilename({ mode: 'DAY', date: '2026-12-09', hideDate: false }, true),
    ).toBe('kohei_schedule_2026-12-09.pdf');
    expect(
      coachSchedulePdfFilename({ mode: 'DAY', date: '2026-12-09', hideDate: true }, true),
    ).toBe('kohei_schedule_generic.pdf');
    expect(
      coachSchedulePdfFilename({ mode: 'WEEK', date: '2026-12-09', hideDate: false }, true),
    ).toBe('kohei_schedule_week_2026-12-07.pdf');
    expect(
      coachSchedulePdfFilename({ mode: 'WEEK', date: '2026-12-09', hideDate: false }, false),
    ).toBe('kohei_schedule_week_2026-12-06.pdf');
    expect(
      coachSchedulePdfFilename({ mode: 'WEEK', date: '2026-12-09', hideDate: true }, true),
    ).toBe('kohei_schedule_week_generic.pdf');
  });
});

describe('buildCoachSchedulePdf', () => {
  it('builds a valid A4 landscape PDF with exact bidirectional link counts and no links on unlinked blocks', async () => {
    const prepPlan: PrepPlan = {
      id: 'prep_core',
      categoryId: 'conditioning',
      name: 'Core Tabata',
      mode: 'TABATA',
      tabata: { workSeconds: 30, restSeconds: 15, rounds: 4, restBetweenRoundsSeconds: 60 },
      items: [
        {
          id: 'ex_1',
          name: 'Hollow hold',
          durationSeconds: 30,
          sets: [{ holdSeconds: 30, restSeconds: 15 }],
          notes: 'Lower back flat',
        },
      ],
      notes: 'Keep tight body line.',
      isArchived: false,
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    const g1 = makeGroup('g1', 'Junior MAG', 'FX');
    const state = makeState({
      coachGroups: [g1],
      prepPlans: [prepPlan],
      coachDayPlans: [
        makeDayPlan('g1', MON, [
          makeBlock('b_unlinked', '16:00', '16:45', { activity: 'FX' }),
          makeBlock('b_notes', '16:45', '17:30', {
            activity: 'PH',
            notes: '1. Circles on mushroom\n2. Scissors reps',
          }),
          makeBlock('b_prep', '17:30', '18:00', {
            kind: 'PREP',
            activity: 'conditioning',
            prepPlanId: 'prep_core',
          }),
        ]),
      ],
    });

    const options: CoachPdfExportOptions = {
      mode: 'DAY',
      date: MON,
      groupIds: ['g1'],
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: true,
      includeLocation: true,
      includeCoach: true,
    };

    const blob = buildCoachSchedulePdf(state, 'en', translations.en, options);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(1000);

    const { raw, texts } = await readPdf(blob);
    expect(raw.startsWith('%PDF-1.4\n')).toBe(true);
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(raw).toContain('/MediaBox [0 0 841.89 595.28]');
    // 2 pages: 1 timetable + 1 plan page.
    expect(countOccurrences(raw, /\/Type \/Page\b/g)).toBe(2);
    // 2 connected blocks => 2 forward links + 2 back links = 4 total.
    expect(countOccurrences(raw, /\/Subtype \/Link\b/g)).toBe(4);
    expect(texts).toContain('Back');
    expect(texts).toContain(formatDay(MON, 'en', 'long'));
    expect(texts).toContain('Core Tabata');
    expect(texts).toContain('30s / 15s');
    expect(texts).toContain('Hollow hold');
    expect(texts).toContain('Location: Main Gym');
    expect(texts).toContain('Elena Rossi');
    expect(texts.join(' ')).not.toContain('Interactive timetable');
    expect(texts.join(' ')).not.toContain('Training Plan');
  });

  it('produces zero link annotations when all blocks are unlinked', async () => {
    const g1 = makeGroup('g1', 'Varsity', 'SR');
    const state = makeState({
      coachGroups: [g1],
      coachDayPlans: [
        makeDayPlan('g1', MON, [
          makeBlock('b1', '16:00', '17:00', { activity: 'SR' }),
          makeBlock('b2', '17:00', '18:00', { activity: 'HB' }),
        ]),
      ],
    });

    const blob = buildCoachSchedulePdf(state, 'en', translations.en, {
      mode: 'DAY',
      date: MON,
      groupIds: ['g1'],
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: true,
      includeLocation: true,
      includeCoach: true,
    });

    const { raw } = await readPdf(blob);
    expect(countOccurrences(raw, /\/Type \/Page\b/g)).toBe(1);
    expect(countOccurrences(raw, /\/Subtype \/Link\b/g)).toBe(0);
  });

  it('localizes Back button to Indietro in Italian and honors hideDate / include toggles', async () => {
    const g1 = makeGroup('g1', 'Squadra A', 'VT');
    const state = makeState({
      coachGroups: [g1],
      coachDayPlans: [
        makeDayPlan('g1', MON, [
          makeBlock('b1', '16:00', '17:00', {
            activity: 'VT',
            notes: 'Rincorsa e battuta',
          }),
        ]),
      ],
    });

    const blob = buildCoachSchedulePdf(state, 'it', translations.it, {
      mode: 'DAY',
      date: MON,
      groupIds: ['g1'],
      hideDate: true,
      separateTimetablePerGroup: false,
      showRestDays: false,
      includeLocation: false,
      includeCoach: false,
    });

    const { texts } = await readPdf(blob);
    expect(texts).toContain('Indietro');
    expect(texts).not.toContain('Back');
    expect(texts).not.toContain(formatDay(MON, 'it', 'long'));
    expect(texts.join(' ')).not.toContain('Main Gym');
    expect(texts.join(' ')).not.toContain('Elena Rossi');
    expect(texts.join(' ')).toContain('Rincorsa e battuta');
  });

  it('renders separate plan cards and links for connected split subgroup lanes only', async () => {
    const g1 = makeGroup('g1', 'Senior', 'PB');
    const state = makeState({
      coachGroups: [g1],
      coachDayPlans: [
        makeDayPlan('g1', MON, [
          makeBlock('b_split', '16:00', '17:00', {
            splitBySubgroup: true,
            bySubgroup: {
              g1_a: { kind: 'APPARATUS', activity: 'PB', notes: 'Swing drill' },
              g1_b: { kind: 'APPARATUS', activity: 'HB' },
            },
          }),
        ]),
      ],
    });

    const blob = buildCoachSchedulePdf(state, 'en', translations.en, {
      mode: 'DAY',
      date: MON,
      groupIds: ['g1'],
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: true,
      includeLocation: true,
      includeCoach: true,
    });

    const { raw, texts } = await readPdf(blob);
    // Only lane A has notes => 1 forward link + 1 back link = 2.
    expect(countOccurrences(raw, /\/Subtype \/Link\b/g)).toBe(2);
    expect(texts).toContain('Senior · Group A');
    expect(texts).not.toContain('Senior · Group B');
    expect(texts.join(' ')).toContain('Swing drill');
  });

  it('packs 3 non-overcrowded groups onto a shared weekly timetable page with group tags', async () => {
    const g1 = makeGroup('g1', 'Alpha', 'FX');
    const g2 = makeGroup('g2', 'Beta', 'PH');
    const g3 = makeGroup('g3', 'Gamma', 'SR');

    const state = makeState({
      coachGroups: [g1, g2, g3],
      coachDayPlans: [
        makeDayPlan('g1', MON, [
          makeBlock('b1', '16:00', '17:00', { activity: 'FX', notes: 'Alpha line' }),
        ]),
        makeDayPlan('g2', TUE, [
          makeBlock('b2', '16:00', '17:00', { activity: 'PH', notes: 'Beta pommel' }),
        ]),
        makeDayPlan('g3', WED, [
          makeBlock('b3', '16:00', '17:00', { activity: 'SR', notes: 'Gamma rings' }),
        ]),
      ],
    });

    const blob = buildCoachSchedulePdf(state, 'en', translations.en, {
      mode: 'WEEK',
      date: MON,
      groupIds: ['g1', 'g2', 'g3'],
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: true,
      includeLocation: true,
      includeCoach: true,
    });

    const { raw, texts } = await readPdf(blob);
    // 1 shared weekly timetable page + 1 plan page = 2 pages.
    expect(countOccurrences(raw, /\/Type \/Page\b/g)).toBe(2);
    // 3 connected blocks => 6 links.
    expect(countOccurrences(raw, /\/Subtype \/Link\b/g)).toBe(6);
    expect(texts).toContain('Alpha');
    expect(texts).toContain('Beta');
    expect(texts).toContain('Gamma');
  });

  it('normalizes prime symbols, deduplicates prep plan titles, and splits plan pages by timetable page', async () => {
    const warmup: PrepPlan = {
      id: 'prep_warm',
      categoryId: 'warmup',
      name: 'Riscaldamento Generale 20′',
      mode: 'SIMPLE',
      items: [{ id: 'w1', name: 'Corsa leggera', durationSeconds: 120 }],
      isArchived: false,
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const g1 = makeGroup('g1', 'G1', 'FX');
    const g2 = makeGroup('g2', 'G2', 'SR');
    const g3 = makeGroup('g3', 'G3', 'PB');
    const state = makeState({
      coachGroups: [g1, g2, g3],
      prepPlans: [warmup],
      coachDayPlans: [
        makeDayPlan('g1', MON, [
          makeBlock('b1', '16:00', '16:30', {
            kind: 'PREP',
            activity: 'warmup',
            title: 'Riscaldamento Generale 20′',
            prepPlanId: 'prep_warm',
          }),
        ]),
        makeDayPlan('g2', MON, [
          makeBlock('b2', '16:00', '16:30', { activity: 'SR', notes: 'Rings swing' }),
        ]),
        makeDayPlan('g3', MON, [
          makeBlock('b3', '16:00', '16:30', { activity: 'PB', notes: 'Dips' }),
        ]),
      ],
    });

    const blob = buildCoachSchedulePdf(state, 'it', translations.it, {
      mode: 'WEEK',
      date: MON,
      groupIds: ['g1', 'g2', 'g3'],
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: false,
      includeLocation: false,
      includeCoach: false,
    });

    const { raw, texts } = await readPdf(blob);
    // 2 timetable pages (G1+G2, G3) + 2 matching plan pages = 4 pages.
    expect(countOccurrences(raw, /\/Type \/Page\b/g)).toBe(4);
    expect(texts).toContain('Programmi rotazioni · Orario 1/2');
    expect(texts).toContain('Programmi rotazioni · Orario 2/2');
    expect(texts.join(' ')).not.toContain('Riscaldamento Generale 20?');
    expect(texts.filter((s) => s === "Riscaldamento Generale 20'")).toHaveLength(1);
  });

  it('returns a valid single-page PDF when there are no selected rotations', async () => {
    const state = makeState({ coachGroups: [] });
    const blob = buildCoachSchedulePdf(state, 'en', translations.en, {
      mode: 'DAY',
      date: MON,
      groupIds: [],
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: true,
      includeLocation: true,
      includeCoach: true,
    });

    const { raw, texts } = await readPdf(blob);
    expect(raw.startsWith('%PDF-1.4\n')).toBe(true);
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(countOccurrences(raw, /\/Type \/Page\b/g)).toBe(1);
    expect(countOccurrences(raw, /\/Subtype \/Link\b/g)).toBe(0);
    expect(texts).toContain(translations.en.coach.pdf.summaryNoRotations);
  });
});
