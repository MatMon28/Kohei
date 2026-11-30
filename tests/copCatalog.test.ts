import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CopCatalogSkill } from '../src/types';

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
        expect(entry.skillImagePath).toMatch(/^\.\/cop-media\/skills\/(mag|wag)\/[A-Z]+\/.+\.svg$/);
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
});
