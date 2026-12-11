import { ArrowRight, Clock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import type { CoachGroup, CoachPlannedSession } from '../../../types';
import {
  formatTimeMinutes,
  parseTimeMinutes,
  shiftCoachSessionTimes,
} from '../../../utils/coachSchedule';
import { weekdayKeyOf } from '../../../utils/planning';
import { Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { TimeKeypadModal } from '../../common/TimeKeypadModal';

export interface CoachShiftSessionModalProps {
  group: CoachGroup;
  date: string;
  session: CoachPlannedSession;
  onClose: () => void;
}

const QUICK_SHIFT_STEPS: Array<{ delta: number; label: string }> = [
  { delta: -60, label: '-1h' },
  { delta: -30, label: '-30′' },
  { delta: -15, label: '-15′' },
  { delta: 15, label: '+15′' },
  { delta: 30, label: '+30′' },
  { delta: 60, label: '+1h' },
];

function formatDeltaBadge(deltaMinutes: number): string {
  const sign = deltaMinutes > 0 ? '+' : '-';
  const abs = Math.abs(deltaMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h > 0 && m === 0) return `${sign}${h}h`;
  if (h > 0) return `${sign}${h}h ${m}′`;
  return `${sign}${m}′`;
}

export function CoachShiftSessionModal({
  group,
  date,
  session,
  onClose,
}: CoachShiftSessionModalProps) {
  const { mutate, t } = useApp();

  const { baseStartMin, baseEndMin } = useMemo(() => {
    if (session.blocks.length === 0) {
      return {
        baseStartMin: parseTimeMinutes(session.startTime),
        baseEndMin: parseTimeMinutes(session.endTime),
      };
    }
    let minStart = parseTimeMinutes(session.startTime);
    let maxEnd = parseTimeMinutes(session.endTime);
    for (const block of session.blocks) {
      const bs = parseTimeMinutes(block.startTime);
      const be = parseTimeMinutes(block.endTime);
      if (bs < minStart) minStart = bs;
      if (be > maxEnd) maxEnd = be;
    }
    return { baseStartMin: minStart, baseEndMin: maxEnd };
  }, [session]);

  const [deltaMinutes, setDeltaMinutes] = useState(0);
  const [scope, setScope] = useState<'DAY' | 'RECURRING'>('DAY');
  const [keypadOpen, setKeypadOpen] = useState(false);

  const minDelta = -baseStartMin;
  const maxDelta = 24 * 60 - baseEndMin;
  const clampDelta = (d: number) => Math.max(minDelta, Math.min(maxDelta, d));

  const currentStart = formatTimeMinutes(baseStartMin);
  const currentEnd = formatTimeMinutes(baseEndMin);
  const shiftedStart = formatTimeMinutes(baseStartMin + deltaMinutes);
  const shiftedEnd = formatTimeMinutes(baseEndMin + deltaMinutes);
  const weekdayLabel = t.plan.weekdays[weekdayKeyOf(date)];

  const handleSave = () => {
    if (deltaMinutes === 0) return;
    mutate((s) => shiftCoachSessionTimes(s, group, date, session.id, deltaMinutes, scope));
    onClose();
  };

  return (
    <>
      <Modal
        title={t.coach.schedule.shiftSession}
        eyebrow={group.name}
        tone={group.tone}
        fitContent
        onClose={onClose}
        footer={
          <div className="flex w-full items-center gap-2">
            <button type="button" className="kh-btn pressable flex-1" onClick={onClose}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="kh-btn pressable flex-1"
              data-variant="solid"
              disabled={deltaMinutes === 0}
              onClick={handleSave}
            >
              {t.common.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="kh-inner flex items-center justify-between gap-3 p-3">
            <div className="flex min-w-0 items-center gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
                  {t.coach.schedule.currentRange}
                </div>
                <div className="text-sm font-bold tabular-nums text-muted">
                  {currentStart}–{currentEnd}
                </div>
              </div>
              <ArrowRight size={16} className="flex-none text-muted" aria-hidden="true" />
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
                  {t.coach.schedule.shiftedRange}
                </div>
                <div className="text-sm font-extrabold tabular-nums text-ink">
                  {shiftedStart}–{shiftedEnd}
                </div>
              </div>
            </div>
            {deltaMinutes !== 0 && (
              <span className="kh-tag flex-none tabular-nums" data-tone={group.tone}>
                {formatDeltaBadge(deltaMinutes)}
              </span>
            )}
          </div>

          <Field label={t.coach.schedule.shiftBy}>
            <div className="grid grid-cols-3 gap-2">
              {QUICK_SHIFT_STEPS.map((step) => {
                const nextDelta = clampDelta(deltaMinutes + step.delta);
                return (
                  <button
                    key={step.delta}
                    type="button"
                    className="kh-btn pressable tabular-nums"
                    data-size="sm"
                    disabled={nextDelta === deltaMinutes}
                    onClick={() => setDeltaMinutes((prev) => clampDelta(prev + step.delta))}
                  >
                    {step.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label={t.coach.schedule.newStartTime}>
            <button
              type="button"
              className="kh-input pressable flex w-full items-center justify-between font-extrabold tabular-nums"
              onClick={() => setKeypadOpen(true)}
            >
              <span>{shiftedStart}</span>
              <Clock size={16} className="text-muted" aria-hidden="true" />
            </button>
          </Field>

          <Field label={t.coach.schedule.applyScope}>
            <Segmented
              value={scope}
              onChange={setScope}
              label={t.coach.schedule.applyScope}
              options={[
                { value: 'DAY', label: t.coach.schedule.thisDayOnly },
                {
                  value: 'RECURRING',
                  label: t.coach.schedule.everyWeekday.replace('{day}', weekdayLabel),
                },
              ]}
            />
          </Field>
        </div>
      </Modal>

      {keypadOpen && (
        <TimeKeypadModal
          title={t.coach.schedule.newStartTime}
          value={shiftedStart}
          tone={group.tone}
          onSave={(hhmm) => setDeltaMinutes(clampDelta(parseTimeMinutes(hhmm) - baseStartMin))}
          onClose={() => setKeypadOpen(false)}
        />
      )}
    </>
  );
}
