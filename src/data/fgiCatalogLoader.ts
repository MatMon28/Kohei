import type { Discipline, Skill } from '../types';

const listCache = new Map<Discipline, Skill[]>();
const skillMapCache = new Map<Discipline, Map<string, Skill>>();
const registeredById = new Map<string, Skill>();
const inflight = new Map<Discipline, Promise<Skill[]>>();
let fgiRevision = 0;

/** Registers skills from an already-evaluated FGI catalog module for synchronous ID lookup. */
export function registerFgiCatalogSkills(skills: readonly Skill[]): void {
  let added = false;
  for (const skill of skills) {
    if (!registeredById.has(skill.id)) {
      registeredById.set(skill.id, skill);
      added = true;
    }
  }
  if (added) fgiRevision += 1;
}

export function getFgiCatalogRevision(): number {
  return fgiRevision;
}

export function getCachedFgiSkills(discipline: Discipline): Skill[] {
  return listCache.get(discipline) ?? [];
}

export function getCachedFgiSkill(skillId: string): Skill | undefined {
  for (const map of skillMapCache.values()) {
    const hit = map.get(skillId);
    if (hit) return hit;
  }
  return registeredById.get(skillId);
}

export async function loadFgiCatalogs(discipline: Discipline): Promise<Skill[]> {
  const cached = listCache.get(discipline);
  if (cached) return cached;

  const existing = inflight.get(discipline);
  if (existing) return existing;

  const promise = (async () => {
    const skills: Skill[] = [];
    if (discipline === 'MAG') {
      const [gamGold, gamSilver] = await Promise.all([
        import('./gamGoldCatalog'),
        import('./gamSilverCatalog'),
      ]);
      skills.push(...gamGold.GAM_GOLD_2026_SKILLS, ...gamSilver.GAM_SILVER_2026_SKILLS);
    } else {
      const [silver, goldBase, goldAvz] = await Promise.all([
        import('./silverCatalog'),
        import('./goldBaseCatalog'),
        import('./goldAvanzatoCatalog'),
      ]);
      skills.push(
        ...silver.SILVER_GAF_2026_SKILLS,
        ...goldBase.GOLD_BASE_GAF_2026_SKILLS,
        ...goldAvz.GOLD_AVANZATO_GAF_2026_SKILLS,
      );
    }
    const byId = new Map<string, Skill>();
    for (const skill of skills) byId.set(skill.id, skill);
    listCache.set(discipline, skills);
    skillMapCache.set(discipline, byId);
    fgiRevision += 1;
    return skills;
  })().finally(() => {
    inflight.delete(discipline);
  });

  inflight.set(discipline, promise);
  return promise;
}
