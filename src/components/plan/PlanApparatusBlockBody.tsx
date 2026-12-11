import { Copy, Trash2, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import { ENVIRONMENTS, ROUTINE_TYPES } from '../../data/apparatus';
import type {
  PlannedBlock, PlannedRoutineTarget, PlannedSkillTarget, TargetCountMode,
} from '../../types';
import { formatMinutes } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { ChipChoice, Segmented, Stepper } from '../common/Controls';
import { SearchPicker } from '../common/SearchPicker';
import { DurationKeypadModal } from '../common/TimeKeypadModal';
import { useTargetItems } from '../common/targetItems';

type ApparatusBlock = Extract<PlannedBlock, { kind: 'APPARATUS' }>;

export function PlanApparatusBlockBody({
  block,
  onChange,
  onDelete,
  onCopyPastApparatus,
}: {
  block: ApparatusBlock;
  onChange: (next: ApparatusBlock) => void;
  onDelete: () => void;
  onCopyPastApparatus?: () => void;
}): ReactElement {
  const { state, t, code, apparatusName, resolveSkill, skillName } = useApp();
  const isVT = block.apparatus === 'VT';
  const items = useTargetItems(block.apparatus);
  const [durationKeypadOpen, setDurationKeypadOpen] = useState(false);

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

  const durationLabel = `${apparatusName(block.apparatus)} ${t.plan.plannedMinutes}`;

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
            displayValue={(
              <button
                type="button"
                className="pressable rounded-lg px-1.5 py-0.5 hover:bg-hover"
                onClick={() => setDurationKeypadOpen(true)}
                aria-label={durationLabel}
              >
                {formatMinutes(block.minutes)}
              </button>
            )}
            label={durationLabel}
          />
        </div>
        <div className="flex items-center gap-1.5">
          {onCopyPastApparatus && (
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onCopyPastApparatus}>
              <Copy size={14} /> {fmt(t.plan.copyApFromPast, { code: code(block.apparatus) })}
            </button>
          )}
          <button type="button" className="kh-mini-btn pressable" onClick={onDelete} aria-label={t.common.remove} title={t.common.remove}>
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
                <ChipChoice
                  value={st.environmentTag}
                  onChange={(environmentTag) => patchSkill(st.id, { environmentTag })}
                  label={t.env.title}
                  tone={block.apparatus}
                  options={ENVIRONMENTS.map((env) => ({ value: env, label: t.env[env] }))}
                />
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

      {durationKeypadOpen && (
        <DurationKeypadModal
          title={durationLabel}
          initialMinutes={block.minutes}
          min={5}
          max={240}
          tone={block.apparatus}
          onSave={(minutes) => onChange({ ...block, minutes })}
          onClose={() => setDurationKeypadOpen(false)}
        />
      )}
    </div>
  );
}
