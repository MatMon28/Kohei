import { ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import { useApp } from '../../context/AppContext';
import { effectiveDScore } from '../../engine/dscore';
import type { Apparatus, Routine } from '../../types';
import { lastLoggedByTarget } from '../../utils/attempts';
import { fmt, formatScore } from '../../utils/search';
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

/** Picker items for the skills / routines / saved vaults of one apparatus, with their "recent" ordering. */
export function useTargetItems(apparatus: Apparatus) {
  const { state, lang, t, skillName } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const category = state.profile?.category ?? 'SENIOR';
  const lastLogged = lastLoggedByTarget(state);

  const skills: PickerItem[] = state.skills
    .filter((skill) => skill.apparatus === apparatus && skill.discipline === discipline)
    .map((skill) => {
      const status = state.learningSkills.find((entry) => entry.skillId === skill.id)?.status;
      return {
        id: skill.id,
        label: skillName(skill),
        alt: lang === 'it' ? skill.nameEn : skill.nameIt,
        sub: [skill.difficultyLetter, status ? t.status[status] : undefined].filter(Boolean).join(' · ') || undefined,
        leading: <ShorthandSymbol skill={skill} size={34} />,
        recency: later(skill.createdAt, lastLogged.get(skill.id)),
      };
    });

  const routineItem = (routine: Routine): PickerItem => {
    const d = effectiveDScore(routine, state.skills, { discipline, category });
    return {
      id: routine.id,
      label: routine.name,
      sub: routine.isVault
        ? <>{routine.vaultGroup ? <>{t.routinesTab.group} <VaultGroupLabel group={routine.vaultGroup} full /></> : null}{d !== undefined ? ` · D ${formatScore(d, lang)}` : ''}</>
        : [fmt(t.routinesTab.elementCount, { n: routine.slots.length }), d !== undefined ? `D ${formatScore(d, lang)}` : undefined].filter(Boolean).join(' · '),
      recency: later(routine.updatedAt, lastLogged.get(routine.id)),
    };
  };
  const usable = state.routines.filter((routine) => routine.apparatus === apparatus && routine.discipline === discipline && !routine.isArchived);
  const routines = usable.filter((routine) => !routine.isVault).map(routineItem);
  const vaults = usable.filter((routine) => routine.isVault).map(routineItem);

  return { skills, routines, vaults };
}
