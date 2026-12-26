import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { copyApparatusFromPastDay, copyFromPastDay, copyFromPastWeek } from '../../context/actions';
import type { Apparatus } from '../../types';
import { formatDay } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Modal } from '../common/Modal';
import { EmptyHint } from '../common/Tile';

type CopyProps =
  | { targetType: 'week'; toWeekStart: string; onClose: () => void }
  | { targetType: 'day'; toDate: string; onClose: () => void }
  | { targetType: 'apparatus'; toDate: string; apparatus: Apparatus; targetSessionId?: string; replaceBlockId?: string; onClose: () => void };

/** Pull-only copy modal: lists only strictly earlier weeks / days that have a matching plan. */
export function CopyFromPastModal(props: CopyProps) {
  const { state, mutate, t, lang, code, apparatusName } = useApp();
  const mondayFirst = state.settings.weekStartsOnMonday;

  const pastWeeks = useMemo(() => {
    if (props.targetType !== 'week') return [];
    const seen = new Set<string>();
    for (const dp of state.dayPlans) {
      if (!dp.isRest && dp.sessions.length === 0) continue;
      const ws = weekStartOf(dp.date, mondayFirst);
      if (ws < props.toWeekStart) seen.add(ws);
    }
    return [...seen]
      .sort((a, b) => (a < b ? 1 : -1))
      .map((ws) => {
        const days = weekDaysOf(ws);
        const activeDays = days.filter((d) => {
          const dp = state.dayPlans.find((entry) => entry.date === d);
          return Boolean(dp && !dp.isRest && dp.sessions.length > 0);
        });
        return {
          weekStart: ws,
          label: `${formatDay(days[0], lang, 'short')} – ${formatDay(days[6], lang, 'short')}`,
          activeCount: activeDays.length,
        };
      });
  }, [props, state.dayPlans, mondayFirst, lang]);

  const pastDays = useMemo(() => {
    if (props.targetType === 'week') return [];
    return state.dayPlans
      .filter((dp) => {
        if (dp.date >= props.toDate) return false;
        if (props.targetType === 'day') return dp.isRest || dp.sessions.length > 0;
        return dp.sessions.some((s) => s.blocks.some((b) => b.kind === 'APPARATUS' && b.apparatus === props.apparatus));
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [props, state.dayPlans]);

  const title = props.targetType === 'week'
    ? t.plan.copyPastWeek
    : props.targetType === 'day'
      ? t.plan.copyFromPastDay
      : fmt(t.plan.copyApFromPast, { code: code(props.apparatus) });

  const eyebrow = props.targetType === 'apparatus' ? apparatusName(props.apparatus) : undefined;

  return (
    <Modal title={title} eyebrow={eyebrow} onClose={props.onClose} tone={props.targetType === 'apparatus' ? props.apparatus : 'HB'}>
      <div className="space-y-2">
        {props.targetType === 'week' ? (
          pastWeeks.length === 0 ? (
            <EmptyHint variant="inset">{t.plan.noPastWeeks}</EmptyHint>
          ) : (
            pastWeeks.map((wk) => (
              <button
                key={wk.weekStart}
                type="button"
                onClick={() => {
                  mutate((s) => copyFromPastWeek(s, wk.weekStart, props.toWeekStart, mondayFirst));
                  props.onClose();
                }}
                className="kh-card pressable flex w-full items-center justify-between gap-3 p-3.5 text-left hover:bg-hover"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{wk.label}</span>
                <span className="kh-tag flex-none">{fmt(t.plan.daysCount, { n: wk.activeCount })}</span>
              </button>
            ))
          )
        ) : pastDays.length === 0 ? (
          <EmptyHint variant="inset">{t.plan.noPastDays}</EmptyHint>
        ) : (
          pastDays.map((dp) => {
            const apparatus = [...new Set(dp.sessions.flatMap((s) => s.blocks.filter((b) => b.kind === 'APPARATUS').map((b) => b.apparatus)))];
            return (
              <button
                key={dp.date}
                type="button"
                onClick={() => {
                  if (props.targetType === 'day') {
                    mutate((s) => copyFromPastDay(s, dp.date, props.toDate));
                  } else {
                    mutate((s) => copyApparatusFromPastDay(s, dp.date, props.toDate, props.apparatus, {
                      targetSessionId: props.targetSessionId,
                      replaceBlockId: props.replaceBlockId,
                    }));
                  }
                  props.onClose();
                }}
                className="kh-card pressable flex w-full items-center justify-between gap-2 p-3.5 text-left hover:bg-hover"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold capitalize">{formatDay(dp.date, lang)}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {dp.isRest ? (
                      <span className="kh-tag" data-tone="DAILY">{t.plan.restDay}</span>
                    ) : (
                      apparatus.map((ap) => (
                        <span
                          key={ap}
                          className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                          data-tone={ap}
                          data-tone-ink
                          aria-label={apparatusName(ap)}
                          title={apparatusName(ap)}
                        >
                          <ApparatusIcon apparatus={ap} size={14} />
                        </span>
                      ))
                    )}
                  </div>
                </div>
                {!dp.isRest && (
                  <span className="kh-tag flex-none">
                    {dp.sessions.length === 1 ? t.training.session : fmt(t.training.sessions, { n: dp.sessions.length })}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </Modal>
  );
}
