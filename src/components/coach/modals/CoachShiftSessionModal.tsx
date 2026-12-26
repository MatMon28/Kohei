import { CalendarDays } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import type { CoachGroup, CoachPlannedSession } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  formatTimeMinutes,
  moveCoachSessionToDay,
  parseTimeMinutes,
  resolveEffectiveGroupDay,
  shiftCoachSessionTimes,
} from '../../../utils/coachSchedule';
import { formatDay, todayKey } from '../../../utils/dates';
import { weekDaysOf, weekStartOf, weekdayKeyOf } from '../../../utils/planning';
import { fmt } from '../../../utils/search';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { MonthCalendarModal } from '../../common/MonthCalendarModal';
import { TimeKeypadModal } from '../../common/TimeKeypadModal';

export interface CoachShiftSessionModalProps {
  group: CoachGroup;
  date: string;
  session: CoachPlannedSession;
  onClose: () => void;
}

const QUICK_SHIFT_STEPS: Array<{ delta: number; label: string }> = [
  { delta: 15, label: '+15′' },
  { delta: 30, label: '+30′' },
  { delta: 60, label: '+1h' },
  { delta: -15, label: '-15′' },
  { delta: -30, label: '-30′' },
  { delta: -60, label: '-1h' },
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
  const { state, mutate, confirm, t, lang } = useApp();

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

  const [mode, setMode] = useState<'TIME' | 'DAY'>('TIME');
  const [targetDate, setTargetDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [deltaMinutes, setDeltaMinutes] = useState(0);
  const [scope, setScope] = useState<'DAY' | 'RECURRING'>('DAY');
  const [timeKeypadOpen, setTimeKeypadOpen] = useState(false);

  const monday = state.settings.weekStartsOnMonday;
  const weekDays = useMemo(
    () => weekDaysOf(weekStartOf(date, monday)),
    [date, monday],
  );
  const today = todayKey();

  const plannedDates = useMemo(() => {
    const marked = new Set<string>();
    const hasPlannedSession = (d: string) => {
      const resolved = resolveEffectiveGroupDay(state, group, d);
      return !resolved.isRest && resolved.sessions.some((s) => !s.isRest && s.blocks.length > 0);
    };
    for (const d of weekDays) {
      if (hasPlannedSession(d)) marked.add(d);
    }
    for (const dp of state.coachDayPlans) {
      if (dp.groupId !== group.id) continue;
      if (hasPlannedSession(dp.date)) marked.add(dp.date);
    }
    if (targetDate && hasPlannedSession(targetDate)) marked.add(targetDate);
    return marked;
  }, [state, group, weekDays, targetDate]);

  const canSave = mode === 'TIME' ? deltaMinutes !== 0 : Boolean(targetDate && targetDate !== date);
  const { dirty } = useUnsavedGuard(canSave);

  const minDelta = -baseStartMin;
  const maxDelta = 24 * 60 - baseEndMin;
  const clampDelta = (d: number) => Math.max(minDelta, Math.min(maxDelta, d));

  const shiftedStart = formatTimeMinutes(baseStartMin + deltaMinutes);
  const shiftedEnd = formatTimeMinutes(baseEndMin + deltaMinutes);
  const weekdayLabel = t.plan.weekdays[weekdayKeyOf(date)];
  const externalDateSelected = Boolean(targetDate && !weekDays.includes(targetDate));

  const handleSave = async () => {
    if (mode === 'TIME') {
      if (deltaMinutes === 0) return;
      mutate((s) => shiftCoachSessionTimes(s, group, date, session.id, deltaMinutes, scope));
      onClose();
      return;
    }
    if (!targetDate || targetDate === date) return;
    const targetResolved = resolveEffectiveGroupDay(state, group, targetDate);
    const targetHasSession =
      !targetResolved.isRest &&
      targetResolved.sessions.some((s) => !s.isRest && s.blocks.length > 0);
    if (targetHasSession) {
      const ok = await confirm({
        title: t.coach.schedule.replaceSessionTitle,
        message: fmt(t.coach.schedule.replaceSessionMsg, {
          day: formatDay(targetDate, lang, 'short'),
          group: group.name,
        }),
        confirmLabel: t.coach.schedule.replaceSessionConfirm,
        danger: true,
      });
      if (!ok) return;
    }
    mutate((s) => moveCoachSessionToDay(s, group, date, session.id, targetDate, deltaMinutes, true));
    onClose();
  };

  const timeControls = (
    <>
      <button
        type="button"
        onClick={() => setTimeKeypadOpen(true)}
        aria-label={`${t.coach.schedule.newStartTime}: ${shiftedStart}–${shiftedEnd}`}
        className="kh-input pressable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
      >
        <span className="text-base font-extrabold tabular-nums text-ink">
          {shiftedStart}–{shiftedEnd}
        </span>
        {deltaMinutes !== 0 && (
          <span className="kh-tag flex-none tabular-nums" data-tone={group.tone}>
            {formatDeltaBadge(deltaMinutes)}
          </span>
        )}
      </button>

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
    </>
  );

  return (
    <>
      <Modal
        title={t.coach.schedule.shiftSession}
        eyebrow={group.name}
        tone={group.tone}
        fitContent
        unsaved={{
          dirty,
          onSave: () => {
            void handleSave();
          },
          canSave,
        }}
        onClose={onClose}
        footer={
          <div className="flex w-full items-center gap-2">
            <button type="button" className="kh-btn pressable flex-1" onClick={onClose}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="kh-btn pressable flex-1"
              data-variant="tone"
              data-tone={group.tone}
              disabled={!canSave}
              onClick={() => {
                void handleSave();
              }}
            >
              {t.common.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <Segmented
            value={mode}
            onChange={setMode}
            label={t.coach.schedule.shiftModeLabel}
            options={[
              { value: 'TIME', label: t.coach.schedule.shiftModeTime },
              { value: 'DAY', label: t.coach.schedule.shiftModeDay },
            ]}
          />

          {mode === 'DAY' && (
            <Field label={t.coach.schedule.targetDay}>
              <div className="grid grid-cols-7 gap-1.5">
                {weekDays.map((d) => {
                  const isSource = d === date;
                  const isSelected = d === targetDate;
                  const hasSession = plannedDates.has(d);
                  const wd = t.plan.weekdaysShort[weekdayKeyOf(d)];
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={isSource}
                      aria-pressed={isSelected}
                      aria-label={formatDay(d, lang, 'short')}
                      data-tone={isSelected ? group.tone : undefined}
                      onClick={() => setTargetDate(d)}
                      className={cn(
                        'flex flex-col items-center justify-center rounded-xl border px-1 py-2 text-center transition-colors',
                        isSource
                          ? 'cursor-not-allowed border-dashed border-line text-muted opacity-50'
                          : isSelected
                            ? 'pressable bg-tone text-tone-ink border-tone-border'
                            : 'pressable border-line bg-inset text-ink hover:bg-card',
                      )}
                    >
                      <span className="text-[0.6875rem] font-extrabold uppercase leading-none opacity-80">
                        {wd}
                      </span>
                      <span className="mt-1 text-sm font-extrabold tabular-nums leading-none">
                        {Number(d.slice(8))}
                      </span>
                      <span
                        className={cn(
                          'mt-1 size-1 rounded-full bg-current',
                          hasSession ? 'opacity-65' : 'opacity-0',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="kh-btn pressable mt-2 flex w-full items-center justify-center gap-2"
                data-size="sm"
                data-tone={externalDateSelected ? group.tone : undefined}
                data-variant={externalDateSelected ? 'tone' : undefined}
                onClick={() => setCalendarOpen(true)}
              >
                <CalendarDays size={15} aria-hidden="true" />
                <span>
                  {externalDateSelected
                    ? formatDay(targetDate, lang, 'short')
                    : t.coach.schedule.pickAnotherDate}
                </span>
              </button>
            </Field>
          )}

          {timeControls}

          {mode === 'TIME' && (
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
          )}
        </div>
      </Modal>

      {timeKeypadOpen && (
        <TimeKeypadModal
          title={t.coach.schedule.newStartTime}
          value={shiftedStart}
          tone={group.tone}
          onSave={(hhmm) => setDeltaMinutes(clampDelta(parseTimeMinutes(hhmm) - baseStartMin))}
          onClose={() => setTimeKeypadOpen(false)}
        />
      )}

      {calendarOpen && (
        <MonthCalendarModal
          mode="day"
          title={t.coach.schedule.targetDay}
          anchorDate={targetDate || date}
          selectedDate={targetDate || undefined}
          markedDates={plannedDates}
          prevLabel={t.training.prevDay}
          nextLabel={t.training.nextDay}
          footerLabel={t.training.goToday}
          footerDisabled={today === date}
          onFooterClick={() => setTargetDate(today)}
          onSelectDay={(d) => {
            if (d !== date) setTargetDate(d);
          }}
          onClose={() => setCalendarOpen(false)}
        />
      )}
    </>
  );
}
