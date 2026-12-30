import { GOLD_LEVEL_IDS, SILVER_LEVEL_IDS } from '../data/fgiLevels';
import { migrate, SCHEMA_VERSION } from '../storage/migrations';
import { ENTITY_STORES, type EntityStore, STORE_REGISTRY } from '../storage/storeRegistry';
import { applyUiPreferences, collectUiPreferences, type PersistedUiState } from '../storage/uiState';
import type {
  AppState, CoachGroupModeSettings, CompetitionTrack, GamGoldLevel, GamSilverAgeGroup, GamSilverLevel,
  GoldLevelId, GoldProgram, GymnastProfile, NailedRule, ProfileRole, Settings, SilverAgeGroup, SilverLevelId,
} from '../types';
import {
  BACKUP_REMINDER_INTERVAL_MS,
  detectBackupConflicts,
  formatProfileSummary,
  mergeAppStates,
  mergeConflictSummaries,
  shouldShowBackupReminder,
  stableStringify,
  summarizeBackup,
  type BackupConflictSummary,
  type BackupSummary,
  type CoachBackupCounts,
} from './backupMerge';
import { stripCoachPinSecrets } from './coachPin';
import { todayKey } from './dates';
import { sanitizeLocalMediaPath } from './mediaPath';
import { crc32 } from './zipStore';

export {
  applyUiPreferences,
  BACKUP_REMINDER_INTERVAL_MS,
  collectUiPreferences,
  detectBackupConflicts,
  formatProfileSummary,
  mergeAppStates,
  mergeConflictSummaries,
  shouldShowBackupReminder,
  summarizeBackup,
};
export type { BackupConflictSummary, BackupSummary, CoachBackupCounts };

export const BACKUP_FORMAT = 'kohei-backup';
export const BACKUP_VERSION = '1.0';
const BACKUP_MAJOR_SUPPORTED = 1;

export type BackupAccountScope = 'GYMNAST' | 'COACH' | 'BOTH';

export interface KoheiBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: string;
  schemaVersion: number;
  exportedAt: string;
  checksum?: string;
  state: AppState;
  accounts?: {
    gymnast?: AppState;
    coach?: AppState;
  };
  uiPreferences?: PersistedUiState;
}

export type BackupParseResult =
  | {
      ok: true;
      envelope: KoheiBackupEnvelope;
      state: AppState;
      accounts: { gymnast?: AppState; coach?: AppState };
      uiPreferences?: PersistedUiState;
      droppedRecords?: number;
    }
  | { ok: false; error: 'INVALID_FORMAT' | 'UNSUPPORTED_VERSION' | 'CORRUPT_CHECKSUM'; version?: string };

export const backupFilename = (date: string = todayKey()): string => `kohei_backup_${date}.json`;

const utf8Encoder = new TextEncoder();

function computeEnvelopeChecksum(envelope: Omit<KoheiBackupEnvelope, 'checksum'>): string {
  const canonical = stableStringify(envelope);
  const hash = crc32(utf8Encoder.encode(canonical));
  return `crc32:${hash.toString(16).padStart(8, '0')}`;
}

function stripPinSecretsFromState(state: AppState): AppState {
  const coach = state.settings?.coach;
  if (!isPlainObject(coach) || !isPlainObject(coach.groupMode)) return state;
  const cleanGroupMode = stripCoachPinSecrets(coach.groupMode as unknown as CoachGroupModeSettings);
  return {
    ...state,
    settings: {
      ...state.settings,
      coach: {
        ...coach,
        groupMode: cleanGroupMode,
      },
    },
  };
}

export function createBackupJson(state: AppState): string {
  const cleanState = stripPinSecretsFromState(state);
  const role: ProfileRole = cleanState.profile?.role === 'COACH' ? 'COACH' : 'GYMNAST';
  const body: Omit<KoheiBackupEnvelope, 'checksum'> = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: cleanState.schemaVersion,
    exportedAt: new Date().toISOString(),
    state: cleanState,
    accounts: role === 'COACH' ? { coach: cleanState } : { gymnast: cleanState },
    uiPreferences: collectUiPreferences(),
  };
  const envelope: KoheiBackupEnvelope = {
    ...body,
    checksum: computeEnvelopeChecksum(body),
  };
  return JSON.stringify(envelope, null, 2);
}

export function createMultiAccountBackupJson(
  accounts: { gymnast?: AppState; coach?: AppState },
  scope: BackupAccountScope,
  activeRole: ProfileRole = 'GYMNAST',
): string {
  const gymnast = scope === 'GYMNAST' || scope === 'BOTH' ? accounts.gymnast : undefined;
  const rawCoach = scope === 'COACH' || scope === 'BOTH' ? accounts.coach : undefined;
  const coach = rawCoach ? stripPinSecretsFromState(rawCoach) : undefined;
  const primary =
    (activeRole === 'COACH' ? coach ?? gymnast : gymnast ?? coach) ??
    gymnast ??
    coach;
  if (!primary) {
    throw new Error('No account selected for backup');
  }
  const body: Omit<KoheiBackupEnvelope, 'checksum'> = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: primary.schemaVersion,
    exportedAt: new Date().toISOString(),
    state: primary,
    accounts: {
      ...(gymnast ? { gymnast } : {}),
      ...(coach ? { coach } : {}),
    },
    uiPreferences: collectUiPreferences(),
  };
  const envelope: KoheiBackupEnvelope = {
    ...body,
    checksum: computeEnvelopeChecksum(body),
  };
  return JSON.stringify(envelope, null, 2);
}

function backupMajorVersion(version: unknown): number {
  const major = Number.parseInt(String(version ?? '1'), 10);
  return Number.isFinite(major) && major > 0 ? major : 1;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const VALID_SILVER_LEVELS = new Set<string>(SILVER_LEVEL_IDS);
const VALID_SILVER_AGES = new Set<string>(['A1', 'A2', 'A3_A5', 'JUNIOR', 'SENIOR']);
const VALID_GOLD_LEVELS = new Set<string>(GOLD_LEVEL_IDS);
const VALID_GAM_GOLD_LEVELS = new Set<string>(['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
const VALID_GAM_SILVER_LEVELS = new Set<string>(['LA', 'LB', 'LC', 'ECCELLENZA']);
const VALID_GAM_SILVER_AGES = new Set<string>(['A1', 'A2', 'A3', 'J1', 'J2', 'SENIOR']);

function hasRequiredStoreFields(key: EntityStore, item: Record<string, unknown>): boolean {
  if (key === 'routines') return Array.isArray(item.slots);
  if (key === 'dayPlans' || key === 'coachDayPlans') return Array.isArray(item.sessions);
  if (key === 'coachAthleteDayPlans') {
    return (
      Array.isArray(item.sessions) &&
      typeof item.date === 'string' &&
      Boolean(item.date) &&
      typeof item.groupId === 'string' &&
      Boolean(item.groupId) &&
      typeof item.athleteId === 'string' &&
      Boolean(item.athleteId)
    );
  }
  if (key === 'coachAthleteRecurringPlans') {
    return (
      Array.isArray(item.sessions) &&
      typeof item.weekday === 'string' &&
      Boolean(item.weekday) &&
      typeof item.groupId === 'string' &&
      Boolean(item.groupId) &&
      typeof item.athleteId === 'string' &&
      Boolean(item.athleteId)
    );
  }
  if (key === 'competitions') return Array.isArray(item.events);
  if (key === 'coachCompetitions') {
    return (
      typeof item.groupId === 'string' &&
      Boolean(item.groupId) &&
      typeof item.date === 'string' &&
      Boolean(item.date) &&
      Array.isArray(item.participants)
    );
  }
  if (key === 'coachAthleteDiaries') return typeof item.athleteId === 'string' && Boolean(item.athleteId);
  return true;
}

function sanitizeStoreArray<K extends EntityStore>(
  key: K,
  raw: unknown,
): { items: AppState[K]; dropped: number } {
  if (!Array.isArray(raw)) return { items: [] as unknown as AppState[K], dropped: 0 };
  const pk = STORE_REGISTRY[key].keyField;
  const out: Record<string, unknown>[] = [];
  let dropped = 0;
  for (const item of raw) {
    if (!isPlainObject(item)) { dropped += 1; continue; }
    const keyVal = item[pk];
    if (typeof keyVal !== 'string' || !keyVal || !hasRequiredStoreFields(key, item)) {
      dropped += 1;
      continue;
    }
    if (key === 'skills' || key === 'learningSkills') {
      out.push({
        ...item,
        shorthandSvgPath: sanitizeLocalMediaPath(item.shorthandSvgPath),
        ...(item.skillImagePath !== undefined ? { skillImagePath: sanitizeLocalMediaPath(item.skillImagePath) } : {}),
        ...(item.skillImageMultiColor === true ? { skillImageMultiColor: true } : {}),
      });
    } else if (key === 'coachAthleteDiaries') {
      const skillsRes = sanitizeStoreArray('skills', item.skills);
      const learningRes = sanitizeStoreArray('learningSkills', item.learningSkills);
      const routinesRes = sanitizeStoreArray('routines', item.routines);
      const routineAttRes = sanitizeStoreArray('routineAttempts', item.routineAttempts);
      const vaultAttRes = sanitizeStoreArray('vaultAttempts', item.vaultAttempts);
      const skillAttRes = sanitizeStoreArray('skillAttempts', item.skillAttempts);
      const prepLogsRes = sanitizeStoreArray('prepLogs', item.prepLogs);
      const dayMetaRes = sanitizeStoreArray('dayMeta', item.dayMeta);
      dropped +=
        skillsRes.dropped +
        learningRes.dropped +
        routinesRes.dropped +
        routineAttRes.dropped +
        vaultAttRes.dropped +
        skillAttRes.dropped +
        prepLogsRes.dropped +
        dayMetaRes.dropped;
      out.push({
        ...item,
        id: typeof item.athleteId === 'string' && item.athleteId ? item.athleteId : keyVal,
        skills: skillsRes.items,
        learningSkills: learningRes.items,
        routines: routinesRes.items,
        routineAttempts: routineAttRes.items,
        vaultAttempts: vaultAttRes.items,
        skillAttempts: skillAttRes.items,
        prepLogs: prepLogsRes.items,
        dayMeta: dayMetaRes.items,
      });
    } else {
      out.push(item);
    }
  }
  return { items: out as unknown as AppState[K], dropped };
}

function sanitizeEntityStores(rawState: Record<string, unknown>): {
  stores: Pick<AppState, EntityStore>;
  dropped: number;
} {
  const out: Record<string, unknown> = {};
  let dropped = 0;
  for (const store of ENTITY_STORES) {
    const res = sanitizeStoreArray(store, rawState[store]);
    out[store] = res.items;
    dropped += res.dropped;
  }
  return { stores: out as unknown as Pick<AppState, EntityStore>, dropped };
}

type HydrateResult =
  | { ok: true; state: AppState; dropped: number }
  | { ok: false; error: 'INVALID_FORMAT' | 'UNSUPPORTED_VERSION'; version?: string };

function hydrateAndMigrateState(rawState: unknown, fallbackVersion: number): HydrateResult {
  if (!isPlainObject(rawState)) return { ok: false, error: 'INVALID_FORMAT' };
  const profile = rawState.profile;
  if (
    !isPlainObject(profile) ||
    typeof profile.id !== 'string' ||
    !profile.id ||
    typeof profile.name !== 'string' ||
    (profile.discipline !== 'MAG' && profile.discipline !== 'WAG') ||
    (profile.category !== 'SENIOR' && profile.category !== 'JUNIOR' && profile.category !== 'ALLIEVE')
  ) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  if (!Array.isArray(rawState.skills) || !Array.isArray(rawState.routines)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  for (const key of ENTITY_STORES) {
    if (rawState[key] !== undefined && !Array.isArray(rawState[key])) {
      return { ok: false, error: 'INVALID_FORMAT' };
    }
  }

  const storedVersion =
    typeof rawState.schemaVersion === 'number' && Number.isFinite(rawState.schemaVersion) && rawState.schemaVersion >= 1
      ? Math.floor(rawState.schemaVersion)
      : fallbackVersion;

  if (storedVersion > SCHEMA_VERSION) {
    return { ok: false, error: 'UNSUPPORTED_VERSION', version: String(storedVersion) };
  }

  const role: ProfileRole = profile.role === 'COACH' ? 'COACH' : 'GYMNAST';
  const sanitized = sanitizeEntityStores(rawState);

  const hydrated: AppState = {
    schemaVersion: storedVersion,
    profile: {
      id: profile.id,
      role,
      name: profile.name,
      discipline: profile.discipline,
      ...(profile.regionalProgram === 'FGI' || profile.regionalProgram === 'NONE'
        ? { regionalProgram: profile.regionalProgram }
        : {}),
      category: profile.category,
      language: profile.language === 'it' ? 'it' : 'en',
      ...(profile.defaultNailedRule === 'NO_FALL' ||
        profile.defaultNailedRule === 'SCORE_4' ||
        profile.defaultNailedRule === 'STUCK'
        ? { defaultNailedRule: profile.defaultNailedRule as NailedRule }
        : {}),
      ...(profile.track === 'GOLD' || profile.track === 'SILVER' ? { track: profile.track as CompetitionTrack } : {}),
      ...(typeof profile.silverLevel === 'string' && VALID_SILVER_LEVELS.has(profile.silverLevel)
        ? { silverLevel: profile.silverLevel as SilverLevelId }
        : {}),
      ...(typeof profile.silverAgeGroup === 'string' && VALID_SILVER_AGES.has(profile.silverAgeGroup)
        ? { silverAgeGroup: profile.silverAgeGroup as SilverAgeGroup }
        : {}),
      ...(profile.goldProgram === 'BASE' || profile.goldProgram === 'AVANZATO'
        ? { goldProgram: profile.goldProgram as GoldProgram }
        : {}),
      ...(typeof profile.goldLevel === 'string' && VALID_GOLD_LEVELS.has(profile.goldLevel)
        ? { goldLevel: profile.goldLevel as GoldLevelId }
        : {}),
      ...(typeof profile.gamGoldLevel === 'string' && VALID_GAM_GOLD_LEVELS.has(profile.gamGoldLevel)
        ? { gamGoldLevel: profile.gamGoldLevel as GamGoldLevel }
        : {}),
      ...(typeof profile.gamSilverLevel === 'string' && VALID_GAM_SILVER_LEVELS.has(profile.gamSilverLevel)
        ? { gamSilverLevel: profile.gamSilverLevel as GamSilverLevel }
        : {}),
      ...(typeof profile.gamSilverAgeGroup === 'string' && VALID_GAM_SILVER_AGES.has(profile.gamSilverAgeGroup)
        ? { gamSilverAgeGroup: profile.gamSilverAgeGroup as GamSilverAgeGroup }
        : {}),
      onboardingCompleted: Boolean(profile.onboardingCompleted),
    },
    settings: (isPlainObject(rawState.settings) ? rawState.settings : {}) as unknown as Settings,
    ...sanitized.stores,
  };

  return { ok: true, state: migrate(stripPinSecretsFromState(hydrated), storedVersion), dropped: sanitized.dropped };
}

function parseEmergencyRawDump(raw: Record<string, unknown>): BackupParseResult {
  const stores = isPlainObject(raw.stores) ? raw.stores : null;
  if (!stores || !Array.isArray(stores.profiles)) return { ok: false, error: 'INVALID_FORMAT' };
  const profiles = stores.profiles.filter(isPlainObject);
  if (profiles.length === 0) return { ok: false, error: 'INVALID_FORMAT' };

  const metaRows = Array.isArray(stores.meta) ? stores.meta : [];
  let schemaVersion = SCHEMA_VERSION;
  let activeProfileId: string | undefined;
  for (const row of metaRows) {
    if (!isPlainObject(row)) continue;
    if (row.key === 'schemaVersion' && typeof row.value === 'number') schemaVersion = row.value;
    if (row.key === 'activeProfileId' && typeof row.value === 'string') activeProfileId = row.value;
  }
  if (schemaVersion > SCHEMA_VERSION) {
    return { ok: false, error: 'UNSUPPORTED_VERSION', version: String(schemaVersion) };
  }

  const settingsRows = Array.isArray(stores.settings) ? stores.settings.filter(isPlainObject) : [];
  let gymnast: AppState | undefined;
  let coach: AppState | undefined;
  let droppedTotal = 0;

  for (const prof of profiles) {
    const pid = typeof prof.id === 'string' ? prof.id : '';
    if (!pid) continue;
    const settingsRow = settingsRows.find((s) => s.profileId === pid) ?? {};
    const rawState: Record<string, unknown> = {
      schemaVersion,
      profile: prof,
      settings: settingsRow,
    };
    for (const store of ENTITY_STORES) {
      const rows = Array.isArray(stores[store]) ? stores[store] : [];
      rawState[store] = rows
        .filter((r): r is { profileId?: string; value?: unknown } => isPlainObject(r) && r.profileId === pid && 'value' in r)
        .map((r) => r.value);
    }
    const hydrated = hydrateAndMigrateState(rawState, schemaVersion);
    if (!hydrated.ok) return hydrated;
    droppedTotal += hydrated.dropped;
    if (hydrated.state.profile?.role === 'COACH') coach = hydrated.state;
    else gymnast = hydrated.state;
  }

  const primary =
    (activeProfileId && coach?.profile?.id === activeProfileId ? coach : undefined) ??
    (activeProfileId && gymnast?.profile?.id === activeProfileId ? gymnast : undefined) ??
    gymnast ??
    coach;
  if (!primary) return { ok: false, error: 'INVALID_FORMAT' };

  const exportedAt = typeof raw.exportedAt === 'string' && raw.exportedAt ? raw.exportedAt : new Date().toISOString();
  return {
    ok: true,
    envelope: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schemaVersion: primary.schemaVersion,
      exportedAt,
      state: primary,
      accounts: { ...(gymnast ? { gymnast } : {}), ...(coach ? { coach } : {}) },
    },
    state: primary,
    accounts: { ...(gymnast ? { gymnast } : {}), ...(coach ? { coach } : {}) },
    droppedRecords: droppedTotal,
  };
}

/**
 * Validates a `.json` backup envelope, verifies checksum when present, rejects unsupported versions,
 * and runs `migrate()` on `backup.state` (and optional `accounts`) without mutating live device data.
 */
export function parseBackupJson(json: string): BackupParseResult {
  if (typeof json !== 'string' || !json.trim()) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  if (raw.format === 'kohei-emergency-raw-dump') {
    return parseEmergencyRawDump(raw);
  }
  if (raw.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  const major = backupMajorVersion(raw.version);
  if (major > BACKUP_MAJOR_SUPPORTED) {
    return { ok: false, error: 'UNSUPPORTED_VERSION', version: String(raw.version ?? major) };
  }
  if (typeof raw.checksum === 'string' && raw.checksum.length > 0) {
    const { checksum: provided, ...withoutChecksum } = raw as Record<string, unknown>;
    const expected = computeEnvelopeChecksum(withoutChecksum as unknown as Omit<KoheiBackupEnvelope, 'checksum'>);
    if (provided !== expected) {
      return { ok: false, error: 'CORRUPT_CHECKSUM' };
    }
  }

  const envelopeVersion =
    typeof raw.schemaVersion === 'number' && Number.isFinite(raw.schemaVersion) && raw.schemaVersion >= 1
      ? Math.floor(raw.schemaVersion)
      : 1;
  if (envelopeVersion > SCHEMA_VERSION) {
    return { ok: false, error: 'UNSUPPORTED_VERSION', version: String(envelopeVersion) };
  }

  const migratedRes = hydrateAndMigrateState(raw.state, envelopeVersion);
  if (!migratedRes.ok) {
    return migratedRes;
  }
  const migrated = migratedRes.state;
  let droppedTotal = migratedRes.dropped;

  const rawAccounts = isPlainObject(raw.accounts) ? raw.accounts : undefined;
  let gymnast: AppState | undefined;
  let coach: AppState | undefined;

  if (rawAccounts?.gymnast !== undefined) {
    const parsedGym = hydrateAndMigrateState(rawAccounts.gymnast, envelopeVersion);
    if (!parsedGym.ok) return parsedGym;
    gymnast = parsedGym.state;
    droppedTotal += parsedGym.dropped;
  }
  if (rawAccounts?.coach !== undefined) {
    const parsedCoach = hydrateAndMigrateState(rawAccounts.coach, envelopeVersion);
    if (!parsedCoach.ok) return parsedCoach;
    coach = parsedCoach.state;
    droppedTotal += parsedCoach.dropped;
  }

  if (!gymnast && !coach) {
    if (migrated.profile?.role === 'COACH') coach = migrated;
    else gymnast = migrated;
  }

  const uiPreferences = isPlainObject(raw.uiPreferences) ? (raw.uiPreferences as PersistedUiState) : undefined;
  const exportedAt = typeof raw.exportedAt === 'string' && raw.exportedAt ? raw.exportedAt : new Date().toISOString();

  return {
    ok: true,
    envelope: {
      format: BACKUP_FORMAT,
      version: String(raw.version ?? BACKUP_VERSION),
      schemaVersion: migrated.schemaVersion,
      exportedAt,
      state: migrated,
      accounts: {
        ...(gymnast ? { gymnast } : {}),
        ...(coach ? { coach } : {}),
      },
      uiPreferences,
    },
    state: migrated,
    accounts: {
      ...(gymnast ? { gymnast } : {}),
      ...(coach ? { coach } : {}),
    },
    uiPreferences,
    droppedRecords: droppedTotal,
  };
}

export async function buildScopedBackupPayload(options: {
  activeState: AppState;
  profiles: GymnastProfile[];
  isCoach: boolean;
  scope: BackupAccountScope;
  loadProfileState: (profileId: string) => Promise<AppState | null>;
}): Promise<string> {
  const { activeState, profiles, isCoach, scope, loadProfileState } = options;
  const activeRole: ProfileRole = isCoach ? 'COACH' : 'GYMNAST';
  if (scope === activeRole) {
    return createBackupJson(activeState);
  }
  const gymnastProfile = profiles.find((p) => (p.role ?? 'GYMNAST') !== 'COACH');
  const coachProfile = profiles.find((p) => p.role === 'COACH');
  let gymnast: AppState | undefined;
  let coach: AppState | undefined;
  if (scope === 'GYMNAST' || scope === 'BOTH') {
    gymnast = activeRole === 'GYMNAST'
      ? activeState
      : gymnastProfile ? (await loadProfileState(gymnastProfile.id)) ?? undefined : undefined;
  }
  if (scope === 'COACH' || scope === 'BOTH') {
    coach = activeRole === 'COACH'
      ? activeState
      : coachProfile ? (await loadProfileState(coachProfile.id)) ?? undefined : undefined;
  }
  return createMultiAccountBackupJson({ gymnast, coach }, scope, activeRole);
}
