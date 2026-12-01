import {
  ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, Copy, Dumbbell, Flame, GripVertical,
  HeartPulse, ListTodo, Plus, Trash2, X,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes } from '../../context/appStorage';
import { ENVIRONMENTS, ROUTINE_TYPES } from '../../data/apparatus';
import type {
  Apparatus, EnvironmentTag, PlannedBlock, PlannedChecklistItem, PlannedRoutineTarget, PlannedSession,
  PlannedSkillTarget, TargetCountMode,
} from '../../types';
import { cn } from '../../utils/cn';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { NumField, Segmented, Stepper, SwitchRow } from '../common/Controls';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';

function blockTone(block: PlannedBlock): string {
  switch (block.kind) {
    case 'APPARATUS': return block.apparatus;
    case 'CONDITIONING': return 'COND';
    case 'WARMUP': return 'DAILY';
    case 'REHAB': return 'OK';
    case 'OTHER': return 'NEUTRAL';
  }
}

function blockIcon(block: PlannedBlock) {
  switch (block.kind) {
    case 'APPARATUS': return <ApparatusIcon apparatus={block.apparatus} size={18} />;
    case 'CONDITIONING': return <Dumbbell size={18} />;
    case 'WARMUP': return <Flame size={18} />;
    case 'REHAB': return <HeartPulse size={18} />;
    case 'OTHER': return <ListTodo size={18} />;
  }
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
                  <button
                    type="button"
                    className="kh-chip pressable ml-auto !min-h-8 !px-2.5 !text-xs"
                    data-tone={rt.countMode === 'NAILED' ? 'OK' : undefined}
                    aria-pressed={rt.countMode === 'NAILED'}
                    onClick={() => patchRoutine(rt.id, { countMode: rt.countMode === 'NAILED' ? 'ATTEMPTS' : 'NAILED' })}
                  >
                    {rt.countMode === 'NAILED' ? t.plan.nailedMode : t.plan.attemptsMode}
                  </button>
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
                  <button
                    type="button"
                    className="kh-chip pressable ml-auto !min-h-8 !px-2.5 !text-xs"
                    data-tone={st.countMode === 'NAILED' ? 'OK' : undefined}
                    aria-pressed={st.countMode === 'NAILED'}
                    onClick={() => patchSkill(st.id, { countMode: st.countMode === 'NAILED' ? 'ATTEMPTS' : 'NAILED' })}
                  >
                    {st.countMode === 'NAILED' ? t.plan.nailedMode : t.plan.attemptsMode}
                  </button>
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

function ConditioningBlockBody({
  block,
  onChange,
  onDelete,
}: {
  block: Extract<PlannedBlock, { kind: 'CONDITIONING' }>;
  onChange: (next: Extract<PlannedBlock, { kind: 'CONDITIONING' }>) => void;
  onDelete: () => void;
}) {
  const { t } = useApp();
  const [draftEntry, setDraftEntry] = useState('');

  const addEntry = () => {
    const text = draftEntry.trim();
    if (!text) return;
    onChange({ ...block, entries: [...block.entries, { id: uid(), text }] });
    setDraftEntry('');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Segmented
            value={block.mode}
            onChange={(mode) => onChange({ ...block, mode })}
            label={t.cond.mode}
            options={[
              { value: 'STRENGTH', label: t.cond.STRENGTH },
              { value: 'ARTISTIC_CHOREO', label: t.cond.ARTISTIC_CHOREO },
            ]}
          />
        </div>
        <button type="button" className="kh-mini-btn pressable !text-fail-accent" onClick={onDelete} aria-label={t.common.remove}>
          <Trash2 size={16} />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">{t.cond.duration}</span>
        <Stepper
          value={block.durationMinutes}
          onChange={(durationMinutes) => onChange({ ...block, durationMinutes })}
          step={5}
          min={5}
          max={240}
          suffix={t.common.min}
          label={t.cond.duration}
        />
      </div>
      <div className="space-y-1.5">
        <div className="kh-label !mb-0">{t.plan.condEntries}</div>
        {block.entries.map((entry) => (
          <div key={entry.id} className="flex items-center gap-1.5">
            <input
              className="kh-input flex-1"
              data-size="sm"
              value={entry.text}
              onChange={(e) => onChange({
                ...block,
                entries: block.entries.map((item) => (item.id === entry.id ? { ...item, text: e.target.value } : item)),
              })}
              aria-label={t.plan.condEntryPlaceholder}
            />
            <button
              type="button"
              className="kh-mini-btn pressable"
              onClick={() => onChange({ ...block, entries: block.entries.filter((item) => item.id !== entry.id) })}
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
            value={draftEntry}
            placeholder={t.plan.condEntryPlaceholder}
            onChange={(e) => setDraftEntry(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); addEntry(); }
            }}
            aria-label={t.plan.condEntryPlaceholder}
          />
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={addEntry} disabled={!draftEntry.trim()}>
            <Plus size={15} /> {t.common.add}
          </button>
        </div>
      </div>
    </div>
  );
}

function ChecklistBlockBody({
  block,
  onChange,
  onDelete,
  showTickWholeBlock = true,
}: {
  block: Extract<PlannedBlock, { kind: 'WARMUP' | 'REHAB' | 'OTHER' }>;
  onChange: (next: Extract<PlannedBlock, { kind: 'WARMUP' | 'REHAB' | 'OTHER' }>) => void;
  onDelete: () => void;
  showTickWholeBlock?: boolean;
}) {
  const { t } = useApp();
  const [draftLabel, setDraftLabel] = useState('');
  const [draftMin, setDraftMin] = useState<number | undefined>(undefined);

  const addItem = () => {
    const label = draftLabel.trim();
    if (!label) return;
    const item: PlannedChecklistItem = {
      id: uid(),
      label,
      minutes: draftMin,
      done: false,
    };
    onChange({ ...block, items: [...block.items, item] });
    setDraftLabel('');
    setDraftMin(undefined);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          className="kh-input flex-1"
          data-size="sm"
          value={block.title}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          aria-label={t.plan.blockTitle}
        />
        <button type="button" className="kh-mini-btn pressable !text-fail-accent" onClick={onDelete} aria-label={t.common.remove}>
          <Trash2 size={16} />
        </button>
      </div>
      {showTickWholeBlock && (
        <div className="rounded-2xl bg-inset px-3 py-2.5">
          <SwitchRow
            label={t.plan.tickWholeBlock}
            checked={block.done}
            onChange={(done) => onChange({
              ...block,
              done,
              items: block.items.map((item) => ({ ...item, done })),
            })}
          />
        </div>
      )}
      <div className="space-y-1.5">
        <div className="kh-label !mb-0">{t.plan.checklistItems}</div>
        {block.items.map((item) => (
          <div key={item.id} className="flex items-center gap-1.5">
            {showTickWholeBlock && (
              <button
                type="button"
                className="kh-verdict pressable !size-9"
                data-tone={item.done ? 'OK' : 'NEUTRAL'}
                aria-pressed={item.done}
                aria-label={`${item.label} ${item.done ? t.common.done : ''}`}
                onClick={() => onChange({
                  ...block,
                  items: block.items.map((entry) => (entry.id === item.id ? { ...entry, done: !entry.done } : entry)),
                })}
              >
                <Check size={16} strokeWidth={3} />
              </button>
            )}
            <input
              className="kh-input flex-1"
              data-size="sm"
              value={item.label}
              onChange={(e) => onChange({
                ...block,
                items: block.items.map((entry) => (entry.id === item.id ? { ...entry, label: e.target.value } : entry)),
              })}
              aria-label={item.label}
            />
            <NumField
              size="sm"
              className="w-20 [&_input]:!px-2"
              value={item.minutes}
              placeholder={t.common.min}
              ariaLabel={`${item.label} ${t.common.min}`}
              onChange={(minutes) => onChange({
                ...block,
                items: block.items.map((entry) => (entry.id === item.id ? { ...entry, minutes } : entry)),
              })}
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
            value={draftLabel}
            placeholder={t.plan.checklistItemPlaceholder}
            onChange={(e) => setDraftLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); addItem(); }
            }}
            aria-label={t.plan.checklistItemPlaceholder}
          />
          <NumField
            size="sm"
            className="w-20 [&_input]:!px-2"
            value={draftMin}
            placeholder={t.common.min}
            ariaLabel={t.common.min}
            onChange={setDraftMin}
          />
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={addItem} disabled={!draftLabel.trim()}>
            <Plus size={15} />
          </button>
        </div>
      </div>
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
  showTickWholeBlock,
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
  showTickWholeBlock?: boolean;
}) {
  const { t, apparatusName } = useApp();

  const reorderBlock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= session.blocks.length || to >= session.blocks.length) return;
    const next = [...session.blocks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onUpdateBlocks(next);
  };

  const { dragIndex, dragOffsetY, getHandleProps, registerRow } = usePointerReorder(session.blocks.length, reorderBlock);

  const blockTitle = (block: PlannedBlock): string => {
    if (block.kind === 'APPARATUS') return apparatusName(block.apparatus);
    if (block.kind === 'CONDITIONING') return `${t.nav.conditioning} · ${t.cond[block.mode]}`;
    return block.title || t.plan[block.kind];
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
    if (block.kind === 'CONDITIONING') {
      return `${block.durationMinutes} ${t.common.min}${block.entries.length ? ` · ${block.entries.length}` : ''}`;
    }
    if (block.items.length) {
      const done = block.items.filter((i) => i.done || block.done).length;
      return `${done}/${block.items.length}`;
    }
    return block.done ? t.common.done : t.plan[block.kind];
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
            data-tone={blockTone(block)}
            style={dragging ? { transform: `translate3d(0, ${dragOffsetY}px, 0)`, zIndex: 10, position: 'relative' } : undefined}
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
                <span className="kh-tile-icon !size-8" data-tone-ink>{blockIcon(block)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>{blockTitle(block)}</span>
                  <span className="mt-0.5 block truncate text-xs font-semibold opacity-80">{blockSummary(block)}</span>
                </span>
              </button>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                disabled={index === 0}
                onClick={() => reorderBlock(index, index - 1)}
                aria-label={t.common.moveUp}
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                disabled={index === session.blocks.length - 1}
                onClick={() => reorderBlock(index, index + 1)}
                aria-label={t.common.moveDown}
              >
                <ArrowDown size={15} />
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
                      onDelete={() => onUpdateBlocks(session.blocks.filter((b) => b.id !== block.id))}
                      onCopyPastApparatus={onCopyPastApparatus ? () => onCopyPastApparatus(block.apparatus, block.id) : undefined}
                    />
                  )}
                  {block.kind === 'CONDITIONING' && (
                    <ConditioningBlockBody
                      block={block}
                      onChange={(next) => onUpdateBlocks(session.blocks.map((b) => (b.id === block.id ? next : b)))}
                      onDelete={() => onUpdateBlocks(session.blocks.filter((b) => b.id !== block.id))}
                    />
                  )}
                  {(block.kind === 'WARMUP' || block.kind === 'REHAB' || block.kind === 'OTHER') && (
                    <ChecklistBlockBody
                      block={block}
                      onChange={(next) => onUpdateBlocks(session.blocks.map((b) => (b.id === block.id ? next : b)))}
                      onDelete={() => onUpdateBlocks(session.blocks.filter((b) => b.id !== block.id))}
                      showTickWholeBlock={showTickWholeBlock}
                    />
                  )}

                  {(nextBlockId && onNextBlock) ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="tone"
                      data-tone={blockTone(block)}
                      onClick={() => onNextBlock(nextBlockId)}
                    >
                      {t.plan.doneNextBlock} <ArrowRight size={16} />
                    </button>
                  ) : onFinishDay ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="solid"
                      onClick={onFinishDay}
                    >
                      {t.plan.finishDayNextDay} <ArrowRight size={16} />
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
  showTickWholeBlock = true,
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
  showTickWholeBlock?: boolean;
}) {
  const { state, t, apparatusList, code, apparatusName, confirm } = useApp();
  const allBlockIdsInDay = sessions.flatMap((s) => s.blocks.map((b) => b.id));

  const addSession = () => {
    const name = sessions.length === 0
      ? t.plan.morningSession
      : sessions.length === 1
        ? t.plan.afternoonSession
        : fmt(t.plan.sessionN, { n: sessions.length + 1 });
    onChange([
      ...sessions,
      {
        id: uid(),
        name,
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
    onChange(sessions.filter((s) => s.id !== session.id));
  };

  const patchSession = (id: string, patch: Partial<PlannedSession>) =>
    onChange(sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)));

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

  const toggleConditioningBlock = async (session: PlannedSession) => {
    const existing = session.blocks.find((b) => b.kind === 'CONDITIONING');
    if (existing && existing.kind === 'CONDITIONING') {
      if (existing.entries.length > 0) {
        const ok = await confirm({
          title: t.confirm.deleteTitle,
          message: fmt(t.plan.removeBlockMsg, { name: t.nav.conditioning }),
        });
        if (!ok) return;
      }
      patchSession(session.id, { blocks: session.blocks.filter((b) => b.id !== existing.id) });
      return;
    }
    const created: PlannedBlock = {
      id: uid(),
      kind: 'CONDITIONING',
      mode: state.profile?.discipline === 'WAG' ? 'ARTISTIC_CHOREO' : 'STRENGTH',
      durationMinutes: 30,
      entries: [],
    };
    patchSession(session.id, { blocks: [...session.blocks, created] });
    onExpandBlock(created.id);
  };

  const addChecklistBlock = (session: PlannedSession, kind: 'WARMUP' | 'REHAB' | 'OTHER') => {
    const title = kind === 'WARMUP' ? t.plan.warmupDefault : kind === 'REHAB' ? t.plan.rehabDefault : t.plan.otherDefault;
    const created: PlannedBlock = { id: uid(), kind, title, done: false, items: [] };
    // Warm-up inserts at index 0 by default; Rehab / Other append.
    const blocks = kind === 'WARMUP' ? [created, ...session.blocks] : [...session.blocks, created];
    patchSession(session.id, { blocks });
    onExpandBlock(created.id);
  };

  return (
    <div className="space-y-3" data-no-swipe>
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

      {sessions.length === 0 ? (
        <p className="rounded-2xl bg-inset px-3 py-4 text-center text-sm font-medium text-muted">{t.plan.emptyDay}</p>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <div key={session.id} className="space-y-3 rounded-2xl border border-line bg-inset/45 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="kh-input min-w-[8rem] flex-1 !bg-card"
                  data-size="sm"
                  value={session.name}
                  onChange={(e) => patchSession(session.id, { name: e.target.value })}
                  aria-label={t.plan.sessionName}
                  maxLength={50}
                />
                <Stepper
                  value={session.durationMinutes}
                  onChange={(durationMinutes) => patchSession(session.id, { durationMinutes })}
                  step={15}
                  min={15}
                  max={480}
                  suffix={t.common.min}
                  label={t.plan.sessionDuration}
                />
                <button
                  type="button"
                  className="kh-mini-btn pressable !text-fail-accent"
                  onClick={() => void removeSession(session)}
                  aria-label={t.common.delete}
                >
                  <Trash2 size={16} />
                </button>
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
                        aria-label={`${code(ap)} · ${apparatusName(ap)}`}
                        title={apparatusName(ap)}
                        onClick={() => void toggleApparatusBlock(session, ap)}
                      >
                        {code(ap)}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="kh-chip pressable"
                    data-tone="COND"
                    aria-pressed={session.blocks.some((b) => b.kind === 'CONDITIONING')}
                    onClick={() => void toggleConditioningBlock(session)}
                  >
                    <Dumbbell size={14} /> {t.cond.dockLabel}
                  </button>
                  <button
                    type="button"
                    className="kh-chip pressable"
                    data-tone="DAILY"
                    onClick={() => addChecklistBlock(session, 'WARMUP')}
                  >
                    <Plus size={14} /> {t.plan.WARMUP}
                  </button>
                  <button
                    type="button"
                    className="kh-chip pressable"
                    data-tone="OK"
                    onClick={() => addChecklistBlock(session, 'REHAB')}
                  >
                    <Plus size={14} /> {t.plan.REHAB}
                  </button>
                  <button
                    type="button"
                    className="kh-chip pressable"
                    data-tone="NEUTRAL"
                    onClick={() => addChecklistBlock(session, 'OTHER')}
                  >
                    <Plus size={14} /> {t.plan.OTHER}
                  </button>
                </div>
              </div>

              <SessionBlocks
                session={session}
                allBlockIdsInDay={allBlockIdsInDay}
                expandedBlockId={expandedBlockId}
                onToggleBlock={onToggleBlock}
                onUpdateBlocks={(blocks) => patchSession(session.id, { blocks })}
                onCopyPastApparatus={onCopyPastApparatus
                  ? (ap, blockId) => onCopyPastApparatus(ap, session.id, blockId)
                  : undefined}
                onNextBlock={onNextBlock}
                onFinishDay={onFinishDay}
                registerBlockEl={registerBlockEl}
                showTickWholeBlock={showTickWholeBlock}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export type { TargetCountMode };
