import { Pencil, RotateCcw, Trophy } from 'lucide-react';
import type { ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type { CoachCompetition } from '../../types';
import { cn } from '../../utils/cn';

export function CoachPlanCompetitionChip({
  competition,
}: {
  competition: CoachCompetition;
}): ReactElement {
  return (
    <span
      className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
      data-tone="PB"
      data-tone-ink
      aria-label={competition.name}
      title={competition.name}
    >
      <Trophy size={13} aria-hidden="true" />
    </span>
  );
}

export function CoachPlanCompetitionBanner({
  competition,
  canRestoreTraining,
  onEdit,
  onRestoreTraining,
}: {
  competition: CoachCompetition;
  canRestoreTraining: boolean;
  onEdit: () => void;
  onRestoreTraining?: () => void;
}): ReactElement {
  const { t } = useApp();
  const location = competition.location?.trim();
  const contextLabel = t.comp[competition.competitionContext];
  const metaText = location ? `${contextLabel} · ${location}` : contextLabel;

  return (
    <div
      data-tone="PB"
      data-size="sm"
      className="kh-tile flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="flex-none" data-tone-ink>
          <Trophy size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold leading-tight" data-tone-ink>
            {competition.name}
          </div>
          <div
            className="mt-0.5 truncate text-xs font-semibold leading-tight opacity-80"
            data-tone-ink
          >
            {metaText}
          </div>
        </div>
      </div>

      <div className="flex flex-none items-center gap-1.5">
        {canRestoreTraining && onRestoreTraining && (
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            data-on-tile="true"
            onClick={onRestoreTraining}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>{t.coach.competitions.restoreTraining}</span>
          </button>
        )}
        <button
          type="button"
          className="kh-tile-btn pressable !size-8"
          aria-label={t.common.edit}
          title={t.common.edit}
          onClick={onEdit}
        >
          <Pencil size={14} />
        </button>
      </div>
    </div>
  );
}

export function CoachScheduleCompetitionTile({
  competition,
  groupName,
  compact,
  onSelect,
}: {
  competition: CoachCompetition;
  groupName?: string;
  compact?: boolean;
  onSelect: () => void;
}): ReactElement {
  const location = competition.location?.trim();
  const label = groupName ? `${competition.name} · ${groupName}` : competition.name;

  return (
    <button
      type="button"
      data-tone="PB"
      data-size={compact ? 'xs' : 'sm'}
      onClick={onSelect}
      aria-label={label}
      className={cn(
        'kh-tile pressable flex w-full items-start gap-2 text-left',
        compact ? 'px-2 py-1.5' : 'px-2.5 py-2',
      )}
    >
      <span className="mt-0.5 flex-none" data-tone-ink>
        <Trophy size={compact ? 13 : 16} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate font-extrabold leading-tight',
            compact ? 'text-[11px]' : 'text-xs',
          )}
          data-tone-ink
        >
          {competition.name}
        </span>
        {groupName && (
          <span
            className={cn(
              'mt-0.5 block truncate font-semibold leading-tight opacity-80',
              compact ? 'text-[10px]' : 'text-[11px]',
            )}
            data-tone-ink
          >
            {groupName}
          </span>
        )}
        {!compact && location && (
          <span
            className="mt-0.5 block truncate text-[11px] font-semibold leading-tight opacity-75"
            data-tone-ink
          >
            {location}
          </span>
        )}
      </span>
    </button>
  );
}
