import type { CSSProperties } from 'react';
import type { Skill } from '../../types';
import { cn } from '../../utils/cn';
import { sanitizeLocalMediaPath } from '../../utils/mediaPath';
import { useInView } from '../../utils/useInView';
import { ShorthandSymbol } from './ShorthandSymbol';

interface SkillIllustrationProps {
  skill: Pick<Skill, 'skillImagePath' | 'shorthandSvgPath' | 'customIconId' | 'elementGroup' | 'difficultyLetter'> | undefined;
  className?: string;
  /** Fallback square size in px when no skillImagePath is available. */
  fallbackSize?: number;
}

/**
 * Renders the theme-colored skill diagram (`skillImagePath`) using `.kh-mono-mask`,
 * falling back to `<ShorthandSymbol />` when no illustration is available.
 */
export function SkillIllustration({ skill, className, fallbackSize }: SkillIllustrationProps) {
  const [containerRef, inView] = useInView<HTMLDivElement>();
  const safeImagePath = sanitizeLocalMediaPath(skill?.skillImagePath);
  if (safeImagePath) {
    const maskUrl = `url("${safeImagePath}")`;
    return (
      <div
        ref={containerRef}
        className={cn('block rounded-xl bg-tone-soft text-tone-ink p-2 overflow-hidden', className)}
        data-tone-ink
        aria-hidden="true"
      >
        <span
          className="kh-mono-mask"
          style={inView ? ({ WebkitMaskImage: maskUrl, maskImage: maskUrl } as CSSProperties) : undefined}
        />
      </div>
    );
  }

  return <ShorthandSymbol skill={skill} size={fallbackSize ?? 56} className={className} />;
}
