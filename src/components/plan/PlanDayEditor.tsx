import {
  ArrowRight, ChevronDown, Copy, GripVertical, Plus, RotateCcw, Trash2, X,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes } from '../../context/appStorage';
import { ENVIRONMENTS, ROUTINE_TYPES } from '../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus, EnvironmentTag, PlannedBlock, PlannedRoutineTarget, PlannedSession,
  PlannedSkillTarget, PrepCategory, TargetCountMode,
} from '../../types';
import { cn } from '../../utils/cn';
import { uid } from '../../utils/ids';
import { computeSessionCalculatedMinutes } from '../../utils/planning';
import { computePrepDurationMinutes } from '../../utils/prep';
import { fmt } from '../../utils/search';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented, Stepper } from '../common/Controls';
import { PrepModePicker } from '../prep/PrepCompactPickers';
import { PrepIcon } from '../common/PrepIcon';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';

function blockTone(block: PlannedBlock, categories: PrepCategory[]): string {
  if (block.kind === 'APPARATUS') return block.apparatus;
  return categories.find((c) => c.id === block.categoryId)?.tone ?? 'COND';
}

function blockIcon(block: PlannedBlock, categories: PrepCategory[]) {
  if (block.kind === 'APPARATUS') return <ApparatusIcon apparatus={block.apparatus} size={18} />;
  const icon = categories.find((c) => c.id === block.categoryId)?.icon ?? 'DUMBBELL';
  return <PrepIcon id={icon} size={18} />;
}

function ApparatusBlockBody({
  block,
  onChange,
  onDelete,
  onCopyPastApparatus,
}: {
  block: Extract<PlannedBlock, { kind: 'APPARATUS' }>;
  onChange: (next: Extract<PlannedBlock, { kind: 'APPARATUS' }>) => void;
  onDelete: () => void;
  onCopyPastApparatus?: () => void;
}) {
  const { state, t, code, apparatusName, resolveSkill, skillName } = useApp();
  const isVT = block.apparatus === 'VT';
  const items = useTargetItems(block.apparatus);

  const addSavedRoutine = (id: string) => {
    const routine = state.routines.find((r) => r.id === id);
    if (!routine) return;
    const next: PlannedRoutineTarget = {
      id: uid(),
      routineId: routine.id,
      label: routine.name,
      length: isVT ? undefined : 'FULL',
      target: 1,
      countMode: 'ATTEMPTS',
      isGeneric: false,
    };
    onChange({ ...block, routines: [...block.routines, next] });
  };

  const addGenericRoutine = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    const next: PlannedRoutineTarget = {
      id: uid(),
      label: clean,
      length: isVT ? undefined : 'FULL',
      target: 1,
      countMode: 'ATTEMPTS',
      isGeneric: true,
    };
    onChange({ ...block, routines: [...block.routines, next] });
  };

  const addSavedSkill = (id: string) => {
    const skill = resolveSkill(id);
    if (!skill) return;
    const next: PlannedSkillTarget = {
      id: uid(),
      skillId: skill.id,
      label: skillName(skill),
      target: 3,
      countMode: 'ATTEMPTS',
      isGeneric: false,
    };
    onChange({ ...block, skills: [...block.skills, next] });
  };

  const addGenericSkill = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    const next: PlannedSkillTarget = {
      id: uid(),
      label: clean,
      target: 3,
      countMode: 'ATTEMPTS',
      isGeneric: true,
    };
    onChange({ ...block, skills: [...block.skills, next] });
  };

  const patchRoutine = (id: string, patch: Partial<PlannedRoutineTarget>) =>
    onChange({ ...block, routines: block.routines.map((rt) => (rt.id === id ? { ...rt, ...patch } : rt)) });
  const removeRoutine = (id: string) =>
    onChange({ ...block, routines: block.routines.filter((rt) => rt.id !== id) });

  const patchSkill = (id: string, patch: Partial<PlannedSkillTarget>) =>
    onChange({ ...block, skills: block.skills.map((st) => (st.id === id ? { ...st, ...patch } : st)) });
  const removeSkill = (id: string) =>
    onChange({ ...block, skills: block.skills.filter((st) => st.id !== id) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">{t.plan.plannedMinutes}</span>
          <Stepper
            value={block.minutes}
            onChange={(minutes) => onChange({ ...block, minutes })}
            step={5}
            min={5}
            max={240}
            suffix={t.common.min}
            label={`${apparatusName(block.apparatus)} ${t.plan.plannedMinutes}`}
          />
        </div>
        <div className="flex items-center gap-1.5">
          {onCopyPastApparatus && (
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onCopyPastApparatus}>
              <Copy size={14} /> {fmt(t.plan.copyApFromPast, { code: code(block.apparatus) })}
            </button>
          )}
          <button type="button" className="kh-mini-btn pressable !text-fail-accent" onClick={onDelete} aria-label={t.common.remove} title={t.common.remove}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* Routines / Vaults */}
      <div className="space-y-2">
        <div className="kh-label !mb-0">{isVT ? t.terms.vaults : t.terms.routines}</div>
        {block.routines.length > 0 && (
          <div className="space-y-2">
            {block.routines.map((rt) => (
              <div key={rt.id} className="space-y-2 rounded-2xl bg-inset p-2.5">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{rt.label}</span>
                  {(rt.isGeneric || !rt.routineId) && <span className="kh-tag flex-none">{t.plan.genericSlot}</span>}
                  <button type="button" className="kh-mini-btn pressable !size-8" onClick={() => removeRoutine(rt.id)} aria-label={t.common.remove}>
                    <X size={15} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Stepper
                    value={rt.target}
                    onChange={(target) => patchRoutine(rt.id, { target })}
                    min={1}
                    max={50}
                    label={`${rt.label} ${t.plan.targetReps}`}
                  />
                  {!isVT && (
                    <div className="flex flex-wrap gap-1" role="group" aria-label={t.routineType.title}>
                      {ROUTINE_TYPES.map((len) => (
                        <button
                          key={len}
                          type="button"
                          className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                          data-tone={block.apparatus}
                          aria-pressed={rt.length === len}
                          onClick={() => patchRoutine(rt.id, { length: len })}
                        >
                          {t.routineType[len]}
                        </button>
                      ))}
                    </div>
                  )}
                  <Segmented<TargetCountMode>
                    value={rt.countMode}
                    onChange={(countMode) => patchRoutine(rt.id, { countMode })}
                    label={rt.label}
                    className="ml-auto !p-0.5 [&>button]:!min-h-8 [&>button]:!px-2.5 [&>button]:!text-xs"
                    options={[
                      { value: 'ATTEMPTS', label: t.plan.attemptsMode },
                      { value: 'NAILED', label: t.plan.nailedMode },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
        <SearchPicker
          items={isVT ? items.vaults : items.routines}
          onPick={addSavedRoutine}
          onCreate={addGenericRoutine}
          placeholder={isVT ? t.plan.addVaultOrGeneric : t.plan.addRoutineOrGeneric}
        />
      </div>

      {/* Skills */}
      <div className="space-y-2">
        <div className="kh-label !mb-0">{t.terms.skills}</div>
        {block.skills.length > 0 && (
          <div className="space-y-2">
            {block.skills.map((st) => (
              <div key={st.id} className="space-y-2 rounded-2xl bg-inset p-2.5">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{st.label}</span>
                  {(st.isGeneric || !st.skillId) && <span className="kh-tag flex-none">{t.plan.genericSlot}</span>}
                  <button type="button" className="kh-mini-btn pressable !size-8" onClick={() => removeSkill(st.id)} aria-label={t.common.remove}>
                    <X size={15} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Stepper
                    value={st.target}
                    onChange={(target) => patchSkill(st.id, { target })}
                    min={1}
                    max={50}
                    label={`${st.label} ${t.plan.targetReps}`}
                  />
                  <select
                    className="kh-input !min-h-8 w-auto min-w-[8.5rem] !rounded-full !px-3 !text-xs"
                    data-size="sm"
                    value={st.environmentTag ?? ''}
                    aria-label={t.env.title}
                    onChange={(e) => patchSkill(st.id, { environmentTag: (e.target.value || undefined) as EnvironmentTag | undefined })}
                  >
                    <option value="">{t.plan.anyEnv}</option>
                    {ENVIRONMENTS.map((env) => (
                      <option key={env} value={env}>{t.env[env]}</option>
                    ))}
                  </select>
                  <Segmented<TargetCountMode>
                    value={st.countMode}
                    onChange={(countMode) => patchSkill(st.id, { countMode })}
                    label={st.label}
                    className="ml-auto !p-0.5 [&>button]:!min-h-8 [&>button]:!px-2.5 [&>button]:!text-xs"
                    options={[
                      { value: 'ATTEMPTS', label: t.plan.attemptsMode },
                      { value: 'NAILED', label: t.plan.nailedMode },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
        <SearchPicker
          items={items.skills}
          typicalDV={items.typicalDV}
          onPick={addSavedSkill}
          onCreate={addGenericSkill}
          placeholder={t.plan.addSkillOrGeneric}
        />
      </div>
    </div>
  );
}

function PrepBlockBody({
  block,
  onChange,
  onDelete,
}: {
  block: Extract<PlannedBlock, { kind: 'PREP' }>;
  onChange: (next: Extract<PlannedBlock, { kind: 'PREP' }>) => void;
  onDelete: () => void;
}) {
  const { state, mutate, t } = useApp();
  const [draftName, setDraftName] = useState('');

  const categoryPlans = state.prepPlans.filter((p) => !p.isArchived && p.categoryId === block.categoryId);
  const pickerItems = categoryPlans.map((p) => ({
    id: p.id,
    label: p.name,
    sub: `${t.prep.modes[p.mode]} · ${computePrepDurationMinutes(p)} ${t.common.min}`,
    recency: p.updatedAt,
  }));

  const applyPlan = (planId: string) => {
    const plan = state.prepPlans.find((p) => p.id === planId);
    if (!plan) return;
    onChange({
      ...block,
      planId: plan.id,
      title: plan.name,
      mode: plan.mode,
      durationMinutes: computePrepDurationMinutes(plan) || block.durationMinutes,
      items: plan.items.map((item) => ({ ...item, id: uid(), sets: item.sets?.map((s) => ({ ...s })) })),
      tabata: plan.tabata ? { ...plan.tabata } : undefined,
      circuit: plan.circuit ? { ...plan.circuit } : undefined,
    });
  };

  const addItem = () => {
    const name = draftName.trim();
    if (!name) return;
    onChange({ ...block, items: [...block.items, { id: uid(), name }] });
    setDraftName('');
  };

  const tone = state.prepCategories.find((c) => c.id === block.categoryId)?.tone ?? 'COND';

  return (
    <div className="space-y-3">
      {pickerItems.length > 0 && (
        <SearchPicker
          items={pickerItems}
          onPick={applyPlan}
          placeholder={t.plan.pickPrepPlan}
        />
      )}

      <div className="flex items-center gap-2">
        <input
          className="kh-input flex-1"
          data-size="sm"
          value={block.title}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder={t.plan.blockTitle}
          aria-label={t.plan.blockTitle}
        />
        <button type="button" className="kh-mini-btn pressable !text-fail-accent" onClick={onDelete} aria-label={t.common.remove}>
          <Trash2 size={16} />
        </button>
      </div>

      <PrepModePicker
        value={block.mode}
        tone={tone}
        compact
        onChange={(m) => {
          onChange({ ...block, mode: m });
          mutate((s) => ({
            ...s,
            settings: {
              ...s.settings,
              recentPrepModes: [m, ...(s.settings.recentPrepModes ?? []).filter((x) => x !== m)].slice(0, 10),
            },
          }));
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">{t.prep.durationMinutes}</span>
        <Stepper
          value={block.durationMinutes}
          onChange={(durationMinutes) => onChange({ ...block, durationMinutes })}
          step={5}
          min={5}
          max={240}
          suffix={t.common.min}
          label={t.prep.durationMinutes}
        />
      </div>

      {block.mode !== 'DURATION_FOCUS' && (
        <div className="space-y-1.5">
          <div className="kh-label !mb-0">{t.prep.exercises}</div>
          {block.items.map((item) => (
            <div key={item.id} className="flex items-center gap-1.5">
              <input
                className="kh-input flex-1"
                data-size="sm"
                value={item.name}
                onChange={(e) => onChange({
                  ...block,
                  items: block.items.map((entry) => (entry.id === item.id ? { ...entry, name: e.target.value } : entry)),
                })}
                aria-label={t.prep.exercisePlaceholder}
              />
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => onChange({ ...block, items: block.items.filter((entry) => entry.id !== item.id) })}
                aria-label={t.common.remove}
              >
                <X size={15} />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <input
              className="kh-input flex-1"
              data-size="sm"
              value={draftName}
              placeholder={t.prep.exercisePlaceholder}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); addItem(); }
              }}
              aria-label={t.prep.exercisePlaceholder}
            />
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={addItem} disabled={!draftName.trim()}>
              <Plus size={15} /> {t.common.add}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SessionBlocks({
  session,
  allBlockIdsInDay,
  expandedBlockId,
  onToggleBlock,
  onUpdateBlocks,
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
    if (block.kind === 'APPARATUS') return apparatusName(block.apparatus);
    const cat = state.prepCategories.find((c) => c.id === block.categoryId);
    return block.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep);
  };

  const blockSummary = (block: PlannedBlock): string => {
    if (block.kind === 'APPARATUS') {
      const rSum = block.routines.reduce((s, r) => s + r.target, 0);
      const sSum = block.skills.reduce((s, sk) => s + sk.target, 0);
      const parts = [`${block.minutes} ${t.common.min}`];
      if (rSum) parts.push(`${rSum} ${block.apparatus === 'VT' ? t.short.R : t.short.R}`);
      if (sSum) parts.push(`${sSum} ${t.short.S}`);
      return parts.join(' · ');
    }
    const parts = [`${block.durationMinutes} ${t.common.min}`, t.prep.modes[block.mode]];
    if (block.items.length) parts.push(`${block.items.length}`);
    return parts.join(' · ');
  };

  if (!session.blocks.length) {
    return <p className="rounded-2xl bg-inset px-3 py-3 text-center text-xs font-medium text-muted">{t.plan.emptySession}</p>;
  }

  return (
    <div className="space-y-2">
      {session.blocks.map((block, index) => {
        const open = expandedBlockId === block.id;
        const dragging = dragIndex === index;
        const dayIndex = allBlockIdsInDay.indexOf(block.id);
        const nextBlockId = dayIndex >= 0 && dayIndex < allBlockIdsInDay.length - 1 ? allBlockIdsInDay[dayIndex + 1] : undefined;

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
                  <span className="block break-words whitespace-normal text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>{blockTitle(block)}</span>
                  <span className="mt-0.5 block break-words whitespace-normal text-xs font-semibold opacity-80">{blockSummary(block)}</span>
                </span>
              </button>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                onClick={() => onToggleBlock(block.id)}
                aria-label={open ? t.common.collapse : t.common.expand}
                aria-expanded={open}
              >
                <ChevronDown size={18} className={cn('transition-transform duration-200', open && 'rotate-180')} />
              </button>
            </div>

            <Collapse open={open}>
              <div className="px-2.5 pb-2.5">
                <div className="kh-inner space-y-3 p-3">
                  {block.kind === 'APPARATUS' && (
                    <ApparatusBlockBody
                      block={block}
                      onChange={(next) => onUpdateBlocks(session.blocks.map((b) => (b.id === block.id ? next : b)))}
                      onDelete={async () => {
                        if (!(await confirm({ title: t.confirm.deleteTitle, message: blockTitle(block), danger: true }))) return;
                        onUpdateBlocks(session.blocks.filter((b) => b.id !== block.id));
                      }}
                      onCopyPastApparatus={onCopyPastApparatus ? () => onCopyPastApparatus(block.apparatus, block.id) : undefined}
                    />
                  )}
                  {block.kind === 'PREP' && (
                    <PrepBlockBody
                      block={block}
                      onChange={(next) => onUpdateBlocks(session.blocks.map((b) => (b.id === block.id ? next : b)))}
                      onDelete={async () => {
                        if (!(await confirm({ title: t.confirm.deleteTitle, message: blockTitle(block), danger: true }))) return;
                        onUpdateBlocks(session.blocks.filter((b) => b.id !== block.id));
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
  const { state, mutate, t, lang, apparatusList, apparatusName, confirm } = useApp();
  const [draftSessionId] = useState(() => uid());
  const [firstRenamedManually, setFirstRenamedManually] = useState(false);

  const defaultSingleName = state.settings.sessionNameDefaults?.single || t.plan.trainingSession;
  const effectiveSessions: PlannedSession[] = sessions.length > 0
    ? sessions
    : [{
      id: draftSessionId,
      name: defaultSingleName,
      durationMinutes: defaultSessionMinutes,
      blocks: [],
    }];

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
      onChange([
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
    onChange([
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
    onChange(effectiveSessions.filter((s) => s.id !== session.id));
  };

  const patchSession = (id: string, patch: Partial<PlannedSession>) =>
    onChange(effectiveSessions.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const toggleApparatusBlock = async (session: PlannedSession, ap: Apparatus) => {
    const existing = session.blocks.find((b) => b.kind === 'APPARATUS' && b.apparatus === ap);
    if (existing && existing.kind === 'APPARATUS') {
      if (existing.routines.length > 0 || existing.skills.length > 0) {
        const ok = await confirm({
          title: t.confirm.deleteTitle,
          message: fmt(t.plan.removeBlockMsg, { name: apparatusName(ap) }),
        });
        if (!ok) return;
      }
      patchSession(session.id, { blocks: session.blocks.filter((b) => b.id !== existing.id) });
      return;
    }
    const created: PlannedBlock = {
      id: uid(),
      kind: 'APPARATUS',
      apparatus: ap,
      minutes: apparatusMinutes(state.settings, ap),
      routines: [],
      skills: [],
    };
    patchSession(session.id, { blocks: [...session.blocks, created] });
    onExpandBlock(created.id);
  };

  const addPrepBlock = (session: PlannedSession, cat: PrepCategory) => {
    const created: PlannedBlock = {
      id: uid(),
      kind: 'PREP',
      categoryId: cat.id,
      title: prepCategoryName(cat, lang),
      mode: 'SIMPLE',
      durationMinutes: 20,
      items: [],
    };
    const blocks = cat.id === 'warmup' ? [created, ...session.blocks] : [...session.blocks, created];
    patchSession(session.id, { blocks });
    onExpandBlock(created.id);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {onCopyPastDay && (
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={onCopyPastDay}>
            <Copy size={14} /> {t.plan.copyFromPastDay}
          </button>
        )}
        <button type="button" className="kh-btn pressable ml-auto" data-size="sm" data-variant="solid" onClick={addSession}>
          <Plus size={15} strokeWidth={2.8} /> {t.plan.addSession}
        </button>
      </div>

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
              <div className="flex flex-col items-end">
                <Stepper
                  value={displayedMinutes}
                  onChange={(durationMinutes) => patchSession(session.id, { durationMinutes, isDurationManual: true })}
                  step={15}
                  min={5}
                  max={480}
                  suffix={t.common.min}
                  label={t.plan.sessionDuration}
                />
                {session.isDurationManual && (
                  <div className="mt-1 flex items-center gap-1.5 text-[0.6875rem] font-bold text-muted tabular-nums">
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
              {(effectiveSessions.length > 1 || session.blocks.length > 0) && (
                <button
                  type="button"
                  className="kh-mini-btn pressable !text-fail-accent"
                  onClick={() => void removeSession(session)}
                  aria-label={t.common.delete}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>

              <div className="space-y-1.5">
                <div className="kh-label !mb-0">{t.plan.chooseEventsAndBlocks}</div>
                <div className="flex flex-wrap gap-1.5">
                  {apparatusList.map((ap) => {
                    const active = session.blocks.some((b) => b.kind === 'APPARATUS' && b.apparatus === ap);
                    return (
                      <button
                        key={ap}
                        type="button"
                        className="kh-chip pressable"
                        data-tone={ap}
                        aria-pressed={active}
                        aria-label={apparatusName(ap)}
                        title={apparatusName(ap)}
                        onClick={() => void toggleApparatusBlock(session, ap)}
                      >
                        <ApparatusIcon apparatus={ap} size={15} />
                      </button>
                    );
                  })}
                  {sortPrepCategories(state.prepCategories).map((cat) => {
                    const count = session.blocks.filter((b) => b.kind === 'PREP' && b.categoryId === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className="kh-chip pressable"
                        data-tone={cat.tone}
                        aria-pressed={count > 0}
                        onClick={() => addPrepBlock(session, cat)}
                      >
                        <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
                        {count > 0 && <span className="ml-0.5 opacity-80 tabular-nums">· {count}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SessionBlocks
                session={session}
                allBlockIdsInDay={allBlockIdsInDay}
                expandedBlockId={expandedBlockId}
                onToggleBlock={onToggleBlock}
                onUpdateBlocks={(blocks) => patchSession(session.id, {
                  blocks,
                  ...(session.isDurationManual ? {} : { durationMinutes: computeSessionCalculatedMinutes({ ...session, blocks }) || session.durationMinutes }),
                })}
                onCopyPastApparatus={onCopyPastApparatus
                  ? (ap, blockId) => onCopyPastApparatus(ap, session.id, blockId)
                  : undefined}
                onNextBlock={onNextBlock}
                onFinishDay={onFinishDay}
                registerBlockEl={registerBlockEl}
              />
            </div>
          );
        })}
        </div>
    </div>
  );
}

export type { TargetCountMode };
