import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { Skill } from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { SilverColBadge } from '../modals/SilverSelectorParts';
import { ShorthandSymbol } from './ShorthandSymbol';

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
}: {
  skill: Skill;
  extraSub?: ReactNode;
  trailing?: ReactNode;
  symbolSize?: number;
  showSilverRow?: boolean;
  displayNameOverride?: string;
}) {
  const { t, lang, skillName } = useApp();
  const name = displayNameOverride ?? skillName(skill);
  const subParts = [skill.codeNumber, skill.eponym].filter(Boolean).join(' · ');

  const badge = !skill.silverMeta
    ? (skill.apparatus === 'VT'
        ? (skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : undefined)
        : skill.difficultyLetter)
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
        <SilverColBadge
          column={skill.silverMeta.column}
          value={skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : ''}
          rowPrefix={showSilverRow ? `R${skill.silverMeta.row}` : undefined}
          ariaLabel={fmt(t.selector.silverCol, { col: skill.silverMeta.column })}
        />
      ) : badge ? (
        <span className="kh-tag flex-none tabular-nums" data-tone={skill.apparatus}>
          {badge}
        </span>
      ) : null}
      {trailing}
    </span>
  );
}
