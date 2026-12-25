import { Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import {
  athleteHasWeekOverride,
  copyAthleteWeekPlan,
  copyCoachWeekFromPast,
} from '../../../utils/coachSchedule';
import { formatDay, shiftDay } from '../../../utils/dates';
import { weekDaysOf } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';

export function CoachCopyWeekModal({
  groupId,
  toWeekStart,
  athleteId,
  onClose,
}: {
  groupId: string;
  toWeekStart: string;
  athleteId?: string;
  onClose: () => void;
}) {
  const { state, mutate, lang, t } = useApp();
  const group = state.coachGroups.find((g) => g.id === groupId);
  const athlete = athleteId ? state.coachAthletes.find((a) => a.id === athleteId) : undefined;
  const [sourceMode, setSourceMode] = useState<'PAST_WEEK' | 'ATHLETE'>('PAST_WEEK');

  const pastWeeks = useMemo(
    () => [1, 2, 3, 4].map((w) => shiftDay(toWeekStart, -7 * w)),
    [toWeekStart],
  );
  const weekDates = useMemo(() => weekDaysOf(toWeekStart), [toWeekStart]);
  const otherAthletes = useMemo(() => {
    if (!athlete) return [];
    return state.coachAthletes
      .filter((a) => a.groupIds.includes(groupId) && a.id !== athlete.id)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.coachAthletes, groupId, athlete]);

  if (!group) return null;

  const copyForAthlete = (
    source: { kind: 'PAST_WEEK'; fromWeekStart: string } | { kind: 'ATHLETE'; fromAthleteId: string },
  ) => {
    if (!athlete) return;
    const targetDates = new Set(weekDates);
    const prevPlans = state.coachAthleteDayPlans.filter(
      (dp) => dp.groupId === group.id && dp.athleteId === athlete.id && targetDates.has(dp.date),
    );
    mutate((s) => copyAthleteWeekPlan(s, group, athlete.id, toWeekStart, source));
    offerRemovalUndo(
      () =>
        mutate((s) => ({
          ...s,
          coachAthleteDayPlans: [
            ...s.coachAthleteDayPlans.filter(
              (dp) => !(dp.groupId === group.id && dp.athleteId === athlete.id && targetDates.has(dp.date)),
            ),
            ...prevPlans,
          ],
        })),
      { label: t.coach.plan.copiedWeekUndo },
    );
    onClose();
  };

  const eyebrow = athlete ? `${group.name} · ${athlete.name}` : group.name;

  return (
    <Modal title={t.plan.copyPastWeek} eyebrow={eyebrow} tone={group.tone} fitContent onClose={onClose}>
      <div className="space-y-3">
        {athlete && otherAthletes.length > 0 && (
          <Segmented
            value={sourceMode}
            onChange={setSourceMode}
            label={t.plan.copyPastWeek}
            uniform
            options={[
              { value: 'PAST_WEEK', label: t.coach.plan.copyFromPastWeekTab },
              { value: 'ATHLETE', label: t.coach.plan.copyFromGymnastTab },
            ]}
          />
        )}

        {!athlete || sourceMode === 'PAST_WEEK' ? (
          <div className="space-y-2">
            {pastWeeks.map((fromWs) => (
              <button
                key={fromWs}
                type="button"
                className="kh-inner pressable flex w-full items-center justify-between gap-2 p-3 text-left"
                onClick={() => {
                  if (athlete) {
                    copyForAthlete({ kind: 'PAST_WEEK', fromWeekStart: fromWs });
                  } else {
                    mutate((s) => copyCoachWeekFromPast(s, group, fromWs, toWeekStart));
                    onClose();
                  }
                }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-ink capitalize">
                    {formatDay(fromWs, lang, 'short')} – {formatDay(shiftDay(fromWs, 6), lang, 'short')}
                  </div>
                </div>
                <Copy size={16} className="text-muted" />
              </button>
            ))}
          </div>
        ) : otherAthletes.length === 0 ? (
          <EmptyHint variant="inset">{t.coach.plan.noOtherAthletes}</EmptyHint>
        ) : (
          <div className="space-y-2">
            {otherAthletes.map((other) => {
              const hasOverride = athleteHasWeekOverride(state, group.id, other.id, weekDates);
              return (
                <button
                  key={other.id}
                  type="button"
                  className="kh-inner pressable flex w-full items-center justify-between gap-2 p-3 text-left"
                  onClick={() => copyForAthlete({ kind: 'ATHLETE', fromAthleteId: other.id })}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-extrabold text-ink">{other.name}</span>
                    {hasOverride && (
                      <span className="kh-tag !py-0 text-[10px]" data-tone={group.tone}>
                        {t.coach.plan.customPlanDot}
                      </span>
                    )}
                  </div>
                  <Copy size={16} className="flex-none text-muted" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
