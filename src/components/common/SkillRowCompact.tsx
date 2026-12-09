import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { Skill } from '../../types';
import { formatScore } from '../../utils/search';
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
}: {
  skill: Skill;
  extraSub?: ReactNode;
  trailing?: ReactNode;
  symbolSize?: number;
}) {
  const { lang, skillName } = useApp();
  const name = skillName(skill);
  const subParts = [skill.codeNumber, skill.eponym].filter(Boolean).join(' · ');

  const badge = skill.silverMeta
    ? `R${skill.silverMeta.row} ${skill.silverMeta.column}${skill.difficultyValue !== undefined ? ` · ${formatScore(skill.difficultyValue, lang, 2)}` : ''}`
    : skill.apparatus === 'VT'
      ? (skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : undefined)
      : skill.difficultyLetter;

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
      {badge && (
        <span className="kh-tag flex-none tabular-nums" data-tone={skill.apparatus}>
          {badge}
        </span>
      )}
      {trailing}
    </span>
  );
}
