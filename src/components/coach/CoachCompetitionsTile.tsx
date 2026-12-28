import { ChevronDown, Pencil, Trash2, Trophy, X } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type {
  CoachAthlete,
  CoachCompetition,
  CoachCompetitionParticipant,
  CoachCompetitionStatus,
  CoachGroup,
} from '../../types';
import {
  formatCoachCompetitionCountdown,
  partitionCoachCompetitions,
  type CoachCompetitionCountdownLabels,
} from '../../utils/coachCompetitions';
import { cn } from '../../utils/cn';
import { formatDay } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { ArchivedDisclosure, EmptyHint, StoredTile } from '../common/Tile';

export interface CoachCompetitionsTileProps {
  group: CoachGroup;
  selectedDate: string;
  competitions: readonly CoachCompetition[];
  groupAthletes: readonly CoachAthlete[];
  compact?: boolean;
  spanFull?: boolean;
  onAddCompetition: () => void;
  onEditCompetition: (competitionId: string) => void;
  onDeleteCompetition: (competition: CoachCompetition) => void;
  onCycleParticipantStatus: (competitionId: string, athleteId: string) => void;
  onRemoveParticipant: (competition: CoachCompetition, athleteId: string) => void;
}

const STATUS_TONE: Record<CoachCompetitionStatus, string> = {
  COMPETING: 'OK',
  MAYBE: 'PB',
  RESERVE: 'SR',
};

interface CoachCompetitionCardProps {
  competition: CoachCompetition;
  selectedDate: string;
  countdownLabels: CoachCompetitionCountdownLabels;
  groupAthletes: readonly CoachAthlete[];
  isPast: boolean;
  isFeatured: boolean;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCycleParticipantStatus: (athleteId: string) => void;
  onRemoveParticipant: (athleteId: string) => void;
}

function CoachCompetitionCard({
  competition,
  selectedDate,
  countdownLabels,
  groupAthletes,
  isPast,
  isFeatured,
  open,
  onToggle,
  onEdit,
  onDelete,
  onCycleParticipantStatus,
  onRemoveParticipant,
}: CoachCompetitionCardProps): ReactElement {
  const { lang, t } = useApp();

  const countdownText = !isPast
    ? formatCoachCompetitionCountdown(competition.date, selectedDate, countdownLabels)
    : null;

  const orderedParticipants = useMemo(() => {
    const byId = new Map<string, CoachCompetitionParticipant>();
    for (const participant of competition.participants) {
      byId.set(participant.athleteId, participant);
    }
    const rows: Array<{ athlete: CoachAthlete; participant: CoachCompetitionParticipant }> = [];
    for (const athlete of groupAthletes) {
      const participant = byId.get(athlete.id);
      if (participant) {
        rows.push({ athlete, participant });
      }
    }
    return rows;
  }, [competition.participants, groupAthletes]);

  const location = competition.location?.trim();
  const notes = competition.notes?.trim();

  return (
    <div className="kh-inner">
      <div className="flex min-h-[3.5rem] items-center gap-1.5 pl-3 pr-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 flex-col py-2.5 text-left"
        >
          <span className="block truncate text-sm font-extrabold leading-tight text-ink">
            {competition.name}
          </span>
          <span className="mt-0.5 block truncate text-xs font-semibold text-muted">
            {formatDay(competition.date, lang, 'short')} · {t.comp[competition.competitionContext]}
          </span>
          {countdownText && (
            <span
              className={cn(
                'block font-extrabold leading-tight tabular-nums text-ink',
                isFeatured ? 'mt-1 text-lg' : 'mt-0.5 text-xs',
              )}
            >
              {countdownText}
            </span>
          )}
        </button>
        <span
          aria-hidden="true"
          onClick={onToggle}
          className="kh-mini-btn pressable cursor-pointer"
        >
          <ChevronDown
            size={15}
            className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')}
          />
        </span>
      </div>

      <Collapse open={open}>
        <div className="space-y-2.5 px-3 pb-3">
          {location && (
            <p className="text-xs font-semibold text-muted">{location}</p>
          )}
          {notes && (
            <p className="whitespace-pre-wrap text-xs text-muted">{notes}</p>
          )}

          {orderedParticipants.length > 0 ? (
            <div className="space-y-1.5">
              {orderedParticipants.map(({ athlete, participant }) => {
                const statusLabel = t.coach.competitions.statuses[participant.status];
                return (
                  <div
                    key={participant.athleteId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-inset px-2.5 py-1.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-ink">
                      {athlete.name}
                    </span>
                    <div className="flex flex-none items-center gap-1">
                      <button
                        type="button"
                        className="kh-tag pressable flex-none"
                        data-tone={STATUS_TONE[participant.status]}
                        aria-label={`${athlete.name}: ${statusLabel} (${t.coach.competitions.changeStatus})`}
                        title={`${statusLabel} · ${t.coach.competitions.changeStatus}`}
                        onClick={() => onCycleParticipantStatus(participant.athleteId)}
                      >
                        <span data-tone-ink>{statusLabel}</span>
                      </button>
                      <button
                        type="button"
                        className="kh-mini-btn pressable"
                        aria-label={t.coach.competitions.removeGymnast}
                        title={t.coach.competitions.removeGymnast}
                        onClick={() => onRemoveParticipant(participant.athleteId)}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-medium text-muted">
              {t.coach.competitions.noGymnastsSelected}
            </p>
          )}

          <div className="flex items-center justify-end gap-1 border-t border-line pt-2">
            <button
              type="button"
              className="kh-mini-btn pressable"
              aria-label={t.common.edit}
              title={t.common.edit}
              onClick={onEdit}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="kh-mini-btn pressable"
              aria-label={t.common.delete}
              title={t.common.delete}
              onClick={onDelete}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </Collapse>
    </div>
  );
}

export function CoachCompetitionsTile({
  group,
  selectedDate,
  competitions,
  groupAthletes,
  compact = false,
  spanFull = false,
  onAddCompetition,
  onEditCompetition,
  onDeleteCompetition,
  onCycleParticipantStatus,
  onRemoveParticipant,
}: CoachCompetitionsTileProps): ReactElement {
  const { t } = useApp();
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pastOpen, setPastOpen] = useState(false);

  const countdownLabels = useMemo<CoachCompetitionCountdownLabels>(
    () => ({
      today: t.common.today,
      daysLeftOne: t.comp.daysLeftOne,
      daysLeft: t.comp.daysLeft,
      weeksShort: t.comp.weeksShort,
      weeksDaysShort: t.comp.weeksDaysShort,
    }),
    [
      t.common.today,
      t.comp.daysLeftOne,
      t.comp.daysLeft,
      t.comp.weeksShort,
      t.comp.weeksDaysShort,
    ],
  );

  const { upcoming, past } = useMemo(
    () => partitionCoachCompetitions(competitions, group.id, selectedDate),
    [competitions, group.id, selectedDate],
  );

  const isEmpty = upcoming.length === 0 && past.length === 0;

  let compactSummary: string;
  let summary: string;
  if (upcoming.length > 0) {
    const first = upcoming[0];
    const firstCountdown = formatCoachCompetitionCountdown(first.date, selectedDate, countdownLabels);
    compactSummary = firstCountdown ?? first.name;
    summary = firstCountdown ? `${first.name} · ${firstCountdown}` : first.name;
  } else if (past.length > 0) {
    compactSummary = t.coach.competitions.noUpcoming;
    summary = t.coach.competitions.noUpcoming;
  } else {
    compactSummary = t.coach.competitions.noCompetitionsShort;
    summary = t.coach.competitions.noCompetitionsShort;
  }

  const toggleCard = (competitionId: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(competitionId)) {
        next.delete(competitionId);
      } else {
        next.add(competitionId);
      }
      return next;
    });
  };

  return (
    <StoredTile
      id="coach-tile-competitions"
      tileKey="coach-tr:competitions"
      tourId="coach-training-competitions"
      tone="PB"
      icon={<Trophy size={20} />}
      code={t.coach.competitions.title}
      label={t.coach.competitions.title}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      compactSummary={compactSummary}
      summary={summary}
      onAdd={onAddCompetition}
      addLabel={t.coach.competitions.addCompetition}
    >
      <div className="space-y-3">
        {upcoming.length > 0 ? (
          <div className="space-y-1.5">
            {upcoming.map((competition, idx) => (
              <CoachCompetitionCard
                key={competition.id}
                competition={competition}
                selectedDate={selectedDate}
                countdownLabels={countdownLabels}
                groupAthletes={groupAthletes}
                isPast={false}
                isFeatured={idx < 2}
                open={openIds.has(competition.id)}
                onToggle={() => toggleCard(competition.id)}
                onEdit={() => onEditCompetition(competition.id)}
                onDelete={() => onDeleteCompetition(competition)}
                onCycleParticipantStatus={(athleteId) =>
                  onCycleParticipantStatus(competition.id, athleteId)
                }
                onRemoveParticipant={(athleteId) => onRemoveParticipant(competition, athleteId)}
              />
            ))}
          </div>
        ) : (
          <EmptyHint>
            {isEmpty ? t.coach.competitions.noCompetitions : t.coach.competitions.noUpcoming}
          </EmptyHint>
        )}

        {past.length > 0 && (
          <ArchivedDisclosure
            label={fmt(t.coach.competitions.pastTitle, { n: past.length })}
            open={pastOpen}
            onToggle={() => setPastOpen((v) => !v)}
          >
            {past.map((competition) => (
              <CoachCompetitionCard
                key={competition.id}
                competition={competition}
                selectedDate={selectedDate}
                countdownLabels={countdownLabels}
                groupAthletes={groupAthletes}
                isPast={true}
                isFeatured={false}
                open={openIds.has(competition.id)}
                onToggle={() => toggleCard(competition.id)}
                onEdit={() => onEditCompetition(competition.id)}
                onDelete={() => onDeleteCompetition(competition)}
                onCycleParticipantStatus={(athleteId) =>
                  onCycleParticipantStatus(competition.id, athleteId)
                }
                onRemoveParticipant={(athleteId) => onRemoveParticipant(competition, athleteId)}
              />
            ))}
          </ArchivedDisclosure>
        )}
      </div>
    </StoredTile>
  );
}
