import type { Routine, Skill } from '../types';

export interface PlanNameResolvers {
  resolveRoutineName: (id: string) => string | undefined;
  resolveSkillName: (id: string) => string[] | undefined;
}

export function createPlanNameResolvers(
  routines: readonly Routine[],
  resolveSkill: (id: string) => Skill | undefined,
  skillName: (skill: Skill) => string,
): PlanNameResolvers {
  const routineNames = new Map(routines.map((r) => [r.id, r.name]));

  return {
    resolveRoutineName: (id: string) => routineNames.get(id),
    resolveSkillName: (id: string) => {
      const sk = resolveSkill(id);
      if (!sk) return undefined;
      return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
    },
  };
}
