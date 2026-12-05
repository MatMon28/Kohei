import { Check, ChevronDown, Maximize2, Pencil, Plus, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { upsertLivePrepLog } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { DayPlan, PlannedBlock, PrepCategory, PrepLog } from '../../types';
import { cn } from '../../utils/cn';
import { nowOn } from '../../utils/dates';
import { uid } from '../../utils/ids';
import {
  buildUnifiedPrepDayEntries,
  markAllPrepItemsDone,
  type PrepRunnerItem,
  type UnifiedPrepEntry,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint, Tile } from '../common/Tile';
import { PrepFullscreenSheet } from '../prep/PrepFullscreenSheet';
import { PrepSetRunner } from '../prep/PrepSetRunner';
import { TaskCheckBox } from './TaskCheckBox';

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
  dayPlan?: DayPlan;
  compact?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: () => void;
}) {
  const { state, isCoach, t, lang, isExpanded, toggleExpanded, mutate, openModal } = useApp();
  const { focusActive, launchTabataInFocus } = useFocus();
  const timerWidgetEnabled = focusActive && !isCoach && (state.settings.focusMode?.enabledWidgets ?? ['timer', 'counter', 'challenge']).includes('timer');
  const [fullscreenKey, setFullscreenKey] = useState<string | null>(null);
  const [collapsedEntries, setCollapsedEntries] = useState<Record<string, boolean>>({});
  const key = `training:prep:${category.id}`;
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
      blockTarget: entry.blockRef ? { sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id } : undefined,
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

  const quickCompleteEntry = (entry: UnifiedPrepEntry) => {
    const nextItems = markAllPrepItemsDone(entry.items);
    ensureEntryLog(entry, nextItems, true);
  };

  const totalPlans = entries.length;
  const completedPlans = entries.filter((e) => e.done).length;
  const compactCount = totalPlans > 0 ? `${completedPlans}/${totalPlans}` : '0';

  return (
    <Tile
      id={`prep-cat-${category.id}`}
      tone={category.tone}
      icon={<PrepIcon id={category.icon} size={20} />}
      code={catName}
      label={catName}
      compact={compact}
      expanded={expandedOverride ?? isExpanded(key)}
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
      <div className="space-y-2.5">
        {entries.map((entry) => {
          const isListCollapsed = Boolean(collapsedEntries[entry.key]);
          const hasSetRunner = !isCoach && entry.mode === 'SETS_REPS' && entry.items.some((it) => (it.sets?.length ?? 0) > 0);
          const sourceKey = entry.blockRef
            ? `block:${date}:${entry.blockRef.sessionId}:${entry.blockRef.block.id}`
            : `log:${entry.loggedId ?? entry.key}`;
          const blockTarget = entry.blockRef
            ? { date, sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id }
            : undefined;

          return (
            <div key={entry.key} className="kh-inner space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="break-words whitespace-normal text-sm font-extrabold leading-snug">
                    {entry.title}
                  </div>
                  <div className="text-xs font-semibold text-muted tabular-nums">
                    {t.prep.modes[entry.mode]}
                    {entry.durationMinutes ? ` · ${entry.durationMinutes} ${t.common.min}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {timerWidgetEnabled && entry.mode === 'TABATA' && entry.tabata && (
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      data-variant="tone"
                      data-tone="COND"
                      onClick={() =>
                        launchTabataInFocus({
                          workSeconds: entry.tabata!.workSeconds,
                          restSeconds: entry.tabata!.restSeconds,
                          rounds: entry.tabata!.rounds,
                          prepSeconds: 10,
                        })
                      }
                      aria-label={t.focus.launchTabata}
                      title={t.focus.launchTabata}
                    >
                      <Timer size={14} /> {t.focus.launchTabata}
                    </button>
                  )}
                  {!hasSetRunner && (
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      data-variant={entry.done ? undefined : 'tone'}
                      data-tone={entry.done ? 'OK' : category.tone}
                      onClick={() => quickCompleteEntry(entry)}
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
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => (
                      entry.loggedId
                        ? openModal({ type: 'prepLog', logId: entry.loggedId })
                        : openModal({
                            type: 'prepLog',
                            categoryId: category.id,
                            planId: entry.planId,
                            date,
                            blockContext: entry.blockRef
                              ? { sessionId: entry.blockRef.sessionId, blockId: entry.blockRef.block.id }
                              : undefined,
                          })
                    )}
                    aria-label={t.common.edit}
                  >
                    <Pencil size={14} />
                  </button>
                  {entry.items.length > 0 && (
                    <button
                      type="button"
                      className="kh-mini-btn pressable"
                      onClick={() => setCollapsedEntries((prev) => ({ ...prev, [entry.key]: !prev[entry.key] }))}
                      aria-expanded={!isListCollapsed}
                      aria-label={isListCollapsed ? t.common.expand : t.common.collapse}
                      title={isListCollapsed ? t.common.expand : t.common.collapse}
                    >
                      <ChevronDown size={14} className={cn('transition-transform duration-150', isListCollapsed && '-rotate-90')} />
                    </button>
                  )}
                </div>
              </div>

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
                        const checked = Boolean(item.done || entry.done);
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
        })}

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
        return (
          <PrepFullscreenSheet
            open
            onClose={() => setFullscreenKey(null)}
            title={active.title}
            subtitle={`${t.prep.modes[active.mode]}${active.durationMinutes ? ` · ${active.durationMinutes} ${t.common.min}` : ''}`}
            icon={category.icon}
            tone={category.tone}
            mode={active.mode}
            items={active.items}
            tabata={active.tabata}
            circuit={active.circuit}
            notes={active.notes}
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
