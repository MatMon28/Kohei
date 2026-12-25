import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface LandingSlidePoint {
  title: string;
  desc: string;
}

export interface LandingSectionCopy {
  swipeHint: string;
  prevSlide: string;
  nextSlide: string;
  fullViewTitle: string;
  fullViewDesc: string;
  replayHighlights: string;
}

interface LandingFeatureSectionProps {
  id: string;
  numberLabel: string;
  tier: 'primary' | 'secondary';
  tone: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  slides: readonly LandingSlidePoint[];
  slide: number;
  onSlideChange: (next: number) => void;
  copy: LandingSectionCopy;
  controlsExtra?: ReactNode;
  children: ReactNode;
}

const SWIPE_THRESHOLD_PX = 42;

/**
 * Scrollable feature showcase card wrapping a real embedded Kohei phone frame:
 * - Primary workflows use a tinted pastel header band + elevated card; secondary workflows stay calmer.
 * - Visitors swipe/drag left on the caption deck (or use arrows/dots) to step through highlights 1..N,
 *   ending on a simple un-dimmed full view of the real app.
 */
export function LandingFeatureSection({
  id,
  numberLabel,
  tier,
  tone,
  icon,
  title,
  subtitle,
  slides,
  slide,
  onSlideChange,
  copy,
  controlsExtra,
  children,
}: LandingFeatureSectionProps) {
  const pointCount = slides.length;
  const maxSlide = pointCount;
  const isFull = slide >= pointCount;
  const isPrimary = tier === 'primary';

  const dragRef = useRef<{ id: number; x: number; y: number; locked: 'h' | 'v' | null } | null>(null);
  const [dragPx, setDragPx] = useState(0);
  const [dragging, setDragging] = useState(false);

  const clampSlide = (next: number) => Math.max(0, Math.min(maxSlide, next));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input')) return;
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, locked: null };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      drag.locked = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'h' : 'v';
    }
    if (drag.locked !== 'h') return;
    const atEdge = (slide === 0 && dx > 0) || (slide === maxSlide && dx < 0);
    setDragging(true);
    setDragPx(atEdge ? dx * 0.25 : dx);
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const wasH = drag.locked === 'h';
    dragRef.current = null;
    setDragging(false);
    setDragPx(0);
    if (!wasH) return;
    if (dx <= -SWIPE_THRESHOLD_PX && slide < maxSlide) onSlideChange(slide + 1);
    else if (dx >= SWIPE_THRESHOLD_PX && slide > 0) onSlideChange(slide - 1);
  };

  const onDeckKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onSlideChange(clampSlide(slide + 1));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onSlideChange(clampSlide(slide - 1));
    }
  };

  return (
    <article
      id={id}
      className={isPrimary ? 'kh-landing-primary' : 'kh-landing-secondary'}
    >
      {isPrimary ? (
        <div data-tone={tone} className="kh-landing-band flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card/35 text-tone-ink">
              <span data-tone-ink="">{icon}</span>
            </span>
            <div className="min-w-0">
              <h2 data-tone-ink="" className="truncate text-lg font-extrabold tracking-tight sm:text-xl">{title}</h2>
              <p className="truncate text-xs font-bold text-tone-ink/80">{subtitle}</p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-extrabold tabular-nums text-tone-ink/70">{numberLabel}</span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span data-tone={tone} className="grid size-8 shrink-0 place-items-center rounded-xl bg-tone text-tone-ink">
              <span data-tone-ink="">{icon}</span>
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold tracking-tight text-ink">{title}</h2>
              <p className="truncate text-xs font-semibold text-muted">{subtitle}</p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-extrabold tabular-nums text-muted">{numberLabel}</span>
        </div>
      )}

      <div className="grid grid-cols-1 items-center gap-4 px-2 py-3.5 sm:p-6 md:grid-cols-12 md:gap-6">
        {/* Live Embedded Real-App Phone Frame */}
        <div className="md:order-2 md:col-span-7">{children}</div>

        {/* Horizontal Slide-Left Caption Deck */}
        <div className="space-y-3 md:order-1 md:col-span-5">
          {controlsExtra}

          <div
            tabIndex={0}
            role="region"
            aria-label={title}
            onKeyDown={onDeckKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            className="kh-landing-deck border border-line bg-inset"
          >
            <div
              className="kh-landing-track"
              data-dragging={dragging ? 'true' : 'false'}
              style={{ transform: `translate3d(calc(-${slide * 100}% + ${dragPx}px), 0, 0)` }}
            >
              {slides.map((item, idx) => (
                <div key={item.title} className="w-full shrink-0 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      data-tone={tone}
                      className="rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold tabular-nums text-tone-ink"
                    >
                      <span data-tone-ink="">{idx + 1} / {pointCount}</span>
                    </span>
                    <span className="text-[0.6875rem] font-bold text-muted">{copy.swipeHint} ←</span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-ink">{item.title}</h3>
                  <p className="mt-1 text-xs font-medium leading-relaxed text-muted">{item.desc}</p>
                </div>
              ))}

              {/* Simple, quiet Full-View slide after the last highlight */}
              <div className="flex w-full shrink-0 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink">{copy.fullViewTitle}</span>
                    <button
                      type="button"
                      onClick={() => onSlideChange(0)}
                      className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[0.6875rem] font-extrabold text-muted transition-colors hover:text-ink"
                    >
                      <RotateCcw size={11} aria-hidden="true" />
                      <span>{copy.replayHighlights}</span>
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-muted">{copy.fullViewDesc}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-0.5">
            <button
              type="button"
              onClick={() => onSlideChange(clampSlide(slide - 1))}
              disabled={slide === 0}
              aria-label={copy.prevSlide}
              title={copy.prevSlide}
              className="kh-icon-btn pressable !size-8"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1.5" role="group" aria-label={title}>
              {Array.from({ length: maxSlide + 1 }, (_, idx) => {
                const active = slide === idx;
                const dotTitle = idx < pointCount ? slides[idx].title : copy.fullViewTitle;
                return (
                  <button
                    key={dotTitle}
                    type="button"
                    onClick={() => onSlideChange(idx)}
                    aria-label={dotTitle}
                    title={dotTitle}
                    aria-pressed={active}
                    className={cn(
                      'kh-landing-dot',
                      active ? 'w-6 bg-ink' : 'w-2 bg-line hover:bg-muted',
                    )}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onSlideChange(clampSlide(slide + 1))}
              disabled={isFull}
              aria-label={copy.nextSlide}
              title={copy.nextSlide}
              data-tone={!isFull ? tone : undefined}
              className={cn(
                'kh-icon-btn pressable !size-8',
                !isFull && 'border-transparent bg-tone text-tone-ink hover:bg-tone',
              )}
            >
              <span data-tone-ink=""><ChevronRight size={16} aria-hidden="true" /></span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
