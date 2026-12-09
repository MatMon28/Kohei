import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ensureLearningSkill } from '../../context/actions';
import type { Apparatus } from '../../types';
import { uid } from '../../utils/ids';
import { ElementSelectorModal } from './ElementSelectorModal';

/**
 * Visual CoP 2025-2028 Element Selector for one apparatus with group/difficulty filters
 * and instant add/remove from the athlete's working skills list.
 */
export function CopBrowserModal({ apparatus, onClose }: { apparatus: Apparatus; onClose: () => void }) {
  const { state, mutate, resolveSkill, openModal } = useApp();

  const selectedCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of state.skills) counts.set(s.id, 1);
    for (const ls of state.learningSkills) counts.set(ls.skillId, 1);
    for (const sa of state.skillAttempts) counts.set(sa.skillId, 1);
    return counts;
  }, [state.skills, state.learningSkills, state.skillAttempts]);

  const onAdd = (skillId: string, selectedAlternativeIndex?: number) => {
    const learningId = uid();
    mutate((s) => ensureLearningSkill(s, skillId, learningId, selectedAlternativeIndex));
  };

  const onRemove = (skillId: string) => {
    const skill = resolveSkill(skillId);
    const hasAttempts = state.skillAttempts.some((a) => a.skillId === skillId);
    if ((skill?.source === 'COP_2025_2028' || skill?.source === 'FGI_SILVER_2026') && !hasAttempts) {
      mutate((s) => ({
        ...s,
        learningSkills: s.learningSkills.filter((ls) => ls.skillId !== skillId),
      }));
    } else {
      openModal({ type: 'skillDetail', skillId, stacked: true });
    }
  };

  return (
    <ElementSelectorModal
      mode="skills"
      apparatus={apparatus}
      selectedCounts={selectedCounts}
      onAdd={onAdd}
      onRemove={onRemove}
      onCreateCustom={(typed) => openModal({ type: 'skill', apparatus, name: typed, stacked: true })}
      onClose={onClose}
    />
  );
}
