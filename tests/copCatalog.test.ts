import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { seedCopCatalogCache, toSkill } from '../src/data/copCatalog';
import type { CopCatalogSkill } from '../src/types';
import { unifiedAttempts } from '../src/utils/attempts';

const ROOT = path.resolve(__dirname, '..');
const mag = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/cop-mag-2025.json'), 'utf8')) as CopCatalogSkill[];
const wag = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/cop-wag-2025.json'), 'utf8')) as CopCatalogSkill[];

describe('FIG 2025-2028 CoP JSON catalogs', () => {
  it('contains all 733 MAG and 573 WAG elements with unique IDs and zero raw LaTeX', () => {
    expect(mag).toHaveLength(733);
    expect(wag).toHaveLength(573);

    const seen = new Set<string>();
    for (const entry of [...mag, ...wag]) {
      expect(seen.has(entry.id), `duplicate id ${entry.id}`).toBe(false);
      seen.add(entry.id);
      expect(entry.source).toBe('COP_2025_2028');
      expect(entry.nameEn.trim().length).toBeGreaterThan(0);
      expect(entry.nameIt.trim().length).toBeGreaterThan(0);
      expect(entry.difficultyValue).toBeGreaterThan(0);
      if (entry.shorthandSvgPath !== null) {
        expect(entry.shorthandSvgPath).toMatch(/^\.\/cop-media\/shorthands\/(mag|wag)\/[A-Z]+\/.+\.svg$/);
      }
      if (entry.skillImagePath !== null && entry.skillImagePath !== undefined) {
        expect(entry.skillImagePath).toMatch(/^\.\/cop-media\/skills\/(mag|wag)\/[A-Z]+\/.+\.(svg|webp|png)$/);
      }

      for (const text of [entry.nameEn, entry.nameIt, entry.eponym ?? '']) {
        expect(text).not.toMatch(/\$|\\frac|\\text|\^\s*\\circ/);
      }

      if (entry.apparatus === 'VT') {
        expect(entry.difficultyLetter).toBeUndefined();
        expect(entry.copMeta?.vaultGroup).toBe(entry.elementGroup);
        expect(entry.hasLanding).toBe(true);
      } else {
        expect(entry.difficultyLetter).toMatch(/^[A-J]$/);
      }
    }
  });

  it('derives accurate copMeta flags for key MAG and WAG elements', () => {
    const manna = mag.find((e) => e.id === 'cop-mag-FX-I.3');
    expect(manna?.eponym).toBe('Manna');
    expect(manna?.difficultyLetter).toBe('C');
    expect(manna?.difficultyValue).toBe(0.3);

    const zapata = mag.find((e) => e.id === 'cop-mag-FX-II.42');
    expect(zapata?.eponym).toBe('Zapata');
    expect(zapata?.copMeta?.direction).toBe('FWD');
    expect(zapata?.copMeta?.isMultipleSalto).toBe(true);
    expect(zapata?.copMeta?.hasFullTwistOrMore).toBe(true);

    const pak = wag.find((e) => e.id === 'cop-wag-UB-3.404');
    expect(pak?.copMeta?.isFlight).toBe(true);
    expect(pak?.copMeta?.flightDirection).toBe('HB_TO_LB');

    const bilesFx = wag.find((e) => e.id === 'cop-wag-FX-5.1002');
    expect(bilesFx?.difficultyLetter).toBe('J');
    expect(bilesFx?.difficultyValue).toBe(1.0);
    expect(bilesFx?.eponym).toContain('Biles II');
  });

  it('derives FIG 2025-2028 enforcement metadata across MAG and WAG apparatuses', () => {
    const findMag = (id: string) => mag.find((e) => e.id === id)?.copMeta;
    const findWag = (id: string) => wag.find((e) => e.id === id)?.copMeta;

    // MAG FX
    expect(findMag('cop-mag-FX-I.3')?.repetitionGroups).toContain('FX_STRENGTH');
    expect(findMag('cop-mag-FX-I.19')?.repetitionGroups).toBeUndefined();
    expect(findMag('cop-mag-FX-I.31')?.repetitionGroups).toBeUndefined();
    expect(findMag('cop-mag-FX-I.79')?.repetitionGroups).toContain('FX_CIRCLE_FLAIR_RUSSIAN');
    expect(findMag('cop-mag-FX-I.61')?.isFxBalanceScale).toBe(true);
    expect(findMag('cop-mag-FX-III.4')?.isMultipleSalto).toBe(true);
    expect(findMag('cop-mag-FX-III.35')?.isMultipleSalto).toBe(true);
    expect(findMag('cop-mag-FX-III.18')?.juniorProhibited).toBe(true);
    expect(findMag('cop-mag-FX-IV.2')?.direction).toBe('FWD');
    expect(findMag('cop-mag-FX-IV.8')?.direction).toBe('BWD');
    expect(findMag('cop-mag-FX-II.42')?.hasOddHalfTwist).toBe(true);

    // MAG PH Russian / travel / spindle repetitionGroups
    expect(findMag('cop-mag-PH-II.97')?.repetitionGroups).toEqual(
      expect.arrayContaining(['PH_RUSSIAN_TOTAL', 'PH_RUSSIAN_END']),
    );
    expect(findMag('cop-mag-PH-II.110')?.repetitionGroups).toEqual(
      expect.arrayContaining(['PH_RUSSIAN_TOTAL', 'PH_RUSSIAN_POMMEL']),
    );
    expect(findMag('cop-mag-PH-III.57')?.repetitionGroups).toEqual(
      expect.arrayContaining(['PH_RUSSIAN_TRAVEL_33', 'PH_TRAVEL_TONG_FEI']),
    );
    expect(findMag('cop-mag-PH-III.22')?.repetitionGroups).toEqual(
      expect.arrayContaining(['PH_SPINDLE_TRAVEL_33', 'PH_TRAVEL_NIN_REYES']),
    );
    expect(findMag('cop-mag-PH-II.54')?.repetitionGroups).toEqual(
      expect.arrayContaining(['PH_HANDSTAND', 'PH_FLAIR', 'PH_BUSNARI']),
    );

    // MAG SR
    expect(findMag('cop-mag-SR-I.74')?.isSrSwingToHandstand).toBe(true);
    expect(findMag('cop-mag-SR-II.15')?.srFinalPosition).toBe('CROSS');
    expect(findMag('cop-mag-SR-II.10')?.srFinalPosition).toBe('SWALLOW');
    expect(findMag('cop-mag-SR-I.21')?.juniorProhibited).toBe(true);

    // MAG VT non-salto vs salto
    expect(Boolean(findMag('cop-mag-VT-201')?.isSalto)).toBe(false);
    expect(findMag('cop-mag-VT-207')?.isSalto).toBe(true);

    // MAG PB & HB repetitionGroups and juniorProhibited
    expect(findMag('cop-mag-PB-III.70')?.repetitionGroups).toContain('PB_SALTO_EG3_GIANT_HALF');
    expect(findMag('cop-mag-PB-III.70')?.juniorProhibited).toBe(true);
    expect(findMag('cop-mag-PB-I.5')?.repetitionGroups).toContain('PB_FRONT_UPRISE_HSTD');
    expect(findMag('cop-mag-HB-II.88')?.repetitionGroups).toContain('HB_FLIGHT_KOVACS');
    expect(findMag('cop-mag-HB-II.15')?.repetitionGroups).toContain('HB_FLIGHT_TKATCHEV');
    expect(findMag('cop-mag-HB-IV.48')?.juniorProhibited).toBe(true);

    // WAG VT
    expect(Boolean(findWag('cop-wag-VT-1.10')?.isSalto)).toBe(false);
    expect(findWag('cop-wag-VT-2.50')?.isSalto).toBe(true);
    expect(findWag('cop-wag-VT-2.50')?.direction).toBe('FWD');
    expect(findWag('cop-wag-VT-2.50')?.juniorProhibited).toBe(true);

    // WAG UB ubRootSkill, UB_TKATCHEV_*, UB_JAEGER
    expect(findWag('cop-wag-UB-2.506')?.ubRootSkill).toBe('UB_CLEAR_HIP_BWD');
    expect(findWag('cop-wag-UB-2.506')?.repetitionGroups).toContain('UB_TKATCHEV_206');
    expect(findWag('cop-wag-UB-4.608')?.repetitionGroups).toContain('UB_TKATCHEV_408');
    expect(findWag('cop-wag-UB-4.508')?.repetitionGroups).toBeUndefined();
    expect(findWag('cop-wag-UB-3.408')?.repetitionGroups).toContain('UB_JAEGER');
    expect(findWag('cop-wag-UB-6.210')?.juniorProhibited).toBe(true);

    // WAG BB DANCE classification & WOLF_TURN
    expect(findWag('cop-wag-BB-4.101')?.category).toBe('DANCE');
    expect(findWag('cop-wag-BB-4.102')?.category).toBe('DANCE');
    expect(findWag('cop-wag-BB-4.102')?.isHoldOrHandstand).toBe(true);
    expect(findWag('cop-wag-BB-3.207')?.repetitionGroups).toContain('WAG_WOLF_TURN');
    expect(findWag('cop-wag-BB-3.207')?.isOneLegTurn).toBe(true);
    expect(findWag('cop-wag-BB-3.108')?.isOneLegTurn).toBeUndefined();

    // WAG FX isIndirectPrep, isAerial, Arabian direction
    expect(findWag('cop-wag-FX-3.105')?.isIndirectPrep).toBe(true);
    expect(findWag('cop-wag-FX-4.103')?.isAerial).toBe(true);
    expect(findWag('cop-wag-FX-4.103')?.isSalto).toBe(false);
    expect(findWag('cop-wag-FX-4.105')?.direction).toBe('SIDE');
    expect(findWag('cop-wag-FX-4.105')?.juniorProhibited).toBe(true);
    expect(findWag('cop-wag-FX-4.205')?.direction).toBe('FWD');
  });

  it('toSkill preserves both shorthandSvgPath and skillImagePath', () => {
    const withBoth = mag.find((e) => Boolean(e.shorthandSvgPath && e.skillImagePath));
    expect(withBoth).toBeDefined();
    const skill = toSkill(withBoth!);
    expect(skill.shorthandSvgPath).toBe(withBoth!.shorthandSvgPath);
    expect(skill.skillImagePath).toBe(withBoth!.skillImagePath);
  });

  it('invalidates unifiedAttempts cache when seedCopCatalogCache runs after state creation', () => {
    const syntheticEntry: CopCatalogSkill = {
      id: 'cop-mag-FX-TEST-CACHE-INVALIDATION',
      source: 'COP_2025_2028',
      discipline: 'MAG',
      apparatus: 'FX',
      codeNumber: 'I.999',
      elementGroup: 1,
      nameEn: 'Synthetic landing test',
      nameIt: 'Test atterraggio sintetico',
      difficultyLetter: 'A',
      difficultyValue: 0.1,
      isDismount: false,
      hasLanding: true,
      shorthandSvgPath: null,
      skillImagePath: null,
    };

    const state = emptyState();
    state.skillAttempts = [{
      id: 'sa-race',
      date: '2026-12-03',
      loggedAt: '2026-12-03T10:00:00.000Z',
      apparatus: 'FX',
      skillId: syntheticEntry.id,
      learningStatus: 'COMPETITION_READY',
      nailed: true,
      execution: 5,
    }];

    // Before the catalog contains this ID, unifiedAttempts must treat it as non-scorable.
    const before = unifiedAttempts(state);
    expect(before[0].scorable).toBe(false);
    try {
      seedCopCatalogCache('MAG', [...mag, syntheticEntry]);
      const after = unifiedAttempts(state);
      expect(after).not.toBe(before);
      expect(after[0].scorable).toBe(true);
    } finally {
      seedCopCatalogCache('MAG', mag);
    }
  });
});
