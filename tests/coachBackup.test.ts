import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { buildCoachDemoState } from '../src/data/coachDemoData';
import { buildDemoState } from '../src/data/demoData';
import type { AppState } from '../src/types';
import {
  createBackupJson,
  createMultiAccountBackupJson,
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

    // Selective Gymnast-only from dual accounts
    const gymOnlyJson = createMultiAccountBackupJson({ gymnast, coach }, 'GYMNAST', 'COACH');
    const gymOnlyParsed = parseBackupJson(gymOnlyJson);
    expect(gymOnlyParsed.ok).toBe(true);
    if (!gymOnlyParsed.ok) return;
    expect(gymOnlyParsed.accounts.gymnast?.profile?.name).toBe('Marco');
    expect(gymOnlyParsed.accounts.coach).toBeUndefined();
  });
});
