import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import type { AppState } from '../src/types';
import { buildExcelExport, countExcelRecords } from '../src/utils/excelExport';
import { parseZip } from '../src/utils/zipStore';

/** Unpacks a generated .xlsx workbook using Kohei's CRC-32-verified ZIP reader. */
async function unzipWorkbook(blob: Blob): Promise<Map<string, string>> {
  const entries = await parseZip(await blob.arrayBuffer());
  const decoder = new TextDecoder('utf-8');
  return new Map(entries.map((entry) => [entry.name, decoder.decode(entry.data)]));
}

function makeExportState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p-1',
      name: 'Luca',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    },
    skills: [
      {
        id: 'sk-1',
        source: 'CUSTOM',
        discipline: 'MAG',
        apparatus: 'FX',
        codeNumber: 'I.1',
        difficultyLetter: 'C',
        difficultyValue: 0.3,
        nameEn: '=SUM(1,2) Malicious Skill',
        nameIt: 'Salto doppio',
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    routines: [
      {
        id: 'r-1',
        name: 'Comp Floor',
        discipline: 'MAG',
        category: 'SENIOR',
        apparatus: 'FX',
        isVault: false,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'v-1',
        name: 'Tsukahara',
        discipline: 'MAG',
        category: 'SENIOR',
        apparatus: 'VT',
        isVault: true,
        vaultGroup: 3,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    routineAttempts: [
      { id: 'ra-1', date: '2026-12-02', loggedAt: '2026-12-02T16:00:00.000Z', apparatus: 'FX', routineId: 'r-1', routineType: 'FULL', nailed: true, execution: 5, landing: 'STUCK', notes: 'Clean' },
      { id: 'ra-2', date: '2026-12-02', loggedAt: '2026-12-02T16:05:00.000Z', apparatus: 'FX', routineId: 'r-1', routineType: 'FULL', nailed: false, execution: 3, landing: 'FALL' },
      { id: 'ra-3', date: '2026-12-02', loggedAt: '2026-12-02T16:10:00.000Z', apparatus: 'FX', routineId: 'r-1', routineType: 'HALF', nailed: true, execution: 4 },
    ],
    vaultAttempts: [
      { id: 'va-1', date: '2026-12-02', loggedAt: '2026-12-02T16:20:00.000Z', vaultRoutineId: 'v-1', vaultName: 'Tsukahara', nailed: true, landing: 'STUCK', execution: 5 },
      { id: 'va-2', date: '2026-12-02', loggedAt: '2026-12-02T16:22:00.000Z', vaultRoutineId: 'v-1', vaultName: 'Tsukahara', nailed: true, landing: 'SMALL_STEP', execution: 4 },
    ],
    skillAttempts: [
      { id: 'sa-1', date: '2026-12-02', loggedAt: '2026-12-02T16:30:00.000Z', apparatus: 'FX', skillId: 'sk-1', nailed: true, environmentTag: 'COMP_SURFACE' },
      { id: 'sa-2', date: '2026-12-02', loggedAt: '2026-12-02T16:31:00.000Z', apparatus: 'FX', skillId: 'sk-1', nailed: false, environmentTag: 'SOFT_MAT' },
    ],
    dayMeta: [
      { date: '2026-12-02', totalDurationMinutes: 120, apparatusDurations: { FX: 45, VT: 30 }, energyBefore: 4, satisfaction: 5, soreness: 2, sorenessAreas: ['ANKLES'], dayNotes: 'Solid' },
    ],
    prepLogs: [
      { id: 'pl-1', date: '2026-12-02', loggedAt: '2026-12-02T17:00:00.000Z', categoryId: 'conditioning', title: 'Core circuit', mode: 'SIMPLE', items: [{ id: 'i1', name: 'Hollow hold', durationSeconds: 60 }], durationMinutes: 20 },
      {
        id: 'pl-2',
        date: '2026-12-02',
        loggedAt: '2026-12-02T17:30:00.000Z',
        categoryId: 'conditioning',
        title: 'Pull-ups',
        mode: 'SETS_REPS',
        items: [
          {
            id: 'i2',
            name: 'Weighted pull-ups',
            sets: [
              { reps: 10, weightKg: 5, actualWeightKg: 8, status: 'DONE', achievedReps: 10 },
              { reps: 10, weightKg: 5, status: 'FAILED', achievedReps: 8, note: 'Grip slipped' },
            ],
          },
        ],
        durationMinutes: 15,
      },
    ],
    dayPlans: [
      { date: '2026-12-02', isRest: false, sessions: [{ id: 's1', name: 'Main', durationMinutes: 120, blocks: [{ id: 'b1', kind: 'APPARATUS', apparatus: 'FX', minutes: 45, routines: [{ id: 'rt1', routineId: 'r-1', label: 'Comp Floor', length: 'FULL', target: 2, countMode: 'NAILED' }], skills: [], done: true }] }] },
    ],
    focusCounterLogs: [
      { id: 'fc-1', date: '2026-12-02', loggedAt: '2026-12-02T17:10:00.000Z', count: 42, note: 'SECRET_COUNTER_NEVER_EXPORTED' },
    ],
    focusChallengeLogs: [
      {
        id: 'fch-1',
        date: '2026-12-02',
        loggedAt: '2026-12-02T17:20:00.000Z',
        title: 'Stick battle',
        mode: 'FIXED_ATTEMPTS',
        rankingRule: 'HIGHEST_TOTAL',
        results: [
          { participantId: '1', name: 'Luca', attempts: [5, 5], rank: 1, metricValue: 10 },
          { participantId: '2', name: 'Sam', attempts: [4, 4], rank: 2, metricValue: 8 },
        ],
      },
    ],
    competitions: [
      {
        id: 'c-1',
        name: 'Winter Meet',
        date: '2026-12-02',
        location: 'Milan',
        discipline: 'MAG',
        category: 'SENIOR',
        competitionContext: 'TEAM',
        events: [{ apparatus: 'FX', dScore: 5.2, eScore: 8.4, neutralDeduction: 0.1, finalScore: 13.5, fallCount: 0, placement: 2, routineMode: 'SAVED', routineId: 'r-1', skillOverrides: [] }],
        allAroundTotal: 13.5,
      },
    ],
  };
}

describe('zero-dependency Excel (.xlsx) export', () => {
  it('builds a valid OOXML ZIP with day-grouped summaries, combined Routines & Vaults, Challenges only (no Counters)', async () => {
    const state = makeExportState();
    const counts = countExcelRecords(state, { from: '2026-12-01', to: '2026-12-03' });
    // 2 routineAttempts (FULL) collapse to 1 row + 1 HALF row + 2 vaultAttempts collapse to 1 row = 3 grouped rows
    expect(counts.routinesAndVaults).toBe(3);
    // 2 skillAttempts on same day/skill collapse to 1 row
    expect(counts.skills).toBe(1);
    expect(counts.dailyLogs).toBe(1);
    expect(counts.prep).toBe(2);
    expect(counts.plan).toBe(1);
    expect(counts.challenges).toBe(1);
    expect(counts.competitions).toBe(1);

    const blob = buildExcelExport({ state, lang: 'en', dateRange: { from: '2026-12-01', to: '2026-12-03' } });
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const files = await unzipWorkbook(blob);

    expect(files.has('[Content_Types].xml')).toBe(true);
    expect(files.get('[Content_Types].xml')).toContain('application/vnd.openxmlformats-package.relationships+xml');
    expect(files.has('_rels/.rels')).toBe(true);
    expect(files.has('xl/workbook.xml')).toBe(true);
    expect(files.has('xl/styles.xml')).toBe(true);

    const workbookXml = files.get('xl/workbook.xml')!;
    expect(workbookXml).toContain('name="Summary"');
    expect(workbookXml).toContain('name="Routines"');
    expect(workbookXml).toContain('name="Skills"');
    expect(workbookXml).toContain('name="Daily logs"');
    expect(workbookXml).toContain('name="Prep"');
    expect(workbookXml).toContain('name="Plan"');
    expect(workbookXml).toContain('name="Challenges"');
    expect(workbookXml).toContain('name="Competitions"');

    // Sheet 2: Routines & Vaults — 1 header + 3 grouped data rows + 1 total footer row = 5 rows (NOT 5 attempt rows!)
    const rvXml = files.get('xl/worksheets/sheet2.xml')!;
    const rvRows = rvXml.match(/<row r="\d+"/g) ?? [];
    expect(rvRows.length).toBe(5);
    expect(rvXml).toContain('IF(G2&gt;0,F2/G2,0)');
    expect(rvXml).toContain('Comp Floor');
    expect(rvXml).toContain('Tsukahara');

    // Sheet 3: Skills — formula-injection safe inlineStr for '=SUM(1,2) Malicious Skill', 1 header + 1 grouped row + 1 total = 3 rows
    const skXml = files.get('xl/worksheets/sheet3.xml')!;
    const skRows = skXml.match(/<row r="\d+"/g) ?? [];
    expect(skRows.length).toBe(3);
    expect(skXml).toContain('t="inlineStr"><is><t xml:space="preserve">=SUM(1,2) Malicious Skill</t></is>');

    // Challenges included, Focus Counters NEVER included anywhere; Prep set outcomes & notes exported
    const allXml = [...files.values()].join('\n');
    expect(allXml).toContain('Stick battle');
    expect(allXml).not.toContain('SECRET_COUNTER_NEVER_EXPORTED');
    expect(allXml).toContain('Grip slipped');
    expect(allXml).toContain('8/10');
  });

  it('localizes sheet names, apparatus codes (CL), and labels in Italian', async () => {
    const state = makeExportState();
    const blob = buildExcelExport({ state, lang: 'it' });
    const files = await unzipWorkbook(blob);

    const workbookXml = files.get('xl/workbook.xml')!;
    expect(workbookXml).toContain('name="Riepilogo"');
    expect(workbookXml).toContain('name="Esercizi"');
    expect(workbookXml).toContain('name="Elementi"');
    expect(workbookXml).toContain('name="Diario giornaliero"');
    expect(workbookXml).toContain('name="Preparazione"');
    expect(workbookXml).toContain('name="Piano"');
    expect(workbookXml).toContain('name="Sfide"');
    expect(workbookXml).toContain('name="Gare"');

    const rvXml = files.get('xl/worksheets/sheet2.xml')!;
    expect(rvXml).toContain('>CL<');
    expect(rvXml).toContain('>Intero<');
    expect(rvXml).toContain('>Esercizio<');
  });

  it('respects selective sheets option and omits formulas pointing at excluded sheets', async () => {
    const state = makeExportState();
    const blob = buildExcelExport({
      state,
      lang: 'en',
      sheets: {
        summary: true,
        routinesAndVaults: true,
        skills: false,
        dailyLogs: false,
        prep: false,
        plan: false,
        challenges: false,
        competitions: false,
      },
    });
    const files = await unzipWorkbook(blob);
    const workbookXml = files.get('xl/workbook.xml')!;
    expect(workbookXml).toContain('name="Summary"');
    expect(workbookXml).toContain('name="Routines"');
    expect(workbookXml).not.toContain('name="Skills"');
    expect(workbookXml).not.toContain('name="Competitions"');

    const summaryXml = files.get('xl/worksheets/sheet1.xml')!;
    expect(summaryXml).not.toContain("'Skills'!");
    expect(summaryXml).not.toContain("'Competitions'!");
  });
});
