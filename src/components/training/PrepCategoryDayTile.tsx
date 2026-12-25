import { Check, ChevronDown, Maximize2, Pencil, Plus, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { upsertLivePrepLog } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PlannedBlock, PrepCategory, PrepLog } from '../../types';
import { cn } from '../../utils/cn';
import { parseNoteLines } from '../../utils/coachScheduleSplit';
import { nowOn } from '../../utils/dates';
import { useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import {
  buildUnifiedPrepDayEntries,
  getPrepTimerLaunchInfo,
  markAllPrepItemsDone,
  type PrepRunnerItem,
  type PrepTimerLaunchInfo,
  type UnifiedPrepEntry,
  unmarkAllPrepItemsDone,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint, Tile } from '../common/Tile';
import { PrepFullscreenSheet } from '../prep/PrepFullscreenSheet';
import { PrepSetRunner } from '../prep/PrepSetRunner';
import { TaskCheckBox } from '../common/TaskCheckBox';

export function PrepCategoryDayTile({
  category,
  date,
  plannedBlocks,
  logs,
  compact = false,
  expandedOverride,
  onToggleOverride,
}: {
  category: PrepCategory;
  date: string;
  plannedBlocks: Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'PREP' }> }>;
  logs: PrepLog[];
  compact?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: () => void;
}) {
  const { state, isCoach, t, lang, toggleExpanded, mutate, openModal, confirm, groupSessionView } = useApp();
  const { focusActive, launchTabataInFocus, launchCountdownInFocus, startFlexibleTabata } = useFocus();
  const readOnlyPlan = Boolean(groupSessionView?.readOnlyPlan);
  const coachBlockMeta = groupSessionView?.coachBlockMeta;
  const timerWidgetAllowed = groupSessionView
    ? Boolean(groupSessionView.onLaunchGroupTimer)
    : (!isCoach && (state.settings.focusMode?.enabledWidgets ?? ['timer', 'counter', 'challenge']).includes('timer'));
  const [fullscreenKey, setFullscreenKey] = useState<string | null>(null);
  const [collapsedEntries, setCollapsedEntries] = useState<Record<string, boolean>>({});
  const key = `training:prep:${category.id}`;
  const tileExpanded = useTileExpanded(key);
  const catName = prepCategoryName(category, lang);

  const entries = useMemo(
    () => buildUnifiedPrepDayEntries(plannedBlocks, logs, catName),
    [plannedBlocks, logs, catName],
  );

  const ensureEntryLog = (entry: UnifiedPrepEntry, nextItems?: PrepRunnerItem[], markDone?: boolean): string => {
    const logId = entry.log?.id ?? entry.loggedId ?? uid();
    const record: PrepLog = {
      id: logId,
      date,
      loggedAt: entry.log?.loggedAt ?? nowOn(date),
      categoryId: category.id,
      planId: entry.planId,
      title: entry.title || catName,
      mode: entry.mode,
      items: nextItems ?? entry.items.map((i) => ({ ...i, sets: i.sets?.map((s) => ({ ...s })) })),
      tabata: entry.tabata,
      circuit: entry.circuit,
      durationMinutes: entry.durationMinutes,
      notes: entry.notes,
    };
    mutate((s) => upsertLivePrepLog(s, record, {
      blockTarget: !readOnlyPlan && entry.blockRef ? { sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id } : undefined,
      done: markDone,
    }));
    return logId;
  };

  const updateEntryItems = (entry: UnifiedPrepEntry, nextItems: PrepRunnerItem[]) => {
    ensureEntryLog(entry, nextItems);
  };

  const toggleEntryItemDone = (entry: UnifiedPrepEntry, itemId: string) => {
    const nextItems = entry.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i));
    const allDone = nextItems.length > 0 && nextItems.every((i) => Boolean(i.done));
    ensureEntryLog(entry, nextItems, allDone);
  };

  const toggleCompleteEntry = (entry: UnifiedPrepEntry) => {
    if (entry.done) {
      const nextItems = unmarkAllPrepItemsDone(entry.items);
      ensureEntryLog(entry, nextItems, false);
    } else {
      const nextItems = markAllPrepItemsDone(entry.items);
      ensureEntryLog(entry, nextItems, true);
    }
  };

  const handleLaunchTimer = async (
    entry: UnifiedPrepEntry,
    launchInfo: PrepTimerLaunchInfo,
    sourceKey: string,
    blockTarget?: { date: string; sessionId: string; blockId: string },
  ) => {
    if (groupSessionView?.onLaunchGroupTimer) {
      if (launchInfo.kind === 'TABATA') {
        groupSessionView.onLaunchGroupTimer({
          kind: 'TABATA',
          tabata: {
            workSeconds: launchInfo.tabata.workSeconds,
            restSeconds: launchInfo.tabata.restSeconds,
            rounds: launchInfo.tabata.rounds,
            prepSeconds: 10,
          },
        });
      } else if (launchInfo.kind === 'COUNTDOWN') {
        groupSessionView.onLaunchGroupTimer({ kind: 'COUNTDOWN', seconds: launchInfo.restSeconds });
      }
      return;
    }
    if (!focusActive) {
      const ok = await confirm({
        title: t.prep.enterTrainingModeTitle,
        message: t.prep.enterTrainingModeMsg,
        confirmLabel: t.focus.enterFocus,
        danger: false,
      });
      if (!ok) return;
    }
    if (launchInfo.kind === 'TABATA') {
      launchTabataInFocus({
        workSeconds: launchInfo.tabata.workSeconds,
        restSeconds: launchInfo.tabata.restSeconds,
        rounds: launchInfo.tabata.rounds,
        prepSeconds: 10,
      });
    } else if (launchInfo.kind === 'FLEX_TABATA') {
      startFlexibleTabata({
        sourceKey,
        items: launchInfo.items,
        blockTarget,
        logId: entry.loggedId,
        prepSeconds: 10,
        enterFocus: true,
      });
    } else {
      launchCountdownInFocus(launchInfo.restSeconds);
    }
    openModal({
      type: 'prepLog',
      logId: entry.loggedId,
      categoryId: category.id,
      planId: entry.planId,
      date,
      blockContext: entry.blockRef
        ? { sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id }
        : undefined,
    });
  };

  const plannedEntries = entries.filter((e) => Boolean(e.blockRef));
  const extraEntries = entries.filter((e) => !e.blockRef);
  const totalPlans = entries.length;
  const completedPlans = entries.filter((e) => e.done).length;
  const compactCount = totalPlans > 0 ? `${completedPlans}/${totalPlans}` : '0';

  const renderEntry = (entry: UnifiedPrepEntry) => {
    const isListCollapsed = Boolean(collapsedEntries[entry.key]);
    const hasSetRunner = !isCoach && entry.mode === 'SETS_REPS' && entry.items.some((it) => (it.sets?.length ?? 0) > 0);
    const sourceKey = entry.blockRef
      ? `block:${date}:${entry.blockRef.sessionId}:${entry.blockRef.block.id}`
      : `log:${entry.loggedId ?? entry.key}`;
    const blockTarget = entry.blockRef
      ? { date, sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id }
      : undefined;
    const coachMeta = entry.blockRef ? coachBlockMeta?.[entry.blockRef.block.id] : undefined;
    const coachNoteLines = parseNoteLines(coachMeta?.notes);
    const rawLaunchInfo = timerWidgetAllowed ? getPrepTimerLaunchInfo(entry) : null;
    const launchInfo = groupSessionView && rawLaunchInfo?.kind === 'FLEX_TABATA' ? null : rawLaunchInfo;
    const launchLabel = launchInfo?.kind === 'COUNTDOWN' ? t.prep.startTimerAction : t.focus.launchTabata;

    return (
      <div key={entry.key} className="kh-inner space-y-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="break-words whitespace-normal text-sm font-extrabold leading-snug">
              {entry.title}
            </div>
            <div className="text-xs font-semibold text-muted tabular-nums">
              {coachMeta?.startTime && coachMeta?.endTime ? `${coachMeta.startTime}–${coachMeta.endTime} · ` : ''}
              {t.prep.modes[entry.mode]}
              {entry.durationMinutes ? ` · ${entry.durationMinutes} ${t.common.min}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {launchInfo && (
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant="tone"
                data-tone={category.tone}
                onClick={() => void handleLaunchTimer(entry, launchInfo, sourceKey, blockTarget)}
                aria-label={launchLabel}
                title={launchLabel}
              >
                <Timer size={14} /> {launchLabel}
              </button>
            )}
            {!hasSetRunner && (
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant={entry.done ? 'tone' : undefined}
                data-tone={entry.done ? category.tone : undefined}
                aria-pressed={entry.done}
                onClick={() => toggleCompleteEntry(entry)}
              >
                <Check size={14} /> {entry.done ? t.prep.loggedBadge : t.prep.logAction}
              </button>
            )}
            <button
              type="button"
              className="kh-mini-btn pressable"
              onClick={() => setFullscreenKey(entry.key)}
              aria-label={t.prep.expandList}
              title={t.prep.expandList}
            >
              <Maximize2 size={14} />
            </button>
            {!readOnlyPlan && (
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => openModal({
                  type: 'prepPlan',
                  planId: entry.planId,
                  categoryId: category.id,
                  trainingContext: {
                    date,
                    logId: entry.loggedId,
                    blockTarget: entry.blockRef
                      ? { sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id }
                      : undefined,
                    initialEntry: {
                      title: entry.title,
                      mode: entry.mode,
                      items: entry.items,
                      tabata: entry.tabata,
                      circuit: entry.circuit,
                      durationMinutes: entry.durationMinutes,
                      notes: entry.notes,
                    },
                  },
                })}
                aria-label={t.common.edit}
                title={t.common.edit}
              >
                <Pencil size={14} />
              </button>
            )}
            {coachNoteLines.length > 0 && (
          <ul className="space-y-1.5">
            {coachNoteLines.map((line, lineIdx) => (
              <li
                key={lineIdx}
                className="flex items-baseline gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-xs font-semibold leading-snug text-ink"
              >
                <span className="flex-none font-extrabold text-muted tabular-nums">{lineIdx + 1}.</span>
                <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
              </li>
            ))}
          </ul>
        )}

        {entry.items.length > 0 && (
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => setCollapsedEntries((prev) => ({ ...prev, [entry.key]: !prev[entry.key] }))}
                aria-expanded={!isListCollapsed}
                aria-label={isListCollapsed ? t.common.expand : t.common.collapse}
                title={isListCollapsed ? t.common.expand : t.common.collapse}
              >
                <ChevronDown size={14} className={cn('opacity-55 transition-transform duration-200', !isListCollapsed && 'rotate-180')} />
              </button>
            )}
          </div>
        </div>

        {coachNoteLines.length > 0 && (
          <ul className="space-y-1.5">
            {coachNoteLines.map((line, lineIdx) => (
              <li
                key={lineIdx}
                className="flex items-baseline gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-xs font-semibold leading-snug text-ink"
              >
                <span className="flex-none font-extrabold text-muted tabular-nums">{lineIdx + 1}.</span>
                <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
              </li>
            ))}
          </ul>
        )}

        {entry.items.length > 0 && (
          <Collapse open={!isListCollapsed}>
            {hasSetRunner ? (
              <PrepSetRunner
                items={entry.items}
                onChange={(nextItems) => updateEntryItems(entry, nextItems)}
                tone={category.tone}
                sourceKey={sourceKey}
                blockTarget={blockTarget}
                logId={entry.loggedId}
                onEnsureLogId={() => ensureEntryLog(entry)}
                compact
              />
            ) : (
              <div className="space-y-1">
                {entry.items.map((item) => {
                  const checked = Boolean(item.done);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleEntryItemDone(entry, item.id)}
                      aria-pressed={checked}
                      className="flex w-full items-center gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-left hover:bg-hover"
                    >
                      <TaskCheckBox checked={checked} />
                      <span className={cn('min-w-0 flex-1 break-words whitespace-normal text-xs font-bold leading-snug', checked && 'line-through opacity-65')}>
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Collapse>
        )}
      </div>
    );
  };

  return (
    <Tile
      id={`prep-cat-${category.id}`}
      tone={category.tone}
      icon={<PrepIcon id={category.icon} size={20} />}
      code={catName}
      label={catName}
      compact={compact}
      expanded={expandedOverride ?? tileExpanded}
      onToggle={onToggleOverride ?? (() => toggleExpanded(key))}
      onAdd={() => openModal({ type: 'prepLog', categoryId: category.id, date })}
      addLabel={`${t.prep.logTitle} · ${catName}`}
      compactSummary={<span className={totalPlans > 0 ? undefined : 'opacity-65'}>{compactCount}</span>}
      summary={(
        <span className={totalPlans > 0 ? undefined : 'opacity-55'}>
          {totalPlans > 0 ? fmt(t.prep.plansSummary, { done: completedPlans, total: totalPlans }) : t.training.noSessions}
        </span>
      )}
    >
      <div className="space-y-3">
        {plannedEntries.length > 0 && (
          <div>
            <div className="kh-label">{t.training.plannedToday}</div>
            <div className="space-y-2.5">
              {plannedEntries.map(renderEntry)}
            </div>
          </div>
        )}
        {extraEntries.length > 0 && (
          <div>
            {plannedEntries.length > 0 && <div className="kh-label">{t.training.extraToday}</div>}
            <div className="space-y-2.5">
              {extraEntries.map(renderEntry)}
            </div>
          </div>
        )}

        {entries.length === 0 && (
          <EmptyHint
            action={(
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={() => openModal({ type: 'prepLog', categoryId: category.id, date })}
              >
                <Plus size={14} strokeWidth={2.8} /> {t.prep.logTitle}
              </button>
            )}
          >
            {t.prep.emptyDay}
          </EmptyHint>
        )}
      </div>
      {(() => {
        const active = fullscreenKey ? entries.find((entry) => entry.key === fullscreenKey) : undefined;
        if (!active) return null;
        const sourceKey = active.blockRef
          ? `block:${date}:${active.blockRef.sessionId}:${active.blockRef.block.id}`
          : `log:${active.loggedId ?? active.key}`;
        const blockTarget = active.blockRef
          ? { date, sessionId: active.blockRef.sessionId, blockId: active.blockRef.block.id }
          : undefined;
        const activeMeta = active.blockRef ? coachBlockMeta?.[active.blockRef.block.id] : undefined;
        const combinedNotes = [activeMeta?.notes, active.notes].filter((n): n is string => Boolean(n?.trim())).join('\n') || undefined;
        const timePrefix = activeMeta?.startTime && activeMeta?.endTime ? `${activeMeta.startTime}–${activeMeta.endTime} · ` : '';
        return (
          <PrepFullscreenSheet
            open
            onClose={() => setFullscreenKey(null)}
            title={active.title}
            subtitle={`${timePrefix}${t.prep.modes[active.mode]}${active.durationMinutes ? ` · ${active.durationMinutes} ${t.common.min}` : ''}`}
            icon={category.icon}
            tone={category.tone}
            mode={active.mode}
            items={active.items}
            tabata={active.tabata}
            circuit={active.circuit}
            notes={combinedNotes}
            allDone={active.done}
            onToggleItem={(itemId) => toggleEntryItemDone(active, itemId)}
            onUpdateItems={(nextItems) => updateEntryItems(active, nextItems)}
            sourceKey={sourceKey}
            blockTarget={blockTarget}
            logId={active.loggedId}
            onEnsureLogId={() => ensureEntryLog(active)}
          />
        );
      })()}
    </Tile>
  );
}
