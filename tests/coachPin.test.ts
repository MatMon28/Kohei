// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, emptyState, normalizeCoachGroupModeSettings } from '../src/context/appStorage';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import type { AppState } from '../src/types';
import {
  createBackupJson,
  createMultiAccountBackupJson,
  detectBackupConflicts,
  mergeAppStates,
  parseBackupJson,
} from '../src/utils/backup';
import {
  clearPinLockout,
  formatCooldownDuration,
  getRemainingCooldownMs,
  hasCoachPin,
  hasCoachRecovery,
  hashCoachPin,
  hashRecoveryAnswer,
  normalizeRecoveryAnswer,
  PIN_LOCKOUT_KEY,
  readPinLockout,
  recordFailedPinAttempt,
  recordFailedRecoveryAttempt,
  sha256Hex,
  stripCoachPinSecrets,
  verifyCoachPin,
  verifyRecoveryAnswer,
} from '../src/utils/coachPin';

describe('coachPin crypto, hashing & normalization', () => {
  it('matches NIST FIPS 180-4 SHA-256 test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('salts and verifies 4-digit PINs including leading zeros while rejecting wrong codes', () => {
    const h1 = hashCoachPin('0420');
    const h2 = hashCoachPin('0420');
    expect(h1).toMatch(/^v1:[0-9a-f]{32}:[0-9a-f]{64}$/);
    expect(h1).not.toBe(h2); // distinct random salts
    expect(h1).not.toContain('0420');

    expect(hasCoachPin({ pinHash: h1 })).toBe(true);
    expect(verifyCoachPin('0420', { pinHash: h1 })).toBe(true);
    expect(verifyCoachPin('0421', { pinHash: h1 })).toBe(false);
    expect(verifyCoachPin('420', { pinHash: h1 })).toBe(false);

    // Legacy plaintext PIN still verifies until upgraded
    expect(hasCoachPin({ pin: '0420' })).toBe(true);
    expect(verifyCoachPin('0420', { pin: '0420' })).toBe(true);
    expect(verifyCoachPin('9999', { pin: '0420' })).toBe(false);
  });

  it('normalizes recovery answers (case, accents, whitespace) and verifies salted hashes', () => {
    expect(normalizeRecoveryAnswer('  Palestra   Città  d’Oro ')).toBe('palestra citta d’oro');
    const answerHash = hashRecoveryAnswer('Palestra Città');
    const settings = {
      recoveryQuestion: 'First gym where I coached',
      recoveryAnswerHash: answerHash,
    };
    expect(hasCoachRecovery(settings)).toBe(true);
    expect(verifyRecoveryAnswer('palestra citta', settings)).toBe(true);
    expect(verifyRecoveryAnswer('  PALESTRA   CITTÀ  ', settings)).toBe(true);
    expect(verifyRecoveryAnswer('other gym', settings)).toBe(false);
  });

  it('drops plaintext pin once pinHash is normalized and keeps recovery fields paired', () => {
    const pinHash = hashCoachPin('1234');
    const normalized = normalizeCoachGroupModeSettings({
      pin: '1234',
      pinHash,
      recoveryQuestion: 'Question only without hash',
      lockApparatusTab: true,
      keepScreenAwake: true,
      androidPinScreen: false,
    });
    expect(normalized.pin).toBeUndefined();
    expect(normalized.pinHash).toBe(pinHash);
    expect(normalized.recoveryQuestion).toBeUndefined();
    expect(normalized.recoveryAnswerHash).toBeUndefined();
  });
});

describe('coachPin persistent retry cooldowns', () => {
  beforeEach(() => {
    clearPinLockout();
  });

  afterEach(() => {
    clearPinLockout();
  });

  it('enforces progressive PIN cooldowns after 4 free attempts and persists across reads', () => {
    const t0 = 1_700_000_000_000;
    for (let i = 1; i <= 4; i += 1) {
      const r = recordFailedPinAttempt(t0);
      expect(r.cooldownMs).toBe(0);
      expect(r.attemptsUntilCooldown).toBe(4 - i);
    }

    // 5th -> 30s, 6th -> 60s, 7th -> 180s, 8th -> 300s, 9th -> capped at 300s
    expect(recordFailedPinAttempt(t0).cooldownMs).toBe(30_000);
    expect(getRemainingCooldownMs(readPinLockout(t0).pinLockedUntil, t0)).toBe(30_000);
    expect(recordFailedPinAttempt(t0 + 31_000).cooldownMs).toBe(60_000);
    expect(recordFailedPinAttempt(t0 + 100_000).cooldownMs).toBe(180_000);
    expect(recordFailedPinAttempt(t0 + 300_000).cooldownMs).toBe(300_000);
    expect(recordFailedPinAttempt(t0 + 700_000).cooldownMs).toBe(300_000);

    clearPinLockout();
    expect(readPinLockout(t0).pinFailures).toBe(0);
    expect(readPinLockout(t0).pinLockedUntil).toBeUndefined();
  });

  it('enforces progressive recovery answer cooldowns after 2 free attempts and caps clock jumps', () => {
    const t0 = 1_700_000_000_000;
    expect(recordFailedRecoveryAttempt(t0).cooldownMs).toBe(0);
    expect(recordFailedRecoveryAttempt(t0).cooldownMs).toBe(0);
    expect(recordFailedRecoveryAttempt(t0).cooldownMs).toBe(30_000);
    expect(recordFailedRecoveryAttempt(t0 + 35_000).cooldownMs).toBe(60_000);
    expect(recordFailedRecoveryAttempt(t0 + 100_000).cooldownMs).toBe(180_000);

    // Clock-jump tampering cap: never locked longer than 5 minutes
    localStorage.setItem(
      PIN_LOCKOUT_KEY,
      JSON.stringify({ pinFailures: 5, pinLockedUntil: t0 + 999_999_999, recoveryFailures: 0 }),
    );
    expect(getRemainingCooldownMs(readPinLockout(t0).pinLockedUntil, t0)).toBeLessThanOrEqual(300_000);
    expect(formatCooldownDuration(28_200)).toBe('29s');
    expect(formatCooldownDuration(75_000)).toBe('1m 15s');
    expect(formatCooldownDuration(120_000)).toBe('2m');
  });
});

describe('coachPin backup stripping & merge preservation', () => {
  function buildCoachStateWithSecrets(): AppState {
    const base = emptyState();
    return migrate(
      {
        ...base,
        profile: {
          id: 'coach-sec',
          role: 'COACH',
          name: 'Coach Alex',
          discipline: 'WAG',
          category: 'SENIOR',
          language: 'en',
          onboardingCompleted: true,
        },
        settings: {
          ...defaultSettings('WAG'),
          coach: {
            enabledWidgets: ['timer1', 'timer2', 'counter', 'challenge'],
            defaultBlockMinutes: 30,
            groupMode: {
              pinHash: hashCoachPin('0420'),
              recoveryQuestion: 'First gym',
              recoveryAnswerHash: hashRecoveryAnswer('Olympia'),
              lockApparatusTab: true,
              keepScreenAwake: false,
              androidPinScreen: false,
              lastGroupId: 'grp-1',
            },
          },
        },
      },
      SCHEMA_VERSION,
    );
  }

  it('strips PIN and recovery secrets from single and multi-account JSON backups', () => {
    const coach = buildCoachStateWithSecrets();
    const rawSingle = createBackupJson(coach);
    expect(rawSingle).not.toContain('pinHash');
    expect(rawSingle).not.toContain('recoveryQuestion');
    expect(rawSingle).not.toContain('recoveryAnswerHash');
    expect(rawSingle).not.toContain('First gym');

    const parsedSingle = parseBackupJson(rawSingle);
    expect(parsedSingle.ok).toBe(true);
    if (!parsedSingle.ok) return;
    expect(parsedSingle.state.settings.coach?.groupMode).toEqual(
      stripCoachPinSecrets(coach.settings.coach?.groupMode),
    );
    expect(parsedSingle.state.settings.coach?.groupMode?.lastGroupId).toBe('grp-1');
    expect(parsedSingle.state.settings.coach?.groupMode?.keepScreenAwake).toBe(false);

    const rawMulti = createMultiAccountBackupJson({ coach }, 'COACH', 'COACH');
    expect(rawMulti).not.toContain('pinHash');
    expect(rawMulti).not.toContain('recoveryAnswerHash');
  });

  it('does not flag false settings conflict and preserves local PIN on backup-priority merge', () => {
    const local = buildCoachStateWithSecrets();
    const parsed = parseBackupJson(createBackupJson(local));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const conflicts = detectBackupConflicts(local, parsed.state);
    expect(conflicts.settingsConflict).toBe(false);

    const merged = mergeAppStates(local, parsed.state, 'backup');
    expect(merged.settings.coach?.groupMode?.pinHash).toBe(local.settings.coach?.groupMode?.pinHash);
    expect(merged.settings.coach?.groupMode?.recoveryQuestion).toBe('First gym');
    expect(merged.settings.coach?.groupMode?.recoveryAnswerHash).toBe(
      local.settings.coach?.groupMode?.recoveryAnswerHash,
    );
  });
});
