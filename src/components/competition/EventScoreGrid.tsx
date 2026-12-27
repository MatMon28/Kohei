import { AlertTriangle, ChevronDown, StickyNote } from 'lucide-react';
import type React from 'react';
import { computeCompetitionAllAround } from '../../engine/dscore';
import type { Translations } from '../../i18n/translations';
import type {
  Apparatus,
  Competition,
  CompetitionEvent,
  Language,
  Routine,
  Skill,
} from '../../types';
import type { AttemptIndex } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { computeCompetitionEventTracking, hasCompetitionScores } from '../../utils/itemStats';
import { fmt, formatScore } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { formatGamSilverLevelLabel } from '../common/GamProfileFields';
import { EmptyHint } from '../common/Tile';
import { formatBucketLabels, InteractiveLineChart } from '../stats/charts';

export interface DisciplinePersonalBests {
  pbByApparatus: ReadonlyMap<Apparatus, number>;
  bestAAMeetId: string | null;
}

/** Computes per-apparatus personal bests (excluding dropped events) and best All-Around meet ID. */
export function computeDisciplinePersonalBests(
  meets: readonly Competition[],
): DisciplinePersonalBests {
  const scoredMeets = meets.filter((meet) => hasCompetitionScores(meet));
  const pbByApparatus = new Map<Apparatus, number>();
  let bestAATotal = 0;
  let bestAAMeetId: string | null = null;

  for (const meet of scoredMeets) {
    const { allAroundTotal, droppedApparatus } = computeCompetitionAllAround(meet.events, {
      discipline: meet.discipline,
      category: meet.category,
      goldLevel: meet.goldLevel,
      competitionContext: meet.competitionContext,
    });
    if (allAroundTotal > bestAATotal) {
      bestAATotal = allAroundTotal;
      bestAAMeetId = meet.id;
    }
    for (const event of meet.events) {
      if (event.apparatus === droppedApparatus) continue;
      if (event.finalScore === undefined || event.finalScore <= 0) continue;
      const prev = pbByApparatus.get(event.apparatus);
      if (prev === undefined || event.finalScore > prev) {
        pbByApparatus.set(event.apparatus, event.finalScore);
      }
    }
  }

  return {
    pbByApparatus,
    bestAAMeetId: scoredMeets.length > 1 && bestAATotal > 0 ? bestAAMeetId : null,
  };
}

export interface EventScoreGridProps {
  events: readonly CompetitionEvent[];
  droppedApparatus?: Apparatus;
  pbApparatusSet: ReadonlySet<Apparatus>;
  expandedApparatus: ReadonlySet<Apparatus>;
  onToggleApparatus: (apparatus: Apparatus) => void;
  routines: readonly Routine[];
  lang: Language;
  t: Translations;
  code: (apparatus: Apparatus) => string;
  apparatusName: (apparatus: Apparatus) => string;
  skillName: (skill: Skill) => string;
  resolveSkill: (skillId: string) => Skill | undefined;
}

export interface EventTrackingGridProps {
  meet: Competition;
  today: string;
  expandedApparatus: ReadonlySet<Apparatus>;
  onToggleApparatus: (apparatus: Apparatus) => void;
  attemptIndex: AttemptIndex;
  routinesById: ReadonlyMap<string, Routine>;
  onEditMeet: () => void;
  lang: Language;
  t: Translations;
  code: (apparatus: Apparatus) => string;
  apparatusName: (apparatus: Apparatus) => string;
}

function getEventGridColsClass(count: number): string {
  return count === 1
    ? 'grid-cols-1'
    : count === 2 || count === 4
      ? 'grid-cols-2'
      : 'grid-cols-3';
}

function ScoreBox({
  label,
  value,
  strike,
}: {
  label: string;
  value: string;
  strike?: boolean;
}) {
  return (
    <div className="kh-inner !rounded-[12px] !p-[6px] text-left">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">{label}</div>
      <div className={cn('text-[15px] font-extrabold tabular-nums leading-tight', strike && 'line-through opacity-60')}>
        {value}
      </div>
    </div>
  );
}

function StatusPill({ label }: { label: string }) {
  return (
    <span className="kh-inner rounded-full px-1.5 py-[3px] text-[10px] font-extrabold leading-none">
      {label}
    </span>
  );
}

function resolveEventTitle(
  event: CompetitionEvent,
  routine: Routine | undefined,
  vaults: NonNullable<CompetitionEvent['vaults']>,
  routines: readonly Routine[],
  apparatusName: (apparatus: Apparatus) => string,
  t: Translations,
): string {
  if (routine?.name) return routine.name;
  if (vaults.length === 2) {
    const vaultNames = vaults
      .map((v) => (v.vaultRoutineId ? routines.find((r) => r.id === v.vaultRoutineId)?.name : undefined))
      .filter((name): name is string => Boolean(name));
    return vaultNames.length > 0 ? vaultNames.join(' · ') : t.comp.twoVaults;
  }
  if (vaults.length === 1 && vaults[0].vaultRoutineId) {
    const vaultName = routines.find((r) => r.id === vaults[0].vaultRoutineId)?.name;
    if (vaultName) return vaultName;
  }
  return apparatusName(event.apparatus);
}

/** Pastel apparatus score grid with multi-expandable individual apparatus scorecards. */
export function EventScoreGrid({
  events,
  droppedApparatus,
  pbApparatusSet,
  expandedApparatus,
  onToggleApparatus,
  routines,
  lang,
  t,
  code,
  apparatusName,
  skillName,
  resolveSkill,
}: EventScoreGridProps): React.JSX.Element {
  return (
    <div className={cn('grid gap-[6px]', getEventGridColsClass(events.length))}>
      {events.map((event) => {
        const isExpanded = expandedApparatus.has(event.apparatus);
        const isDropped = event.apparatus === droppedApparatus;
        const isPB = !isDropped && pbApparatusSet.has(event.apparatus);
        const routine = event.routineId ? routines.find((r) => r.id === event.routineId) : undefined;
        const vaults = event.apparatus === 'VT' ? event.vaults ?? [] : [];
        const title = resolveEventTitle(event, routine, vaults, routines, apparatusName, t);
        const finalScoreText = formatScore(event.finalScore, lang, 3);
        const statusPill = isDropped ? t.comp.drop : isPB ? t.comp.pb : null;

        const baseClasses = cn(
          'flex w-full min-w-0 flex-col items-start rounded-[12px] text-left transition-[box-shadow,filter,transform] duration-150',
          isDropped
            ? 'bg-tone-soft text-tone-ink border border-[color-mix(in_srgb,var(--tone-ink)_24%,transparent)]'
            : 'bg-tone text-tone-ink',
          isExpanded
            ? 'col-span-full p-[12px] gap-[12px] shadow-[inset_0_0_0_2px_var(--tone-ink)]'
            : 'p-[6px] gap-[4px]',
        );

        if (isExpanded) {
          const apparatusLabel = `${code(event.apparatus)} · ${apparatusName(event.apparatus)}`;
          const apparatusTooltip = apparatusName(event.apparatus);
          const fallPillClass = event.apparatus === 'PH' || event.apparatus === 'BB'
            ? 'bg-[var(--pal-rose-soft)] text-fail-ink border border-[color-mix(in_srgb,var(--fail-ink)_26%,transparent)]'
            : 'bg-fail text-fail-ink border border-[color-mix(in_srgb,var(--fail-ink)_20%,transparent)]';

          return (
            <div
              key={event.apparatus}
              data-tone={event.apparatus}
              className={baseClasses}
            >
              <button
                type="button"
                aria-expanded={true}
                onClick={() => onToggleApparatus(event.apparatus)}
                className="flex w-full flex-col gap-[10px] text-left"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-2" title={apparatusTooltip} data-tone-ink>
                    <ApparatusIcon apparatus={event.apparatus} size={18} className="flex-none" />
                    <span className="min-w-0 truncate text-[11px] font-extrabold uppercase tracking-[0.06em]">
                      {apparatusLabel}
                    </span>
                  </span>
                  <span className="flex flex-none items-center gap-1.5">
                    {event.placement !== undefined && (
                      <StatusPill label={fmt(t.comp.place, { n: event.placement })} />
                    )}
                    {statusPill && <StatusPill label={statusPill} />}
                    <ChevronDown size={14} strokeWidth={2.4} className="rotate-180 opacity-55" aria-hidden="true" />
                  </span>
                </div>

                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    <span className="min-w-0 text-[18px] font-extrabold leading-[1.2] tracking-tight" data-tone-ink>
                      {title}
                      {event.routineMode === 'MODIFIED' ? ` · ${t.comp.modified}` : ''}
                    </span>
                    {routine?.discipline === 'MAG' && routine.gamGoldLevel && (
                      <StatusPill label={fmt(t.gamDscore.pinnedGoldBadge, { level: routine.gamGoldLevel })} />
                    )}
                    {routine?.discipline === 'MAG' && routine.gamSilverLevel && (
                      <StatusPill
                        label={fmt(t.gamDscore.pinnedSilverBadge, {
                          level: formatGamSilverLevelLabel(routine.gamSilverLevel),
                        })}
                      />
                    )}
                  </div>
                  {event.fallCount > 0 && (
                    <span
                      className={cn(
                        'inline-flex flex-none items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-extrabold leading-none',
                        fallPillClass,
                      )}
                    >
                      <AlertTriangle size={12} strokeWidth={2.6} aria-hidden="true" />
                      <span>{event.fallCount === 1 ? t.comp.oneFall : fmt(t.comp.fallsN, { n: event.fallCount })}</span>
                    </span>
                  )}
                </div>
              </button>

              {vaults.length === 2 ? (
                <div className="flex w-full flex-col gap-2">
                  {vaults.map((vault, index) => {
                    const vaultRoutineName = vault.vaultRoutineId
                      ? routines.find((r) => r.id === vault.vaultRoutineId)?.name
                      : undefined;
                    return (
                      <div key={index} className="w-full">
                        <div className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.04em] opacity-80">
                          {fmt(t.comp.vaultN, { n: index + 1 })}
                          {vaultRoutineName ? ` · ${vaultRoutineName}` : ''}
                        </div>
                        <div className="grid w-full grid-cols-4 gap-[4px]">
                          <ScoreBox label="D" value={formatScore(vault.dScore, lang, 3)} />
                          <ScoreBox label="E" value={formatScore(vault.eScore, lang, 3)} />
                          <ScoreBox label={t.comp.ndShort} value={formatScore(vault.neutralDeduction, lang, 3)} />
                          <ScoreBox label={t.common.total} value={formatScore(vault.score, lang, 3)} />
                        </div>
                      </div>
                    );
                  })}
                  <div className="kh-inner flex w-full items-center justify-between !rounded-[12px] px-[8px] py-[6px] text-left">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                      {`${t.comp.average} · ${t.comp.finalShort}`}
                    </span>
                    <span className={cn('text-[15px] font-extrabold tabular-nums', isDropped && 'line-through opacity-60')}>
                      {finalScoreText}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid w-full grid-cols-4 gap-[4px]">
                  <ScoreBox label="D" value={formatScore(event.dScore, lang, 3)} />
                  <ScoreBox label="E" value={formatScore(event.eScore, lang, 3)} />
                  <ScoreBox label={t.comp.ndShort} value={formatScore(event.neutralDeduction, lang, 3)} />
                  <ScoreBox label={t.comp.finalShort} value={finalScoreText} strike={isDropped} />
                </div>
              )}

              {event.skillOverrides.length > 0 && (
                <ul className="kh-inner w-full space-y-1.5 !rounded-[12px] !p-[10px] text-left">
                  {event.skillOverrides.map((override) => {
                    const skill = resolveSkill(override.skillId);
                    const tone =
                      override.status === 'CREDITED'
                        ? 'OK'
                        : override.status === 'DOWNGRADED'
                          ? 'PB'
                          : 'FAIL';
                    const statusText =
                      override.status === 'DOWNGRADED' && override.downgradedTo
                        ? `${t.comp[override.status]} → ${override.downgradedTo}`
                        : t.comp[override.status];
                    return (
                      <li key={override.slotId} className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="min-w-0 truncate font-semibold">
                          {skill ? skillName(skill) : t.common.deletedItem}
                        </span>
                        <span className="kh-tag flex-none" data-tone={tone}>
                          {statusText}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {event.notes && event.notes.trim().length > 0 && (
                <div className="kh-inner w-full !rounded-[12px] !p-[10px] text-left">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                    <StickyNote size={12} strokeWidth={2.4} aria-hidden="true" />
                    <span>{t.comp.note}</span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-[13px] font-semibold leading-snug">
                    {event.notes}
                  </p>
                </div>
              )}
            </div>
          );
        }

        return (
          <button
            key={event.apparatus}
            type="button"
            data-tone={event.apparatus}
            aria-expanded={false}
            onClick={() => onToggleApparatus(event.apparatus)}
            className={baseClasses}
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span className="inline-flex flex-none" data-tone-ink>
                <ApparatusIcon apparatus={event.apparatus} size={18} />
              </span>
              <span className="flex items-center gap-1">
                {statusPill && <StatusPill label={statusPill} />}
                <ChevronDown size={14} strokeWidth={2.4} className="opacity-55" aria-hidden="true" />
              </span>
            </div>
            <span
              data-tone-ink
              className={cn(
                'text-[15px] font-extrabold tabular-nums leading-tight',
                isDropped && 'line-through opacity-70',
              )}
            >
              {finalScoreText}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Pastel apparatus routine-tracking grid showing hit-rate % tiles and expandable time charts. */
export function EventTrackingGrid({
  meet,
  today,
  expandedApparatus,
  onToggleApparatus,
  attemptIndex,
  routinesById,
  onEditMeet,
  lang,
  t,
  code,
  apparatusName,
}: EventTrackingGridProps): React.JSX.Element {
  return (
    <div className={cn('grid gap-[6px]', getEventGridColsClass(meet.events.length))}>
      {meet.events.map((event) => {
        const isExpanded = expandedApparatus.has(event.apparatus);
        const tracking = computeCompetitionEventTracking(meet, event, attemptIndex, routinesById, today);
        const pctText = tracking.pct !== null ? `${tracking.pct}%` : '–';
        const baseClasses = cn(
          'flex w-full min-w-0 flex-col items-start rounded-[12px] bg-tone text-left text-tone-ink transition-[box-shadow,filter,transform] duration-150',
          isExpanded
            ? 'col-span-full p-[12px] gap-[10px] shadow-[inset_0_0_0_2px_var(--tone-ink)]'
            : 'p-[6px] gap-[4px]',
        );

        if (isExpanded) {
          const apparatusLabel = `${code(event.apparatus)} · ${apparatusName(event.apparatus)}`;
          const apparatusTooltip = apparatusName(event.apparatus);
          const routineTitle = tracking.linkedRoutineNames.length > 0
            ? tracking.linkedRoutineNames.join(' · ')
            : t.comp.noRoutineLinked;

          return (
            <div
              key={event.apparatus}
              data-tone={event.apparatus}
              className={baseClasses}
            >
              <button
                type="button"
                aria-expanded={true}
                onClick={() => onToggleApparatus(event.apparatus)}
                className="flex w-full flex-col gap-[8px] text-left"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-2" title={apparatusTooltip} data-tone-ink>
                    <ApparatusIcon apparatus={event.apparatus} size={18} className="flex-none" />
                    <span className="min-w-0 truncate text-[11px] font-extrabold uppercase tracking-[0.06em]">
                      {apparatusLabel}
                    </span>
                  </span>
                  <span className="flex flex-none items-center gap-1.5">
                    <StatusPill label={pctText} />
                    <ChevronDown size={14} strokeWidth={2.4} className="rotate-180 opacity-55" aria-hidden="true" />
                  </span>
                </div>

                <div className="flex w-full items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate text-[16px] font-extrabold leading-[1.2] tracking-tight" data-tone-ink>
                    {routineTitle}
                  </span>
                  {tracking.total > 0 && (
                    <StatusPill label={fmt(t.comp.trackingWindow, { nailed: tracking.nailed, total: tracking.total })} />
                  )}
                </div>
              </button>

              <div className="kh-inner w-full !rounded-[12px] !p-[10px] text-left">
                {!tracking.hasLinkedRoutine ? (
                  <EmptyHint
                    variant="plain"
                    action={(
                      <button
                        type="button"
                        className="kh-btn pressable"
                        data-size="sm"
                        onClick={onEditMeet}
                      >
                        {t.common.edit}
                      </button>
                    )}
                  >
                    {t.comp.linkRoutineHint}
                  </EmptyHint>
                ) : tracking.total === 0 ? (
                  <EmptyHint variant="inset">{t.comp.noTrackingAttempts}</EmptyHint>
                ) : (
                  <InteractiveLineChart
                    series={tracking.series.map((s) => ({
                      id: s.id,
                      name: s.name || apparatusName(event.apparatus),
                      tone: event.apparatus,
                      values: s.values,
                      dashed: s.dashed,
                    }))}
                    buckets={tracking.buckets.map((b) => formatBucketLabels(b, tracking.granularity, lang))}
                    min={0}
                    max={100}
                    yLabels={['100%', '50%', '0%']}
                    unit="%"
                    height={132}
                    label={`${apparatusName(event.apparatus)} · ${t.comp.successRate}`}
                  />
                )}
              </div>
            </div>
          );
        }

        return (
          <button
            key={event.apparatus}
            type="button"
            data-tone={event.apparatus}
            aria-expanded={false}
            onClick={() => onToggleApparatus(event.apparatus)}
            className={baseClasses}
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span className="inline-flex flex-none" data-tone-ink>
                <ApparatusIcon apparatus={event.apparatus} size={18} />
              </span>
              <ChevronDown size={14} strokeWidth={2.4} className="opacity-55" aria-hidden="true" />
            </div>
            <span data-tone-ink className="text-[15px] font-extrabold tabular-nums leading-tight">
              {pctText}
            </span>
          </button>
        );
      })}
    </div>
  );
}
