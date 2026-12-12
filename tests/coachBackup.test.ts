import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { buildCoachDemoState } from '../src/data/coachDemoData';
import { buildDemoState } from '../src/data/demoData';
import { translations } from '../src/i18n/translations';
import type { AppState } from '../src/types';
import {
  createBackupJson,
  createMultiAccountBackupJson,
  formatProfileSummary,
  mergeConflictSummaries,
  parseBackupJson,
  summarizeBackup,
} from '../src/utils/backup';

function makeGymnast(): AppState {
  const base = emptyState();
  return buildDemoState({
    ...base,
    profile: {
      id: 'gym-1',
      role: 'GYMNAST',
      name: 'Marco',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    },
  });
}

function makeCoach(): AppState {
  const base = emptyState();
  return buildCoachDemoState({
    ...base,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Coach Alex',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    },
  });
}

describe('Selective single-account & dual-account JSON backup', () => {
  it('exports and parses Gymnast-only, Coach-only, and Both-account backups cleanly', () => {
    const gymnast = makeGymnast();
    const coach = makeCoach();

    // Coach-only
    const coachJson = createBackupJson(coach);
    const coachParsed = parseBackupJson(coachJson);
    expect(coachParsed.ok).toBe(true);
    if (!coachParsed.ok) return;
    expect(coachParsed.accounts.coach?.profile?.name).toBe('Coach Alex');
    expect(coachParsed.accounts.gymnast).toBeUndefined();
    const coachSummary = summarizeBackup(coachParsed.envelope);
    expect(coachSummary.hasCoach).toBe(true);
    expect(coachSummary.hasGymnast).toBe(false);
    expect(coachSummary.coachCounts?.groups).toBeGreaterThan(0);

    // Both accounts
    const bothJson = createMultiAccountBackupJson({ gymnast, coach }, 'BOTH', 'COACH');
    const bothParsed = parseBackupJson(bothJson);
    expect(bothParsed.ok).toBe(true);
    if (!bothParsed.ok) return;
    expect(bothParsed.accounts.gymnast?.profile?.name).toBe('Marco');
    expect(bothParsed.accounts.coach?.profile?.name).toBe('Coach Alex');
    const bothSummary = summarizeBackup(bothParsed.envelope);
    expect(bothSummary.hasGymnast).toBe(true);
    expect(bothSummary.hasCoach).toBe(true);
    expect(bothSummary.athleteName).toBe('Marco');
    expect(bothSummary.coachName).toBe('Coach Alex');
    expect(bothSummary.counts.routines).toBe(gymnast.routines.length);
    expect(bothSummary.counts.routines).toBeGreaterThan(0);
    expect(bothSummary.gymnastProfile?.name).toBe('Marco');
    expect(bothSummary.coachProfile?.name).toBe('Coach Alex');

    // Selective Gymnast-only from dual accounts
    const gymOnlyJson = createMultiAccountBackupJson({ gymnast, coach }, 'GYMNAST', 'COACH');
    const gymOnlyParsed = parseBackupJson(gymOnlyJson);
    expect(gymOnlyParsed.ok).toBe(true);
    if (!gymOnlyParsed.ok) return;
    expect(gymOnlyParsed.accounts.gymnast?.profile?.name).toBe('Marco');
    expect(gymOnlyParsed.accounts.coach).toBeUndefined();
  });

  it('merges conflict summaries and formats profile summaries including WAG Gold Allieve', () => {
    const merged = mergeConflictSummaries([
      { hasConflicts: false, totalConflicts: 0, profileConflict: false, settingsConflict: false, recordConflicts: 0 },
      { hasConflicts: true, totalConflicts: 3, profileConflict: true, settingsConflict: false, recordConflicts: 2 },
      { hasConflicts: true, totalConflicts: 2, profileConflict: false, settingsConflict: true, recordConflicts: 1 },
    ]);
    expect(merged).toEqual({
      hasConflicts: true,
      totalConflicts: 5,
      profileConflict: true,
      settingsConflict: true,
      recordConflicts: 3,
    });

    const t = translations.en;
    expect(
      formatProfileSummary(
        {
          name: 'Sofia',
          role: 'GYMNAST',
          discipline: 'WAG',
          category: 'ALLIEVE',
          track: 'GOLD',
          goldProgram: 'BASE',
          goldLevel: 'BASE_L3',
        },
        t,
        { includeName: true },
      ),
    ).toBe('Sofia · WAG · Gold · Base L3');

    expect(
      formatProfileSummary(
        {
          name: 'Coach Alex',
          role: 'COACH',
          discipline: 'MAG',
          category: 'SENIOR',
        },
        t,
      ),
    ).toBe(t.onboarding.roleCoach);
  });
});
