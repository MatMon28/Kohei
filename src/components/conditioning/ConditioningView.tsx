import { Dumbbell, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import type { ConditioningLog } from '../../types';
import { formatDay, todayKey } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { ActionDock } from '../common/ActionDock';
import { ConditioningCard } from './ConditioningCard';

/** Dedicated Conditioning page: every logged session in a chronological list, most recent at the top. */
export function ConditioningView() {
  const { state, t, lang, openModal } = useApp();
  const days = useMemo(() => {
    const map = new Map<string, ConditioningLog[]>();
    for (const log of state.conditioningLogs) map.set(log.date, [...(map.get(log.date) ?? []), log]);
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([day, logs]) => [day, logs.sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))] as const);
  }, [state.conditioningLogs]);
  const today = todayKey();

  return (
    <div className="anim-stagger space-y-4">
      {!days.length && (
        <div data-tone="COND" className="kh-tile px-5 py-10 text-center">
          <span className="kh-tile-icon mx-auto mb-3 !size-14"><Dumbbell size={26} /></span>
          <p className="text-lg font-extrabold">{t.cond.empty}</p>
          <p className="mx-auto mt-1 max-w-xs text-sm font-medium opacity-80">{t.cond.emptyHint}</p>
        </div>
      )}
      {days.map(([day, logs]) => (
        <section key={day} aria-label={formatDay(day, lang)}>
          <h2 className="mb-1.5 flex items-baseline justify-between px-2">
            <span className="text-[0.8125rem] font-extrabold uppercase tracking-[0.06em] text-muted">{day === today ? `${t.common.today} · ` : ''}{formatDay(day, lang)}</span>
            <span className="text-xs font-bold tabular-nums text-muted">{logs.length === 1 ? t.training.session : fmt(t.training.sessions, { n: logs.length })}</span>
          </h2>
          <div className="space-y-1.5">{logs.map((log) => <ConditioningCard key={log.id} log={log} />)}</div>
        </section>
      ))}
      <ActionDock tab="conditioning" label={t.nav.conditioning}
        actions={[{ id: 'new-conditioning', tone: 'COND', showLabel: true, label: t.cond.newTitle, text: t.cond.dockLabel, icon: <Plus size={20} strokeWidth={2.8} />, onClick: () => openModal({ type: 'conditioning', dockId: 'new-conditioning' }) }]} />
    </div>
  );
}
