import { Check, Minus } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../../../context/AppContext';
import { upsertCoachCompetition } from '../../../context/actions';
import type {
  CoachCompetition,
  CoachCompetitionParticipant,
  CoachCompetitionStatus,
} from '../../../types';
import { cn } from '../../../utils/cn';
import { nextCoachCompetitionStatus } from '../../../utils/coachCompetitions';
import { groupMembersBySubgroup, orderGroupAthletes } from '../../../utils/coachGroups';
import { hasUnderlyingGroupTraining } from '../../../utils/coachSchedule';
import { todayKey } from '../../../utils/dates';
import { uid } from '../../../utils/ids';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Field, Segmented } from '../../common/Controls';
import { DatePickerField } from '../../common/DateTimeFields';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';

type TrainingMode = 'KEEP' | 'CANCEL';

const STATUS_TONE: Record<CoachCompetitionStatus, string> = {
  COMPETING: 'OK',
  MAYBE: 'PB',
  RESERVE: 'SR',
};

function CheckboxGlyph({ checked, partial = false }: { checked: boolean; partial?: boolean }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-md border',
        checked || partial ? 'border-ink bg-ink text-on-ink' : 'border-line bg-card',
      )}
    >
      {checked ? <Check size={12} strokeWidth={3} /> : partial ? <Minus size={12} strokeWidth={3} /> : null}
    </span>
  );
}

export function CoachCompetitionModal({
  groupId,
  competitionId,
  defaultDate,
  dockId,
  onClose,
}: {
  groupId: string;
  competitionId?: string;
  defaultDate?: string;
  dockId?: string;
  onClose: () => void;
}): ReactElement | null {
  const { state, mutate, t } = useApp();
  const existing = competitionId
    ? state.coachCompetitions.find((c) => c.id === competitionId)
    : undefined;
  const group = state.coachGroups.find((g) => g.id === (existing?.groupId ?? groupId));

  const groupAthletes = useMemo(
    () =>
      group
        ? orderGroupAthletes(
            group,
            state.coachAthletes.filter((a) => a.groupIds.includes(group.id)),
          )
        : [],
    [state.coachAthletes, group],
  );

  const buckets = useMemo(
    () => (group ? groupMembersBySubgroup(group, groupAthletes, false) : []),
    [group, groupAthletes],
  );

  const [name, setName] = useState(existing?.name ?? '');
  const [date, setDate] = useState(existing?.date ?? defaultDate ?? todayKey());
  const [trainingMode, setTrainingMode] = useState<TrainingMode>(() => {
    if (existing) return existing.cancelGroupTraining ? 'CANCEL' : 'KEEP';
    const initialDate = defaultDate ?? todayKey();
    if (group && hasUnderlyingGroupTraining(state, group, initialDate)) return 'CANCEL';
    return 'KEEP';
  });
  const [trainingModeTouched, setTrainingModeTouched] = useState(Boolean(existing));
  const [competitionContext, setCompetitionContext] = useState<'INDIVIDUAL' | 'TEAM'>(
    existing?.competitionContext ?? 'INDIVIDUAL',
  );
  const [location, setLocation] = useState(existing?.location ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [selectedMap, setSelectedMap] = useState<Record<string, CoachCompetitionStatus>>(() => {
    if (!existing) return {};
    const memberIds = new Set(groupAthletes.map((a) => a.id));
    const map: Record<string, CoachCompetitionStatus> = {};
    for (const p of existing.participants) {
      if (memberIds.has(p.athleteId)) {
        map[p.athleteId] = p.status;
      }
    }
    return map;
  });

  const hasUnderlyingTraining = group ? hasUnderlyingGroupTraining(state, group, date) : false;

  const trimmedName = name.trim();
  const trimmedLocation = location.trim();
  const trimmedNotes = notes.trim();
  const participants: CoachCompetitionParticipant[] = useMemo(
    () =>
      groupAthletes
        .filter((a) => selectedMap[a.id] !== undefined)
        .map((a) => ({ athleteId: a.id, status: selectedMap[a.id] })),
    [groupAthletes, selectedMap],
  );

  const draft = useMemo(
    () => ({
      name,
      date,
      trainingMode: hasUnderlyingTraining ? trainingMode : 'KEEP',
      competitionContext,
      location,
      notes,
      participants,
    }),
    [name, date, hasUnderlyingTraining, trainingMode, competitionContext, location, notes, participants],
  );
  const { dirty } = useUnsavedGuard(draft);

  if (!group) return null;

  const canSave = trimmedName.length > 0 && date.length > 0;

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (!existing && !trainingModeTouched) {
      setTrainingMode(hasUnderlyingGroupTraining(state, group, nextDate) ? 'CANCEL' : 'KEEP');
    }
  };

  const toggleAthlete = (athleteId: string) => {
    setSelectedMap((prev) => {
      if (prev[athleteId] !== undefined) {
        const next = { ...prev };
        delete next[athleteId];
        return next;
      }
      return { ...prev, [athleteId]: 'COMPETING' };
    });
  };

  const toggleAthleteIds = (ids: string[]) => {
    if (ids.length === 0) return;
    setSelectedMap((prev) => {
      const allIn = ids.every((id) => prev[id] !== undefined);
      const next = { ...prev };
      if (allIn) {
        for (const id of ids) delete next[id];
      } else {
        for (const id of ids) {
          if (next[id] === undefined) next[id] = 'COMPETING';
        }
      }
      return next;
    });
  };

  const cycleStatus = (athleteId: string) => {
    setSelectedMap((prev) => {
      const current = prev[athleteId];
      if (!current) return prev;
      return { ...prev, [athleteId]: nextCoachCompetitionStatus(current) };
    });
  };

  const handleSave = () => {
    if (!canSave) return;
    const record: CoachCompetition = {
      id: existing?.id ?? uid(),
      groupId: group.id,
      name: trimmedName,
      date,
      competitionContext,
      ...(trimmedLocation ? { location: trimmedLocation } : {}),
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      participants,
      cancelGroupTraining: hasUnderlyingTraining && trainingMode === 'CANCEL',
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachCompetition(s, record));
    onClose();
  };

  const allIds = groupAthletes.map((a) => a.id);
  const selectedGroupCount = allIds.filter((id) => selectedMap[id] !== undefined).length;
  const allGroupSelected = allIds.length > 0 && selectedGroupCount === allIds.length;
  const someGroupSelected = selectedGroupCount > 0 && !allGroupSelected;

  return (
    <Modal
      title={existing ? t.coach.competitions.editCompetition : t.coach.competitions.addCompetition}
      eyebrow={group.name}
      tone="PB"
      wide
      dockId={dockId}
      onClose={onClose}
      unsaved={{ dirty, onSave: handleSave, canSave }}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable flex-1" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone="PB"
            disabled={!canSave}
            onClick={handleSave}
          >
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <Field label={t.common.name}>
          <input
            type="text"
            className="kh-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.coach.competitions.namePlaceholder}
            maxLength={80}
          />
        </Field>

        <Field label={t.common.date}>
          <DatePickerField value={date} onChange={handleDateChange} label={t.common.date} />
        </Field>

        {hasUnderlyingTraining && (
          <Segmented
            value={trainingMode}
            onChange={(v) => {
              setTrainingMode(v);
              setTrainingModeTouched(true);
            }}
            label={t.coach.competitions.trainingConflictLabel}
            tone="PB"
            className="w-full"
            options={[
              { value: 'KEEP', label: t.coach.competitions.keepTraining },
              { value: 'CANCEL', label: t.coach.competitions.cancelTraining },
            ]}
          />
        )}

        <Segmented
          value={competitionContext}
          onChange={setCompetitionContext}
          label={t.comp.context}
          className="w-full"
          options={[
            { value: 'INDIVIDUAL', label: t.comp.INDIVIDUAL },
            { value: 'TEAM', label: t.comp.TEAM },
          ]}
        />

        <Field label={t.common.location}>
          <input
            type="text"
            className="kh-input"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t.coach.competitions.locationPlaceholder}
            maxLength={100}
          />
        </Field>

        <Field label={t.common.notes}>
          <textarea
            className="kh-input"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t.coach.competitions.notesPlaceholder}
            maxLength={400}
          />
        </Field>

        <div className="space-y-2">
          <span className="kh-label">{t.coach.competitions.gymnastsLabel}</span>
          {groupAthletes.length === 0 ? (
            <EmptyHint variant="inset">{t.coach.training.noAthletesInGroup}</EmptyHint>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={allGroupSelected ? 'true' : someGroupSelected ? 'mixed' : 'false'}
                onClick={() => toggleAthleteIds(allIds)}
                className="pressable flex w-full items-center gap-2.5 rounded-2xl border border-line bg-inset/70 px-3 py-2 text-left transition-colors hover:bg-hover"
              >
                <CheckboxGlyph checked={allGroupSelected} partial={someGroupSelected} />
                <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">
                  {group.name}
                </span>
              </button>

              <div className="space-y-2">
                {buckets.map((bucket) => {
                  const bucketIds = bucket.athletes.map((a) => a.id);
                  const bucketSelectedCount = bucketIds.filter((id) => selectedMap[id] !== undefined).length;
                  const bucketAllSelected = bucketIds.length > 0 && bucketSelectedCount === bucketIds.length;
                  const bucketSomeSelected = bucketSelectedCount > 0 && !bucketAllSelected;
                  const showSubgroupHeader = group.subgroups.length > 0;
                  const subgroupLabel = bucket.subgroup
                    ? bucket.subgroup.name
                    : t.coach.groups.unassignedSubgroup;

                  return (
                    <div key={bucket.id} className="space-y-1.5">
                      {showSubgroupHeader && (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={bucketAllSelected ? 'true' : bucketSomeSelected ? 'mixed' : 'false'}
                          onClick={() => toggleAthleteIds(bucketIds)}
                          className="pressable flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left transition-colors hover:bg-hover"
                        >
                          <CheckboxGlyph checked={bucketAllSelected} partial={bucketSomeSelected} />
                          <span className="min-w-0 flex-1 truncate text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                            {subgroupLabel}
                          </span>
                        </button>
                      )}

                      <div className={cn('space-y-1', showSubgroupHeader && 'pl-3')}>
                        {bucket.athletes.map((athlete) => {
                          const status = selectedMap[athlete.id];
                          const isSelected = status !== undefined;
                          const statusLabel = status ? t.coach.competitions.statuses[status] : '';
                          const cycleAria = status
                            ? `${t.coach.competitions.changeStatus}: ${statusLabel}`
                            : '';

                          return (
                            <div
                              key={athlete.id}
                              className={cn(
                                'flex items-center gap-2 rounded-2xl border px-3 py-2 transition-colors',
                                isSelected ? 'border-ink/40 bg-inset' : 'border-line bg-card',
                              )}
                            >
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isSelected}
                                onClick={() => toggleAthlete(athlete.id)}
                                className="pressable flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <CheckboxGlyph checked={isSelected} />
                                <span className="min-w-0 truncate text-sm font-bold text-ink">
                                  {athlete.name}
                                </span>
                              </button>

                              {status && (
                                <button
                                  type="button"
                                  className="kh-tag pressable flex-none"
                                  data-tone={STATUS_TONE[status]}
                                  aria-label={cycleAria}
                                  title={cycleAria}
                                  onClick={() => cycleStatus(athlete.id)}
                                >
                                  {statusLabel}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
