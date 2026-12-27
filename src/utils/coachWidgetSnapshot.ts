/**
 * Pure contract and snapshot builder for the 4 Coach Mode Android home-screen widgets
 * and the native block-plan popup. Keeps theme parity across all 9 Kohei themes x 3 modes.
 */

import type { AppState, CoachGroup, CoachPlannedBlock, PrepPlan, ResolvedMode, ThemeId, WeekdayKey } from '../types';
import { isGroupArchived } from './coachGroups';
import { computeBlockMinutes, getBlockSubgroupLanes, parseTimeMinutes, resolveEffectiveGroupDay } from './coachSchedule';
import { parseNoteLines } from './coachScheduleSplit';
import { shiftDay, weekdayKeyOf } from './dates';
import { buildGymnastGroupQueue } from './musicQueue';

export interface WidgetTonePalette { bg: string; ink: string; soft: string; accent: string; border: string; }

export interface WidgetThemePalette {
  themeId: ThemeId;
  resolvedMode: ResolvedMode;
  isDark: boolean; isMinimal: boolean; isAngular: boolean; isPop: boolean;
  cardRadiusDp: number; innerRadiusDp: number; borderWidthDp: number;
  canvas: string; card: string; inset: string; border: string;
  textPrimary: string; textMuted: string; textOnInk: string;
  outerBgArgb: string; outerBorderArgb: string;
  tones: Record<string, WidgetTonePalette>;
}

export interface WidgetBlockLane {
  subgroupId?: string; tag?: string; iconKey: string; tone: string;
  label: string; lines: string[]; coachNote?: string;
}

export interface WidgetBlock {
  id: string; groupId: string; groupName: string; placeName?: string;
  startTime: string; endTime: string; minutes: number;
  iconKey: string; tone: string; isSplit: boolean;
  lanes: WidgetBlockLane[]; lines: string[]; note?: string;
}

export interface WidgetGroupSchedule {
  groupId: string; groupName: string; blocks: WidgetBlock[];
  hasTrainingToday: boolean;
  nextFutureBlock?: WidgetBlock & { dayLabel: string };
}

export interface WidgetMusicTrack {
  assignmentId: string; title: string; targetLabel: string; relativePath: string;
  trimStartSec: number; trimEndSec: number; leadInSilenceSec: number; durationSec: number;
}

export interface WidgetTabataPreset { workSec: number; restSec: number; rounds: number; }

export interface WidgetTimerSnapshot {
  mode: 'STOPWATCH' | 'COUNTDOWN' | 'TABATA';
  running: boolean;
  swAccumMs: number; swStartedAt: number | null;
  cdDurationMs: number; cdRemainingMs: number; cdEndAt: number | null;
  tabataWorkSec: number; tabataRestSec: number; tabataRounds: number;
  tabataPhase: 'IDLE' | 'PREP' | 'WORK' | 'REST' | 'DONE';
  tabataRound: number; tabataRemainingMs: number; tabataEndAt: number | null;
  muted: boolean;
  presetsSec: number[];
  tabataPresets: WidgetTabataPreset[];
  updatedAt: number;
}

export interface CoachWidgetSnapshot {
  schemaVersion: 1; generatedAt: number; dateKey: string; isCoachProfile: boolean;
  theme: WidgetThemePalette; groups: WidgetGroupSchedule[];
  groupQueues: Record<string, WidgetMusicTrack[]>; defaultGroupId: string | null;
  timer: WidgetTimerSnapshot; musicPlaying: boolean;
  musicTitle?: string; musicTargetLabel?: string;
}

export interface BuildCoachWidgetSnapshotArgs {
  state: AppState; dateKey: string; isCoachProfile: boolean;
  theme: WidgetThemePalette; timer: WidgetTimerSnapshot;
  musicPlaying?: boolean; musicTitle?: string; musicTargetLabel?: string; generatedAt?: number;
}

export const DEFAULT_WIDGET_TIMER_PRESETS_SEC: readonly number[] = [60, 90, 120, 180];
export const DEFAULT_WIDGET_TABATA_PRESETS: readonly WidgetTabataPreset[] = [
  { workSec: 20, restSec: 10, rounds: 8 },
  { workSec: 40, restSec: 20, rounds: 6 },
  { workSec: 30, restSec: 15, rounds: 8 },
];

export const WIDGET_TONE_KEYS = [
  'FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'SB', 'BB', 'MT', 'COND', 'DAILY', 'OK', 'FAIL', 'NEUTRAL',
] as const;

const APPARATUS_ICON_KEYS = new Set<string>(['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'SB', 'BB', 'MT']);
const WEEKDAY_SHORT: Record<WeekdayKey, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

const THEME_CARD_RADIUS_DP: Record<ThemeId, number> = { classic: 24, angular: 0, aurora: 22, pop: 20, playful: 24, minimal: 14, mono: 18, glass: 26, material: 24 };
const THEME_INNER_RADIUS_DP: Record<ThemeId, number> = { classic: 16, angular: 0, aurora: 14, pop: 14, playful: 18, minimal: 10, mono: 12, glass: 18, material: 16 };
const THEME_BORDER_WIDTH_DP: Record<ThemeId, number> = { classic: 1, angular: 0, aurora: 1, pop: 2, playful: 1, minimal: 1, mono: 1.5, glass: 1, material: 0 };

const TONE_VAR_PREFIX: Record<string, { prefix: string; softOverride?: string }> = {
  FX: { prefix: '--apparatus-fx' }, PH: { prefix: '--apparatus-ph' }, SR: { prefix: '--apparatus-sr' },
  VT: { prefix: '--apparatus-vt' }, PB: { prefix: '--apparatus-pb' }, HB: { prefix: '--apparatus-hb' },
  UB: { prefix: '--apparatus-ub' }, SB: { prefix: '--apparatus-sb' }, BB: { prefix: '--apparatus-bb' },
  MT: { prefix: '--apparatus-mt' }, COND: { prefix: '--section-conditioning' }, DAILY: { prefix: '--section-daily' },
  OK: { prefix: '--ok', softOverride: '--pal-green-soft' }, FAIL: { prefix: '--fail', softOverride: '--pal-rose-soft' },
};

const CLASSIC_SURFACES: Record<ResolvedMode, { canvas: string; card: string; inset: string; border: string; textPrimary: string; textMuted: string; textOnInk: string }> = {
  light: { canvas: '#EFE9DD', card: '#FBF8F2', inset: '#EFE9DD', border: '#E2D9C8', textPrimary: '#24201C', textMuted: '#645C53', textOnInk: '#EFE9DD' },
  'lite-dark': { canvas: '#272A33', card: '#323642', inset: '#292D37', border: '#484D5C', textPrimary: '#F3F0EA', textMuted: '#BBC1D0', textOnInk: '#272A33' },
  dark: { canvas: '#13151A', card: '#1B1E26', inset: '#232733', border: '#2A2F3D', textPrimary: '#EDEBE6', textMuted: '#A2A8B6', textOnInk: '#13151A' },
};

const CLASSIC_BASE_PAL: Record<string, [string, string, string, string]> = {
  // [bg, border/ink, soft, ...accents]
  green: ['#C9EFD3', '#17432A', '#E6F8EB', '#2B7148'],
  rose: ['#F6D0D0', '#702D32', '#FBE9E9', '#A04650'],
  sky: ['#CFE7FE', '#183F66', '#E8F3FF', '#2E6CA8'],
  peach: ['#FAE0B4', '#6F4410', '#FDF3E0', '#955B12'],
  gold: ['#F7E9AA', '#5D4911', '#FCF4D6', '#7F6310'],
  lavender: ['#E2D6FF', '#49346F', '#F0E9FF', '#6B518F'],
  teal: ['#CDEEEA', '#0F4A47', '#E6F7F5', '#186F6A'],
  sand: ['#DEC9A8', '#43341B', '#EFE3CE', '#785E30'],
  indigo: ['#D5DCFF', '#25306F', '#EAEFFF', '#3C4CB0'],
  magenta: ['#FAD4EC', '#6D1D51', '#FDEAF6', '#9B2B74'],
};

const CLASSIC_DARK_ACCENTS: Record<'lite-dark' | 'dark', Record<string, string>> = {
  'lite-dark': { green: '#8BE0AB', rose: '#F2A5AB', sky: '#89C2F7', peach: '#F2C172', gold: '#E8D269', lavender: '#C3AEF6', teal: '#7CD8CF', sand: '#D6C195', indigo: '#9EB1F7', magenta: '#E896CD' },
  dark: { green: '#7FD7A0', rose: '#EE9AA0', sky: '#7DB9F2', peach: '#EDB764', gold: '#E3CB5A', lavender: '#B9A2F2', teal: '#6FCFC6', sand: '#CDB688', indigo: '#94A8F4', magenta: '#E28CC5' },
};

const TONE_TO_PAL: Record<string, string> = {
  FX: 'green', PH: 'rose', SR: 'sky', VT: 'peach', PB: 'gold', HB: 'lavender',
  UB: 'lavender', SB: 'magenta', BB: 'rose', MT: 'indigo', COND: 'teal', DAILY: 'sand', OK: 'green', FAIL: 'rose',
};

/** Converts `#RRGGBB` + 2-char alpha hex (`AA`) to Android `#AARRGGBB`. */
export function toOuterArgb(hex: string, alphaHex: string): string {
  const cleanAlpha = alphaHex.replace('#', '').trim().toUpperCase().padStart(2, '0').slice(-2);
  return `#${cleanAlpha}${normalizeHexColor(hex, '#000000').slice(1)}`;
}

function normalizeHexColor(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.toUpperCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const rgbMatch = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(trimmed);
  if (rgbMatch) {
    const byte = (v: string) => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, '0').toUpperCase();
    return `#${byte(rgbMatch[1])}${byte(rgbMatch[2])}${byte(rgbMatch[3])}`;
  }
  return fallback.toUpperCase();
}

function parsePxNumber(raw: string, fallback: number): number {
  const match = /-?\d+(?:\.\d+)?/.exec(raw);
  if (!match) return fallback;
  const val = Number(match[0]);
  return Number.isFinite(val) ? val : fallback;
}

/** Exact Classic Light / Lite-Dark / Dark palette from `src/styles/theme-tokens.css`. */
export function fallbackClassicPalette(resolvedMode: ResolvedMode): WidgetThemePalette {
  const s = CLASSIC_SURFACES[resolvedMode];
  const tones: Record<string, WidgetTonePalette> = {};
  for (const [toneKey, palKey] of Object.entries(TONE_TO_PAL)) {
    const [bg, inkBorder, soft, lightAccent] = CLASSIC_BASE_PAL[palKey];
    const accent = resolvedMode === 'light' ? lightAccent : CLASSIC_DARK_ACCENTS[resolvedMode][palKey];
    tones[toneKey] = { bg, border: inkBorder, ink: inkBorder, soft, accent };
  }
  tones.NEUTRAL = { bg: s.inset, border: s.border, ink: s.textPrimary, soft: s.card, accent: s.textPrimary };

  return {
    themeId: 'classic',
    resolvedMode,
    isDark: resolvedMode !== 'light',
    isMinimal: false,
    isAngular: false,
    isPop: false,
    cardRadiusDp: THEME_CARD_RADIUS_DP.classic,
    innerRadiusDp: THEME_INNER_RADIUS_DP.classic,
    borderWidthDp: THEME_BORDER_WIDTH_DP.classic,
    ...s,
    outerBgArgb: toOuterArgb(s.card, '2E'),
    outerBorderArgb: toOuterArgb(s.textPrimary, '1A'),
    tones,
  };
}

/** Reads live computed CSS custom properties from `document.documentElement`, falling back cleanly in Node/jsdom. */
export function readLiveWidgetThemePalette(themeId: ThemeId, resolvedMode: ResolvedMode): WidgetThemePalette {
  const base = fallbackClassicPalette(resolvedMode);
  const borderAlpha = themeId === 'pop' || themeId === 'mono' ? '2E' : '1A';
  const styled: WidgetThemePalette = {
    ...base,
    themeId,
    isMinimal: themeId === 'minimal',
    isAngular: themeId === 'angular',
    isPop: themeId === 'pop',
    cardRadiusDp: THEME_CARD_RADIUS_DP[themeId],
    innerRadiusDp: THEME_INNER_RADIUS_DP[themeId],
    borderWidthDp: THEME_BORDER_WIDTH_DP[themeId],
    outerBorderArgb: toOuterArgb(base.textPrimary, borderAlpha),
  };

  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return styled;
  }

  const cs = window.getComputedStyle(document.documentElement);
  const readHex = (name: string, fallback: string) => normalizeHexColor(cs.getPropertyValue(name), fallback);
  const canvas = readHex('--bg-canvas', styled.canvas);
  const card = readHex('--bg-card-solid', readHex('--bg-card', styled.card));
  const inset = readHex('--bg-inset', styled.inset);
  const border = readHex('--border-default', styled.border);
  const textPrimary = readHex('--text-primary', styled.textPrimary);
  const textMuted = readHex('--text-muted', styled.textMuted);
  const textOnInk = readHex('--text-on-ink', styled.textOnInk);
  const cardRadiusDp = parsePxNumber(cs.getPropertyValue('--card-radius'), styled.cardRadiusDp);
  const innerRadiusDp = parsePxNumber(cs.getPropertyValue('--inner-radius'), styled.innerRadiusDp);
  const cardBorderRaw = cs.getPropertyValue('--card-border').trim();
  const borderWidthDp = cardBorderRaw.toLowerCase() === 'none'
    ? 0
    : cardBorderRaw ? parsePxNumber(cardBorderRaw, styled.borderWidthDp) : styled.borderWidthDp;

  const tones: Record<string, WidgetTonePalette> = {};
  for (const key of WIDGET_TONE_KEYS) {
    const fb = styled.tones[key];
    const spec = TONE_VAR_PREFIX[key];
    tones[key] = spec
      ? {
          bg: readHex(`${spec.prefix}-bg`, fb.bg),
          border: readHex(`${spec.prefix}-border`, fb.border),
          ink: readHex(`${spec.prefix}-ink`, fb.ink),
          soft: readHex(spec.softOverride ?? `${spec.prefix}-soft`, fb.soft),
          accent: readHex(`${spec.prefix}-accent`, fb.accent),
        }
      : { bg: inset, border, ink: textPrimary, soft: card, accent: textPrimary };
  }

  return {
    themeId, resolvedMode, isDark: resolvedMode !== 'light',
    isMinimal: themeId === 'minimal', isAngular: themeId === 'angular', isPop: themeId === 'pop',
    cardRadiusDp, innerRadiusDp, borderWidthDp,
    canvas, card, inset, border, textPrimary, textMuted, textOnInk,
    outerBgArgb: toOuterArgb(card, '2E'),
    outerBorderArgb: toOuterArgb(textPrimary, borderAlpha),
    tones,
  };
}

export function createDefaultWidgetTimerSnapshot(updatedAt: number = Date.now()): WidgetTimerSnapshot {
  return {
    mode: 'STOPWATCH', running: false, swAccumMs: 0, swStartedAt: null,
    cdDurationMs: 60_000, cdRemainingMs: 60_000, cdEndAt: null,
    tabataWorkSec: 20, tabataRestSec: 10, tabataRounds: 8, tabataPhase: 'IDLE', tabataRound: 1, tabataRemainingMs: 10_000, tabataEndAt: null,
    muted: false,
    presetsSec: [...DEFAULT_WIDGET_TIMER_PRESETS_SEC],
    tabataPresets: DEFAULT_WIDGET_TABATA_PRESETS.map((p) => ({ ...p })),
    updatedAt,
  };
}

const resolveIconKey = (kind: 'APPARATUS' | 'PREP', activity: string) =>
  kind === 'APPARATUS' && APPARATUS_ICON_KEYS.has(activity) ? activity : 'PREP';

const resolveToneKey = (kind: 'APPARATUS' | 'PREP', activity: string, catTones: Map<string, string>) =>
  kind === 'APPARATUS' && APPARATUS_ICON_KEYS.has(activity) ? activity : catTones.get(activity) ?? 'COND';

function buildBlockLines(title: string | undefined, notes: string | undefined, prepPlan: PrepPlan | undefined): string[] {
  const lines: string[] = [];
  if (prepPlan) {
    for (const item of prepPlan.items) {
      const name = item.name.trim();
      if (!name) continue;
      if (typeof item.reps === 'number' && item.reps > 0) lines.push(`${name} (${item.reps})`);
      else if (typeof item.durationSeconds === 'number' && item.durationSeconds > 0) lines.push(`${name} (${item.durationSeconds}s)`);
      else lines.push(name);
    }
  }
  lines.push(...parseNoteLines(notes));
  if (lines.length === 0) {
    const cleanTitle = title?.trim() || prepPlan?.name?.trim();
    if (cleanTitle) lines.push(cleanTitle);
  }
  return lines;
}

function toWidgetBlock(
  block: CoachPlannedBlock,
  group: CoachGroup,
  sessionPlaceId: string | undefined,
  placeNames: Map<string, string>,
  prepPlans: Map<string, PrepPlan>,
  catTones: Map<string, string>,
): WidgetBlock {
  const placeName = placeNames.get(block.placeId ?? sessionPlaceId ?? group.defaultPlaceId ?? '');
  const minutes = Math.max(5, block.minutes || computeBlockMinutes(block.startTime, block.endTime));
  const lanes: WidgetBlockLane[] = (block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : []).map((lane) => {
    const d = lane.detail;
    const kind = d?.kind ?? block.kind;
    const activity = d?.activity ?? block.activity;
    const plan = d?.prepPlanId ? prepPlans.get(d.prepPlanId) : undefined;
    const coachNote = d?.notes?.trim() || undefined;
    return {
      subgroupId: lane.id,
      tag: lane.short,
      iconKey: resolveIconKey(kind, activity),
      tone: resolveToneKey(kind, activity, catTones),
      label: d?.title?.trim() || plan?.name || activity || lane.label,
      lines: buildBlockLines(d?.title, d?.notes, plan),
      ...(coachNote ? { coachNote } : {}),
    };
  });

  const isSplit = lanes.length > 0;
  const prepPlan = block.prepPlanId ? prepPlans.get(block.prepPlanId) : undefined;
  const note = block.notes?.trim() || undefined;
  let lines = buildBlockLines(block.title, block.notes, prepPlan);
  if (isSplit && lines.length === 0) {
    lines = lanes.map((l) => (l.tag ? `${l.tag}: ${l.lines[0] ?? l.label}` : l.lines[0] ?? l.label));
  }

  return {
    id: block.id,
    groupId: group.id,
    groupName: group.name,
    ...(placeName ? { placeName } : {}),
    startTime: block.startTime,
    endTime: block.endTime,
    minutes,
    iconKey: resolveIconKey(block.kind, block.activity),
    tone: resolveToneKey(block.kind, block.activity, catTones),
    isSplit,
    lanes,
    lines,
    ...(note ? { note } : {}),
  };
}

function collectChronologicalBlocks(
  state: AppState,
  group: CoachGroup,
  dateKey: string,
  placeNames: Map<string, string>,
  prepPlans: Map<string, PrepPlan>,
  catTones: Map<string, string>,
): WidgetBlock[] {
  const resolved = resolveEffectiveGroupDay(state, group, dateKey);
  if (resolved.isRest) return [];
  const blocks: WidgetBlock[] = [];
  for (const session of resolved.sessions) {
    if (session.isRest) continue;
    for (const block of session.blocks) {
      blocks.push(toWidgetBlock(block, group, session.placeId, placeNames, prepPlans, catTones));
    }
  }
  return blocks.sort((a, b) =>
    parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime) || parseTimeMinutes(a.endTime) - parseTimeMinutes(b.endTime),
  );
}

function buildFutureDayLabel(futureDateKey: string, offsetDays: number): string {
  const shortDay = WEEKDAY_SHORT[weekdayKeyOf(futureDateKey)];
  if (offsetDays <= 6) return shortDay;
  const [, month, day] = futureDateKey.split('-');
  return `${shortDay} ${day}/${month}`;
}

/** Builds a self-contained, JSON-serializable snapshot for the 4 Coach Mode Android home-screen widgets. */
export function buildCoachWidgetSnapshot(args: BuildCoachWidgetSnapshotArgs): CoachWidgetSnapshot {
  const { state, dateKey, isCoachProfile, theme, timer, musicPlaying = false, musicTitle, musicTargetLabel, generatedAt = Date.now() } = args;
  const safeTimer: WidgetTimerSnapshot = {
    ...timer,
    presetsSec: timer.presetsSec.length > 0 ? [...timer.presetsSec] : [...DEFAULT_WIDGET_TIMER_PRESETS_SEC],
    tabataPresets: timer.tabataPresets.length > 0 ? timer.tabataPresets.map((p) => ({ ...p })) : DEFAULT_WIDGET_TABATA_PRESETS.map((p) => ({ ...p })),
  };

  const base: CoachWidgetSnapshot = {
    schemaVersion: 1, generatedAt, dateKey, isCoachProfile, theme,
    groups: [], groupQueues: {}, defaultGroupId: null, timer: safeTimer, musicPlaying,
    ...(musicTitle ? { musicTitle } : {}),
    ...(musicTargetLabel ? { musicTargetLabel } : {}),
  };
  if (!isCoachProfile) return base;

  const placeNames = new Map(state.coachPlaces.map((p) => [p.id, p.name]));
  const prepPlans = new Map(state.prepPlans.map((p) => [p.id, p]));
  const catTones = new Map(state.prepCategories.map((c) => [c.id, c.tone]));
  const groups: WidgetGroupSchedule[] = [];
  const groupQueues: Record<string, WidgetMusicTrack[]> = {};

  for (const group of state.coachGroups.filter((g) => !isGroupArchived(g))) {
    const blocks = collectChronologicalBlocks(state, group, dateKey, placeNames, prepPlans, catTones);
    const hasTrainingToday = blocks.length > 0;
    let nextFutureBlock: (WidgetBlock & { dayLabel: string }) | undefined;
    if (!hasTrainingToday) {
      for (let offset = 1; offset <= 14; offset += 1) {
        const futureDate = shiftDay(dateKey, offset);
        const futureBlocks = collectChronologicalBlocks(state, group, futureDate, placeNames, prepPlans, catTones);
        if (futureBlocks.length > 0) {
          nextFutureBlock = { ...futureBlocks[0], dayLabel: buildFutureDayLabel(futureDate, offset) };
          break;
        }
      }
    }
    groups.push({ groupId: group.id, groupName: group.name, blocks, hasTrainingToday, ...(nextFutureBlock ? { nextFutureBlock } : {}) });

    const queue = buildGymnastGroupQueue(state, group.id, { contextLabel: group.name });
    groupQueues[group.id] = (queue?.items ?? [])
      .filter((item) => Boolean(item.nativeFilePath?.trim()))
      .map((item) => ({
        assignmentId: item.assignmentId,
        title: item.title,
        targetLabel: item.targetLabel,
        relativePath: (item.nativeFilePath ?? '').trim(),
        trimStartSec: item.trimStartSec,
        trimEndSec: item.trimEndSec,
        leadInSilenceSec: item.leadInSilenceSec,
        durationSec: item.durationSeconds,
      }));
  }

  return {
    ...base,
    groups,
    groupQueues,
    defaultGroupId: groups.find((g) => g.hasTrainingToday)?.groupId ?? groups[0]?.groupId ?? null,
  };
}
