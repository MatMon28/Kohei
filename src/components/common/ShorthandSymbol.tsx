import type { CSSProperties } from 'react';
import { ArrowDownToLine, BicepsFlexed, Bird, Music2, Orbit, RotateCw, Tornado } from 'lucide-react';
import { ROMAN } from '../../data/apparatus';
import type { ElementIconId, Skill } from '../../types';
import { cn } from '../../utils/cn';
import { sanitizeLocalMediaPath } from '../../utils/mediaPath';
import { useInView } from '../../utils/useInView';

/** Pendulum glyph for swing elements (no lucide equivalent). */
function SwingIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 4h16" /><path d="M12 4 7 15" /><circle cx="6" cy="17.5" r="2.5" /><path d="M13 20c3-.5 5.5-2.5 6.5-5.5" strokeDasharray="1.5 3" />
    </svg>
  );
}

/** The eight predefined Element Group icons a custom skill can carry. */
export function ElementIcon({ id, size = 18 }: { id: ElementIconId; size?: number }) {
  switch (id) {
    case 'SALTO': return <RotateCw size={size} aria-hidden="true" />;
    case 'TWIST': return <Tornado size={size} aria-hidden="true" />;
    case 'STRENGTH': return <BicepsFlexed size={size} aria-hidden="true" />;
    case 'SWING': return <SwingIcon size={size} />;
    case 'CIRCLE': return <Orbit size={size} aria-hidden="true" />;
    case 'FLIGHT': return <Bird size={size} aria-hidden="true" />;
    case 'DANCE': return <Music2 size={size} aria-hidden="true" />;
    case 'DISMOUNT': return <ArrowDownToLine size={size} aria-hidden="true" />;
  }
}

/**
 * Plug-in boundary for the official CoP shorthand (docs/roadmap.md, item 3).
 * Order: official shorthand SVG (`shorthandSvgPath`) -> the skill's custom icon -> an "EG + letter" badge.
 * Screens only ever render <ShorthandSymbol/>, so the catalogue import needs no UI change.
 */
export function ShorthandSymbol({ skill, size = 40, className }: { skill: Pick<Skill, 'shorthandSvgPath' | 'customIconId' | 'elementGroup' | 'difficultyLetter'> | undefined; size?: number; className?: string }) {
  const [containerRef, inView] = useInView<HTMLSpanElement>();
  const box = cn('flex-none grid place-items-center rounded-xl bg-tone-soft text-tone-ink', className);
  const style = { width: size, height: size };
  if (!skill) return <span className={box} style={style} aria-hidden="true">?</span>;
  const safeSvgPath = sanitizeLocalMediaPath(skill.shorthandSvgPath);
  if (safeSvgPath) {
    const maskUrl = `url("${safeSvgPath}")`;
    return (
      <span
        ref={containerRef}
        className={cn('flex-none block rounded-xl bg-tone-soft text-tone-ink p-1.5', className)}
        style={style}
        data-tone-ink
      >
        <span
          className="kh-mono-mask"
          style={inView ? ({ WebkitMaskImage: maskUrl, maskImage: maskUrl } as CSSProperties) : undefined}
          aria-hidden="true"
        />
      </span>
    );
  }
  if (skill.customIconId) {
    return <span className={box} style={style}><ElementIcon id={skill.customIconId} size={Math.round(size * 0.48)} /></span>;
  }
  const group = skill.elementGroup ? ROMAN[skill.elementGroup] : '';
  const letter = skill.difficultyLetter ?? '';
  return (
    <span className={cn(box, 'font-extrabold leading-none')} style={{ ...style, fontSize: size * 0.3 }} aria-hidden="true">
      {group || letter ? (<span className="flex flex-col items-center gap-0.5"><span className="opacity-70" style={{ fontSize: size * 0.24 }}>{group}</span><span>{letter}</span></span>) : '·'}
    </span>
  );
}
