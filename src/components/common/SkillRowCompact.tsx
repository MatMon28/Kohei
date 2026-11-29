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

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <ShorthandSymbol skill={skill} size={symbolSize} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.875rem] font-bold leading-snug">{name}</span>
        {(subParts || extraSub) && (
          <span className="block truncate text-xs font-medium text-muted">
            {subParts}
            {subParts && extraSub ? ' · ' : null}
            {extraSub}
          </span>
        )}
      </span>
      {skill.difficultyValue !== undefined && (
        <span className="kh-tag flex-none tabular-nums" data-tone={skill.apparatus}>
          {formatScore(skill.difficultyValue, lang, skill.apparatus === 'VT' ? 2 : undefined)}
        </span>
      )}
      {trailing}
    </span>
  );
}
