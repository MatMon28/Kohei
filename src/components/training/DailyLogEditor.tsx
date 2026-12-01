import { Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { deleteDayMeta, patchDayMeta } from '../../context/actions';
import { apparatusMinutes, weekdayDefaultMinutes } from '../../context/appStorage';
import { SORENESS_AREAS } from '../../data/apparatus';
import type { Apparatus, TrainingDayMeta } from '../../types';
import { fmt } from '../../utils/search';
import { ChipMulti, Field, RatingPicker, Stepper } from '../common/Controls';

/**
 * The daily log of one day, edited in place. Every field is optional and saves immediately:
 * three 1-5 wellness ratings (soreness with a body-area selector), the whole-session duration (default from
 * Settings), per-apparatus durations (30 min by default, customisable in Settings) and free-text notes.
 */
export function DailyLogEditor({ date }: { date: string }) {
  const { state, mutate, t, apparatusList, code, apparatusName, confirm } = useApp();
  const meta: TrainingDayMeta = state.dayMeta.find((entry) => entry.date === date) ?? { date };
  const patch = (change: Partial<TrainingDayMeta>) => mutate((s) => patchDayMeta(s, date, change));
  const durations = meta.apparatusDurations ?? {};
  const defaultSession = weekdayDefaultMinutes(state.settings, date);

  const setApparatus = (apparatus: Apparatus, minutes: number | undefined) => {
    const next = { ...durations };
    if (minutes === undefined) delete next[apparatus]; else next[apparatus] = minutes;
    patch({ apparatusDurations: Object.keys(next).length ? next : undefined });
  };
  const hasAny = state.dayMeta.some((entry) => entry.date === date);

  return (
    <div className="kh-inner space-y-5 p-4" data-no-swipe>
      <Field label={t.daily.energy} hint="1–5">
        <RatingPicker value={meta.energyBefore} onChange={(energyBefore) => patch({ energyBefore })} label={t.daily.energy} tone="PB" />
      </Field>
      <Field label={t.daily.satisfaction} hint="1–5">
        <RatingPicker value={meta.satisfaction} onChange={(satisfaction) => patch({ satisfaction })} label={t.daily.satisfaction} tone="FX" />
      </Field>
      <Field label={t.daily.soreness} hint="1–5">
        <RatingPicker value={meta.soreness} onChange={(soreness) => patch({ soreness })} label={t.daily.soreness} tone="PH" />
        {meta.soreness !== undefined && (
          <div className="mt-2.5">
            <div className="mb-1.5 text-xs font-bold text-muted">{t.daily.sorenessAreas}</div>
            <ChipMulti values={meta.sorenessAreas ?? []} label={t.daily.sorenessAreas} tone="PH"
              options={SORENESS_AREAS.map((value) => ({ value, label: t.areas[value] }))}
              onChange={(areas) => patch({ sorenessAreas: areas.length ? areas : undefined })} />
          </div>
        )}
      </Field>

      <Field label={t.daily.totalDuration}>
        {meta.totalDurationMinutes === undefined ? (
          <button type="button" className="kh-chip pressable" onClick={() => patch({ totalDurationMinutes: defaultSession })}>
            <Plus size={15} strokeWidth={2.6} /> {fmt(t.daily.addDefault, { n: defaultSession })}
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <Stepper value={meta.totalDurationMinutes} onChange={(totalDurationMinutes) => patch({ totalDurationMinutes })} step={15} max={600} suffix={t.common.min} label={t.daily.totalDuration} />
            <button type="button" className="kh-mini-btn pressable" onClick={() => patch({ totalDurationMinutes: undefined })} aria-label={t.common.clear} title={t.common.clear}><X size={16} /></button>
          </div>
        )}
      </Field>

      <Field label={t.daily.perApparatus}>
        <div className="flex flex-wrap gap-1.5">
          {apparatusList.map((apparatus) => (
            <button key={apparatus} type="button" className="kh-chip pressable" data-tone={apparatus} aria-pressed={durations[apparatus] !== undefined}
              aria-label={`${code(apparatus)} · ${apparatusName(apparatus)}`} title={apparatusName(apparatus)}
              onClick={() => setApparatus(apparatus, durations[apparatus] === undefined ? apparatusMinutes(state.settings, apparatus) : undefined)}>
              {code(apparatus)}
            </button>
          ))}
        </div>
        {apparatusList.some((apparatus) => durations[apparatus] !== undefined) && (
          <div className="mt-2.5 space-y-1.5">
            {apparatusList.filter((apparatus) => durations[apparatus] !== undefined).map((apparatus) => (
              <div key={apparatus} className="flex items-center gap-3">
                <span data-tone={apparatus} className="kh-tag !h-7 w-12 justify-center !text-[0.8125rem] font-extrabold">{code(apparatus)}</span>
                <Stepper value={durations[apparatus]!} onChange={(minutes) => setApparatus(apparatus, minutes)} step={5} min={5} max={300} suffix={t.common.min} label={apparatusName(apparatus)} />
              </div>
            ))}
          </div>
        )}
      </Field>

      <Field label={t.daily.notes}>
        <textarea className="kh-input" rows={3} value={meta.dayNotes ?? ''} placeholder={t.daily.notesPlaceholder}
          onChange={(event) => patch({ dayNotes: event.target.value || undefined })} />
      </Field>

      {hasAny && (
        <button type="button" className="kh-btn pressable" data-variant="danger" data-size="sm"
          onClick={async () => { if (await confirm({ title: t.daily.clearLog, message: t.daily.deleteMsg })) mutate((s) => deleteDayMeta(s, date)); }}>
          <Trash2 size={15} /> {t.daily.clearLog}
        </button>
      )}
    </div>
  );
}
