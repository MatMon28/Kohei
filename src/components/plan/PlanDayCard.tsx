import { ChevronDown, Moon } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import type { Language } from '../../types';
import { cn } from '../../utils/cn';
import { formatPlanDayCardDate } from '../../utils/dates';
import { useTileCollapseResize } from '../../utils/tileCollapseResize';
import { Collapse } from '../common/Collapse';

export interface PlanDayCardProps {
  date: string;
  lang: Language;
  ariaLabel: string;
  isToday: boolean;
  todayLabel: string;
  isRest: boolean;
  open: boolean;
  spanFull: boolean;
  tourId?: string;
  sectionRef?: (el: HTMLElement | null) => void;
  /** Duration (Gymnast) or time range (Coach) shown under weekday when planned. */
  subtitle?: string;
  /** Compact row of tinted apparatus/prep icon chips shown when planned. */
  activityChips?: ReactNode;
  hasPlan: boolean;
  unplannedLabel: string;
  restLabel: string;
  /** Optional extra control shown on Rest days (e.g. Coach individual athlete "Reset to group"). */
  restExtra?: ReactNode;
  /** Optional Save day / Share day action shown on planned non-rest days. */
  secondaryAction?: {
    icon: ReactNode;
    label: string;
    onClick: () => void;
  };
  toggleRestLabel: string;
  onToggleRest: () => void;
  onToggleOpen: () => void;
  children?: ReactNode;
}

/**
 * Shared 2-column dynamic day card for Gymnast Plan and Coach Plan.
 * - Paired collapsed (`col-span-1`): top-anchored `min-h-[7.75rem]` card keeping day number and weekday locked to the
 *   same Y-position across planned, unplanned, and Rest days, with bottom-pinned chips/status strip.
 * - Lone collapsed or expanded (`col-span-2`): full-width horizontal header revealing the editor inline inside `<Collapse>`.
 */
export function PlanDayCard({
  date,
  lang,
  ariaLabel,
  isToday,
  todayLabel,
  isRest,
  open,
  spanFull,
  tourId,
  sectionRef,
  subtitle,
  activityChips,
  hasPlan,
  unplannedLabel,
  restLabel,
  restExtra,
  secondaryAction,
  toggleRestLabel,
  onToggleRest,
  onToggleOpen,
  children,
}: PlanDayCardProps) {
  const { dayNumber, weekdayName } = formatPlanDayCardDate(date, lang);
  const localSectionRef = useRef<HTMLElement | null>(null);
  const isGridCard = !open && !spanFull;
  useTileCollapseResize(localSectionRef, { isGridCard, expanded: open });

  const dayNumberBadge = (
    <span
      className={cn(
        'inline-flex flex-none items-center justify-center text-[15px] font-extrabold leading-none tabular-nums',
        isToday
          ? 'h-[26px] min-w-[28px] rounded-full bg-ink px-2 text-on-ink'
          : isRest
            ? undefined
            : 'text-muted',
      )}
      data-tone-ink={isRest && !isToday ? true : undefined}
    >
      {dayNumber}
    </span>
  );

  const actionControls = (compactBtns: boolean) => (
    <>
      {!isRest && secondaryAction && (
        <button
          type="button"
          className={cn('kh-mini-btn pressable relative z-10', compactBtns && '!size-7')}
          aria-label={secondaryAction.label}
          title={secondaryAction.label}
          data-toggle-hold-label={secondaryAction.label}
          onClick={(e) => {
            e.stopPropagation();
            secondaryAction.onClick();
          }}
        >
          {secondaryAction.icon}
        </button>
      )}
      <button
        type="button"
        className={cn(
          'kh-mini-btn pressable relative z-10',
          compactBtns && '!size-7',
          isRest && 'bg-tone text-tone-ink',
        )}
        data-tone={isRest ? 'SR' : undefined}
        aria-pressed={isRest}
        aria-label={toggleRestLabel}
        title={toggleRestLabel}
        data-toggle-hold-label={toggleRestLabel}
        onClick={(e) => {
          e.stopPropagation();
          onToggleRest();
        }}
      >
        <Moon size={15} />
      </button>
      {!isRest && (
        <span
          aria-hidden="true"
          className={cn('kh-mini-btn pressable cursor-pointer', compactBtns && '!size-7')}
          onClick={onToggleOpen}
        >
          <ChevronDown
            size={compactBtns ? 15 : 16}
            className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')}
          />
        </span>
      )}
    </>
  );

  return (
    <section
      ref={(el) => {
        localSectionRef.current = el;
        sectionRef?.(el);
      }}
      data-tour-id={tourId}
      data-tone={isRest ? 'SR' : undefined}
      data-today={isToday ? 'true' : undefined}
      data-day-layout={isGridCard ? 'grid' : open ? 'expanded' : 'lone'}
      className={cn(
        'kh-card relative flex flex-col overflow-hidden',
        isGridCard ? 'col-span-1' : 'col-span-2',
        isRest && 'border-tone-border bg-tone-soft text-tone-ink',
        isToday && 'kh-plan-day-today',
      )}
      aria-label={ariaLabel}
    >
      {isGridCard ? (
        <>
          {isRest ? (
            <div className="flex min-h-[7.75rem] w-full flex-1 flex-col p-3.5">
              <span className="flex h-7 w-full items-center justify-between gap-1">
                {dayNumberBadge}
                <span className="w-7 flex-none" aria-hidden="true" />
              </span>
              <span className="mt-2 block w-full min-w-0">
                <span className="block truncate text-[17.5px] font-extrabold leading-tight" data-tone-ink>
                  {weekdayName}
                </span>
              </span>
              <span className="mt-auto flex min-h-[34px] w-full items-end pt-2.5">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="kh-tag" data-tone="SR">{restLabel}</span>
                  {restExtra}
                </span>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleOpen}
              aria-expanded={false}
              className="flex min-h-[7.75rem] w-full flex-1 flex-col rounded-[inherit] p-3.5 text-left"
            >
              <span className="flex h-7 w-full items-center justify-between gap-1">
                {dayNumberBadge}
                <span
                  className={cn('flex-none', secondaryAction ? 'w-[5.5rem]' : 'w-[3.75rem]')}
                  aria-hidden="true"
                />
              </span>
              <span className="mt-2 block w-full min-w-0">
                <span className="block truncate text-[17.5px] font-extrabold leading-tight">
                  {weekdayName}
                </span>
                {hasPlan && subtitle && (
                  <span className="mt-0.5 block truncate text-xs font-semibold text-muted tabular-nums">
                    {subtitle}
                  </span>
                )}
              </span>
              <span className="mt-auto flex min-h-[34px] w-full items-end pt-2.5">
                {hasPlan ? (
                  <span className="flex flex-wrap items-center gap-1">{activityChips}</span>
                ) : (
                  <span className="inline-flex h-[1.375rem] items-center text-xs font-semibold text-muted">{unplannedLabel}</span>
                )}
              </span>
            </button>
          )}
          <div className="absolute right-2 top-2.5 flex items-center gap-0.5">
            {actionControls(true)}
          </div>
        </>
      ) : (
        <div className="flex min-h-[4.25rem] items-center gap-2 py-2.5 pl-3.5 pr-2">
          {isRest ? (
            <div className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5">
              {dayNumberBadge}
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[17.5px] font-extrabold leading-tight" data-tone-ink>
                    {weekdayName}
                  </span>
                  {isToday && <span className="kh-tag flex-none !py-0.5 text-[11px]">{todayLabel}</span>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="kh-tag" data-tone="SR">{restLabel}</span>
                  {restExtra}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleOpen}
              aria-expanded={open}
              className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5 text-left"
            >
              {dayNumberBadge}
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[17.5px] font-extrabold leading-tight">
                    {weekdayName}
                  </span>
                  {isToday && <span className="kh-tag flex-none !py-0.5 text-[11px]">{todayLabel}</span>}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  {hasPlan ? (
                    <>
                      {subtitle && <span className="kh-tag tabular-nums">{subtitle}</span>}
                      {activityChips}
                    </>
                  ) : (
                    <span className="inline-flex h-[1.375rem] items-center text-xs font-semibold text-muted">{unplannedLabel}</span>
                  )}
                </span>
              </span>
            </button>
          )}
          <div className="flex flex-none items-center gap-0.5">
            {actionControls(false)}
          </div>
        </div>
      )}

      {!isRest && <Collapse open={open} instant={isGridCard}>{children}</Collapse>}
    </section>
  );
}
