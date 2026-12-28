import type { Apparatus, Discipline, EnvironmentTag, LearningStatus, RoutineType, WeekdayKey } from './core';
import type { CoachGroupModeSettings } from './groupMode';
import type { PrepPlan, PrepTone } from './prep';

export type ProfileRole = 'GYMNAST' | 'COACH';
export type CoachDiscipline = 'MAG' | 'WAG' | 'BOTH';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';
export type CoachWidgetId = 'timer1' | 'timer2' | 'counter' | 'challenge';

export interface CoachPerson {
  id: string;
  name: string;
  initials: string;
  role: string;
  tone: PrepTone;
  isMe: boolean;
  /** Keyed by WeekdayKey ('mon'..'sun') or 'YYYY-MM-DD' date key. Value can be '3.5', '2,5', or '16:00-19:30'. */
  hourOverrides?: Record<string, string>;
  updatedAt: string;
}

export interface CoachCategory {
  id: string;
  name: string;
  isBuiltin?: boolean;
  order: number;
  updatedAt?: string;
}

export interface CoachPlace {
  id: string;
  name: string;
  tone?: PrepTone;
  order: number;
  updatedAt?: string;
}

export interface CoachSubgroup {
  id: string;
  name: string;
  short: string;
  defaultCoachId?: string;
}

export interface CoachGroupDaySession {
  id: string;
  startTime: string;
  endTime: string;
  name?: string;
}

export interface CoachGroup {
  id: string;
  name: string;
  discipline: CoachDiscipline;
  categoryIds: string[];
  tone: PrepTone;
  coachIds: string[];
  defaultPlaceId?: string;
  trainingDays: WeekdayKey[];
  startTime: string;
  endTime: string;
  /** Optional per-weekday session overrides (1+ sessions per active day, each with optional name reused in Plan). */
  daySchedules?: Partial<Record<WeekdayKey, CoachGroupDaySession[]>>;
  /** Custom gymnast display order for this group (propagated within subgroups to Attendance, Training, Group Mode, Music). */
  athleteOrder?: string[];
  /** Soft-archive flag; preserves all links, plans, and historical data while hiding from active pickers/tabs. */
  archived?: boolean;
  /** YYYY-MM-DD archive date; dates >= archivedAt no longer generate default/recurring sessions while history < archivedAt stays intact. */
  archivedAt?: string;
  subgroups: CoachSubgroup[];
  isTemporary?: boolean;
  updatedAt: string;
}

export interface CoachAthleteSkill {
  id: string;
  apparatus: Apparatus;
  name: string;
  status: LearningStatus;
  notes?: string;
}

export interface CoachAthlete {
  id: string;
  name: string;
  discipline: Discipline;
  categoryId?: string;
  groupIds: string[];
  subgroupByGroup: Record<string, string | undefined>;
  skillsToLearn: CoachAthleteSkill[];
  notes: string;
  updatedAt: string;
}

export interface CoachInjury {
  id: string;
  athleteId: string;
  title: string;
  /** Optional body-part keys from SORENESS_AREAS or custom strings (e.g. 'WRISTS', 'ANKLES'). */
  bodyParts?: string[];
  restrictedApparatus: Apparatus[];
  fromDate: string;
  toDate?: string;
  notes?: string;
  archived: boolean;
  updatedAt: string;
}

export interface CoachAttendanceRecord {
  /** Keyed by `${date}:${groupId}:${athleteId}`. */
  id: string;
  date: string;
  groupId: string;
  athleteId: string;
  status: AttendanceStatus;
  updatedAt: string;
}

export interface CoachNote {
  id: string;
  date: string;
  loggedAt: string;
  groupId: string;
  /** Optional target subgroup id within `groupId` (mutually exclusive with `athleteId`). */
  subgroupId?: string;
  athleteId?: string;
  text: string;
  pinned?: boolean;
  updatedAt: string;
}

export type CoachPlanItemKind = 'ROUTINE' | 'SKILL' | 'NOTE';

export interface CoachPlanItem {
  id: string;
  kind: CoachPlanItemKind;
  text: string;
  target?: number;
  countMode?: 'ATTEMPTS' | 'NAILED';
  length?: RoutineType;
  environmentTag?: EnvironmentTag;
  routineId?: string;
  skillId?: string;
}

export interface CoachSubgroupBlockDetail {
  kind: 'APPARATUS' | 'PREP';
  /** Apparatus id (e.g. 'FX') or PrepCategory id (e.g. 'conditioning'). */
  activity: string;
  prepPlanId?: string;
  inlinePrepPlan?: PrepPlan;
  title?: string;
  notes?: string;
  items?: CoachPlanItem[];
  coachIdOverride?: string;
  /** Optional custom display name for this split lane (overrides permanent subgroup name or #N). */
  laneName?: string;
}

export interface CoachPlannedBlock {
  id: string;
  kind: 'APPARATUS' | 'PREP';
  startTime: string;
  endTime: string;
  minutes: number;
  placeId?: string;
  coachIdOverride?: string;
  splitBySubgroup: boolean;
  /** Apparatus id or PrepCategory id when splitBySubgroup === false. */
  activity: string;
  prepPlanId?: string;
  inlinePrepPlan?: PrepPlan;
  title?: string;
  notes?: string;
  items?: CoachPlanItem[];
  bySubgroup?: Record<string, CoachSubgroupBlockDetail>;
}

export interface CoachPlannedSession {
  id: string;
  groupId: string;
  placeId?: string;
  startTime: string;
  endTime: string;
  name: string;
  isRest: boolean;
  /** True when user set a custom session duration independent of block sum; endTime reflects startTime + custom duration. */
  isDurationManual?: boolean;
  blocks: CoachPlannedBlock[];
}

export interface CoachRecurringPlan {
  /** Keyed by `${groupId}:${weekday}`. */
  id: string;
  groupId: string;
  weekday: WeekdayKey;
  isRest: boolean;
  sessions: CoachPlannedSession[];
  updatedAt: string;
}

export interface CoachDayPlan {
  /** Keyed by `${date}:${groupId}`. */
  id: string;
  date: string;
  groupId: string;
  isRest: boolean;
  sessions: CoachPlannedSession[];
  updatedAt: string;
}

export interface CoachAthleteDayPlan {
  /** Keyed by `${date}:${groupId}:${athleteId}`. */
  id: string;
  date: string;
  groupId: string;
  athleteId: string;
  isRest: boolean;
  sessions: CoachPlannedSession[];
  updatedAt: string;
}

export interface CoachAthleteRecurringPlan {
  /** Keyed by `${groupId}:${athleteId}:${weekday}`. */
  id: string;
  groupId: string;
  athleteId: string;
  weekday: WeekdayKey;
  isRest: boolean;
  sessions: CoachPlannedSession[];
  updatedAt: string;
}

export interface CoachPlanTemplateDay {
  weekIndex: number;
  weekday: WeekdayKey;
  isRest: boolean;
  sessions: CoachPlannedSession[];
}

export interface CoachPlanTemplate {
  id: string;
  name: string;
  groupId?: string;
  /** Optional YYYY-MM-DD weekStart this template was saved from (used to detect replace vs new). */
  sourceWeekStart?: string;
  weeksCount: number;
  days: CoachPlanTemplateDay[];
  updatedAt: string;
}

export interface CoachSettings {
  enabledWidgets: CoachWidgetId[];
  defaultBlockMinutes: number;
  /** Last-used split lane count (>= 2) when splitting blocks on Coach Plan. */
  lastSplitCount?: number;
  /** Show gymnast notes inside the Coach Training Notes tile (default true when undefined). */
  showAthleteNotesOnTile?: boolean;
  /** Multi-Gymnast (Group) Mode preferences (PIN, read-only apparatus lock, Wake Lock, Android pinning). */
  groupMode?: CoachGroupModeSettings;
}

export type CoachMusicTargetType = 'GYMNAST' | 'PREP_PLAN' | 'FOLDER';

export interface CoachMusicTrack {
  id: string;
  title: string;
  mimeType: string;
  durationSeconds: number;
  sizeBytes: number;
  /** Android APK only: relative path under filesDir (e.g. `audio/<id>.mp3`). */
  nativeFilePath?: string;
  createdAt: string;
}

export interface CoachMusicFolder {
  id: string;
  name: string;
  tone: PrepTone;
  createdAt: string;
  updatedAt: string;
}

export interface CoachMusicMark {
  id: string;
  /** Effective timeline position in seconds (0..effectiveDurationSec). */
  timeSec: number;
  label: string;
}

export interface CoachMusicAssignment {
  id: string;
  trackId: string;
  targetType: CoachMusicTargetType;
  targetId: string;
  trimStartSec: number;
  trimEndSec: number;
  leadInSilenceSec: number;
  /** Optional gymnastics floor-music start beep (0.5s silence + 0.45s 1000Hz beep + 0.5s silence before lead-in & music). */
  startBeep?: boolean;
  /** Per-assignment cue marks sorted by timeSec. */
  marks?: CoachMusicMark[];
  /** For GYMNAST assignments when an athlete has multiple active songs. */
  isPrimary?: boolean;
  /** Per-assignment archive flag; archiving on one target never archives elsewhere. */
  archived: boolean;
  order: number;
  addedAt: string;
}

export type CoachCompetitionStatus = 'COMPETING' | 'MAYBE' | 'RESERVE';

export interface CoachCompetitionParticipant {
  athleteId: string;
  status: CoachCompetitionStatus;
}

export interface CoachCompetition {
  id: string;
  groupId: string;
  name: string;
  /** Local YYYY-MM-DD day key. */
  date: string;
  competitionContext: 'INDIVIDUAL' | 'TEAM';
  location?: string;
  notes?: string;
  participants: CoachCompetitionParticipant[];
  /** When true, suppresses regular group training on this date until restored or toggled back. */
  cancelGroupTraining?: boolean;
  updatedAt: string;
}
