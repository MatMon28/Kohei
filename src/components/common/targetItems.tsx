import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import { effectiveDScore } from '../../engine/dscore';
import type { Apparatus, Routine, Skill } from '../../types';
import { lastLoggedByTarget } from '../../utils/attempts';
import { computeAthleteDifficultyProfile, fmt, formatScore } from '../../utils/search';
import type { PickerItem } from './SearchPicker';
import { ShorthandSymbol } from './ShorthandSymbol';

const later = (a: string, b: string | undefined) => (b && b > a ? b : a);

/**
 * Vault group label: the group number only in tight rows, number + name when the row is wide enough
 * (container query on the nearest tile / card, see .kh-vg-name in cards.css). `full` always shows the name.
 */
export function VaultGroupLabel({ group, full }: { group: number | undefined; full?: boolean }) {
  const { lang } = useApp();
  if (!group) return null;
  const name = VAULT_GROUPS.find((entry) => entry.group === group)?.name[lang];
  return (
    <span className="whitespace-nowrap" title={name}>
      {ROMAN[group]}{name ? <span className={full ? undefined : 'kh-vg-name'}> · {name}</span> : null}
    </span>
  );
}

/** Picker items for the skills / routines / saved vaults / CoP vaults of one apparatus. */
export function useTargetItems(apparatus: Apparatus) {
  const { state, lang, t, skillName, allSkills, resolveSkill } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const category = state.profile?.category ?? 'SENIOR';
  const lastLogged = lastLoggedByTarget(state);

  const personalIds = useMemo(() => {
    const ids = new Set<string>(state.skills.map((s) => s.id));
    for (const ls of state.learningSkills) ids.add(ls.skillId);
    for (const a of state.skillAttempts) ids.add(a.skillId);
    return ids;
  }, [state.skills, state.learningSkills, state.skillAttempts]);

  const typicalDV = useMemo(
    () => computeAthleteDifficultyProfile(state, resolveSkill, apparatus),
    [state, resolveSkill, apparatus],
  );

  const toSkillItem = (skill: Skill): PickerItem => {
    const status = state.learningSkills.find((entry) => entry.skillId === skill.id)?.status;
    const subParts = [skill.codeNumber, skill.eponym, status ? t.status[status] : undefined].filter(Boolean).join(' · ');
    return {
      id: skill.id,
      label: skillName(skill),
      alt: [skill.nameEn, skill.nameIt].filter(Boolean).join(' '),
      sub: subParts || undefined,
      codeNumber: skill.codeNumber,
      eponym: skill.eponym,
      difficultyValue: skill.difficultyValue,
      isPersonal: personalIds.has(skill.id),
      leading: <ShorthandSymbol skill={skill} size={34} />,
      trailing: skill.difficultyValue !== undefined
        ? <span className="kh-tag flex-none tabular-nums" data-tone={skill.apparatus}>{formatScore(skill.difficultyValue, lang, skill.apparatus === 'VT' ? 2 : undefined)}</span>
        : undefined,
      recency: later(skill.createdAt, lastLogged.get(skill.id)),
    };
  };

  const skills: PickerItem[] = allSkills
    .filter((skill) => skill.apparatus === apparatus && skill.discipline === discipline)
    .map(toSkillItem);

  const copVaults: PickerItem[] = allSkills
    .filter((skill) => skill.apparatus === 'VT' && skill.discipline === discipline)
    .map(toSkillItem);

  const routineItem = (routine: Routine): PickerItem => {
    const d = effectiveDScore(routine, allSkills, { discipline, category });
    return {
      id: routine.id,
      label: routine.name,
      sub: routine.isVault
        ? <>{routine.vaultGroup ? <>{t.routinesTab.group} <VaultGroupLabel group={routine.vaultGroup} full /></> : null}{d !== undefined ? ` · D ${formatScore(d, lang)}` : ''}</>
        : [fmt(t.routinesTab.elementCount, { n: routine.slots.length }), d !== undefined ? `D ${formatScore(d, lang)}` : undefined].filter(Boolean).join(' · '),
      isPersonal: true,
      recency: later(routine.updatedAt, lastLogged.get(routine.id)),
    };
  };

  const usable = state.routines.filter((routine) => routine.apparatus === apparatus && routine.discipline === discipline && !routine.isArchived);
  const routines = usable.filter((routine) => !routine.isVault).map(routineItem);
  const vaults = usable.filter((routine) => routine.isVault).map(routineItem);

  return { skills, copVaults, routines, vaults, typicalDV };
}
