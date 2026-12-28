import { AlertTriangle, Check, ChevronRight, ClipboardCheck, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatInjuryLabel } from '../../context/actions';
import { useApp } from '../../context/AppContext';
import type { AttendanceStatus, CoachAthlete, CoachInjury } from '../../types';
import { cn } from '../../utils/cn';
import { fmt } from '../../utils/search';
import { BodyPartIcon } from '../common/BodyPartIcon';
import { EmptyHint, StoredTile } from '../common/Tile';

export interface QuickStartStep {
  id: string;
  done: boolean;
  tone?: string;
  icon?: ReactNode;
  label: string;
  actionLabel: string;
  onAction: () => void;
}

export function CoachQuickStartCard({
  steps,
  onDismiss,
}: {
  steps: QuickStartStep[];
  onDismiss: () => void;
}) {
  const { t } = useApp();
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <section data-tone="FX" className="kh-card space-y-2.5 p-3.5" aria-label={t.coach.quickStart.title}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-extrabold text-ink">{t.coach.quickStart.title}</h2>
            <span className="kh-tag flex-none tabular-nums" data-tone={doneCount === steps.length ? 'OK' : 'FX'}>
              <span data-tone-ink>
                {fmt(t.coach.quickStart.progress, { done: doneCount, total: steps.length })}
              </span>
            </span>
          </div>
          <p className="text-xs text-muted">{t.coach.quickStart.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="kh-mini-btn pressable !size-7"
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </div>
      <div className="space-y-1.5">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={step.onAction}
            data-tone={step.done ? 'OK' : (step.tone ?? 'FX')}
            className="kh-inner pressable flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
          >
            <span
              className={`grid size-7 flex-none place-items-center rounded-lg border ${
                step.done
                  ? 'border-tone-border bg-tone-soft text-tone-ink'
                  : 'border-line bg-card text-tone-ink'
              }`}
              data-tone={step.done ? 'OK' : (step.tone ?? 'FX')}
            >
              <span data-tone-ink className="grid place-items-center">
                {step.done ? <Check size={14} /> : step.icon}
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate text-xs font-extrabold', step.done ? 'text-muted line-through' : 'text-ink')}>
                {step.label}
              </span>
              {!step.done && (
                <span className="block truncate text-[11px] font-semibold text-muted">{step.actionLabel}</span>
              )}
            </span>
            {step.done ? (
              <span className="kh-tag flex-none" data-tone="OK">
                <span data-tone-ink>{t.coach.quickStart.doneLabel}</span>
              </span>
            ) : (
              <ChevronRight size={14} className="flex-none text-muted" />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

export interface AthleteSection {
  id: string;
  title?: string;
  athletes: CoachAthlete[];
}

export function CoachAttendanceTile({
  groupAthletesCount,
  athleteSections,
  attendanceCounts,
  attendanceMap,
  activeInjuriesByAthlete,
  compact = false,
  spanFull = false,
  onCycleAttendance,
  onOpenAthlete,
  onOpenInjury,
}: {
  groupAthletesCount: number;
  athleteSections: AthleteSection[];
  attendanceCounts: { present: number; absent: number; late: number; total: number };
  attendanceMap: Map<string, AttendanceStatus>;
  activeInjuriesByAthlete: Map<string, CoachInjury[]>;
  compact?: boolean;
  spanFull?: boolean;
  onCycleAttendance: (athleteId: string) => void;
  onOpenAthlete: (athleteId: string) => void;
  onOpenInjury: (athleteId: string, injuryId?: string) => void;
}) {
  const { t } = useApp();
  const isEmpty = attendanceCounts.total === 0;

  return (
    <StoredTile
      id="coach-tile-attendance"
      tileKey="coach-tr:attendance"
      tourId="coach-training-attendance"
      tone="FX"
      icon={<ClipboardCheck size={20} />}
      code={t.coach.training.attendanceTitle}
      label={t.coach.training.attendanceTitle}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      compactSummary={
        isEmpty
          ? t.coach.training.noAthletesShort
          : `${attendanceCounts.present}/${attendanceCounts.total} ${t.coach.training.presentShort}`
      }
      summary={
        isEmpty
          ? t.coach.training.noAthletesShort
          : `${attendanceCounts.present}/${attendanceCounts.total} ${t.coach.training.presentShort}${attendanceCounts.late ? ` · ${attendanceCounts.late} ${t.coach.training.lateShort}` : ''}${attendanceCounts.absent ? ` · ${attendanceCounts.absent} ${t.coach.training.absentShort}` : ''}`
      }
    >
        {groupAthletesCount > 0 ? (
          <div className="space-y-3">
            {athleteSections.map((sec) => (
              <div key={sec.id} className="space-y-1.5">
                {sec.title && (
                  <div className="px-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-muted">
                    {sec.title}
                  </div>
                )}
                {sec.athletes.map((athlete) => {
                  const status = attendanceMap.get(athlete.id) ?? 'PRESENT';
                  const injuries = activeInjuriesByAthlete.get(athlete.id) ?? [];
                  const statusTone = status === 'PRESENT' ? 'OK' : status === 'LATE' ? 'PB' : 'FAIL';
                  return (
                    <div key={athlete.id} className="kh-inner flex flex-wrap items-center gap-2 p-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <button
                          type="button"
                          data-tone={statusTone}
                          onClick={() => onCycleAttendance(athlete.id)}
                          className="kh-tag pressable flex-none tabular-nums"
                        >
                          {t.coach.attendance[status]}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAthlete(athlete.id)}
                          className="min-w-0 flex-1 truncate text-left text-sm font-extrabold text-ink hover:underline"
                        >
                          {athlete.name}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {injuries.map((inj) => {
                          const parts = inj.bodyParts ?? [];
                          const label = formatInjuryLabel(inj, t.areas);
                          return (
                            <button
                              key={inj.id}
                              type="button"
                              data-tone="FAIL"
                              onClick={() => onOpenInjury(athlete.id, inj.id)}
                              className="kh-tag pressable"
                              title={label}
                            >
                              {parts.length > 0 ? (
                                <span className="inline-flex flex-none items-center gap-0.5">
                                  {parts.slice(0, 2).map((part) => (
                                    <BodyPartIcon key={part} area={part} size={12} />
                                  ))}
                                  {parts.length > 2 && (
                                    <span className="text-[10px] font-extrabold leading-none">
                                      +{parts.length - 2}
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <AlertTriangle size={11} />
                              )}
                              <span className="max-w-[8rem] truncate">{label}</span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.coach.training.addLimitation}
                          title={t.coach.training.addLimitation}
                          onClick={() => onOpenInjury(athlete.id)}
                        >
                          <AlertTriangle size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <EmptyHint>{t.coach.training.noAthletesInGroup}</EmptyHint>
        )}
    </StoredTile>
  );
}
