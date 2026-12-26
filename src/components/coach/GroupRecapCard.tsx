import { UsersRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachAthlete, PrepLog } from '../../types';
import { targetLabel, type UAttempt } from '../../utils/attempts';
import {
  computeGroupRecapMatrix,
  type GroupRecapAthleteRow,
  type GroupRecapRangeMode,
} from '../../utils/coachGroupMode';
import { cn } from '../../utils/cn';
import { formatDay, timeOf, todayKey } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Mark, Segmented } from '../common/Controls';
import { PrepTabIcon } from '../common/Header';
import { Modal } from '../common/Modal';
import { EmptyHint } from '../common/Tile';
import { StatCard } from '../stats/StatCard';

type RecapInspectTarget =
  | { kind: 'APPARATUS'; athlete: CoachAthlete; apparatus: Apparatus; attempts: UAttempt[] }
  | { kind: 'ALL'; athlete: CoachAthlete; attempts: UAttempt[] }
  | { kind: 'PREP'; athlete: CoachAthlete; logs: PrepLog[] };

function cellToneForRate(pct: number | null): string | undefined {
  if (pct === null) return undefined;
  if (pct >= 75) return 'OK';
  if (pct >= 45) return 'PB';
  return 'FAIL';
}

/**
 * Simplified Group Recap Matrix rendered inside Coach Mode -> Stats (`CoachStatsView`)
 * using Kohei's Option-1 collapsible `StatCard` styling.
 *
 * - Coach-colored Group selector + `Today | Week` toggle + compact Squad Hit Rate & Prep Completion summary.
 * - Fixed subgroup order rows with Absent gymnasts dimmed immediately at the bottom of the list.
 * - Icon-only apparatus columns (zero text abbreviations) + Prep icon + Total + Squad Avg footer row.
 * - Color-coded pastel `nailed/total` cells opening an inspect modal on tap.
 * - Clean & minimal: no Check-in column, no % legend, and no "Active on tablet" card.
 */
export function GroupRecapCard({
  forcedGroupId,
  defaultGroupId,
}: {
  forcedGroupId?: string;
  defaultGroupId?: string;
}) {
  const { state, lang, t, apparatusName } = useAppState();
  const gm = t.coach.groupMode;
  const today = todayKey();
  const [rangeMode, setRangeMode] = useState<GroupRecapRangeMode>('TODAY');
  const [localGroupId, setLocalGroupId] = useState<string>(defaultGroupId ?? '');
  const [inspectTarget, setInspectTarget] = useState<RecapInspectTarget | null>(null);

  const groups = useMemo(
    () => state.coachGroups.filter((g) => !g.isTemporary),
    [state.coachGroups],
  );
  const selectableGroups = groups.length > 0 ? groups : state.coachGroups;

  const activeGroup = useMemo(() => {
    if (forcedGroupId) {
      return selectableGroups.find((g) => g.id === forcedGroupId) ?? selectableGroups[0] ?? null;
    }
    if (localGroupId) {
      const found = selectableGroups.find((g) => g.id === localGroupId);
      if (found) return found;
    }
    if (defaultGroupId) {
      const found = selectableGroups.find((g) => g.id === defaultGroupId);
      if (found) return found;
    }
    return selectableGroups[0] ?? null;
  }, [forcedGroupId, localGroupId, defaultGroupId, selectableGroups]);

  const matrix = useMemo(
    () => (activeGroup ? computeGroupRecapMatrix(state, activeGroup, rangeMode, today) : null),
    [state, activeGroup, rangeMode, today],
  );

  const prepCatMap = useMemo(
    () => new Map(state.prepCategories.map((c) => [c.id, c])),
    [state.prepCategories],
  );

  if (!activeGroup || !matrix) return null;

  const renderAthleteRow = (row: GroupRecapAthleteRow) => (
    <tr
      key={row.athlete.id}
      data-recap-athlete-id={row.athlete.id}
      data-absent={row.absent ? 'true' : undefined}
      className={cn('border-t border-line', row.absent && 'opacity-50')}
    >
      <td className="sticky left-0 z-10 bg-card py-2 pr-2 pl-2.5 text-left">
        <button
          type="button"
          onClick={() =>
            setInspectTarget({ kind: 'ALL', athlete: row.athlete, attempts: row.allAttempts })
          }
          className="pressable block max-w-[8.5rem] truncate text-left text-xs font-extrabold text-ink hover:underline"
        >
          {row.athlete.name}
        </button>
      </td>

      {matrix.apparatusColumns.map((ap) => {
        const cell = row.cells[ap];
        const tone = cellToneForRate(cell?.pct ?? null);
        const hasAttempts = Boolean(cell && cell.total > 0);
        return (
          <td key={ap} className="px-1 py-1.5 text-center">
            <button
              type="button"
              data-tone={tone}
              aria-label={`${row.athlete.name} · ${apparatusName(ap)}: ${hasAttempts ? `${cell!.nailed}/${cell!.total}` : '—'}`}
              onClick={() =>
                setInspectTarget({
                  kind: 'APPARATUS',
                  athlete: row.athlete,
                  apparatus: ap,
                  attempts: cell?.attempts ?? [],
                })
              }
              className={cn(
                'pressable mx-auto inline-flex min-h-7 min-w-[2.75rem] items-center justify-center rounded-xl px-1.5 text-xs font-extrabold tabular-nums transition-colors',
                hasAttempts
                  ? 'kh-tile !rounded-xl'
                  : 'text-muted hover:bg-hover',
              )}
            >
              <span data-tone-ink={hasAttempts ? '' : undefined}>
                {hasAttempts ? `${cell!.nailed}/${cell!.total}` : '—'}
              </span>
            </button>
          </td>
        );
      })}

      {/* Prep column */}
      <td className="px-1 py-1.5 text-center">
        <button
          type="button"
          data-tone={row.prep.loggedCount > 0 ? 'COND' : undefined}
          aria-label={`${row.athlete.name} · ${gm.recapPrepCol}`}
          onClick={() =>
            setInspectTarget({ kind: 'PREP', athlete: row.athlete, logs: row.prep.logs })
          }
          className={cn(
            'pressable mx-auto inline-flex min-h-7 min-w-[2.5rem] items-center justify-center rounded-xl px-1.5 text-xs font-extrabold tabular-nums',
            row.prep.loggedCount > 0 ? 'kh-tile !rounded-xl' : 'text-muted hover:bg-hover',
          )}
        >
          <span data-tone-ink={row.prep.loggedCount > 0 ? '' : undefined}>
            {row.prep.plannedCount > 0
              ? `${row.prep.loggedCount}/${row.prep.plannedCount}`
              : row.prep.loggedCount > 0
                ? String(row.prep.loggedCount)
                : '—'}
          </span>
        </button>
      </td>

      {/* Total column */}
      <td className="py-1.5 pr-2.5 pl-1 text-center">
        <button
          type="button"
          data-tone={cellToneForRate(row.totalPct)}
          onClick={() =>
            setInspectTarget({ kind: 'ALL', athlete: row.athlete, attempts: row.allAttempts })
          }
          className={cn(
            'pressable mx-auto inline-flex min-h-7 min-w-[2.75rem] items-center justify-center rounded-xl px-1.5 text-xs font-extrabold tabular-nums',
            row.totalAttempts > 0 ? 'bg-inset text-ink' : 'text-muted',
          )}
        >
          {row.totalAttempts > 0 ? `${row.totalNailed}/${row.totalAttempts}` : '—'}
        </button>
      </td>
    </tr>
  );

  const inspectDiary = inspectTarget
    ? state.coachAthleteDiaries.find(
        (d) => d.id === inspectTarget.athlete.id || d.athleteId === inspectTarget.athlete.id,
      )
    : undefined;
  const inspectState = inspectDiary
    ? {
        ...state,
        skills: inspectDiary.skills,
        routines: inspectDiary.routines,
        routineAttempts: inspectDiary.routineAttempts,
        vaultAttempts: inspectDiary.vaultAttempts,
        skillAttempts: inspectDiary.skillAttempts,
      }
    : state;

  return (
    <>
      <div data-tour-id="coach-stats-group-recap">
        <StatCard
          id="group-recap"
          keyPrefix="coach-stats:"
          title={gm.recapTitle}
          icon={<UsersRound size={18} />}
          tone={activeGroup.tone}
          defaultOpen
          headerMeta={
            matrix.squadTotal.pct !== null
              ? `${matrix.squadTotal.pct}%`
              : `${matrix.squadTotal.nailed}/${matrix.squadTotal.total}`
          }
          summary={
            <div className="space-y-2.5">
              {/* Group selector + Today | Week toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!forcedGroupId && selectableGroups.length > 1 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectableGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        data-tone={g.tone}
                        aria-pressed={activeGroup.id === g.id}
                        onClick={() => setLocalGroupId(g.id)}
                        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="kh-tag text-xs font-extrabold" data-tone={activeGroup.tone}>
                    <span data-tone-ink>{activeGroup.name}</span>
                  </span>
                )}

                <Segmented<GroupRecapRangeMode>
                  value={rangeMode}
                  onChange={setRangeMode}
                  label={gm.recapTitle}
                  className="!p-0.5 [&>button]:!min-h-7 [&>button]:!px-2.5 [&>button]:!text-xs"
                  options={[
                    { value: 'TODAY', label: gm.recapToday },
                    { value: 'WEEK', label: gm.recapWeek },
                  ]}
                />
              </div>

              {/* Compact Squad Hit Rate + Prep Completion */}
              <div className="flex flex-wrap items-baseline gap-4">
                <div>
                  <span className="text-[1.75rem] font-extrabold leading-none tabular-nums text-tone-accent">
                    {matrix.squadTotal.pct !== null ? `${matrix.squadTotal.pct}%` : '—'}
                  </span>
                  <span className="ml-1.5 text-xs font-semibold text-muted tabular-nums">
                    {gm.recapSquadHitRate}
                    {matrix.squadTotal.total > 0
                      ? ` (${matrix.squadTotal.nailed}/${matrix.squadTotal.total})`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-xl font-extrabold leading-none tabular-nums text-ink">
                    {matrix.squadPrep.pct !== null ? `${matrix.squadPrep.pct}%` : '—'}
                  </span>
                  <span className="ml-1.5 text-xs font-semibold text-muted tabular-nums">
                    {gm.recapPrepCompletion}
                    {matrix.squadPrep.expected > 0
                      ? ` (${matrix.squadPrep.completed}/${matrix.squadPrep.expected})`
                      : matrix.squadPrep.loggedCount > 0
                        ? ` (${matrix.squadPrep.loggedCount})`
                        : ''}
                  </span>
                </div>
              </div>
            </div>
          }
        >
          {matrix.sections.length === 0 && matrix.absentRows.length === 0 ? (
            <EmptyHint>{gm.noAthletesInGroup}</EmptyHint>
          ) : (
            <div className="space-y-2">
              {!matrix.hasAnyData && (
                <p className="text-xs font-semibold text-muted">{gm.recapNoLogs}</p>
              )}
              <div className="no-scrollbar -mx-1 overflow-x-auto">
                <table className="w-full min-w-[26rem] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th scope="col" className="sticky left-0 z-10 bg-card py-2 pr-2 pl-2.5 text-left text-[11px] font-extrabold uppercase tracking-[0.06em]">
                        {t.coach.groups.athletes}
                      </th>
                      {matrix.apparatusColumns.map((ap) => (
                        <th key={ap} scope="col" className="px-1 py-2 text-center">
                          <span
                            data-tone={ap}
                            title={apparatusName(ap)}
                            aria-label={apparatusName(ap)}
                            className="mx-auto grid size-7 place-items-center rounded-full bg-tone text-tone-ink"
                          >
                            <span data-tone-ink className="grid place-items-center">
                              <ApparatusIcon apparatus={ap} size={15} />
                            </span>
                          </span>
                        </th>
                      ))}
                      <th scope="col" className="px-1 py-2 text-center">
                        <span
                          data-tone="COND"
                          title={gm.recapPrepCol}
                          aria-label={gm.recapPrepCol}
                          className="mx-auto grid size-7 place-items-center rounded-full bg-tone text-tone-ink"
                        >
                          <span data-tone-ink className="grid place-items-center">
                            <PrepTabIcon size={15} />
                          </span>
                        </span>
                      </th>
                      <th scope="col" className="py-2 pr-2.5 pl-1 text-center text-[11px] font-extrabold uppercase tracking-[0.06em]">
                        {gm.recapTotalCol}
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {matrix.sections.map((section) => (
                      <SectionRows
                        key={section.id}
                        colSpan={matrix.apparatusColumns.length + 3}
                        label={section.label}
                        showHeader={Boolean(section.label)}
                        rows={section.rows}
                        renderRow={renderAthleteRow}
                      />
                    ))}

                    {matrix.absentRows.length > 0 && (
                      <SectionRows
                        colSpan={matrix.apparatusColumns.length + 3}
                        label={gm.absentSection}
                        showHeader
                        dimmed
                        rows={matrix.absentRows}
                        renderRow={renderAthleteRow}
                      />
                    )}
                  </tbody>

                  <tfoot>
                    <tr className="border-t-2 border-line bg-inset/60 font-extrabold">
                      <td className="sticky left-0 z-10 bg-inset py-2 pr-2 pl-2.5 text-left text-[11px] uppercase tracking-[0.06em] text-muted">
                        {gm.recapSquadAvg}
                      </td>
                      {matrix.apparatusColumns.map((ap) => {
                        const agg = matrix.squadByApparatus[ap];
                        return (
                          <td key={ap} className="px-1 py-2 text-center tabular-nums text-ink">
                            {agg && agg.total > 0 ? `${agg.pct}%` : '—'}
                          </td>
                        );
                      })}
                      <td className="px-1 py-2 text-center tabular-nums text-ink">
                        {matrix.squadPrep.pct !== null ? `${matrix.squadPrep.pct}%` : '—'}
                      </td>
                      <td className="py-2 pr-2.5 pl-1 text-center tabular-nums text-ink">
                        {matrix.squadTotal.pct !== null ? `${matrix.squadTotal.pct}%` : '—'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </StatCard>
      </div>

      {/* Cell / Gymnast Inspect Modal */}
      {inspectTarget && (
        <Modal
          title={
            inspectTarget.kind === 'APPARATUS'
              ? fmt(gm.recapInspectTitle, {
                  athlete: inspectTarget.athlete.name,
                  apparatus: apparatusName(inspectTarget.apparatus),
                })
              : inspectTarget.kind === 'PREP'
                ? fmt(gm.recapInspectPrepTitle, { athlete: inspectTarget.athlete.name })
                : fmt(gm.recapInspectAllTitle, { athlete: inspectTarget.athlete.name })
          }
          eyebrow={rangeMode === 'TODAY' ? formatDay(today, lang, 'short') : gm.recapWeek}
          tone={
            inspectTarget.kind === 'APPARATUS'
              ? inspectTarget.apparatus
              : inspectTarget.kind === 'PREP'
                ? 'COND'
                : activeGroup.tone
          }
          onClose={() => setInspectTarget(null)}
          footer={
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="solid"
              onClick={() => setInspectTarget(null)}
            >
              {t.common.done}
            </button>
          }
        >
          {inspectTarget.kind === 'PREP' ? (
            inspectTarget.logs.length === 0 ? (
              <EmptyHint variant="inset">{gm.recapNoCellPrep}</EmptyHint>
            ) : (
              <div className="space-y-2">
                {inspectTarget.logs.map((log) => {
                  const cat = prepCatMap.get(log.categoryId);
                  return (
                    <div key={log.id} className="kh-card space-y-1 p-3" data-tone={cat?.tone ?? 'COND'}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-extrabold">{log.title}</span>
                        <span className="flex-none text-xs font-semibold tabular-nums text-muted">
                          {formatDay(log.date, lang, 'tiny')} · {timeOf(log.loggedAt)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-muted">
                        {cat ? prepCategoryName(cat, lang) : log.categoryId} · {t.prep.modes[log.mode]}
                        {log.durationMinutes ? ` · ${log.durationMinutes} ${t.common.min}` : ''}
                      </div>
                      {log.notes && <p className="text-xs text-muted">{log.notes}</p>}
                    </div>
                  );
                })}
              </div>
            )
          ) : inspectTarget.attempts.length === 0 ? (
            <EmptyHint variant="inset">{gm.recapNoCellAttempts}</EmptyHint>
          ) : (
            <div className="space-y-1.5">
              {inspectTarget.attempts.map((a) => {
                const label = targetLabel(inspectState, a.kind, a.targetId, lang) ?? t.common.deletedItem;
                return (
                  <div
                    key={a.id}
                    className="kh-inner flex items-center gap-2.5 px-3 py-2"
                  >
                    <Mark ok={a.nailed} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inspectTarget.kind === 'ALL' && (
                          <span
                            className="grid size-5 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                            data-tone={a.apparatus}
                            data-tone-ink
                            aria-label={apparatusName(a.apparatus)}
                            title={apparatusName(a.apparatus)}
                          >
                            <ApparatusIcon apparatus={a.apparatus} size={12} />
                          </span>
                        )}
                        <span className="truncate text-sm font-bold">{label}</span>
                        {a.routineType && (
                          <span className="kh-tag !py-0 text-[10px]" data-tone={a.apparatus}>
                            {t.routineType[a.routineType]}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold tabular-nums text-muted">
                        {formatDay(a.date, lang, 'tiny')} · {timeOf(a.loggedAt)}
                        {a.environmentTag ? ` · ${t.env[a.environmentTag]}` : ''}
                        {a.landing ? ` · ${t.landing[a.landing]}` : ''}
                        {a.notes ? ` · ${a.notes}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

function SectionRows({
  colSpan,
  label,
  showHeader,
  dimmed = false,
  rows,
  renderRow,
}: {
  colSpan: number;
  label: string;
  showHeader: boolean;
  dimmed?: boolean;
  rows: GroupRecapAthleteRow[];
  renderRow: (row: GroupRecapAthleteRow) => React.ReactNode;
}) {
  return (
    <>
      {showHeader && (
        <tr className={cn('border-t border-line bg-inset/50', dimmed && 'opacity-65')}>
          <td
            colSpan={colSpan}
            className="py-1.5 px-2.5 text-left text-[10px] font-extrabold uppercase tracking-[0.07em] text-muted"
          >
            {label}
          </td>
        </tr>
      )}
      {rows.map((row) => renderRow(row))}
    </>
  );
}
