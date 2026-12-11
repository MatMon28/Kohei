import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { ShorthandSymbol } from './ShorthandSymbol';
import { SplitColBadge } from './SplitColBadge';

/**
 * Compact single-row CoP / custom skill layout (§8.4):
 * [ShorthandSymbol] + Active-language Name + muted Code · Eponym + right-aligned DV pill.
 */
export function SkillRowCompact({
  skill,
  extraSub,
  trailing,
  symbolSize = 34,
  showSilverRow = false,
  displayNameOverride,
  badgeOverride,
}: {
  skill: Skill;
  extraSub?: ReactNode;
  trailing?: ReactNode;
  symbolSize?: number;
  showSilverRow?: boolean;
  displayNameOverride?: string;
  badgeOverride?: string;
}) {
  const { t, lang, skillName } = useApp();
  const name = displayNameOverride ?? skillName(skill);
  const subParts = [skill.codeNumber, skill.eponym].filter(Boolean).join(' · ');

  const goldMeta = skill.goldBaseMeta ?? skill.goldAvanzatoMeta;
  const badge = !skill.silverMeta && !goldMeta
    ? (skill.apparatus === 'VT' || skill.apparatus === 'MT'
        ? (skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : undefined)
        : (skill.difficultyLetter ?? (skill.gamMeta && skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : undefined)))
    : undefined;

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <ShorthandSymbol skill={skill} size={symbolSize} />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.875rem] font-bold leading-snug break-words whitespace-normal">{name}</span>
        {(subParts || extraSub) && (
          <span className="block break-words whitespace-normal leading-snug text-xs font-medium text-muted">
            {subParts}
            {subParts && extraSub ? ' · ' : null}
            {extraSub}
          </span>
        )}
      </span>
      {skill.silverMeta ? (
        <SplitColBadge
          tag={skill.silverMeta.column}
          value={(() => {
            const val = skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : '';
            return showSilverRow ? (val ? `R${skill.silverMeta.row} · ${val}` : `R${skill.silverMeta.row}`) : val;
          })()}
          highlighted={skill.silverMeta.column === 'B'}
          ariaLabel={fmt(t.selector.silverCol, { col: skill.silverMeta.column })}
        />
      ) : goldMeta ? (
        <SplitColBadge
          tag={skill.goldAvanzatoMeta ? `${showSilverRow ? `R${skill.goldAvanzatoMeta.row}` : ''}${skill.goldAvanzatoMeta.column}` : `R${skill.goldBaseMeta!.row}`}
          value={skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : ''}
          highlighted={Boolean(skill.goldAvanzatoMeta?.isGrey || skill.goldAvanzatoMeta?.hasBonusB || skill.goldBaseMeta?.isMandatory)}
        />
      ) : (badgeOverride ?? badge) ? (
        <span className="kh-tag flex-none tabular-nums" data-tone={skill.apparatus}>
          {badgeOverride ?? badge}
        </span>
      ) : null}
      {trailing}
    </span>
  );
}
