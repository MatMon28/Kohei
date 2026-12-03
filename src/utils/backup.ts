import { TABS } from '../data/apparatus';
import { ensureBuiltinPrepCategories } from '../data/prepCategories';
import { normalizeSettings } from '../context/appStorage';
import { migrate, SCHEMA_VERSION } from '../storage/migrations';
import { readUiState, writeUiState, type PersistedUiState } from '../storage/uiState';
import type { AppState, Settings, TabId } from '../types';
import { parseDay, todayKey } from './dates';

export const BACKUP_FORMAT = 'kohei-backup';
export const BACKUP_VERSION = '1.0';
export const BACKUP_MAJOR_SUPPORTED = 1;
export const BACKUP_REMINDER_INTERVAL_MS = 7 * 86_400_000;

export interface KoheiBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: string;
  schemaVersion: number;
  exportedAt: string;
  state: AppState;
  uiPreferences?: PersistedUiState;
}

export interface BackupSummary {
  exportedAt: string;
  athleteName: string;
  discipline: 'MAG' | 'WAG';
  category: 'SENIOR' | 'JUNIOR';
  counts: {
    routines: number;
    skills: number;
    attempts: number;
    prepLogs: number;
    plans: number;
    competitions: number;
  };
}

export interface BackupConflictSummary {
  hasConflicts: boolean;
  totalConflicts: number;
  profileConflict: boolean;
  settingsConflict: boolean;
  recordConflicts: number;
}

export type BackupParseResult =
  | { ok: true; envelope: KoheiBackupEnvelope; state: AppState; uiPreferences?: PersistedUiState }
  | { ok: false; error: 'INVALID_FORMAT' | 'UNSUPPORTED_VERSION'; version?: string };

export const backupFilename = (date: string = todayKey()): string => `kohei_backup_${date}.json`;

const VALID_TABS = new Set<string>(TABS);
const MAX_UI_PREF_CHARS = 20_000;

/** Reads whitelisted UI preference keys from `kohei_ui_state`. */
export function collectUiPreferences(): PersistedUiState {
  const raw = readUiState();
  const out: PersistedUiState = {};
  if (typeof raw.activeTab === 'string' && VALID_TABS.has(raw.activeTab)) {
    out.activeTab = raw.activeTab as TabId;
  }
  if (Array.isArray(raw.expandedTiles)) {
    out.expandedTiles = raw.expandedTiles.filter((item): item is string => typeof item === 'string').slice(0, 200);
  }
  if (raw.stats && typeof raw.stats === 'object') {
    out.stats = raw.stats;
  }
  if (typeof raw.logDetailsExpanded === 'boolean') {
    out.logDetailsExpanded = raw.logDetailsExpanded;
  }
  if (Array.isArray(raw.seenPageTips)) {
    out.seenPageTips = raw.seenPageTips.filter((tab): tab is TabId => typeof tab === 'string' && VALID_TABS.has(tab));
  }
  if (typeof raw.installGuideSeen === 'boolean') {
    out.installGuideSeen = raw.installGuideSeen;
  }
  return out;
}

/** Validates and writes whitelisted UI preference keys to `kohei_ui_state`. */
export function applyUiPreferences(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  try {
    if (JSON.stringify(raw).length > MAX_UI_PREF_CHARS) return false;
  } catch {
    return false;
  }
  const src = raw as Partial<PersistedUiState>;
  const next: PersistedUiState = {};
  if (typeof src.activeTab === 'string' && VALID_TABS.has(src.activeTab)) {
    next.activeTab = src.activeTab;
  }
  if (Array.isArray(src.expandedTiles)) {
    next.expandedTiles = src.expandedTiles.filter((item): item is string => typeof item === 'string').slice(0, 200);
  }
  if (src.stats && typeof src.stats === 'object' && !Array.isArray(src.stats)) {
    next.stats = src.stats;
  }
  if (typeof src.logDetailsExpanded === 'boolean') {
    next.logDetailsExpanded = src.logDetailsExpanded;
  }
  if (Array.isArray(src.seenPageTips)) {
    next.seenPageTips = src.seenPageTips.filter((tab): tab is TabId => typeof tab === 'string' && VALID_TABS.has(tab));
  }
  if (typeof src.installGuideSeen === 'boolean') {
    next.installGuideSeen = src.installGuideSeen;
  }
  writeUiState(next);
  return true;
}

export function createBackupJson(state: AppState): string {
  const envelope: KoheiBackupEnvelope = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    state,
    uiPreferences: collectUiPreferences(),
  };
  return JSON.stringify(envelope, null, 2);
}

export function backupMajorVersion(version: unknown): number {
  const major = Number.parseInt(String(version ?? '1'), 10);
  return Number.isFinite(major) && major > 0 ? major : 1;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const ARRAY_KEYS: Array<keyof AppState> = [
  'skills',
  'learningSkills',
  'routines',
  'routineAttempts',
  'vaultAttempts',
  'skillAttempts',
  'prepCategories',
  'prepPlans',
  'prepLogs',
  'dayMeta',
  'competitions',
  'dayPlans',
  'weekPlans',
  'planTemplates',
  'focusCounterLogs',
  'focusChallengeLogs',
];

/**
 * Validates a `.json` backup envelope, rejects unsupported major versions (> 1),
 * and runs `migrate()` on `backup.state` without mutating live device data.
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
  if (!isPlainObject(raw) || raw.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  const major = backupMajorVersion(raw.version);
  if (major > BACKUP_MAJOR_SUPPORTED) {
    return { ok: false, error: 'UNSUPPORTED_VERSION', version: String(raw.version ?? major) };
  }
  if (!isPlainObject(raw.state)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  const rawState = raw.state;
  const profile = rawState.profile;
  if (
    !isPlainObject(profile) ||
    typeof profile.id !== 'string' ||
    !profile.id ||
    typeof profile.name !== 'string' ||
    (profile.discipline !== 'MAG' && profile.discipline !== 'WAG') ||
    (profile.category !== 'SENIOR' && profile.category !== 'JUNIOR')
  ) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  if (!Array.isArray(rawState.skills) || !Array.isArray(rawState.routines)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  for (const key of ARRAY_KEYS) {
    if (rawState[key] !== undefined && !Array.isArray(rawState[key])) {
      return { ok: false, error: 'INVALID_FORMAT' };
    }
  }

  const storedVersion = typeof rawState.schemaVersion === 'number' && Number.isFinite(rawState.schemaVersion) && rawState.schemaVersion >= 1
    ? Math.floor(rawState.schemaVersion)
    : typeof raw.schemaVersion === 'number' && Number.isFinite(raw.schemaVersion) && raw.schemaVersion >= 1
      ? Math.floor(raw.schemaVersion)
      : 1;

  const hydrated: AppState = {
    schemaVersion: storedVersion,
    profile: {
      id: profile.id,
      name: profile.name,
      discipline: profile.discipline,
      category: profile.category,
      language: profile.language === 'it' ? 'it' : 'en',
      defaultNailedRule:
        profile.defaultNailedRule === 'SCORE_4' || profile.defaultNailedRule === 'STUCK'
          ? profile.defaultNailedRule
          : 'NO_FALL',
      onboardingCompleted: Boolean(profile.onboardingCompleted),
    },
    settings: (isPlainObject(rawState.settings) ? rawState.settings : {}) as unknown as Settings,
    skills: rawState.skills as AppState['skills'],
    learningSkills: (rawState.learningSkills ?? []) as AppState['learningSkills'],
    routines: rawState.routines as AppState['routines'],
    routineAttempts: (rawState.routineAttempts ?? []) as AppState['routineAttempts'],
    vaultAttempts: (rawState.vaultAttempts ?? []) as AppState['vaultAttempts'],
    skillAttempts: (rawState.skillAttempts ?? []) as AppState['skillAttempts'],
    prepCategories: (rawState.prepCategories ?? []) as AppState['prepCategories'],
    prepPlans: (rawState.prepPlans ?? []) as AppState['prepPlans'],
    prepLogs: (rawState.prepLogs ?? []) as AppState['prepLogs'],
    dayMeta: (rawState.dayMeta ?? []) as AppState['dayMeta'],
    competitions: (rawState.competitions ?? []) as AppState['competitions'],
    dayPlans: (rawState.dayPlans ?? []) as AppState['dayPlans'],
    weekPlans: (rawState.weekPlans ?? []) as AppState['weekPlans'],
    planTemplates: (rawState.planTemplates ?? []) as AppState['planTemplates'],
    focusCounterLogs: (rawState.focusCounterLogs ?? []) as AppState['focusCounterLogs'],
    focusChallengeLogs: (rawState.focusChallengeLogs ?? []) as AppState['focusChallengeLogs'],
  };

  const migrated = migrate(hydrated, Math.min(storedVersion, SCHEMA_VERSION));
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
      uiPreferences,
    },
    state: migrated,
    uiPreferences,
  };
}

export function summarizeBackup(envelope: KoheiBackupEnvelope): BackupSummary {
  const { state } = envelope;
  const uniqueSkills = new Set<string>([
    ...state.skills.map((s) => s.id),
    ...state.learningSkills.map((ls) => ls.skillId),
  ]);
  return {
    exportedAt: envelope.exportedAt,
    athleteName: state.profile?.name ?? 'Kohei',
    discipline: state.profile?.discipline ?? 'MAG',
    category: state.profile?.category ?? 'SENIOR',
    counts: {
      routines: state.routines.length,
      skills: uniqueSkills.size,
      attempts: state.routineAttempts.length + state.vaultAttempts.length + state.skillAttempts.length,
      prepLogs: state.prepLogs.length,
      plans: state.dayPlans.length + state.weekPlans.length + state.planTemplates.length,
      competitions: state.competitions.length,
    },
  };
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

type MergeStoreSpec = {
  key: keyof AppState;
  getId: (item: unknown) => string;
};

const MERGE_STORES: MergeStoreSpec[] = [
  { key: 'skills', getId: (r) => (r as { id: string }).id },
  { key: 'learningSkills', getId: (r) => (r as { id: string }).id },
  { key: 'routines', getId: (r) => (r as { id: string }).id },
  { key: 'routineAttempts', getId: (r) => (r as { id: string }).id },
  { key: 'vaultAttempts', getId: (r) => (r as { id: string }).id },
  { key: 'skillAttempts', getId: (r) => (r as { id: string }).id },
  { key: 'prepCategories', getId: (r) => (r as { id: string }).id },
  { key: 'prepPlans', getId: (r) => (r as { id: string }).id },
  { key: 'prepLogs', getId: (r) => (r as { id: string }).id },
  { key: 'dayMeta', getId: (r) => (r as { date: string }).date },
  { key: 'competitions', getId: (r) => (r as { id: string }).id },
  { key: 'dayPlans', getId: (r) => (r as { date: string }).date },
  { key: 'weekPlans', getId: (r) => (r as { weekStart: string }).weekStart },
  { key: 'planTemplates', getId: (r) => (r as { id: string }).id },
  { key: 'focusCounterLogs', getId: (r) => (r as { id: string }).id },
  { key: 'focusChallengeLogs', getId: (r) => (r as { id: string }).id },
];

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
  for (const store of MERGE_STORES) {
    const localList = local[store.key] as unknown[];
    const incomingList = incoming[store.key] as unknown[];
    const localById = new Map<string, string>();
    for (const item of localList) {
      localById.set(store.getId(item), stableStringify(item));
    }
    for (const item of incomingList) {
      const id = store.getId(item);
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
 * Combines `local` and `incoming` records by primary key (`id`, `date` for `dayMeta`/`dayPlans`,
 * `weekStart` for `weekPlans`). Conflicting keys resolve according to `priority`.
 */
export function mergeAppStates(local: AppState, incoming: AppState, priority: 'device' | 'backup'): AppState {
  const chosenProfile = priority === 'device' ? (local.profile ?? incoming.profile) : (incoming.profile ?? local.profile);
  const mergedProfile = chosenProfile && local.profile
    ? { ...chosenProfile, id: local.profile.id }
    : chosenProfile;

  const prepCategories = ensureBuiltinPrepCategories(
    mergeByKey(local.prepCategories, incoming.prepCategories, (r) => (r as { id: string }).id, priority),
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

  return {
    schemaVersion: Math.max(local.schemaVersion, incoming.schemaVersion, SCHEMA_VERSION),
    profile: mergedProfile,
    settings: mergedSettings,
    skills: mergeByKey(local.skills, incoming.skills, (r) => (r as { id: string }).id, priority),
    learningSkills: mergeByKey(local.learningSkills, incoming.learningSkills, (r) => (r as { id: string }).id, priority),
    routines: mergeByKey(local.routines, incoming.routines, (r) => (r as { id: string }).id, priority),
    routineAttempts: mergeByKey(local.routineAttempts, incoming.routineAttempts, (r) => (r as { id: string }).id, priority),
    vaultAttempts: mergeByKey(local.vaultAttempts, incoming.vaultAttempts, (r) => (r as { id: string }).id, priority),
    skillAttempts: mergeByKey(local.skillAttempts, incoming.skillAttempts, (r) => (r as { id: string }).id, priority),
    prepCategories,
    prepPlans: mergeByKey(local.prepPlans, incoming.prepPlans, (r) => (r as { id: string }).id, priority),
    prepLogs: mergeByKey(local.prepLogs, incoming.prepLogs, (r) => (r as { id: string }).id, priority),
    dayMeta: mergeByKey(local.dayMeta, incoming.dayMeta, (r) => (r as { date: string }).date, priority),
    competitions: mergeByKey(local.competitions, incoming.competitions, (r) => (r as { id: string }).id, priority),
    dayPlans: mergeByKey(local.dayPlans, incoming.dayPlans, (r) => (r as { date: string }).date, priority),
    weekPlans: mergeByKey(local.weekPlans, incoming.weekPlans, (r) => (r as { weekStart: string }).weekStart, priority),
    planTemplates: mergeByKey(local.planTemplates, incoming.planTemplates, (r) => (r as { id: string }).id, priority),
    focusCounterLogs: mergeByKey(local.focusCounterLogs, incoming.focusCounterLogs, (r) => (r as { id: string }).id, priority),
    focusChallengeLogs: mergeByKey(local.focusChallengeLogs, incoming.focusChallengeLogs, (r) => (r as { id: string }).id, priority),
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
  return min;
}

/**
 * Returns true when the gentle 7-day backup reminder banner should be shown:
 * - onboarding completed, at least 1 logged record, Focus/Training Mode NOT active
 * - not dismissed within the last 7 days
 * - either `lastBackupAt` >= 7 days ago, or missing `lastBackupAt` and earliest log >= 7 days ago
 */
export function shouldShowBackupReminder(state: AppState, focusActive: boolean, nowMs: number = Date.now()): boolean {
  if (!state.profile?.onboardingCompleted || focusActive) return false;
  const loggedCount =
    state.routineAttempts.length +
    state.vaultAttempts.length +
    state.skillAttempts.length +
    state.prepLogs.length +
    state.dayMeta.length +
    state.competitions.length +
    state.focusCounterLogs.length +
    state.focusChallengeLogs.length;
  if (loggedCount === 0) return false;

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
