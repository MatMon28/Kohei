import type { CopCatalogSkill, Discipline, Skill } from '../types';

const cache = new Map<Discipline, CopCatalogSkill[]>();
const skillMapCache = new Map<Discipline, Map<string, Skill>>();
const inflight = new Map<Discipline, Promise<CopCatalogSkill[]>>();
let catalogRevision = 0;

export function getCopCatalogRevision(): number {
  return catalogRevision;
}

export function toSkill(entry: CopCatalogSkill): Skill {
  return {
    id: entry.id,
    source: 'COP_2025_2028',
    discipline: entry.discipline,
    apparatus: entry.apparatus,
    codeNumber: entry.codeNumber,
    elementGroup: entry.elementGroup,
    nameEn: entry.nameEn,
    nameIt: entry.nameIt,
    eponym: entry.eponym,
    difficultyLetter: entry.difficultyLetter,
    difficultyValue: entry.difficultyValue,
    isDismount: entry.isDismount,
    hasLanding: entry.hasLanding,
    shorthandSvgPath: entry.shorthandSvgPath,
    skillImagePath: entry.skillImagePath ?? null,
    ...(entry.skillImageMultiColor ? { skillImageMultiColor: true } : {}),
    copMeta: entry.copMeta,
    tags: [],
    createdAt: '',
  };
}

export function seedCopCatalogCache(discipline: Discipline, entries: CopCatalogSkill[]): void {
  cache.set(discipline, entries);
  const map = new Map<string, Skill>();
  for (const entry of entries) map.set(entry.id, toSkill(entry));
  skillMapCache.set(discipline, map);
  catalogRevision += 1;
}

export function getCachedCopCatalog(discipline: Discipline): CopCatalogSkill[] {
  return cache.get(discipline) ?? [];
}

export function getCachedCopSkill(skillId: string): Skill | undefined {
  for (const map of skillMapCache.values()) {
    const hit = map.get(skillId);
    if (hit) return hit;
  }
  return undefined;
}

export async function loadCopCatalog(discipline: Discipline): Promise<CopCatalogSkill[]> {
  const cached = cache.get(discipline);
  if (cached) return cached;

  const existing = inflight.get(discipline);
  if (existing) return existing;

  const base = import.meta.env.BASE_URL || './';
  const url = `${base.endsWith('/') ? base : `${base}/`}data/cop-${discipline.toLowerCase()}-2025.json`;

  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to load CoP catalog (${res.status})`);
      const data = (await res.json()) as CopCatalogSkill[];
      seedCopCatalogCache(discipline, data);
      return data;
    })
    .catch(() => cache.get(discipline) ?? [])
    .finally(() => {
      inflight.delete(discipline);
    });

  inflight.set(discipline, promise);
  return promise;
}
