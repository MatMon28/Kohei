import { ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Apparatus, Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';

/** Neutral split badge for FGI Gold Base / Gold Avanzato cells (column or value + flags). */
export function GoldColBadge({
  tag,
  value,
  highlighted = false,
}: {
  tag: string;
  value: string;
  highlighted?: boolean;
}) {
  return (
    <span
      className={`inline-flex flex-none items-stretch overflow-hidden rounded-lg border-[1.5px] text-xs leading-none tabular-nums ${
        highlighted ? 'border-ink' : 'border-line'
      }`}
    >
      <span
        className={
          highlighted
            ? 'grid min-h-6 min-w-6 place-items-center bg-ink px-1.5 font-black text-on-ink'
            : 'grid min-h-6 min-w-6 place-items-center bg-inset px-1.5 font-black text-muted'
        }
      >
        {tag}
      </span>
      {value && (
        <span
          className={
            highlighted
              ? 'grid min-h-6 place-items-center bg-inset px-2 font-black text-ink'
              : 'grid min-h-6 place-items-center bg-card px-2 font-bold text-muted'
          }
        >
          {value}
        </span>
      )}
    </span>
  );
}

/** Card for a Gold Base or Gold Avanzato cell inside ElementSelectorModal. */
export function GoldSkillCard({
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
  const baseMeta = skill.goldBaseMeta;
  const avzMeta = skill.goldAvanzatoMeta;
  const alternatives = baseMeta?.alternatives ?? avzMeta?.alternatives ?? [skill.nameIt ?? skill.nameEn];
  const hasMultipleAlts = alternatives.length > 1;
  const valueLabel = skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : '';
  const badgeTag = avzMeta ? avzMeta.column : `R${baseMeta?.row ?? 1}`;
  const highlighted = Boolean(avzMeta?.isGrey || avzMeta?.hasBonusB || baseMeta?.isMandatory);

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
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-xs font-extrabold tabular-nums text-muted">
              {baseMeta ? baseMeta.level : avzMeta?.tierGroup === 'L1_L2' ? 'L1–2' : avzMeta?.tierGroup === 'L3_L5' ? 'L3–5' : skill.codeNumber}
            </span>
            {baseMeta?.isMandatory && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone={apparatus}>{t.selector.goldMandatory}</span>
            )}
            {avzMeta?.isGrey && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]">{t.selector.goldGrey}</span>
            )}
            {avzMeta?.hasBonusB && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone={apparatus}>{t.selector.goldBonusB}</span>
            )}
            {avzMeta?.isNotaA && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]">{t.selector.goldNotaA}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <GoldColBadge tag={badgeTag} value={valueLabel} highlighted={highlighted} />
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

/** Displays Gold Base or Gold Avanzato skills grouped by Row (Riga 1–10). */
export function GoldRowGroupedList({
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

  const groups = new Map<number, { row: number; subtitle: string; isMandatory: boolean; isEc: boolean; items: Skill[] }>();
  for (const skill of skills) {
    const row = skill.goldBaseMeta?.row ?? skill.goldAvanzatoMeta?.row;
    if (row === undefined) continue;
    let group = groups.get(row);
    if (!group) {
      group = {
        row,
        subtitle: skill.goldAvanzatoMeta?.rowLabel ?? '',
        isMandatory: Boolean(skill.goldBaseMeta?.isMandatory),
        isEc: Boolean(skill.goldAvanzatoMeta?.isEcRow),
        items: [],
      };
      groups.set(row, group);
    }
    group.items.push(skill);
  }

  const sortedGroups = [...groups.values()].sort((a, b) => a.row - b.row);

  return (
    <div className="space-y-4">
      {sortedGroups.map((group) => (
        <section key={group.row} className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">
              {fmt(t.selector.silverRow, { n: group.row })}
              {group.subtitle ? ` · ${group.subtitle}` : ''}
            </h4>
            <div className="flex items-center gap-1">
              {group.isMandatory && (
                <span className="kh-tag !h-5 !px-2 !text-[11px] font-bold" data-tone={apparatus}>
                  {t.selector.goldMandatory}
                </span>
              )}
              {group.isEc && (
                <span className="kh-tag !h-5 !px-2 !text-[11px] font-bold">
                  EC +0,50
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {group.items
              .sort((a, b) => (a.difficultyValue ?? 0) - (b.difficultyValue ?? 0))
              .map((skill) => (
                <GoldSkillCard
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
