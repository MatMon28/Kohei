import { ArrowUpRight, Check, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ROMAN } from '../../data/apparatus';
import { isEccellenzaElementCappedAtC } from '../../data/silverCatalog';
import type { DScoreResult } from '../../engine/dscore';
import type { Apparatus, SilverLevelId, Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { SilverCompositionChips } from '../modals/SilverRoutineParts';
import { ShorthandSymbol } from './ShorthandSymbol';
import { SkillIllustration } from './SkillIllustration';

export type SelectorMode = 'routine' | 'vault' | 'skills';

interface SelectorActionBarProps {
  mode: SelectorMode;
  count: number;
  onAdd: () => void;
  onRemove?: () => void;
  /** Wrap as a standalone rounded bar (used in SkillDetailModal and ImageLightbox). */
  standalone?: boolean;
}

/** Shared Add / Added (+ copy) action bar used by ElementSelectorModal, SkillDetailModal, and ImageLightbox. */
export function SelectorActionBar({ mode, count, onAdd, onRemove, standalone }: SelectorActionBarProps) {
  const { t } = useApp();
  const wrapperClass = standalone
    ? `w-full overflow-hidden rounded-[var(--inner-radius)] border ${count > 0 ? 'border-tone-border' : 'border-line'}`
    : `border-t ${count > 0 ? 'border-tone-border' : 'border-line'}`;

  return (
    <div className={wrapperClass}>
      {count === 0 ? (
        <button
          type="button"
          className="flex min-h-10 w-full items-center justify-center gap-1.5 bg-inset px-3 text-xs font-extrabold text-ink transition-colors hover:bg-hover"
          onClick={onAdd}
        >
          <Plus size={15} strokeWidth={2.8} />
          {mode === 'vault' ? t.selector.selectVault : t.selector.addElement}
        </button>
      ) : (
        <div className="flex items-stretch bg-tone text-tone-ink">
          <button
            type="button"
            className="flex min-h-10 flex-1 items-center justify-center gap-1.5 px-3 text-xs font-extrabold hover:brightness-95"
            onClick={onRemove}
          >
            <Check size={15} strokeWidth={3} />
            {mode === 'routine' && count > 1
              ? fmt(t.selector.addedCount, { n: count })
              : t.selector.added}
          </button>
          {mode === 'routine' && (
            <button
              type="button"
              className="flex w-11 flex-none items-center justify-center border-l border-tone-border hover:brightness-95"
              aria-label={t.selector.addDuplicate}
              title={t.selector.addDuplicate}
              onClick={onAdd}
            >
              <Plus size={16} strokeWidth={2.8} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Standard CoP 2025-2028 / Custom skill card inside ElementSelectorModal. */
export function CopSkillCard({
  skill,
  apparatus,
  mode,
  count,
  eccLevel,
  onConfirmSearch,
  onLightbox,
  onOpenDetail,
  onAdd,
  onRemove,
}: {
  skill: Skill;
  apparatus: Apparatus;
  mode: SelectorMode;
  count: number;
  eccLevel?: SilverLevelId;
  onConfirmSearch: () => void;
  onLightbox: (skill: Skill) => void;
  onOpenDetail: (skillId: string, count: number) => void;
  onAdd: (skillId: string) => void;
  onRemove: (skillId: string) => void;
}) {
  const { t, lang, skillName } = useApp();
  const isVT = apparatus === 'VT';
  const name = skillName(skill);
  const showEponym = Boolean(skill.eponym && skill.eponym !== name);
  const dvBadge = isVT
    ? (skill.difficultyValue !== undefined ? `D ${formatScore(skill.difficultyValue, lang, 2)}` : '')
    : (skill.difficultyLetter && isEccellenzaElementCappedAtC(eccLevel, apparatus, skill.difficultyValue)
        ? `${skill.difficultyLetter} → C`
        : (skill.difficultyLetter ?? ''));

  return (
    <div
      data-tone={apparatus}
      className={`flex flex-col overflow-hidden rounded-[var(--inner-radius)] border-2 bg-card transition-colors ${
        count > 0 ? 'border-tone-border' : 'border-line'
      }`}
    >
      <div
        className="flex flex-1 cursor-pointer flex-col gap-2.5 p-3"
        onClick={() => onOpenDetail(skill.id, count)}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            className="flex-none rounded-xl transition-transform active:scale-95"
            aria-label={t.selector.zoomIllustration}
            onClick={(e) => {
              e.stopPropagation();
              onConfirmSearch();
              onLightbox(skill);
            }}
          >
            <SkillIllustration skill={skill} className="size-20" fallbackSize={64} />
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-bold tabular-nums text-muted">
                {skill.codeNumber ?? (skill.source === 'CUSTOM' ? t.selector.custom : '')}
              </span>
              {dvBadge && (
                <span
                  className={isVT ? 'flex-none font-extrabold tabular-nums text-ink' : 'kh-tag flex-none !text-sm !font-black tabular-nums'}
                  data-tone={isVT ? undefined : apparatus}
                >
                  {dvBadge}
                </span>
              )}
            </div>

            <div className="flex items-start gap-2">
              <ShorthandSymbol skill={skill} size={28} className="mt-0.5 !rounded-lg" />
              <div className="min-w-0 flex-1">
                {showEponym && (
                  <div className="text-[0.875rem] font-extrabold leading-snug break-words whitespace-normal text-ink">
                    {skill.eponym}
                  </div>
                )}
                <div className="text-[0.8125rem] font-semibold leading-snug break-words whitespace-normal text-ink">
                  {name}
                </div>
              </div>
            </div>

            <div className="mt-auto flex items-center justify-between gap-2 pt-1">
              <span className="text-[0.75rem] font-bold text-muted">
                {skill.elementGroup ? fmt(t.selector.groupLabel, { g: ROMAN[skill.elementGroup] }) : ''}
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

/** Sticky footer for ElementSelectorModal across routine, vault, and skills modes. */
export function ElementSelectorFooter({
  mode,
  apparatus,
  totalSelectedCount,
  shownDScore,
  dScoreResult,
  selectedVaultSkill,
  selectedSkillsCount,
  onClose,
}: {
  mode: SelectorMode;
  apparatus: Apparatus;
  totalSelectedCount?: number;
  shownDScore?: number;
  dScoreResult?: DScoreResult;
  selectedVaultSkill?: Skill;
  selectedSkillsCount: number;
  onClose: () => void;
}) {
  const { t, lang, skillName } = useApp();
  const meta = dScoreResult?.fgiMeta;
  const isGamMeta =
    meta &&
    (meta.program === 'GAM_GOLD_A1' ||
      meta.program === 'GAM_GOLD_FREE' ||
      meta.program === 'GAM_SILVER_FREE' ||
      meta.program === 'GAM_SILVER_ECCELLENZA');

  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        {mode === 'routine' ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs">
              <span className="font-bold text-muted tabular-nums">
                {totalSelectedCount === 1
                  ? t.selector.oneElementInRoutine
                  : fmt(t.selector.elementsInRoutine, { n: totalSelectedCount ?? 0 })}
              </span>
              <span className="font-extrabold text-sm tabular-nums text-ink">
                D {formatScore(shownDScore, lang, 2)}
              </span>
            </div>
            {dScoreResult?.silverComposition ? (
              <SilverCompositionChips composition={dScoreResult.silverComposition} apparatus={apparatus} compact />
            ) : isGamMeta && meta ? (
              <div className="flex flex-wrap items-center gap-1">
                <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums" data-tone={apparatus}>
                  {t.gamDscore.veLabel} {formatScore(meta.gamVeTotal ?? 0, lang, 2)}
                </span>
                {(meta.gamBonusTotal ?? 0) > 0 && (
                  <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums" data-tone="OK">
                    +{formatScore(meta.gamBonusTotal!, lang, 2)} {t.gamDscore.bonusTotalLabel}
                  </span>
                )}
                {meta.program === 'GAM_SILVER_ECCELLENZA' && (
                  <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums">
                    {t.dscore.eg} {formatScore(meta.ecTotal ?? 0, lang, 2)}
                  </span>
                )}
              </div>
            ) : meta && meta.program !== 'ECCELLENZA' ? (
              <div className="flex flex-wrap items-center gap-1">
                {meta.mandatoryRows?.map((mr) => (
                  <span key={mr.row} data-tone={mr.satisfied ? 'OK' : 'NEUTRAL'} className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums">
                    {mr.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {fmt(t.goldDscore.mandatoryRow, { n: mr.row })}
                  </span>
                ))}
                {meta.ecRows?.map((ec) => (
                  <span key={ec.row} data-tone={ec.satisfied ? 'OK' : 'NEUTRAL'} className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums">
                    {ec.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {fmt(t.goldDscore.ecRow, { n: ec.row })}
                  </span>
                ))}
              </div>
            ) : dScoreResult?.components ? (
              <div className="flex flex-wrap items-center gap-1">
                {dScoreResult.components.elementGroups.map((g) => (
                  <span
                    key={g.group}
                    data-tone={g.satisfied ? 'OK' : 'NEUTRAL'}
                    className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums"
                  >
                    {g.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {ROMAN[g.group]}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : mode === 'vault' ? (
          <div className="break-words whitespace-normal leading-snug text-xs font-bold text-muted tabular-nums">
            {selectedVaultSkill
              ? `${skillName(selectedVaultSkill)}${selectedVaultSkill.difficultyValue !== undefined ? ` · D ${formatScore(selectedVaultSkill.difficultyValue, lang, 2)}` : ''}`
              : t.common.none}
          </div>
        ) : (
          <div className="text-xs font-bold text-muted tabular-nums">
            {fmt(t.skillsTab.count, { n: selectedSkillsCount })}
          </div>
        )}
      </div>
      <button
        type="button"
        className="kh-btn pressable flex-none"
        data-variant="tone"
        data-tone={apparatus}
        onClick={onClose}
      >
        <Check size={18} strokeWidth={2.8} /> {t.common.done}
      </button>
    </div>
  );
}
