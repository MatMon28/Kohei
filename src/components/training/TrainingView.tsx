import { Check, Dumbbell, NotebookPen, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { addAttempt, rememberLog } from '../../context/actions';
import type { Apparatus, DockButton } from '../../types';
import { groupAttempts, targetLabel, unifiedAttempts, yesterdaySuggestions, type AttemptGroup, type UAttempt } from '../../utils/attempts';
import { formatMinutes, nowOn } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptLine, MarkStrip } from '../common/AttemptParts';
import { Segmented } from '../common/Controls';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { ConditioningCard } from '../conditioning/ConditioningCard';
import { DailyLogEditor } from './DailyLogEditor';
import { DayNavigator } from './DayNavigator';

/**
 * One grouped row: every attempt of the same routine + length, vault or skill logged that day.
 * Collapsed it hides timestamps and offers the 1-tap ✓ / ✗; expanded it lists each attempt (#1..#N).
 */
function GroupRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, mutate, lang, t } = useApp();
  const [open, setOpen] = useState(false);
  const name = targetLabel(state, group.kind, group.targetId, lang);

  // Direct 1-tap logging: saves now, inherits the item's last-used environment (never the score or landing).
  const quick = (nailed: boolean) => {
    const id = uid();
    const loggedAt = nowOn(date);
    const environmentTag = state.settings.lastLogPreferences.byTarget[group.targetId]?.environmentTag
      ?? group.attempts[group.attempts.length - 1]?.environmentTag;
    mutate((s) => rememberLog(
      addAttempt(s, { id, kind: group.kind, apparatus, targetId: group.targetId, date, loggedAt, nailed, routineType: group.routineType, environmentTag }),
      apparatus, group.kind === 'skill' ? 'SKILL' : 'ROUTINE', group.targetId,
    ));
  };

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)}
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[0.9375rem] font-bold">{name ?? t.common.deletedItem}</span>
            {group.routineType && <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[group.routineType]}</span>}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="text-[0.8125rem] font-extrabold tabular-nums">{group.nailed}/{group.attempts.length}</span>
            <MarkStrip attempts={group.attempts} max={8} />
          </span>
        </span>
      )}
      trailing={name ? (
        <>
          <button type="button" className="kh-verdict pressable" data-tone="OK" onClick={() => quick(true)} aria-label={`${t.training.quickNailed}: ${name}`} title={t.training.quickNailed}>
            <Check size={20} strokeWidth={3} />
          </button>
          <button type="button" className="kh-verdict pressable" data-tone="FAIL" onClick={() => quick(false)} aria-label={`${t.training.quickMissed}: ${name}`} title={t.training.quickMissed}>
            <X size={20} strokeWidth={3} />
          </button>
        </>
      ) : undefined}>
      <div className="kh-divide border-t border-line">
        {group.attempts.map((a, index) => <AttemptLine key={a.id} attempt={a} index={index + 1} />)}
      </div>
    </ExpandRow>
  );
}

/** One suggested target from yesterday with 1-tap ✓ / ✗ quick-log buttons. */
function SuggestedRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, mutate, lang, t, resolveSkill } = useApp();
  const name = targetLabel(state, group.kind, group.targetId, lang);
  const skill = group.kind === 'skill' ? resolveSkill(group.targetId) : undefined;
  if (!name) return null;

  const quick = (nailed: boolean) => {
    const id = uid();
    const loggedAt = nowOn(date);
    const environmentTag = state.settings.lastLogPreferences.byTarget[group.targetId]?.environmentTag
      ?? group.attempts[group.attempts.length - 1]?.environmentTag;
    mutate((s) => rememberLog(
      addAttempt(s, { id, kind: group.kind, apparatus, targetId: group.targetId, date, loggedAt, nailed, routineType: group.routineType, environmentTag }),
      apparatus, group.kind === 'skill' ? 'SKILL' : 'ROUTINE', group.targetId,
    ));
  };

  return (
    <div className="kh-inner flex min-h-[3.5rem] items-center gap-2 pl-3 pr-2">
      {skill && <ShorthandSymbol skill={skill} size={32} />}
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate text-[0.9375rem] font-bold">{name}</span>
        {group.routineType && <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[group.routineType]}</span>}
      </span>
      <button type="button" className="kh-verdict pressable" data-tone="OK" onClick={() => quick(true)} aria-label={`${t.training.quickNailed}: ${name}`} title={t.training.quickNailed}>
        <Check size={20} strokeWidth={3} />
      </button>
      <button type="button" className="kh-verdict pressable" data-tone="FAIL" onClick={() => quick(false)} aria-label={`${t.training.quickMissed}: ${name}`} title={t.training.quickMissed}>
        <X size={20} strokeWidth={3} />
      </button>
    </div>
  );
}

/** Full-width apparatus row of the diary: full event name and compact nailed / total counts, no scores, no progress bars. */
function ApparatusDayTile({ apparatus, attempts, date }: { apparatus: Apparatus; attempts: UAttempt[]; date: string }) {
  const { state, t, code, apparatusName, isExpanded, toggleExpanded, openModal } = useApp();
  const isVT = apparatus === 'VT';
  const routineAttempts = attempts.filter((a) => a.kind !== 'skill');
  const skillAttempts = attempts.filter((a) => a.kind === 'skill');
  const suggestions = useMemo(() => yesterdaySuggestions(state, apparatus, date), [state, apparatus, date]);
  const suggestedTotal = suggestions.routines.length + suggestions.skills.length;
  const preferredView = (): 'ROUTINE' | 'SKILL' => {
    if (routineAttempts.length && !skillAttempts.length) return 'ROUTINE';
    if (skillAttempts.length && !routineAttempts.length) return 'SKILL';
    if (!attempts.length && suggestions.skills.length && !suggestions.routines.length) return 'SKILL';
    return state.settings.lastLogPreferences.byApparatus[apparatus]?.kind ?? 'ROUTINE';
  };
  const [view, setView] = useState<'ROUTINE' | 'SKILL'>(preferredView);
  const [seenDate, setSeenDate] = useState(date);
  if (seenDate !== date) {
    setSeenDate(date);
    setView(preferredView());
  }
  const groups = groupAttempts(view === 'SKILL' ? skillAttempts : routineAttempts);
  const suggestedGroups = view === 'SKILL' ? suggestions.skills : suggestions.routines;
  const count = (list: UAttempt[]) => `${list.filter((a) => a.nailed).length}/${list.length}`;
  const key = `training:${apparatus}`;

  return (
    <Tile tone={apparatus} icon={<ApparatusIcon apparatus={apparatus} />} code={apparatusName(apparatus)} label={apparatusName(apparatus)}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)}
      onAdd={() => openModal({ type: 'log', apparatus, date })} addLabel={fmt(t.training.logFor, { name: `${code(apparatus)} · ${apparatusName(apparatus)}` })}
      summary={(
        <span className="flex flex-wrap gap-x-3 gap-y-0.5">
          <span className={routineAttempts.length ? undefined : 'opacity-55'}><span className="font-extrabold">{t.short.R}</span> {count(routineAttempts)}</span>
          <span className={skillAttempts.length ? undefined : 'opacity-55'}><span className="font-extrabold">{t.short.S}</span> {count(skillAttempts)}</span>
          {!attempts.length && suggestedTotal > 0 && (
            <span className="opacity-65">· {fmt(t.training.suggested, { n: suggestedTotal })}</span>
          )}
        </span>
      )}>
      <Segmented value={view} onChange={setView} onTile label={`${t.terms.routines} / ${t.terms.skills}`} className="mb-2"
        options={[
          { value: 'ROUTINE', label: `${isVT ? t.terms.vaults : t.terms.routines} · ${count(routineAttempts)}` },
          { value: 'SKILL', label: `${t.terms.skills} · ${count(skillAttempts)}` },
        ]} />
      {groups.length > 0 && (
        <div className="space-y-1.5">
          {groups.map((group) => <GroupRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
        </div>
      )}
      {suggestedGroups.length > 0 && (
        <div className={groups.length ? 'mt-3' : undefined}>
          <div className="kh-label">{t.training.fromYesterday}</div>
          <div className="space-y-1.5">
            {suggestedGroups.map((group) => <SuggestedRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
          </div>
        </div>
      )}
      {!groups.length && !suggestedGroups.length && (
        <EmptyHint>{view === 'SKILL' ? t.training.emptySkills : isVT ? t.training.emptyVaults : t.training.emptyRoutines}</EmptyHint>
      )}
    </Tile>
  );
}

/** Conditioning summary of the day (the dedicated Conditioning tab holds the full chronological list). */
function ConditioningDayTile({ date }: { date: string }) {
  const { state, t, isExpanded, toggleExpanded, openModal } = useApp();
  const logs = state.conditioningLogs.filter((log) => log.date === date).sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : 1));
  const key = 'training:conditioning';
  return (
    <Tile tone="COND" icon={<Dumbbell size={21} />} code={t.nav.conditioning} label={t.nav.conditioning}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)} onAdd={() => openModal({ type: 'conditioning', date })} addLabel={t.cond.newTitle}
      summary={<span className={logs.length ? undefined : 'opacity-55'}>{logs.length === 1 ? t.training.session : logs.length ? fmt(t.training.sessions, { n: logs.length }) : t.training.noSessions}</span>}>
      {logs.length ? (
        <div className="space-y-1.5">{logs.map((log) => <ConditioningCard key={log.id} log={log} inner />)}</div>
      ) : <EmptyHint>{t.training.conditioningEmpty}</EmptyHint>}
    </Tile>
  );
}

/** Daily log: notes, wellness and training duration. Compact summary, expands to the editor. */
function DailyLogTile({ date }: { date: string }) {
  const { state, t, isExpanded, toggleExpanded, setExpanded } = useApp();
  const meta = state.dayMeta.find((entry) => entry.date === date);
  const key = 'training:daily';
  const perApparatus = Object.values(meta?.apparatusDurations ?? {}).reduce((sum, minutes) => sum + (minutes ?? 0), 0);
  const minutes = meta?.totalDurationMinutes ?? (perApparatus || undefined);
  const parts = meta ? [
    meta.energyBefore !== undefined && `${t.daily.energyShort} ${meta.energyBefore}`,
    meta.satisfaction !== undefined && `${t.daily.satisfactionShort} ${meta.satisfaction}`,
    meta.soreness !== undefined && `${t.daily.sorenessShort} ${meta.soreness}`,
    minutes !== undefined && formatMinutes(minutes),
    meta.dayNotes && t.daily.hasNote,
  ].filter(Boolean) as string[] : [];
  return (
    <Tile id="daily-log-tile" tone="DAILY" icon={<NotebookPen size={20} />} code={t.daily.title} label={t.daily.title}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)} onAdd={() => setExpanded(key, true)} addLabel={t.daily.open}
      summary={parts.length ? <span className="flex flex-wrap gap-x-2.5 gap-y-0.5">{parts.map((part) => <span key={part}>{part}</span>)}</span> : <span className="opacity-55">{t.daily.empty}</span>}>
      <DailyLogEditor date={date} />
    </Tile>
  );
}

/** Training tab (daily diary): date switcher, then straight into the full-width apparatus rows. */
export function TrainingView() {
  const { state, t, apparatusList, selectedDate, openModal, setExpanded, code, apparatusName } = useApp();
  const dayAttempts = useMemo(() => unifiedAttempts(state).filter((a) => a.date === selectedDate), [state, selectedDate]);

  const dockButtons: DockButton[] = state.settings.trainingDockButtons;
  const actions: DockAction[] = dockButtons.flatMap((button): DockAction[] => {
    if (button === 'DAILY_LOG') {
      return [{
        id: button, tone: 'DAILY', label: t.settings.DAILY_LOG, icon: <NotebookPen size={21} />,
        onClick: () => {
          setExpanded('training:daily', true);
          requestAnimationFrame(() => document.getElementById('daily-log-tile')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        },
      }];
    }
    if (button === 'CONDITIONING') {
      return [{ id: button, tone: 'COND', label: t.settings.CONDITIONING, icon: <Dumbbell size={21} />, onClick: () => openModal({ type: 'conditioning', date: selectedDate, dockId: button }) }];
    }
    if (!apparatusList.includes(button)) return [];
    return [{
      id: button, tone: button, label: fmt(t.training.logFor, { name: `${code(button)} · ${apparatusName(button)}` }),
      icon: <ApparatusIcon apparatus={button} size={21} />, onClick: () => openModal({ type: 'log', apparatus: button, date: selectedDate, dockId: button }),
    }];
  });

  return (
    <div className="anim-stagger space-y-2.5">
      <DayNavigator />
      {apparatusList.map((apparatus) => (
        <ApparatusDayTile key={apparatus} apparatus={apparatus} date={selectedDate} attempts={dayAttempts.filter((a) => a.apparatus === apparatus)} />
      ))}
      <ConditioningDayTile date={selectedDate} />
      <DailyLogTile date={selectedDate} />
      <ActionDock tab="training" label={t.training.dock} actions={actions} />
    </div>
  );
}
