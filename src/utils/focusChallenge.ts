import type {
  FocusChallengeAthleteResult,
  FocusChallengeMode,
  FocusChallengeOrderMode,
  FocusChallengeParticipantSetup,
  FocusChallengeRankingRule,
  FocusChallengeSetup,
} from '../types';
import { uid } from './ids';

export const ALL_RANKING_RULES: FocusChallengeRankingRule[] = [
  'HIGHEST_TOTAL',
  'LOWEST_TOTAL',
  'BEST_SINGLE',
  'LOWEST_SINGLE',
  'FASTEST_TIME',
  'LONGEST_TIME',
  'FEWEST_ATTEMPTS',
];

export function defaultRankingRuleForMode(mode: FocusChallengeMode): FocusChallengeRankingRule {
  if (mode === 'TARGET_NUMBER') return 'FEWEST_ATTEMPTS';
  if (mode === 'TIMED') return 'FASTEST_TIME';
  return 'HIGHEST_TOTAL';
}

export function createDefaultChallengeSetup(athleteName?: string): FocusChallengeSetup {
  return {
    mode: 'FIXED_ATTEMPTS',
    rankingRule: 'HIGHEST_TOTAL',
    orderMode: 'TURN_BASED',
    fixedAttemptsCount: 5,
    targetNumber: 50,
    participants: [
      { id: uid(), name: athleteName?.trim() || 'Athlete 1' },
      { id: uid(), name: 'Athlete 2' },
    ],
  };
}

export interface TimedLogEntry {
  participantId: string;
  attemptIndex: number;
}

export interface FocusChallengeSessionState {
  step: 'SETUP' | 'LIVE' | 'RESULTS';
  setup: FocusChallengeSetup;
  attemptsByParticipant: Record<string, number[]>;
  activeParticipantIndex: number;
  /** Ordered log of recorded attempts in TIMED mode for Previous/Next slot navigation. */
  timedEntries: TimedLogEntry[];
  /** Current position in `timedEntries`; equals `timedEntries.length` when on the live next slot. */
  timedCursor: number;
  timedAccumMs: number;
  timedStartedAt: number | null;
  resultsTitle: string;
  resultsNote: string;
  savedLogId: string | null;
}

export function createInitialChallengeSession(setup?: FocusChallengeSetup, athleteName?: string): FocusChallengeSessionState {
  const baseSetup = setup
    ? {
        ...setup,
        participants: setup.participants.map((p) => ({ ...p })),
      }
    : createDefaultChallengeSetup(athleteName);
  const attemptsByParticipant: Record<string, number[]> = {};
  for (const p of baseSetup.participants) attemptsByParticipant[p.id] = [];
  return {
    step: 'SETUP',
    setup: baseSetup,
    attemptsByParticipant,
    activeParticipantIndex: 0,
    timedEntries: [],
    timedCursor: 0,
    timedAccumMs: 0,
    timedStartedAt: null,
    resultsTitle: '',
    resultsNote: '',
    savedLogId: null,
  };
}

export function getChallengeTimedElapsedMs(
  ch: Pick<FocusChallengeSessionState, 'timedAccumMs' | 'timedStartedAt'>,
  now: number,
): number {
  if (ch.timedStartedAt === null) return Math.max(0, ch.timedAccumMs);
  return Math.max(0, ch.timedAccumMs + Math.max(0, now - ch.timedStartedAt));
}

export function formatTimedSeconds(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
  }
  return `${rem.toFixed(2)}s`;
}

export function formatTimedClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const centiTotal = Math.floor(clamped / 10);
  const centi = centiTotal % 100;
  const totalSec = Math.floor(centiTotal / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(centi).padStart(2, '0')}`;
}

export function sumAttempts(attempts: number[]): number {
  return attempts.reduce((acc, n) => acc + n, 0);
}

/** Computes the scalar metric used by `rankingRule` for one athlete, or `null` when no attempts exist. */
export function computeChallengeMetric(
  attempts: number[],
  rule: FocusChallengeRankingRule,
): number | null {
  if (!attempts.length) return null;
  switch (rule) {
    case 'HIGHEST_TOTAL':
    case 'LOWEST_TOTAL':
      return Number(sumAttempts(attempts).toFixed(2));
    case 'BEST_SINGLE':
    case 'LONGEST_TIME':
      return Math.max(...attempts);
    case 'LOWEST_SINGLE':
    case 'FASTEST_TIME':
      return Math.min(...attempts);
    case 'FEWEST_ATTEMPTS':
      return attempts.length;
  }
}

function compareMetrics(
  a: { attempts: number[]; metric: number | null },
  b: { attempts: number[]; metric: number | null },
  rule: FocusChallengeRankingRule,
  mode: FocusChallengeMode,
  targetNumber?: number,
): number {
  if (a.metric === null && b.metric === null) return 0;
  if (a.metric === null) return 1;
  if (b.metric === null) return -1;

  if (rule === 'FEWEST_ATTEMPTS' && mode === 'TARGET_NUMBER' && typeof targetNumber === 'number' && targetNumber > 0) {
    const aSum = sumAttempts(a.attempts);
    const bSum = sumAttempts(b.attempts);
    const aReached = aSum >= targetNumber;
    const bReached = bSum >= targetNumber;
    if (aReached !== bReached) return aReached ? -1 : 1;
    if (aReached && bReached) {
      if (a.attempts.length !== b.attempts.length) return a.attempts.length - b.attempts.length;
      return bSum - aSum;
    }
    // Neither has reached target yet: higher progress leads.
    if (bSum !== aSum) return bSum - aSum;
    return a.attempts.length - b.attempts.length;
  }

  const lowerIsBetter =
    rule === 'LOWEST_TOTAL' ||
    rule === 'LOWEST_SINGLE' ||
    rule === 'FASTEST_TIME' ||
    rule === 'FEWEST_ATTEMPTS';
  return lowerIsBetter ? a.metric - b.metric : b.metric - a.metric;
}

/**
 * Computes ranked results while also allowing the Live Scoreboard to keep athletes in exact setup order.
 * Ties share the same rank (1, 1, 3). Athletes with zero attempts never hold 1st place.
 */
export function evaluateChallengeStandings(
  participants: FocusChallengeParticipantSetup[],
  attemptsByParticipant: Record<string, number[]>,
  rule: FocusChallengeRankingRule,
  mode: FocusChallengeMode,
  targetNumber?: number,
): {
  /** In exact setup order */
  inSetupOrder: FocusChallengeAthleteResult[];
  /** Sorted by rank (ties preserve setup order) */
  ranked: FocusChallengeAthleteResult[];
  /** IDs of athletes tied for 1st place (empty when nobody has logged an attempt yet) */
  leaderIds: Set<string>;
} {
  const raw = participants.map((p, idx) => {
    const attempts = attemptsByParticipant[p.id] ?? [];
    return {
      idx,
      participantId: p.id,
      name: p.name,
      attempts: [...attempts],
      metric: computeChallengeMetric(attempts, rule),
    };
  });

  const sorted = [...raw].sort((a, b) => {
    const cmp = compareMetrics(a, b, rule, mode, targetNumber);
    return cmp !== 0 ? cmp : a.idx - b.idx;
  });

  const rankById = new Map<string, number>();
  let prevRank = 1;
  for (let i = 0; i < sorted.length; i += 1) {
    const cur = sorted[i];
    if (cur.metric === null) {
      rankById.set(cur.participantId, i + 1);
      continue;
    }
    if (i === 0) {
      rankById.set(cur.participantId, 1);
      prevRank = 1;
    } else {
      const prev = sorted[i - 1];
      const cmp = compareMetrics(prev, cur, rule, mode, targetNumber);
      const rank = cmp === 0 ? prevRank : i + 1;
      rankById.set(cur.participantId, rank);
      prevRank = rank;
    }
  }

  const hasAnyAttempt = raw.some((r) => r.attempts.length > 0);
  const leaderIds = new Set<string>();
  if (hasAnyAttempt) {
    for (const r of sorted) {
      if (r.metric !== null && rankById.get(r.participantId) === 1) {
        leaderIds.add(r.participantId);
      }
    }
  }

  const inSetupOrder: FocusChallengeAthleteResult[] = raw.map((r) => ({
    participantId: r.participantId,
    name: r.name,
    attempts: r.attempts,
    rank: rankById.get(r.participantId) ?? r.idx + 1,
    metricValue: r.metric,
  }));

  const ranked: FocusChallengeAthleteResult[] = sorted.map((r) => ({
    participantId: r.participantId,
    name: r.name,
    attempts: r.attempts,
    rank: rankById.get(r.participantId) ?? r.idx + 1,
    metricValue: r.metric,
  }));

  return { inSetupOrder, ranked, leaderIds };
}

export function advanceTurnIndex(
  currentIndex: number,
  participants: FocusChallengeParticipantSetup[],
  orderMode: FocusChallengeOrderMode,
  mode: FocusChallengeMode,
  attemptsByParticipant: Record<string, number[]>,
  fixedAttemptsCount?: number,
): number {
  if (!participants.length) return 0;
  if (orderMode !== 'TURN_BASED') return Math.min(currentIndex, participants.length - 1);
  if (mode === 'FIXED_ATTEMPTS' && typeof fixedAttemptsCount === 'number' && fixedAttemptsCount > 0) {
    for (let offset = 1; offset <= participants.length; offset += 1) {
      const candidate = (currentIndex + offset) % participants.length;
      const count = (attemptsByParticipant[participants[candidate].id] ?? []).length;
      if (count < fixedAttemptsCount) return candidate;
    }
  }
  return (currentIndex + 1) % participants.length;
}

export function shouldAutoFinishChallenge(
  setup: FocusChallengeSetup,
  attemptsByParticipant: Record<string, number[]>,
): boolean {
  if (!setup.participants.length) return false;
  if (setup.mode === 'FIXED_ATTEMPTS') {
    const target = Math.max(1, setup.fixedAttemptsCount ?? 5);
    return setup.participants.every((p) => (attemptsByParticipant[p.id] ?? []).length >= target);
  }
  if (setup.mode === 'TARGET_NUMBER') {
    const target = Math.max(1, setup.targetNumber ?? 50);
    return setup.participants.some((p) => sumAttempts(attemptsByParticipant[p.id] ?? []) >= target);
  }
  return false;
}
