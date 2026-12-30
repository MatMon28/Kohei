import type { CSSProperties } from 'react';
import type { Skill } from '../../types';
import { cn } from '../../utils/cn';
import { sanitizeLocalMediaPath } from '../../utils/mediaPath';
import { useInView } from '../../utils/useInView';
import { ShorthandSymbol } from './ShorthandSymbol';

interface SkillIllustrationProps {
  skill: Pick<Skill, 'skillImagePath' | 'skillImageMultiColor' | 'shorthandSvgPath' | 'customIconId' | 'elementGroup' | 'difficultyLetter'> | undefined;
  className?: string;
  /** Fallback square size in px when no skillImagePath is available. */
  fallbackSize?: number;
}

/**
 * Renders the skill diagram (`skillImagePath`):
 * - Multi-color redesigned SVGs (`skillImageMultiColor: true`) render directly via `<img>`
 *   with a subtle light paper backing in dark modes (`.kh-illustration-color`).
 * - Legacy monochrome CoP assets render via `.kh-mono-mask` so they tint to the active theme.
 * Falls back to `<ShorthandSymbol />` when no illustration is available.
 */
export function SkillIllustration({ skill, className, fallbackSize }: SkillIllustrationProps) {
  const [containerRef, inView] = useInView<HTMLDivElement>();
  const safeImagePath = sanitizeLocalMediaPath(skill?.skillImagePath);
  if (safeImagePath) {
    if (skill?.skillImageMultiColor) {
      return (
        <div
          ref={containerRef}
          className={cn('kh-illustration-color block rounded-xl bg-tone-soft p-2 overflow-hidden', className)}
          aria-hidden="true"
        >
          {inView && (
            <img
              src={safeImagePath}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain"
            />
          )}
        </div>
      );
    }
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
