import { beforeEach, describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { buildDemoState } from '../src/data/demoData';
import { SCHEMA_VERSION } from '../src/storage/migrations';
import { readUiState } from '../src/storage/uiState';
import type { AppState } from '../src/types';
import {
  applyUiPreferences,
  BACKUP_FORMAT,
  BACKUP_REMINDER_INTERVAL_MS,
  backupFilename,
  collectUiPreferences,
  createBackupJson,
  detectBackupConflicts,
  mergeAppStates,
  parseBackupJson,
  shouldShowBackupReminder,
  summarizeBackup,
} from '../src/utils/backup';

function makeOnboardedState(): AppState {
  const base = emptyState();
  const state: AppState = {
    ...base,
    profile: {
      id: 'athlete-1',
      name: 'Marco',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    },
  };
  return buildDemoState(state);
}

describe('JSON backup & restore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('creates a valid kohei-backup v1.0 envelope with whitelisted UI preferences', () => {
    const state = makeOnboardedState();
    localStorage.setItem(
      'kohei_ui_state',
      JSON.stringify({ activeTab: 'stats', seenPageTips: ['training'], unexpectedKey: 'ignored' }),
    );

    const json = createBackupJson(state);
    const parsed = parseBackupJson(json);

    expect(backupFilename('2026-12-03')).toBe('kohei_backup_2026-12-03.json');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.envelope.format).toBe(BACKUP_FORMAT);
    expect(parsed.envelope.version).toBe('1.0');
    expect(parsed.envelope.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.state.profile?.name).toBe('Marco');
    expect(parsed.uiPreferences?.activeTab).toBe('stats');

    const collected = collectUiPreferences();
    expect((collected as Record<string, unknown>).unexpectedKey).toBeUndefined();

    localStorage.clear();
    expect(applyUiPreferences({ ...parsed.uiPreferences, rogue: 123 })).toBe(true);
    expect((readUiState() as Record<string, unknown>).rogue).toBeUndefined();
    expect(readUiState().activeTab).toBe('stats');
  });

  it('refuses invalid JSON, wrong format, and major versions > 1 without modifying state', () => {
    expect(parseBackupJson('not json')).toEqual({ ok: false, error: 'INVALID_FORMAT' });
    expect(parseBackupJson(JSON.stringify({ format: 'other', version: '1.0' }))).toEqual({
      ok: false,
      error: 'INVALID_FORMAT',
    });

    const futureBackup = JSON.stringify({
      format: BACKUP_FORMAT,
      version: '2.0',
      schemaVersion: 99,
      exportedAt: '2026-12-03T10:00:00.000Z',
      state: makeOnboardedState(),
    });
    const res = parseBackupJson(futureBackup);
    expect(res).toEqual({ ok: false, error: 'UNSUPPORTED_VERSION', version: '2.0' });
  });

  it('migrates older schemaVersion backups before returning parsed state', () => {
    const state = makeOnboardedState();
    const olderState = {
      ...state,
      schemaVersion: 4,
      prepPlans: undefined,
      prepLogs: undefined,
      focusCounterLogs: undefined,
      focusChallengeLogs: undefined,
    };
    const raw = JSON.stringify({
      format: BACKUP_FORMAT,
      version: '1.0',
      schemaVersion: 4,
      exportedAt: '2026-12-03T10:00:00.000Z',
      state: olderState,
    });

    const parsed = parseBackupJson(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(Array.isArray(parsed.state.prepPlans)).toBe(true);
    expect(Array.isArray(parsed.state.focusChallengeLogs)).toBe(true);
    expect(summarizeBackup(parsed.envelope).athleteName).toBe('Marco');
  });

  it('detects conflicts and merges states cleanly according to device vs backup priority', () => {
    const device = makeOnboardedState();
    const incoming = structuredClone(device);

    // Identical except lastBackupAt -> zero conflicts.
    device.settings.lastBackupAt = '2026-12-03T08:00:00.000Z';
    expect(detectBackupConflicts(device, incoming).hasConflicts).toBe(false);

    // Add a unique record on each side and create a conflict on one routine & profile name.
    const backupOnlyRoutine = { ...incoming.routines[0], id: 'backup-only-r', name: 'Backup Only' };
    incoming.routines.push(backupOnlyRoutine);
    incoming.routines[0] = { ...incoming.routines[0], name: 'Backup Renamed' };
    incoming.profile = { ...incoming.profile!, name: 'Marco Backup' };

    const deviceOnlyRoutine = { ...device.routines[0], id: 'device-only-r', name: 'Device Only' };
    device.routines.push(deviceOnlyRoutine);

    const conflicts = detectBackupConflicts(device, incoming);
    expect(conflicts.hasConflicts).toBe(true);
    expect(conflicts.profileConflict).toBe(true);
    expect(conflicts.recordConflicts).toBeGreaterThanOrEqual(1);

    const mergedDeviceWins = mergeAppStates(device, incoming, 'device');
    expect(mergedDeviceWins.profile?.name).toBe('Marco');
    expect(mergedDeviceWins.routines.find((r) => r.id === incoming.routines[0].id)?.name).toBe(device.routines[0].name);
    expect(mergedDeviceWins.routines.some((r) => r.id === 'backup-only-r')).toBe(true);
    expect(mergedDeviceWins.routines.some((r) => r.id === 'device-only-r')).toBe(true);

    const mergedBackupWins = mergeAppStates(device, incoming, 'backup');
    expect(mergedBackupWins.profile?.name).toBe('Marco Backup');
    expect(mergedBackupWins.profile?.id).toBe(device.profile?.id);
    expect(mergedBackupWins.routines.find((r) => r.id === incoming.routines[0].id)?.name).toBe('Backup Renamed');
    expect(mergedBackupWins.routines.some((r) => r.id === 'backup-only-r')).toBe(true);
    expect(mergedBackupWins.routines.some((r) => r.id === 'device-only-r')).toBe(true);
  });

  it('evaluates the 7-day backup reminder rules accurately', () => {
    const empty = emptyState();
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    expect(shouldShowBackupReminder(empty, false, now)).toBe(false);

    const state = makeOnboardedState();
    // Focus mode suppresses reminder
    expect(shouldShowBackupReminder(state, true, now)).toBe(false);

    // Recent backup (< 7 days) suppresses reminder
    const twoDaysAgo = new Date(now - 2 * 86_400_000).toISOString();
    expect(
      shouldShowBackupReminder(
        { ...state, settings: { ...state.settings, lastBackupAt: twoDaysAgo } },
        false,
        now,
      ),
    ).toBe(false);

    // Backup >= 7 days ago triggers reminder
    const eightDaysAgo = new Date(now - BACKUP_REMINDER_INTERVAL_MS - 1000).toISOString();
    expect(
      shouldShowBackupReminder(
        { ...state, settings: { ...state.settings, lastBackupAt: eightDaysAgo } },
        false,
        now,
      ),
    ).toBe(true);

    // Dismissed within 7 days suppresses reminder
    expect(
      shouldShowBackupReminder(
        {
          ...state,
          settings: {
            ...state.settings,
            lastBackupAt: eightDaysAgo,
            backupReminderDismissedAt: twoDaysAgo,
          },
        },
        false,
        now,
      ),
    ).toBe(false);

    // Missing lastBackupAt triggers reminder only if earliest log >= 7 days ago
    const recentOnly: AppState = {
      ...emptyState(),
      profile: state.profile,
      routineAttempts: [{
        id: 'ra-1',
        date: '2026-12-19',
        loggedAt: '2026-12-19T12:00:00.000Z',
        apparatus: 'FX',
        routineType: 'FULL',
        nailed: true,
      }],
    };
    expect(shouldShowBackupReminder(recentOnly, false, now)).toBe(false);

    const oldLogOnly: AppState = {
      ...recentOnly,
      routineAttempts: [{
        id: 'ra-old',
        date: '2026-12-01',
        loggedAt: '2026-12-01T12:00:00.000Z',
        apparatus: 'FX',
        routineType: 'FULL',
        nailed: true,
      }],
    };
    expect(shouldShowBackupReminder(oldLogOnly, false, now)).toBe(true);
  });

  it('preserves regionalProgram and defaultNailedRule and strips incoming Coach PIN/recovery secrets on parse', () => {
    const coach = makeOnboardedState();
    coach.profile = {
      ...coach.profile!,
      role: 'COACH',
      regionalProgram: 'FGI',
      defaultNailedRule: 'SCORE_4',
    };
    const forged = JSON.stringify({
      format: BACKUP_FORMAT,
      version: '1.0',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: '2026-12-03T10:00:00.000Z',
      state: {
        ...coach,
        settings: {
          ...coach.settings,
          coach: {
            enabledWidgets: ['timer1'],
            defaultBlockMinutes: 30,
            groupMode: {
              lockApparatusTab: true,
              keepScreenAwake: false,
              androidPinScreen: false,
              pin: '1234',
              pinHash: 'v1:0123456789abcdef0123456789abcdef:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
              recoveryQuestion: 'Pet?',
              recoveryAnswerHash: 'v1:0123456789abcdef0123456789abcdef:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
            },
          },
        },
      },
    });

    const parsed = parseBackupJson(forged);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.state.profile?.regionalProgram).toBe('FGI');
    expect(parsed.state.profile?.defaultNailedRule).toBe('SCORE_4');
    const gm = parsed.state.settings.coach?.groupMode;
    expect(gm?.pin).toBeUndefined();
    expect(gm?.pinHash).toBeUndefined();
    expect(gm?.recoveryQuestion).toBeUndefined();
    expect(gm?.recoveryAnswerHash).toBeUndefined();
    expect(gm?.lockApparatusTab).toBe(true);
  });
});
