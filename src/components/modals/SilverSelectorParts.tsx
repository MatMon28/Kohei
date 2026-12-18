import { ArrowUpRight } from 'lucide-react';
import { memo, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import type { Apparatus, SilverBaseLevel, SilverSkillMeta, Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { Modal } from '../common/Modal';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';
import { SplitColBadge } from '../common/SplitColBadge';

export type SilverTier = 'BASE' | 'AVANZATO';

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

/** Neutral split "Blocco A|B" monogram + value badge for Silver Column A vs. Column B. */
export function SilverColBadge({
  column,
  value,
  rowPrefix,
  ariaLabel,
}: {
  column: 'A' | 'B';
  value: string;
  rowPrefix?: string;
  ariaLabel?: string;
}) {
  const rightText = rowPrefix ? (value ? `${rowPrefix} · ${value}` : rowPrefix) : value;

  return (
    <SplitColBadge
      tag={column}
      value={rightText}
      highlighted={column === 'B'}
      ariaLabel={ariaLabel}
    />
  );
}

/** Grouped Silver cell card showing "o" alternatives separated by an "oppure" divider. */
export const SilverSkillCard = memo(function SilverSkillCard({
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
      className={`kh-cv-card flex flex-col overflow-hidden rounded-[var(--inner-radius)] border-2 bg-card transition-colors ${
        count > 0 ? 'border-tone-border' : 'border-line'
      }`}
    >
      <div
        className="flex flex-1 cursor-pointer flex-col gap-2 p-3"
        onClick={() => onOpenDetail(skill.id, count)}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold tabular-nums text-muted">
            {meta ? meta.baseLevel : skill.codeNumber}
          </span>
          <div className="flex items-center gap-1.5">
            {meta && (
              <SilverColBadge
                column={meta.column}
                value={valueLabel}
                ariaLabel={fmt(t.selector.silverCol, { col: meta.column })}
              />
            )}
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

        {meta && (
          <div className="pt-0.5 text-[0.75rem] font-bold text-muted">
            {silverRoleLabel(meta.role, t)}
          </div>
        )}
      </div>

      <SelectorActionBar
        mode={mode}
        count={count}
        onAdd={() => onAdd(skill.id)}
        onRemove={() => onRemove(skill.id)}
      />
    </div>
  );
});

/** Compact skippable picker for Silver cells that offer 2–3 "oppure" alternatives. */
export function SilverOptionPickerModal({
  skill,
  onSelect,
  onClose,
}: {
  skill: Skill;
  onSelect: (alternativeIndex?: number) => void;
  onClose: () => void;
}) {
  const { t, lang } = useApp();
  const meta = skill.silverMeta;
  const goldMeta = skill.goldBaseMeta ?? skill.goldAvanzatoMeta;
  const alternatives = meta?.alternatives ?? goldMeta?.alternatives ?? [];
  const valueLabel = skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : '';
  const eyebrow = meta
    ? `${meta.baseLevel} · ${fmt(t.selector.silverCol, { col: meta.column })}${valueLabel ? ` · ${valueLabel}` : ''}`
    : goldMeta
      ? `${skill.codeNumber ?? ''}${valueLabel ? ` · ${valueLabel}` : ''}`
      : undefined;

  return (
    <Modal
      fitContent
      tone={skill.apparatus}
      title={t.selector.pickAlternativeTitle}
      eyebrow={eyebrow}
      onBack={onClose}
      onClose={onClose}
      footer={(
        <button
          type="button"
          className="kh-btn pressable w-full"
          onClick={() => onSelect(undefined)}
        >
          {t.selector.skipAlternative}
        </button>
      )}
    >
      <div className="space-y-2">
        {alternatives.map((alt, idx) => (
          <button
            key={`${skill.id}-opt-${idx}`}
            type="button"
            data-tone={skill.apparatus}
            onClick={() => onSelect(idx)}
            className="pressable flex w-full items-center gap-3 rounded-[var(--inner-radius)] border-2 border-line bg-inset px-3.5 py-3 text-left text-[0.875rem] font-semibold leading-snug text-ink transition-colors hover:border-tone-border hover:bg-hover"
          >
            <span className="flex size-6 flex-none items-center justify-center rounded-full bg-card text-xs font-extrabold tabular-nums text-muted">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 break-words whitespace-normal">{alt}</span>
          </button>
        ))}
      </div>
    </Modal>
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

  const { sortedGroups, showLevelInHeader } = useMemo(() => {
    const distinctLevels = new Set(skills.map((s) => s.silverMeta?.baseLevel).filter(Boolean));
    const multiLevel = distinctLevels.size > 1;
    const groups = new Map<string, { baseLevel: SilverBaseLevel; row: number; role: SilverSkillMeta['role']; items: Skill[] }>();
    for (const skill of skills) {
      const meta = skill.silverMeta;
      if (!meta) continue;
      const key = multiLevel ? `${meta.baseLevel}-${meta.row}` : String(meta.row);
      let group = groups.get(key);
      if (!group) {
        group = { baseLevel: meta.baseLevel, row: meta.row, role: meta.role, items: [] };
        groups.set(key, group);
      }
      group.items.push(skill);
    }
    for (const group of groups.values()) {
      group.items.sort((a, b) => (a.silverMeta?.column ?? 'A').localeCompare(b.silverMeta?.column ?? 'A'));
    }
    const levelOrder: Record<SilverBaseLevel, number> = { LA: 0, LB: 1, LC: 2, LD: 3, LE: 4 };
    const sorted = [...groups.values()].sort(
      (a, b) => levelOrder[a.baseLevel] - levelOrder[b.baseLevel] || a.row - b.row,
    );
    return { sortedGroups: sorted, showLevelInHeader: multiLevel };
  }, [skills]);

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
            {group.items.map((skill) => (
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
