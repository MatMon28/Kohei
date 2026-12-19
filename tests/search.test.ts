import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import {
  canonicalizeSkillTokens,
  computeAthleteDifficultyProfile,
  fmt,
  formatScore,
  initialsOf,
  matches,
  parseNum,
  rankSkillCandidates,
} from '../src/utils/search';
import type { Skill } from '../src/types';

describe('smart skill search & ranking', () => {
  it('canonicalizes IT/EN twist fractions, stop-words, and synonyms', () => {
    const q1 = canonicalizeSkillTokens('salto avanti con 1 avvitamento e mezzo');
    const q2 = canonicalizeSkillTokens('salto avanti 3/2');
    const q3 = canonicalizeSkillTokens('uno e mezzo salto avanti');
    const target = canonicalizeSkillTokens('Salto avanti raccolto con 1½ avvitamento');

    expect(q1).toContain('twist_3_2');
    expect(q2).toContain('twist_3_2');
    expect(q3).toContain('twist_3_2');
    expect(target).toContain('twist_3_2');
    expect(q1.every((tok) => target.includes(tok))).toBe(true);
  });

  it('ranks informal Italian twist queries at the top and respects typo tolerance', () => {
    const candidates = [
      { id: '1', label: 'Forward salto tucked', alt: 'Salto avanti raccolto', difficultyValue: 0.1, recency: '' },
      { id: '2', label: 'Forward salto tucked with 1½ twist', alt: 'Salto avanti raccolto con 1½ avvitamento', codeNumber: 'IV.12', difficultyValue: 0.3, recency: '' },
      { id: '3', label: 'Double salto forward tucked with 1½ twist', alt: 'Doppio salto avanti raccolto con 1½ avvitamento', codeNumber: 'II.42', eponym: 'Zapata', difficultyValue: 0.6, recency: '' },
    ];

    const res1 = rankSkillCandidates('salto avanti con 1 avvitamento e mezzo', candidates);
    expect(res1.map((r) => r.id)).toContain('2');

    const res2 = rankSkillCandidates('salto avanti 3/2', candidates);
    expect(res2[0].id).toBe('2');

    const resTypo = rankSkillCandidates('zapatta', candidates);
    expect(resTypo[0].id).toBe('3');
  });

  it('boosts skills matching the athlete typical difficulty band', () => {
    const skillA: Skill = {
      id: 'a-skill', source: 'COP_2025_2028', discipline: 'MAG', apparatus: 'FX',
      elementGroup: 2, nameEn: 'Forward salto tucked', nameIt: 'Salto avanti raccolto',
      difficultyLetter: 'A', difficultyValue: 0.1, hasLanding: true, shorthandSvgPath: null, tags: [], createdAt: '',
    };
    const skillE: Skill = {
      id: 'e-skill', source: 'COP_2025_2028', discipline: 'MAG', apparatus: 'FX',
      elementGroup: 2, nameEn: 'Forward double salto piked', nameIt: 'Doppio salto avanti carpiato',
      difficultyLetter: 'E', difficultyValue: 0.5, hasLanding: true, shorthandSvgPath: null, tags: [], createdAt: '',
    };

    const state = emptyState();
    state.learningSkills = [
      { id: 'ls1', skillId: 'a-skill', status: 'LEARNING', environmentTags: [], notes: '' },
      { id: 'ls2', skillId: 'a-skill', status: 'COMPETITION_READY', environmentTags: [], notes: '' },
    ];
    const typicalDV = computeAthleteDifficultyProfile(state, (id) => (id === 'a-skill' ? skillA : skillE), 'FX');
    expect(typicalDV).toBe(0.1);

    const ranked = rankSkillCandidates('salto avanti', [
      { id: 'e-skill', label: skillE.nameEn, alt: skillE.nameIt, difficultyValue: 0.5, isPersonal: false, recency: '' },
      { id: 'a-skill', label: skillA.nameEn, alt: skillA.nameIt, difficultyValue: 0.1, isPersonal: false, recency: '' },
    ], { typicalDV });
    expect(ranked[0].id).toBe('a-skill');
  });

  it('matches partial synonym prefixes across Italian and English (dop -> doppio/double, dou -> double, racc -> raccolto)', () => {
    const candidates = [
      { id: '1', label: 'Salto avanti raccolto', alt: 'Forward salto tucked', recency: '' },
      { id: '2', label: 'Doppio salto indietro', alt: 'Double salto backward', recency: '' },
      { id: '3', label: 'Double back piked', alt: 'Doppio salto indietro carpiato', recency: '' },
      { id: '4', label: 'My custom name', alt: 'Double salto backward Doppio salto indietro', recency: '' },
    ];

    expect(rankSkillCandidates('dop', candidates).map((c) => c.id)).toEqual(expect.arrayContaining(['2', '3', '4']));
    expect(rankSkillCandidates('dou', candidates).map((c) => c.id)).toEqual(expect.arrayContaining(['2', '3', '4']));
    expect(rankSkillCandidates('racc', candidates).map((c) => c.id)).toEqual(['1']);
  });

  it('parses decimal comma and dot numbers cleanly', () => {
    expect(parseNum('13,45')).toBe(13.45);
    expect(parseNum(' 13.45 ')).toBe(13.45);
    expect(parseNum('-2,5')).toBe(-2.5);
    expect(parseNum('')).toBeUndefined();
    expect(parseNum('-')).toBeUndefined();
    expect(parseNum('abc')).toBeUndefined();
  });

  it('handles transpositions, 2-edit typos, incomplete prefixes, relaxed multi-word fallback, and formatScore/fmt/initialsOf', () => {
    const candidates = [
      { id: 'salto', label: 'Salto avanti raccolto', alt: 'Forward salto tucked', recency: '' },
      { id: 'yurchenko', label: 'Yurchenko tucked', alt: 'Yurchenko raggruppato', eponym: 'Yurchenko', recency: '' },
      { id: 'twist', label: 'Salto avanti con 1 avvitamento', alt: 'Forward salto with 1 twist', recency: '' },
    ];

    expect(rankSkillCandidates('satlo', candidates).map((c) => c.id)).toContain('salto');
    expect(rankSkillCandidates('yurchneko', candidates).map((c) => c.id)).toContain('yurchenko');
    expect(matches('satlo', 'Salto avanti raccolto')).toBe(true);
    expect(matches('yurchneko', 'Yurchenko tucked')).toBe(true);
    expect(matches('élan', 'Elan')).toBe(true);
    expect(matches('xyz', 'Salto')).toBe(false);

    expect(rankSkillCandidates('avvitamnto', candidates).map((c) => c.id)).toContain('twist');
    expect(rankSkillCandidates('avvitamntoo', candidates).map((c) => c.id)).toContain('twist');
    expect(rankSkillCandidates('raggrupato', candidates).map((c) => c.id)).toContain('yurchenko');
    expect(rankSkillCandidates('yurchne', candidates).map((c) => c.id)).toContain('yurchenko');

    const relaxed = rankSkillCandidates('salto avanti zzzzzzz', candidates);
    expect(relaxed.map((c) => c.id)).toContain('salto');

    expect(formatScore(13.4, 'en')).toBe('13.4');
    expect(formatScore(13.4, 'it')).toBe('13,4');
    expect(formatScore(13.4, 'en', 3)).toBe('13.400');
    expect(formatScore(undefined, 'en')).toBe('–');
    expect(fmt('Hello {name}, {n}', { name: 'Kohei', n: 2 })).toBe('Hello Kohei, 2');
    expect(initialsOf('Marco Rossi')).toBe('MR');
    expect(initialsOf('Solo')).toBe('SO');
  });
});
