import { ensureBuiltinCoachCategories } from '../data/coachDefaults';
import { ensureBuiltinPrepCategories } from '../data/prepCategories';
import { formatGoldLevelLabel, formatSilverLevelLabel } from '../data/fgiLevels';
import { normalizeSettings } from '../context/appStorage';
import type { Translations } from '../i18n/translations';
import { SCHEMA_VERSION } from '../storage/migrations';
import { ENTITY_STORES, type EntityStore, recordKey } from '../storage/storeRegistry';
import type {
  AppState,
  Category,
  CompetitionTrack,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  GoldProgram,
  GymnastProfile,
  ProfileRole,
  Settings,
  SilverLevelId,
} from '../types';
import type { KoheiBackupEnvelope } from './backup';
import { hasCoachPin, hasCoachRecovery, stripCoachPinSecrets } from './coachPin';
import { parseDay } from './dates';
import { fmt } from './search';

export const BACKUP_REMINDER_INTERVAL_MS = 7 * 86_400_000;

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

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

function summarizeCoachBackup(state: AppState): CoachBackupCounts {
  return {
    groups: state.coachGroups.length,
    athletes: state.coachAthletes.length,
    schedules:
      state.coachRecurringPlans.length +
      state.coachDayPlans.length +
      state.coachAthleteRecurringPlans.length +
      state.coachAthleteDayPlans.length +
      state.coachPlanTemplates.length,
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

function stripBackupMeta(settings: Settings): Omit<Settings, 'lastBackupAt' | 'backupReminderDismissedAt'> {
  const { lastBackupAt: _l, backupReminderDismissedAt: _d, ...rest } = settings;
  if (!rest.coach?.groupMode) return rest;
  return {
    ...rest,
    coach: {
      ...rest.coach,
      groupMode: stripCoachPinSecrets(rest.coach.groupMode),
    },
  };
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
  const localGm = local.settings.coach?.groupMode;
  const incomingGm = incoming.settings.coach?.groupMode;
  const preservedCoachSettings =
    priority === 'backup' && localGm && (hasCoachPin(localGm) || hasCoachRecovery(localGm)) && !hasCoachPin(incomingGm)
      ? {
          ...(baseSettings.coach ?? local.settings.coach!),
          groupMode: {
            ...(baseSettings.coach?.groupMode ?? localGm),
            ...(localGm.pinHash ? { pinHash: localGm.pinHash } : localGm.pin ? { pin: localGm.pin } : {}),
            ...(localGm.recoveryQuestion && localGm.recoveryAnswerHash
              ? { recoveryQuestion: localGm.recoveryQuestion, recoveryAnswerHash: localGm.recoveryAnswerHash }
              : {}),
          },
        }
      : baseSettings.coach;
  const mergedSettings = normalizeSettings(
    {
      ...baseSettings,
      ...(preservedCoachSettings ? { coach: preservedCoachSettings } : {}),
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
  for (const rp of state.coachAthleteRecurringPlans) consider(rp.updatedAt);
  for (const dp of state.coachAthleteDayPlans) consider(dp.date);
  for (const c of state.coachCompetitions) consider(c.date);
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
    state.coachAthleteRecurringPlans.length +
    state.coachAthleteDayPlans.length +
    state.coachCompetitions.length +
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
