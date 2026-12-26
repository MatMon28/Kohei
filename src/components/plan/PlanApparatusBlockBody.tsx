import { Clock, Copy, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type { PlannedBlock } from '../../types';
import { formatMinutes } from '../../utils/dates';
import {
  applyPlanItemsToAthleteBlock,
  athleteBlockToPlanItems,
  collectAthleteRecentPlanSuggestions,
  type PlanItemKind,
  type PlanItemSuggestion,
} from '../../utils/planItems';
import { fmt } from '../../utils/search';
import { PlanItemsEditor } from '../common/PlanItemsEditor';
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
  const { state, t, code, apparatusName } = useApp();
  const isVT = block.apparatus === 'VT';
  const targetItems = useTargetItems(block.apparatus);
  const [durationKeypadOpen, setDurationKeypadOpen] = useState(false);

  const editorItems = useMemo(() => athleteBlockToPlanItems(block), [block]);

  const suggestionsByKind = useMemo<Record<PlanItemKind, PlanItemSuggestion[]>>(() => {
    const recentRoutines = collectAthleteRecentPlanSuggestions(state.dayPlans, block.apparatus, 'ROUTINE');
    const savedRoutineSource = isVT ? targetItems.vaults : targetItems.routines;
    const savedRoutineByNorm = new Map(savedRoutineSource.map((r) => [r.label.trim().toLowerCase(), r]));
    const routineSeen = new Set<string>();
    const routineSuggestions: PlanItemSuggestion[] = [];

    for (const recent of recentRoutines) {
      const norm = recent.text.trim().toLowerCase();
      routineSeen.add(norm);
      const saved = savedRoutineByNorm.get(norm);
      routineSuggestions.push({
        ...recent,
        routineId: recent.routineId ?? saved?.id,
        isPersonal: true,
      });
    }
    for (const saved of savedRoutineSource) {
      const norm = saved.label.trim().toLowerCase();
      if (routineSeen.has(norm)) continue;
      routineSeen.add(norm);
      routineSuggestions.push({
        key: `saved-routine:${saved.id}`,
        kind: 'ROUTINE',
        text: saved.label,
        target: 1,
        countMode: 'ATTEMPTS',
        length: isVT ? undefined : 'FULL',
        routineId: saved.id,
        isPersonal: true,
      });
    }

    const recentSkills = collectAthleteRecentPlanSuggestions(state.dayPlans, block.apparatus, 'SKILL');
    const savedSkillByNorm = new Map(targetItems.skills.map((sk) => [sk.label.trim().toLowerCase(), sk]));
    const skillSeen = new Set<string>();
    const skillSuggestions: PlanItemSuggestion[] = [];

    for (const recent of recentSkills) {
      const norm = recent.text.trim().toLowerCase();
      skillSeen.add(norm);
      const saved = savedSkillByNorm.get(norm);
      skillSuggestions.push({
        ...recent,
        skillId: recent.skillId ?? saved?.id,
        alt: saved?.alt,
        codeNumber: saved?.codeNumber,
        eponym: saved?.eponym,
        difficultyValue: saved?.difficultyValue,
        isPersonal: true,
      });
    }
    for (const saved of targetItems.skills) {
      const norm = saved.label.trim().toLowerCase();
      if (skillSeen.has(norm)) continue;
      skillSeen.add(norm);
      skillSuggestions.push({
        key: `saved-skill:${saved.id}`,
        kind: 'SKILL',
        text: saved.label,
        alt: saved.alt,
        sub: typeof saved.sub === 'string' ? saved.sub : undefined,
        target: 3,
        countMode: 'ATTEMPTS',
        skillId: saved.id,
        codeNumber: saved.codeNumber,
        eponym: saved.eponym,
        difficultyValue: saved.difficultyValue,
        isPersonal: saved.isPersonal,
      });
    }

    const noteSuggestions = collectAthleteRecentPlanSuggestions(state.dayPlans, block.apparatus, 'NOTE');

    return {
      ROUTINE: routineSuggestions,
      SKILL: skillSuggestions,
      NOTE: noteSuggestions,
    };
  }, [state.dayPlans, block.apparatus, isVT, targetItems.routines, targetItems.vaults, targetItems.skills]);

  const durationLabel = `${apparatusName(block.apparatus)} ${t.plan.plannedMinutes}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">{t.plan.plannedMinutes}</span>
          <button
            type="button"
            className="kh-btn pressable tabular-nums"
            data-size="sm"
            data-tone={block.apparatus}
            onClick={() => setDurationKeypadOpen(true)}
            aria-label={durationLabel}
          >
            <Clock size={14} /> {formatMinutes(block.minutes, t.common.min)}
          </button>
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

      <PlanItemsEditor
        items={editorItems}
        apparatus={block.apparatus}
        tone={block.apparatus}
        suggestionsByKind={suggestionsByKind}
        onChange={(nextItems) => onChange(applyPlanItemsToAthleteBlock(block, nextItems))}
      />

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
