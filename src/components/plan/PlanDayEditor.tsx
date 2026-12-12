import {
  ArrowRight, ChevronDown, Clock, Copy, GripVertical, Plus, RotateCcw, Trash2,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes } from '../../context/appStorage';
import { APPARATUS, getContextualApparatusAlias } from '../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus, PlannedBlock, PlannedSession, PrepCategory, TargetCountMode,
} from '../../types';
import { cn } from '../../utils/cn';
import { formatMinutes } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { computeSessionCalculatedMinutes, isPlanBlockModified } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { PrepIcon } from '../common/PrepIcon';
import { DurationKeypadModal } from '../common/TimeKeypadModal';
import { PlanApparatusBlockBody } from './PlanApparatusBlockBody';
import { PlanBlockBuilder, type PlanBuilderAddedItem } from './PlanBlockBuilder';
import { PlanPrepBlockBody } from './PlanPrepBlockBody';

function blockTone(block: PlannedBlock, categories: PrepCategory[]): string {
  if (block.kind === 'APPARATUS') return block.apparatus;
  return categories.find((c) => c.id === block.categoryId)?.tone ?? 'COND';
}

function blockIcon(block: PlannedBlock, categories: PrepCategory[]) {
  if (block.kind === 'APPARATUS') return <ApparatusIcon apparatus={block.apparatus} size={18} />;
  const icon = categories.find((c) => c.id === block.categoryId)?.icon ?? 'DUMBBELL';
  return <PrepIcon id={icon} size={18} />;
}

function SessionBlocks({
  session,
  allBlockIdsInDay,
  expandedBlockId,
  onToggleBlock,
  onUpdateBlocks,
  onDeleteBlock,
  onCopyPastApparatus,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: {
  session: PlannedSession;
  allBlockIdsInDay: string[];
  expandedBlockId: string | null;
  onToggleBlock: (blockId: string) => void;
  onUpdateBlocks: (blocks: PlannedBlock[]) => void;
  onDeleteBlock: (blockId: string) => void;
  onCopyPastApparatus?: (apparatus: Apparatus, blockId: string) => void;
  onNextBlock?: (nextBlockId: string) => void;
  onFinishDay?: () => void;
  registerBlockEl?: (blockId: string) => (el: HTMLElement | null) => void;
}) {
  const { state, t, lang, apparatusName, confirm } = useApp();

  const reorderBlock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= session.blocks.length || to >= session.blocks.length) return;
    const next = [...session.blocks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onUpdateBlocks(next);
  };

  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(session.blocks.length, reorderBlock);

  const blockTitle = (block: PlannedBlock): string => {
    if (block.kind === 'APPARATUS') {
      const alias = getContextualApparatusAlias(block.apparatus, state.profile, lang);
      return alias ? APPARATUS[block.apparatus].name[lang] : apparatusName(block.apparatus);
    }
    const cat = state.prepCategories.find((c) => c.id === block.categoryId);
    return block.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep);
  };

  const blockSummary = (block: PlannedBlock): string => {
    if (block.kind === 'APPARATUS') {
      const rSum = block.routines.reduce((s, r) => s + r.target, 0);
      const sSum = block.skills.reduce((s, sk) => s + sk.target, 0);
      const parts = [`${block.minutes} ${t.common.min}`];
      if (rSum) parts.push(`${rSum} ${t.short.R}`);
      if (sSum) parts.push(`${sSum} ${t.short.S}`);
      return parts.join(' · ');
    }
    const parts = [`${block.durationMinutes} ${t.common.min}`, t.prep.modes[block.mode]];
    if (block.items.length) parts.push(`${block.items.length}`);
    return parts.join(' · ');
  };

  if (!session.blocks.length) {
    return null;
  }

  return (
    <div className="space-y-2">
      {session.blocks.map((block, index) => {
        const open = expandedBlockId === block.id;
        const dragging = dragIndex === index;
        const dayIndex = allBlockIdsInDay.indexOf(block.id);
        const nextBlockId = dayIndex >= 0 && dayIndex < allBlockIdsInDay.length - 1 ? allBlockIdsInDay[dayIndex + 1] : undefined;
        const alias = block.kind === 'APPARATUS' ? getContextualApparatusAlias(block.apparatus, state.profile, lang) : undefined;

        const setRefs = (el: HTMLDivElement | null) => {
          registerRow(index)(el);
          registerBlockEl?.(block.id)(el);
        };

        return (
          <div
            key={block.id}
            ref={setRefs}
            data-tone={blockTone(block, state.prepCategories)}
            {...getRowDragProps(index)}
            className={cn('kh-tile transition-shadow', dragging && 'shadow-lg ring-2 ring-tone-border')}
          >
            <div className="flex min-h-[3.75rem] items-center gap-1 pl-2 pr-1.5">
              <button
                type="button"
                className="kh-tile-btn !size-8 cursor-grab active:cursor-grabbing"
                aria-label={`${t.common.dragToReorder}: ${blockTitle(block)}`}
                title={t.common.dragToReorder}
                {...getHandleProps(index)}
              >
                <GripVertical size={15} />
              </button>
              <button
                type="button"
                onClick={() => onToggleBlock(block.id)}
                aria-expanded={open}
                className="flex min-w-0 flex-1 items-center gap-2.5 py-2 text-left"
              >
                <span className="kh-tile-icon !size-8" data-tone-ink>{blockIcon(block, state.prepCategories)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="break-words whitespace-normal text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>{blockTitle(block)}</span>
                    {alias && (
                      <span className="kh-tag !h-5 !px-1.5 !text-[10px] font-extrabold">{alias.name}</span>
                    )}
                  </span>
                  <span className="mt-0.5 block break-words whitespace-normal text-xs font-semibold opacity-80">{blockSummary(block)}</span>
                </span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                className="kh-tile-btn pressable !size-8"
                onClick={() => onToggleBlock(block.id)}
                aria-label={open ? t.common.collapse : t.common.expand}
                aria-expanded={open}
              >
                <ChevronDown size={15} className={cn('opacity-55 transition-transform duration-200', open && 'rotate-180')} />
              </button>
            </div>

            <Collapse open={open}>
              <div className="px-2.5 pb-2.5">
                <div className="kh-inner space-y-3 p-3">
                  {block.kind === 'APPARATUS' && (
                    <PlanApparatusBlockBody
                      block={block}
                      onChange={(next) => onUpdateBlocks(session.blocks.map((b) => (b.id === block.id ? next : b)))}
                      onDelete={async () => {
                        if (
                          isPlanBlockModified(block, { apparatusMinutes: apparatusMinutes(state.settings, block.apparatus) }) &&
                          !(await confirm({ title: t.confirm.deleteTitle, message: blockTitle(block), danger: true }))
                        ) return;
                        onDeleteBlock(block.id);
                      }}
                      onCopyPastApparatus={onCopyPastApparatus ? () => onCopyPastApparatus(block.apparatus, block.id) : undefined}
                    />
                  )}
                  {block.kind === 'PREP' && (
                    <PlanPrepBlockBody
                      block={block}
                      onChange={(next) => onUpdateBlocks(session.blocks.map((b) => (b.id === block.id ? next : b)))}
                      onDelete={async () => {
                        const cat = state.prepCategories.find((c) => c.id === block.categoryId);
                        const defaultName = cat ? prepCategoryName(cat, lang) : t.nav.prep;
                        if (
                          isPlanBlockModified(block, {
                            apparatusMinutes: 0,
                            prepCategoryName: defaultName,
                            prepDefaultMinutes: 20,
                          }) &&
                          !(await confirm({ title: t.confirm.deleteTitle, message: blockTitle(block), danger: true }))
                        ) return;
                        onDeleteBlock(block.id);
                      }}
                    />
                  )}

                  {(nextBlockId && onNextBlock) ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="tone"
                      data-tone={blockTone(block, state.prepCategories)}
                      onClick={() => onNextBlock(nextBlockId)}
                    >
                      {t.common.next} <ArrowRight size={16} />
                    </button>
                  ) : onFinishDay ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="solid"
                      onClick={onFinishDay}
                    >
                      {t.common.next} <ArrowRight size={16} />
                    </button>
                  ) : null}
                </div>
              </div>
            </Collapse>
          </div>
        );
      })}
    </div>
  );
}

export function PlanDayEditor({
  sessions,
  defaultSessionMinutes,
  onChange,
  expandedBlockId,
  onToggleBlock,
  onExpandBlock,
  onCopyPastDay,
  onCopyPastApparatus,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: {
  sessions: PlannedSession[];
  defaultSessionMinutes: number;
  onChange: (sessions: PlannedSession[]) => void;
  expandedBlockId: string | null;
  onToggleBlock: (blockId: string) => void;
  onExpandBlock: (blockId: string) => void;
  onCopyPastDay?: () => void;
  onCopyPastApparatus?: (apparatus: Apparatus, sessionId: string, blockId: string) => void;
  onNextBlock?: (nextBlockId: string) => void;
  onFinishDay?: () => void;
  registerBlockEl?: (blockId: string) => (el: HTMLElement | null) => void;
}) {
  const { state, mutate, t, lang, apparatusList, apparatusName, code, confirm } = useApp();
  const [firstRenamedManually, setFirstRenamedManually] = useState(false);
  const [durationKeypadSessionId, setDurationKeypadSessionId] = useState<string | null>(null);
  const [builderOpenMap, setBuilderOpenMap] = useState<Record<string, boolean>>({});
  const tapBehavior = state.settings.planBlockTapBehavior ?? 'ADD';
  const sortedCategories = sortPrepCategories(state.prepCategories);

  const defaultSingleName = state.settings.sessionNameDefaults?.single || t.plan.trainingSession;
  const [draftSessions, setDraftSessions] = useState<PlannedSession[]>(() => [{
    id: uid(),
    name: defaultSingleName,
    durationMinutes: defaultSessionMinutes,
    blocks: [],
  }]);

  const isDraft = sessions.length === 0;
  const effectiveSessions: PlannedSession[] = isDraft ? draftSessions : sessions;
  const latestSessionsRef = useRef(effectiveSessions);
  useLayoutEffect(() => {
    latestSessionsRef.current = effectiveSessions;
  }, [effectiveSessions]);

  const commitSessions = (nextSessions: PlannedSession[]) => {
    const hasAnyBlocks = nextSessions.some((s) => s.blocks.length > 0);
    if (isDraft && !hasAnyBlocks) {
      setDraftSessions(nextSessions);
      return;
    }
    onChange(nextSessions);
  };

  const allBlockIdsInDay = effectiveSessions.flatMap((s) => s.blocks.map((b) => b.id));

  const rememberSessionName = (index: number, totalSessions: number, rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    mutate((s) => {
      const prev = s.settings.sessionNameDefaults ?? {};
      if (totalSessions === 1) {
        if (prev.single === clean) return s;
        return { ...s, settings: { ...s.settings, sessionNameDefaults: { ...prev, single: clean } } };
      }
      const nextMulti = [...(prev.multi ?? [])];
      if (nextMulti[index] === clean) return s;
      nextMulti[index] = clean;
      return { ...s, settings: { ...s.settings, sessionNameDefaults: { ...prev, multi: nextMulti } } };
    });
  };

  const addSession = () => {
    const multi = state.settings.sessionNameDefaults?.multi;
    if (effectiveSessions.length === 1) {
      const first = effectiveSessions[0];
      const shouldAutoRenameFirst = !firstRenamedManually && first.name === defaultSingleName && Boolean(multi?.[0]);
      const updatedFirst = shouldAutoRenameFirst ? { ...first, name: multi![0]! } : first;
      const secondName = multi?.[1] || fmt(t.plan.trainingSessionN, { n: 2 });
      commitSessions([
        updatedFirst,
        {
          id: uid(),
          name: secondName,
          durationMinutes: defaultSessionMinutes,
          blocks: [],
        },
      ]);
      return;
    }
    const nextIdx = effectiveSessions.length;
    const nextName = multi?.[nextIdx] || fmt(t.plan.trainingSessionN, { n: nextIdx + 1 });
    commitSessions([
      ...effectiveSessions,
      {
        id: uid(),
        name: nextName,
        durationMinutes: defaultSessionMinutes,
        blocks: [],
      },
    ]);
  };

  const removeSession = async (session: PlannedSession) => {
    if (session.blocks.length > 0) {
      const ok = await confirm({
        title: t.confirm.deleteTitle,
        message: fmt(t.plan.deleteSessionMsg, { name: session.name }),
      });
      if (!ok) return;
    }
    const curBefore = latestSessionsRef.current;
    const removedIdx = curBefore.findIndex((s) => s.id === session.id);
    const removedSession = removedIdx >= 0 ? curBefore[removedIdx] : session;
    commitSessions(curBefore.filter((s) => s.id !== session.id));
    if (removedIdx >= 0) {
      offerRemovalUndo(() => {
        const cur = latestSessionsRef.current;
        if (cur.some((s) => s.id === removedSession.id)) return;
        const restored = [...cur];
        restored.splice(Math.min(removedIdx, restored.length), 0, removedSession);
        onChange(restored);
      }, { label: t.common.deleted });
    }
  };

  const patchSession = (id: string, patch: Partial<PlannedSession>) =>
    commitSessions(effectiveSessions.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const updateSessionBlocks = (sessionId: string, nextBlocks: PlannedBlock[]) => {
    commitSessions(effectiveSessions.map((s) => (
      s.id === sessionId
        ? {
            ...s,
            blocks: nextBlocks,
            ...(s.isDurationManual
              ? {}
              : { durationMinutes: computeSessionCalculatedMinutes({ ...s, blocks: nextBlocks }) || s.durationMinutes }),
          }
        : s
    )));
  };

  const deleteBlockWithUndo = (sessionId: string, blockId: string) => {
    const curBefore = latestSessionsRef.current;
    const targetSession = curBefore.find((s) => s.id === sessionId);
    if (!targetSession) return;
    const index = targetSession.blocks.findIndex((b) => b.id === blockId);
    if (index < 0) return;
    const block = targetSession.blocks[index];
    const nextBlocks = targetSession.blocks.filter((b) => b.id !== blockId);
    commitSessions(curBefore.map((s) => (
      s.id === sessionId
        ? {
            ...s,
            blocks: nextBlocks,
            ...(s.isDurationManual ? {} : { durationMinutes: computeSessionCalculatedMinutes({ ...s, blocks: nextBlocks }) || s.durationMinutes }),
          }
        : s
    )));
    offerRemovalUndo(() => {
      const cur = latestSessionsRef.current;
      const restored = cur.map((s) => {
        if (s.id !== sessionId) return s;
        if (s.blocks.some((b) => b.id === block.id)) return s;
        const next = [...s.blocks];
        next.splice(Math.min(index, next.length), 0, block);
        return {
          ...s,
          blocks: next,
          ...(s.isDurationManual ? {} : { durationMinutes: computeSessionCalculatedMinutes({ ...s, blocks: next }) || s.durationMinutes }),
        };
      });
      onChange(restored);
    }, { label: t.common.deleted });
  };

  const handleTapApparatus = async (session: PlannedSession, ap: Apparatus) => {
    if (tapBehavior === 'TOGGLE') {
      const existing = [...session.blocks].reverse().find((b) => b.kind === 'APPARATUS' && b.apparatus === ap);
      if (existing && existing.kind === 'APPARATUS') {
        if (isPlanBlockModified(existing, { apparatusMinutes: apparatusMinutes(state.settings, ap) })) {
          const ok = await confirm({
            title: t.confirm.deleteTitle,
            message: fmt(t.plan.removeBlockMsg, { name: apparatusName(ap) }),
          });
          if (!ok) return;
        }
        deleteBlockWithUndo(session.id, existing.id);
        return;
      }
    }
    const created: PlannedBlock = {
      id: uid(),
      kind: 'APPARATUS',
      apparatus: ap,
      minutes: apparatusMinutes(state.settings, ap),
      routines: [],
      skills: [],
    };
    setBuilderOpenMap((prev) => ({ ...prev, [session.id]: true }));
    updateSessionBlocks(session.id, [...session.blocks, created]);
  };

  const handleTapPrep = async (session: PlannedSession, cat: PrepCategory) => {
    if (tapBehavior === 'TOGGLE') {
      const existing = [...session.blocks].reverse().find((b) => b.kind === 'PREP' && b.categoryId === cat.id);
      if (existing && existing.kind === 'PREP') {
        const defaultName = prepCategoryName(cat, lang);
        if (
          isPlanBlockModified(existing, {
            apparatusMinutes: 0,
            prepCategoryName: defaultName,
            prepDefaultMinutes: 20,
          })
        ) {
          const ok = await confirm({
            title: t.confirm.deleteTitle,
            message: fmt(t.plan.removeBlockMsg, { name: defaultName }),
          });
          if (!ok) return;
        }
        deleteBlockWithUndo(session.id, existing.id);
        return;
      }
    }
    const created: PlannedBlock = {
      id: uid(),
      kind: 'PREP',
      categoryId: cat.id,
      title: prepCategoryName(cat, lang),
      mode: 'SIMPLE',
      durationMinutes: 20,
      items: [],
    };
    const nextBlocks = cat.id === 'warmup' ? [created, ...session.blocks] : [...session.blocks, created];
    setBuilderOpenMap((prev) => ({ ...prev, [session.id]: true }));
    updateSessionBlocks(session.id, nextBlocks);
  };

  const isBuilderOpen = (session: PlannedSession) => builderOpenMap[session.id] ?? (session.blocks.length === 0);
  const toggleBuilderOpen = (session: PlannedSession) => {
    setBuilderOpenMap((prev) => ({
      ...prev,
      [session.id]: !(prev[session.id] ?? (session.blocks.length === 0)),
    }));
  };

  const renderDurationTrigger = (session: PlannedSession, calculatedMinutes: number, displayedMinutes: number) => (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="kh-btn pressable tabular-nums"
        data-size="sm"
        onClick={() => setDurationKeypadSessionId(session.id)}
        aria-label={t.plan.sessionDuration}
      >
        <Clock size={14} /> {formatMinutes(displayedMinutes, t.common.min)}
      </button>
      {session.isDurationManual && calculatedMinutes > 0 && session.durationMinutes !== calculatedMinutes && (
        <div className="flex items-center gap-1.5 text-[0.6875rem] font-bold text-muted tabular-nums">
          <span>{fmt(t.plan.calculatedDuration, { n: calculatedMinutes })}</span>
          <button
            type="button"
            className="inline-flex items-center gap-0.5 text-ink underline-offset-2 hover:underline"
            onClick={() => patchSession(session.id, { isDurationManual: false, durationMinutes: calculatedMinutes })}
          >
            <RotateCcw size={11} /> {t.plan.resetDuration}
          </button>
        </div>
      )}
    </div>
  );

  const renderSessionBuilder = (session: PlannedSession, isSingle: boolean) => {
    const apparatusCounts: Partial<Record<Apparatus, number>> = {};
    const prepCounts: Record<string, number> = {};
    for (const b of session.blocks) {
      if (b.kind === 'APPARATUS') {
        apparatusCounts[b.apparatus] = (apparatusCounts[b.apparatus] ?? 0) + 1;
      } else {
        prepCounts[b.categoryId] = (prepCounts[b.categoryId] ?? 0) + 1;
      }
    }
    const addedItems: PlanBuilderAddedItem[] = session.blocks.map((b) => {
      if (b.kind === 'APPARATUS') {
        return { id: b.id, label: code(b.apparatus), tone: b.apparatus };
      }
      const cat = sortedCategories.find((c) => c.id === b.categoryId);
      return {
        id: b.id,
        label: b.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep),
        tone: cat?.tone ?? 'COND',
      };
    });
    return (
      <PlanBlockBuilder
        open={isBuilderOpen(session)}
        onToggleOpen={() => toggleBuilderOpen(session)}
        apparatusList={apparatusList}
        prepCategories={sortedCategories}
        apparatusCounts={apparatusCounts}
        prepCounts={prepCounts}
        totalBlocksCount={session.blocks.length}
        tapBehavior={tapBehavior}
        onTapApparatus={(ap) => void handleTapApparatus(session, ap)}
        onTapPrep={(cat) => void handleTapPrep(session, cat)}
        addedItems={addedItems}
        onRemoveItem={(blockId) => deleteBlockWithUndo(session.id, blockId)}
        onAddSession={isSingle ? addSession : undefined}
        onCopyPastDay={isSingle ? onCopyPastDay : undefined}
        onNext={session.blocks.length > 0 ? () => {
          setBuilderOpenMap((prev) => ({ ...prev, [session.id]: false }));
          onExpandBlock(session.blocks[0].id);
        } : undefined}
      />
    );
  };

  const renderSessionBlocks = (session: PlannedSession) => (
    <SessionBlocks
      session={session}
      allBlockIdsInDay={allBlockIdsInDay}
      expandedBlockId={expandedBlockId}
      onToggleBlock={onToggleBlock}
      onUpdateBlocks={(blocks) => updateSessionBlocks(session.id, blocks)}
      onDeleteBlock={(blockId) => deleteBlockWithUndo(session.id, blockId)}
      onCopyPastApparatus={onCopyPastApparatus
        ? (ap, blockId) => onCopyPastApparatus(ap, session.id, blockId)
        : undefined}
      onNextBlock={onNextBlock}
      onFinishDay={onFinishDay}
      registerBlockEl={registerBlockEl}
    />
  );

  const isSingleSession = effectiveSessions.length === 1;
  const singleSession = isSingleSession ? effectiveSessions[0] : null;
  const singleCalculatedMinutes = singleSession ? computeSessionCalculatedMinutes(singleSession) : 0;
  const singleDisplayedMinutes = singleSession
    ? (singleSession.isDurationManual ? singleSession.durationMinutes : (singleCalculatedMinutes || singleSession.durationMinutes))
    : 0;

  return (
    <div className="space-y-3">
      {!isSingleSession && (
        <div className="flex flex-wrap items-center gap-2">
          {onCopyPastDay && (
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onCopyPastDay}>
              <Copy size={14} /> {t.plan.copyFromPastDay}
            </button>
          )}
          <button
            type="button"
            className="kh-btn pressable ml-auto"
            data-size="sm"
            data-variant="solid"
            onClick={addSession}
          >
            <Plus size={15} strokeWidth={2.8} /> {t.plan.newSession}
          </button>
        </div>
      )}

      {singleSession ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderDurationTrigger(singleSession, singleCalculatedMinutes, singleDisplayedMinutes)}
            {singleSession.blocks.length > 0 && (
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => void removeSession(singleSession)}
                aria-label={t.common.delete}
                title={t.common.delete}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
          {renderSessionBuilder(singleSession, true)}
          {renderSessionBlocks(singleSession)}
        </div>
      ) : (
        <div className="space-y-3">
          {effectiveSessions.map((session, sessionIdx) => {
            const calculatedMinutes = computeSessionCalculatedMinutes(session);
            const displayedMinutes = session.isDurationManual ? session.durationMinutes : (calculatedMinutes || session.durationMinutes);
            return (
              <div key={session.id} className="space-y-3 rounded-2xl border border-line bg-inset/45 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="kh-input min-w-[8rem] flex-1 !bg-card"
                    data-size="sm"
                    value={session.name}
                    onChange={(e) => {
                      if (sessionIdx === 0 && effectiveSessions.length === 1) setFirstRenamedManually(true);
                      patchSession(session.id, { name: e.target.value });
                    }}
                    onBlur={(e) => rememberSessionName(sessionIdx, effectiveSessions.length, e.target.value)}
                    aria-label={t.plan.sessionName}
                    maxLength={50}
                  />
                  {renderDurationTrigger(session, calculatedMinutes, displayedMinutes)}
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => void removeSession(session)}
                    aria-label={t.common.delete}
                    title={t.common.delete}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {renderSessionBuilder(session, false)}
                {renderSessionBlocks(session)}
              </div>
            );
          })}
        </div>
      )}
      {(() => {
        const keypadSession = durationKeypadSessionId ? effectiveSessions.find((s) => s.id === durationKeypadSessionId) : undefined;
        if (!keypadSession) return null;
        const calc = computeSessionCalculatedMinutes(keypadSession);
        const initialMinutes = keypadSession.isDurationManual ? keypadSession.durationMinutes : (calc || keypadSession.durationMinutes);
        return (
          <DurationKeypadModal
            title={t.plan.sessionDuration}
            min={5}
            max={480}
            tone="HB"
            initialMinutes={initialMinutes}
            onSave={(durationMinutes) => patchSession(keypadSession.id, { durationMinutes, isDurationManual: true })}
            onClose={() => setDurationKeypadSessionId(null)}
          />
        );
      })()}
    </div>
  );
}

export type { TargetCountMode };
