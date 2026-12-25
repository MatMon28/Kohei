import { ensureBuiltinCoachCategories } from '../data/coachDefaults';
import { ensureBuiltinPrepCategories } from '../data/prepCategories';
import { formatGoldLevelLabel, formatSilverLevelLabel, GOLD_LEVEL_IDS, SILVER_LEVEL_IDS } from '../data/fgiLevels';
import { normalizeSettings } from '../context/appStorage';
import type { Translations } from '../i18n/translations';
import { migrate, SCHEMA_VERSION } from '../storage/migrations';
import { ENTITY_STORES, type EntityStore, recordKey, STORE_REGISTRY } from '../storage/storeRegistry';
import { applyUiPreferences, collectUiPreferences, type PersistedUiState } from '../storage/uiState';
import type {
  AppState, Category, CompetitionTrack, GamGoldLevel, GamSilverAgeGroup, GamSilverLevel,
  GoldLevelId, GoldProgram, GymnastProfile, ProfileRole, Settings, SilverAgeGroup, SilverLevelId,
} from '../types';
import { parseDay, todayKey } from './dates';
import { sanitizeLocalMediaPath } from './mediaPath';
import { fmt } from './search';
import { crc32 } from './zipStore';

export { applyUiPreferences, collectUiPreferences };

export const BACKUP_FORMAT = 'kohei-backup';
export const BACKUP_VERSION = '1.0';
const BACKUP_MAJOR_SUPPORTED = 1;
export const BACKUP_REMINDER_INTERVAL_MS = 7 * 86_400_000;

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

export interface CoachBackupCounts {
  groups: number;
  athletes: number;
  schedules: number;
  injuries: number;
  prepPlans: number;
  notes: number;
}

export interface BackupSummary {
  exportedAt: string;
  role: ProfileRole;
  athleteName: string;
  coachName?: string;
  discipline: 'MAG' | 'WAG';
  category: Category;
  track?: CompetitionTrack;
  silverLevel?: SilverLevelId;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  gymnastProfile?: GymnastProfile;
  coachProfile?: GymnastProfile;
  counts: {
    routines: number;
    skills: number;
    attempts: number;
    prepLogs: number;
    plans: number;
    competitions: number;
  };
  coachCounts?: CoachBackupCounts;
  hasGymnast: boolean;
  hasCoach: boolean;
}

export interface BackupConflictSummary {
  hasConflicts: boolean;
  totalConflicts: number;
  profileConflict: boolean;
  settingsConflict: boolean;
  recordConflicts: number;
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

export function createBackupJson(state: AppState): string {
  const role: ProfileRole = state.profile?.role === 'COACH' ? 'COACH' : 'GYMNAST';
  const body: Omit<KoheiBackupEnvelope, 'checksum'> = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    state,
    accounts: role === 'COACH' ? { coach: state } : { gymnast: state },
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
  const coach = scope === 'COACH' || scope === 'BOTH' ? accounts.coach : undefined;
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
  if (key === 'competitions') return Array.isArray(item.events);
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
      category: profile.category,
      language: profile.language === 'it' ? 'it' : 'en',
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

  return { ok: true, state: migrate(hydrated, storedVersion), dropped: sanitized.dropped };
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

function summarizeCoachBackup(state: AppState): CoachBackupCounts {
  return {
    groups: state.coachGroups.length,
    athletes: state.coachAthletes.length,
    schedules: state.coachRecurringPlans.length + state.coachDayPlans.length + state.coachPlanTemplates.length,
    injuries: state.coachInjuries.length,
    prepPlans: state.prepPlans.length,
    notes: state.coachNotes.length,
  };
}

export function summarizeBackup(envelope: KoheiBackupEnvelope): BackupSummary {
  const { state, accounts } = envelope;
  const role: ProfileRole = state.profile?.role === 'COACH' ? 'COACH' : 'GYMNAST';
  const coachState = accounts?.coach ?? (role === 'COACH' ? state : undefined);
  const gymnastState = accounts?.gymnast ?? (role === 'GYMNAST' ? state : undefined);
  const gym = gymnastState ?? state;
  const uniqueSkills = new Set<string>([
    ...gym.skills.map((s) => s.id),
    ...gym.learningSkills.map((ls) => ls.skillId),
  ]);
  return {
    exportedAt: envelope.exportedAt,
    role,
    athleteName: gymnastState?.profile?.name ?? state.profile?.name ?? 'Kohei',
    coachName: coachState?.profile?.name,
    discipline: gym.profile?.discipline ?? 'MAG',
    category: gym.profile?.category ?? 'SENIOR',
    track: gym.profile?.track,
    silverLevel: gym.profile?.silverLevel,
    goldProgram: gym.profile?.goldProgram,
    goldLevel: gym.profile?.goldLevel,
    gamGoldLevel: gym.profile?.gamGoldLevel,
    gamSilverLevel: gym.profile?.gamSilverLevel,
    gamSilverAgeGroup: gym.profile?.gamSilverAgeGroup,
    gymnastProfile: gymnastState?.profile ?? undefined,
    coachProfile: coachState?.profile ?? undefined,
    counts: {
      routines: gym.routines.length,
      skills: uniqueSkills.size,
      attempts: gym.routineAttempts.length + gym.vaultAttempts.length + gym.skillAttempts.length,
      prepLogs: gym.prepLogs.length,
      plans: gym.dayPlans.length + gym.weekPlans.length + gym.planTemplates.length,
      competitions: gym.competitions.length,
    },
    coachCounts: coachState ? summarizeCoachBackup(coachState) : undefined,
    hasGymnast: Boolean(gymnastState),
    hasCoach: Boolean(coachState),
  };
}

export function formatProfileSummary(
  profile: Pick<
    GymnastProfile,
    | 'name'
    | 'role'
    | 'discipline'
    | 'category'
    | 'track'
    | 'silverLevel'
    | 'goldProgram'
    | 'goldLevel'
    | 'gamGoldLevel'
    | 'gamSilverLevel'
    | 'gamSilverAgeGroup'
  >,
  t: Translations,
  options?: { includeName?: boolean },
): string {
  const includeName = options?.includeName ?? false;
  if (profile.role === 'COACH') {
    return includeName ? `${profile.name} · ${t.onboarding.roleCoach}` : t.onboarding.roleCoach;
  }
  const { discipline, category, track, silverLevel, goldLevel, gamGoldLevel, gamSilverLevel, gamSilverAgeGroup } = profile;
  let summary: string;
  if (discipline === 'MAG' && track === 'SILVER' && gamSilverLevel) {
    summary = `${t.discipline.MAG} · ${fmt(t.profile.gamSilverSummary, {
      level: t.gam.silverLevels[gamSilverLevel],
      age: gamSilverAgeGroup ? t.gam.ageGroups[gamSilverAgeGroup] : t.category[category],
    })}`;
  } else if (discipline === 'MAG' && category === 'ALLIEVE' && gamGoldLevel) {
    summary = `${t.discipline.MAG} · ${fmt(t.profile.gamGoldSummary, { level: gamGoldLevel })}`;
  } else if (track === 'SILVER' && silverLevel) {
    summary = `${t.discipline[discipline]} · ${fmt(t.profile.silverSummary, { level: formatSilverLevelLabel(silverLevel) })}`;
  } else if (discipline === 'WAG' && (track ?? 'GOLD') === 'GOLD' && category === 'ALLIEVE' && goldLevel) {
    summary = `${t.discipline.WAG} · ${fmt(t.profile.goldAllieveSummary, { level: formatGoldLevelLabel(goldLevel) })}`;
  } else {
    const catLabel = discipline === 'MAG' && category === 'ALLIEVE' ? t.category.ALLIEVI : t.category[category];
    summary = `${t.discipline[discipline]} · ${catLabel}`;
  }
  return includeName ? `${profile.name} · ${summary}` : summary;
}

export function mergeConflictSummaries(summaries: BackupConflictSummary[]): BackupConflictSummary {
  let totalConflicts = 0;
  let profileConflict = false;
  let settingsConflict = false;
  let recordConflicts = 0;
  for (const s of summaries) {
    totalConflicts += s.totalConflicts;
    if (s.profileConflict) profileConflict = true;
    if (s.settingsConflict) settingsConflict = true;
    recordConflicts += s.recordConflicts;
  }
  return {
    hasConflicts: totalConflicts > 0,
    totalConflicts,
    profileConflict,
    settingsConflict,
    recordConflicts,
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

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

function stripBackupMeta(settings: Settings): Omit<Settings, 'lastBackupAt' | 'backupReminderDismissedAt'> {
  const { lastBackupAt: _l, backupReminderDismissedAt: _d, ...rest } = settings;
  return rest;
}

/**
 * Detects whether any singleton (`profile`, `settings`) or primary-keyed record exists on both
 * device and backup with differing content.
 */
export function detectBackupConflicts(local: AppState, incoming: AppState): BackupConflictSummary {
  const localProfileNorm = local.profile ? { ...local.profile, id: '' } : null;
  const incomingProfileNorm = incoming.profile ? { ...incoming.profile, id: '' } : null;
  const profileConflict = Boolean(
    localProfileNorm && incomingProfileNorm && stableStringify(localProfileNorm) !== stableStringify(incomingProfileNorm),
  );
  const settingsConflict =
    stableStringify(stripBackupMeta(local.settings)) !== stableStringify(stripBackupMeta(incoming.settings));

  let recordConflicts = 0;
  for (const store of ENTITY_STORES) {
    const localList = local[store] as unknown[];
    const incomingList = incoming[store] as unknown[];
    const localById = new Map<string, string>();
    for (const item of localList) {
      localById.set(recordKey(store, item), stableStringify(item));
    }
    for (const item of incomingList) {
      const id = recordKey(store, item);
      const existing = localById.get(id);
      if (existing !== undefined && existing !== stableStringify(item)) {
        recordConflicts += 1;
      }
    }
  }

  const totalConflicts = (profileConflict ? 1 : 0) + (settingsConflict ? 1 : 0) + recordConflicts;
  return {
    hasConflicts: totalConflicts > 0,
    totalConflicts,
    profileConflict,
    settingsConflict,
    recordConflicts,
  };
}

function mergeByKey<T>(
  localList: T[],
  incomingList: T[],
  getId: (item: unknown) => string,
  priority: 'device' | 'backup',
): T[] {
  const map = new Map<string, T>();
  for (const item of localList) {
    map.set(getId(item), item);
  }
  for (const item of incomingList) {
    const id = getId(item);
    if (!map.has(id) || priority === 'backup') {
      map.set(id, item);
    }
  }
  return [...map.values()];
}

function latestIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isFinite(ta)) return b;
  if (!Number.isFinite(tb)) return a;
  return ta >= tb ? a : b;
}

/**
 * Combines `local` and `incoming` records by primary key. Conflicting keys resolve according to `priority`.
 */
export function mergeAppStates(local: AppState, incoming: AppState, priority: 'device' | 'backup'): AppState {
  const chosenProfile = priority === 'device' ? (local.profile ?? incoming.profile) : (incoming.profile ?? local.profile);
  const mergedProfile = chosenProfile && local.profile
    ? { ...chosenProfile, id: local.profile.id }
    : chosenProfile;

  const prepCategories = ensureBuiltinPrepCategories(
    mergeByKey(local.prepCategories, incoming.prepCategories, (r) => (r as { id: string }).id, priority),
  );
  const coachCategories = ensureBuiltinCoachCategories(
    mergeByKey(local.coachCategories, incoming.coachCategories, (r) => (r as { id: string }).id, priority),
  );
  const discipline = mergedProfile?.discipline ?? 'MAG';
  const baseSettings = priority === 'device' ? local.settings : incoming.settings;
  const mergedSettings = normalizeSettings(
    {
      ...baseSettings,
      lastBackupAt: latestIso(local.settings.lastBackupAt, incoming.settings.lastBackupAt),
      backupReminderDismissedAt: latestIso(local.settings.backupReminderDismissedAt, incoming.settings.backupReminderDismissedAt),
    },
    discipline,
    prepCategories.map((c) => c.id),
  );

  const mergedStores = {} as Record<EntityStore, unknown[]>;
  for (const store of ENTITY_STORES) {
    mergedStores[store] = mergeByKey(local[store] as unknown[], incoming[store] as unknown[], (r) => recordKey(store, r), priority);
  }

  return {
    schemaVersion: Math.max(local.schemaVersion, incoming.schemaVersion, SCHEMA_VERSION),
    profile: mergedProfile,
    settings: mergedSettings,
    ...(mergedStores as unknown as Pick<AppState, EntityStore>),
    prepCategories,
    coachCategories,
  };
}

function parseTimestampMs(raw?: string): number | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const t = parseDay(raw).getTime();
    return Number.isFinite(t) ? t : null;
  }
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : null;
}

function earliestRecordMs(state: AppState): number | null {
  let min: number | null = null;
  const consider = (raw?: string) => {
    const ms = parseTimestampMs(raw);
    if (ms !== null && (min === null || ms < min)) min = ms;
  };
  for (const a of state.routineAttempts) { consider(a.loggedAt); consider(a.date); }
  for (const a of state.vaultAttempts) { consider(a.loggedAt); consider(a.date); }
  for (const a of state.skillAttempts) { consider(a.loggedAt); consider(a.date); }
  for (const l of state.prepLogs) { consider(l.loggedAt); consider(l.date); }
  for (const m of state.dayMeta) consider(m.date);
  for (const c of state.competitions) consider(c.date);
  for (const f of state.focusCounterLogs) { consider(f.loggedAt); consider(f.date); }
  for (const f of state.focusChallengeLogs) { consider(f.loggedAt); consider(f.date); }
  for (const n of state.coachNotes) { consider(n.loggedAt); consider(n.date); }
  for (const a of state.coachAttendance) consider(a.date);
  for (const i of state.coachInjuries) consider(i.fromDate);
  for (const r of state.routines) consider(r.updatedAt);
  for (const s of state.skills) consider(s.createdAt);
  for (const dp of state.dayPlans) consider(dp.date);
  for (const p of state.prepPlans) consider(p.updatedAt);
  for (const g of state.coachGroups) consider(g.updatedAt);
  for (const a of state.coachAthletes) consider(a.updatedAt);
  for (const rp of state.coachRecurringPlans) consider(rp.updatedAt);
  for (const dp of state.coachDayPlans) consider(dp.date);
  for (const t of state.coachMusicTracks) consider(t.createdAt);
  return min;
}

/**
 * Returns true when the gentle 7-day backup reminder banner should be shown.
 */
export function shouldShowBackupReminder(state: AppState, focusActive: boolean, nowMs: number = Date.now()): boolean {
  if (!state.profile?.onboardingCompleted || focusActive) return false;
  const recordCount =
    state.routineAttempts.length +
    state.vaultAttempts.length +
    state.skillAttempts.length +
    state.prepLogs.length +
    state.dayMeta.length +
    state.competitions.length +
    state.focusCounterLogs.length +
    state.focusChallengeLogs.length +
    state.coachNotes.length +
    state.coachAttendance.length +
    state.coachInjuries.length +
    state.routines.length +
    state.skills.length +
    state.dayPlans.length +
    state.prepPlans.length +
    state.coachGroups.length +
    state.coachAthletes.length +
    state.coachRecurringPlans.length +
    state.coachDayPlans.length +
    state.coachMusicTracks.length;
  if (recordCount === 0) return false;

  const dismissedMs = parseTimestampMs(state.settings.backupReminderDismissedAt);
  if (dismissedMs !== null && nowMs - dismissedMs < BACKUP_REMINDER_INTERVAL_MS) {
    return false;
  }

  const lastBackupMs = parseTimestampMs(state.settings.lastBackupAt);
  if (lastBackupMs !== null) {
    return nowMs - lastBackupMs >= BACKUP_REMINDER_INTERVAL_MS;
  }

  const firstLogMs = earliestRecordMs(state);
  return firstLogMs !== null && nowMs - firstLogMs >= BACKUP_REMINDER_INTERVAL_MS;
}
