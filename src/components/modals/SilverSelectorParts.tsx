import { ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatSilverLevelLabel, SILVER_BASE_LEVELS } from '../../data/silverCatalog';
import type { Apparatus, SilverBaseLevel, SilverLevelId, SilverSkillMeta, Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { Segmented } from '../common/Controls';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';

export type SilverRoutineSource = 'PINNED' | 'OTHER_SILVER' | 'COP' | 'CUSTOM';
export type SkillsCatalogSource = 'COP' | 'SILVER' | 'ALL';

/** Source switcher bar for Silver routine mode (Level / Other Silver / CoP / Custom) or WAG+IT Skills mode (CoP / Silver / All). */
export function SilverSourceControls({
  apparatus,
  isSilverRoutine,
  silverLevel,
  silverRoutineSource,
  onChangeRoutineSource,
  canBrowseSilverInSkills,
  skillsCatalogSource,
  onChangeSkillsSource,
}: {
  apparatus: Apparatus;
  isSilverRoutine: boolean;
  silverLevel?: SilverLevelId;
  silverRoutineSource: SilverRoutineSource;
  onChangeRoutineSource: (src: SilverRoutineSource) => void;
  canBrowseSilverInSkills: boolean;
  skillsCatalogSource: SkillsCatalogSource;
  onChangeSkillsSource: (src: SkillsCatalogSource) => void;
}) {
  const { t } = useApp();

  if (isSilverRoutine && silverLevel) {
    return (
      <div role="group" aria-label={t.silverDscore.trackField} className="flex flex-wrap gap-1.5">
        {(
          [
            ['PINNED', fmt(t.selector.silverSourcePinned, { level: formatSilverLevelLabel(silverLevel) })],
            ['OTHER_SILVER', t.selector.silverSourceOther],
            ['COP', t.selector.silverSourceCop],
            ['CUSTOM', t.selector.silverSourceCustom],
          ] as Array<[SilverRoutineSource, string]>
        ).map(([src, label]) => (
          <button
            key={src}
            type="button"
            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs font-extrabold"
            data-tone={apparatus}
            aria-pressed={silverRoutineSource === src}
            onClick={() => onChangeRoutineSource(src)}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }

  if (canBrowseSilverInSkills) {
    return (
      <Segmented
        value={skillsCatalogSource}
        label={t.silver.program}
        onChange={onChangeSkillsSource}
        options={[
          { value: 'COP', label: t.selector.catalogCop },
          { value: 'SILVER', label: t.selector.catalogSilver },
          { value: 'ALL', label: t.selector.catalogAll },
        ]}
      />
    );
  }

  return null;
}

export function silverRoleLabel(
  role: SilverSkillMeta['role'],
  t: ReturnType<typeof useApp>['t'],
): string {
  switch (role) {
    case 'ARTISTIC': return t.selector.silverRoleArtistic;
    case 'ACRO': return t.selector.silverRoleAcro;
    case 'DISMOUNT': return t.selector.silverRoleDismount;
    case 'ELEMENT': return t.selector.silverRoleElement;
    case 'VAULT': return t.selector.silverRoleVault;
  }
}

/** Grouped Silver cell card showing "o" alternatives separated by an "oppure" divider. */
export function SilverSkillCard({
  skill,
  apparatus,
  mode,
  count,
  onOpenDetail,
  onAdd,
  onRemove,
}: {
  skill: Skill;
  apparatus: Apparatus;
  mode: SelectorMode;
  count: number;
  onOpenDetail: (skillId: string, count: number) => void;
  onAdd: (skillId: string) => void;
  onRemove: (skillId: string) => void;
}) {
  const { t, lang } = useApp();
  const meta = skill.silverMeta;
  const alternatives = meta?.alternatives ?? [skill.nameIt ?? skill.nameEn];
  const hasMultipleAlts = alternatives.length > 1;
  const valueLabel = skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : '';

  return (
    <div
      data-tone={apparatus}
      className={`flex flex-col overflow-hidden rounded-[var(--inner-radius)] border-2 bg-card transition-colors ${
        count > 0 ? 'border-tone-border' : 'border-line'
      }`}
    >
      <div
        className="flex flex-1 cursor-pointer flex-col gap-2 p-3"
        onClick={() => onOpenDetail(skill.id, count)}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-extrabold tabular-nums text-muted">
            {meta
              ? `${meta.baseLevel} · R${meta.row} · ${fmt(t.selector.silverCol, { col: meta.column })}`
              : skill.codeNumber}
          </span>
          {valueLabel && (
            <span className="kh-tag flex-none !h-6 !px-2 !text-xs !font-black tabular-nums" data-tone={apparatus}>
              {valueLabel}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          {hasMultipleAlts ? (
            alternatives.map((alt, idx) => (
              <div key={`${skill.id}-alt-${idx}`}>
                {idx > 0 && (
                  <div className="my-1 flex items-center gap-2">
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                      {t.selector.silverOrDivider}
                    </span>
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                  </div>
                )}
                <div className="text-[0.8125rem] font-semibold leading-snug break-words whitespace-normal text-ink">
                  {alt}
                </div>
              </div>
            ))
          ) : (
            <div className="text-[0.8125rem] font-semibold leading-snug break-words whitespace-normal text-ink">
              {skill.nameIt ?? skill.nameEn}
            </div>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="text-[0.75rem] font-bold text-muted">
            {meta ? silverRoleLabel(meta.role, t) : ''}
          </span>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            aria-label={t.selector.viewDetails}
            title={t.selector.viewDetails}
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail(skill.id, count);
            }}
          >
            <ArrowUpRight size={16} />
          </button>
        </div>
      </div>

      <SelectorActionBar
        mode={mode}
        count={count}
        onAdd={() => onAdd(skill.id)}
        onRemove={() => onRemove(skill.id)}
      />
    </div>
  );
}

/** Optional LA–LD sheet filter strip used when browsing Silver skills across levels. */
export function SilverBaseLevelChips({
  apparatus,
  selected,
  onSelect,
  excludeBase,
}: {
  apparatus: Apparatus;
  selected: SilverBaseLevel | 'ALL';
  onSelect: (lvl: SilverBaseLevel | 'ALL') => void;
  excludeBase?: SilverBaseLevel;
}) {
  const { t } = useApp();
  const levels = excludeBase
    ? SILVER_BASE_LEVELS.filter((lvl) => lvl !== excludeBase)
    : SILVER_BASE_LEVELS;

  return (
    <div role="group" aria-label={t.silver.sheet} className="flex flex-wrap gap-1.5">
      <button
        type="button"
        className="kh-chip pressable !min-h-8 !px-2.5 !text-xs font-extrabold"
        data-tone={apparatus}
        aria-pressed={selected === 'ALL'}
        onClick={() => onSelect('ALL')}
      >
        {t.common.all}
      </button>
      {levels.map((lvl) => (
        <button
          key={lvl}
          type="button"
          className="kh-chip pressable !min-h-8 !px-2.5 !text-xs font-extrabold"
          data-tone={apparatus}
          aria-pressed={selected === lvl}
          onClick={() => onSelect(lvl)}
        >
          {lvl}
        </button>
      ))}
    </div>
  );
}

/** Displays Silver skills grouped by Row (Riga 1–8) with row-role labels (Artistica / Acrobatica / Uscita). */
export function SilverRowGroupedList({
  skills,
  apparatus,
  mode,
  selectedCounts,
  onOpenDetail,
  onAdd,
  onRemove,
}: {
  skills: readonly Skill[];
  apparatus: Apparatus;
  mode: SelectorMode;
  selectedCounts: Map<string, number>;
  onOpenDetail: (skillId: string, count: number) => void;
  onAdd: (skillId: string) => void;
  onRemove: (skillId: string) => void;
}) {
  const { t } = useApp();

  // Group by (baseLevel, row) when multiple levels are present, or simply by row when single level.
  const distinctLevels = new Set(skills.map((s) => s.silverMeta?.baseLevel).filter(Boolean));
  const showLevelInHeader = distinctLevels.size > 1;

  const groups = new Map<string, { baseLevel: SilverBaseLevel; row: number; role: SilverSkillMeta['role']; items: Skill[] }>();
  for (const skill of skills) {
    const meta = skill.silverMeta;
    if (!meta) continue;
    const key = showLevelInHeader ? `${meta.baseLevel}-${meta.row}` : String(meta.row);
    let group = groups.get(key);
    if (!group) {
      group = { baseLevel: meta.baseLevel, row: meta.row, role: meta.role, items: [] };
      groups.set(key, group);
    }
    group.items.push(skill);
  }

  const levelOrder: Record<SilverBaseLevel, number> = { LA: 0, LB: 1, LC: 2, LD: 3 };
  const sortedGroups = [...groups.values()].sort(
    (a, b) => levelOrder[a.baseLevel] - levelOrder[b.baseLevel] || a.row - b.row,
  );

  return (
    <div className="space-y-4">
      {sortedGroups.map((group) => (
        <section key={`${group.baseLevel}-${group.row}`} className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">
              {showLevelInHeader ? `${group.baseLevel} · ` : ''}
              {fmt(t.selector.silverRow, { n: group.row })}
            </h4>
            <span className="kh-tag !h-5 !px-2 !text-[11px] font-bold">
              {silverRoleLabel(group.role, t)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {group.items
              .sort((a, b) => (a.silverMeta?.column ?? 'A').localeCompare(b.silverMeta?.column ?? 'A'))
              .map((skill) => (
                <SilverSkillCard
                  key={skill.id}
                  skill={skill}
                  apparatus={apparatus}
                  mode={mode}
                  count={selectedCounts.get(skill.id) ?? 0}
                  onOpenDetail={onOpenDetail}
                  onAdd={onAdd}
                  onRemove={onRemove}
                />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
