import { ChevronDown, MoreHorizontal, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteDayMeta, patchDayMeta, restoreDayMeta } from '../../context/actions';
import { apparatusMinutes, weekdayDefaultMinutes } from '../../context/appStorage';
import { SORENESS_AREAS } from '../../data/apparatus';
import type { Apparatus, TrainingDayMeta } from '../../types';
import { cn } from '../../utils/cn';
import { formatMinutes } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { sorenessAreaLabel } from '../../utils/stats';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Field, RatingPicker, Stepper } from '../common/Controls';
import { DurationKeypadModal } from '../common/TimeKeypadModal';

/**
 * The daily log of one day, edited in place. Every field is optional and saves immediately:
 * three 1-5 wellness ratings (soreness with a body-area selector), the whole-session duration (default from
 * Settings), per-apparatus durations (30 min by default, customisable in Settings) and free-text notes.
 */
export function DailyLogEditor({ date }: { date: string }) {
  const { state, mutate, t, apparatusList, code, apparatusName, confirm, dayMetaByDate } = useApp();
  const meta: TrainingDayMeta = dayMetaByDate.get(date) ?? { date };
  const patch = (change: Partial<TrainingDayMeta>) => mutate((s) => patchDayMeta(s, date, change));
  const durations = meta.apparatusDurations ?? {};
  const defaultSession = weekdayDefaultMinutes(state.settings, date);

  const [areasExpanded, setAreasExpanded] = useState(false);
  const [newAreaText, setNewAreaText] = useState('');
  const [scoresOpen, setScoresOpen] = useState(true);
  const [perApparatusOpen, setPerApparatusOpen] = useState(false);
  const [keypadTarget, setKeypadTarget] = useState<'total' | Apparatus | null>(null);

  const availableAreas = useMemo(
    () => state.settings.sorenessAreas ?? [...SORENESS_AREAS],
    [state.settings.sorenessAreas],
  );
  const recentAreas = useMemo(
    () => (state.settings.recentSorenessAreas ?? []).filter((a) => availableAreas.includes(a)),
    [state.settings.recentSorenessAreas, availableAreas],
  );
  const selectedAreas = meta.sorenessAreas ?? [];

  const areaLabel = (area: string) => sorenessAreaLabel(area, t.areas);

  const collapsedAreas = (() => {
    const top3 = [...recentAreas, ...availableAreas.filter((a) => !recentAreas.includes(a))].slice(0, 3);
    const out = [...top3];
    for (const sel of selectedAreas) {
      if (!out.includes(sel)) out.push(sel);
    }
    return out;
  })();

  const toggleArea = (area: string) => {
    const isSelected = selectedAreas.includes(area);
    const nextSelected = isSelected
      ? selectedAreas.filter((a) => a !== area)
      : [...selectedAreas, area];
    mutate((s) => {
      const withMeta = patchDayMeta(s, date, { sorenessAreas: nextSelected.length ? nextSelected : undefined });
      if (isSelected) return withMeta;
      const prevRecent = withMeta.settings.recentSorenessAreas ?? [];
      return {
        ...withMeta,
        settings: {
          ...withMeta.settings,
          recentSorenessAreas: [area, ...prevRecent.filter((a) => a !== area)],
        },
      };
    });
  };

  const deleteArea = (area: string) => {
    mutate((s) => {
      const current = s.settings.sorenessAreas ?? [...SORENESS_AREAS];
      const nextAreas = current.filter((a) => a !== area);
      const nextRecent = (s.settings.recentSorenessAreas ?? []).filter((a) => a !== area);
      return {
        ...s,
        settings: {
          ...s.settings,
          sorenessAreas: nextAreas,
          recentSorenessAreas: nextRecent,
        },
      };
    });
  };

  const addCustomArea = () => {
    const trimmed = newAreaText.trim();
    if (!trimmed) return;
    const existing = availableAreas.find((a) => a.toLowerCase() === trimmed.toLowerCase() || areaLabel(a).toLowerCase() === trimmed.toLowerCase());
    const targetArea = existing ?? trimmed;
    const nextSelected = selectedAreas.includes(targetArea) ? selectedAreas : [...selectedAreas, targetArea];
    mutate((s) => {
      const base = patchDayMeta(s, date, { sorenessAreas: nextSelected });
      const current = base.settings.sorenessAreas ?? [...SORENESS_AREAS];
      const nextAreas = current.includes(targetArea) ? current : [...current, targetArea];
      const prevRecent = base.settings.recentSorenessAreas ?? [];
      return {
        ...base,
        settings: {
          ...base.settings,
          sorenessAreas: nextAreas,
          recentSorenessAreas: [targetArea, ...prevRecent.filter((a) => a !== targetArea)],
        },
      };
    });
    setNewAreaText('');
  };

  const setApparatus = (apparatus: Apparatus, minutes: number | undefined) => {
    const next = { ...durations };
    if (minutes === undefined) delete next[apparatus]; else next[apparatus] = minutes;
    patch({ apparatusDurations: Object.keys(next).length ? next : undefined });
  };
  const loggedApparatusCount = apparatusList.filter((ap) => durations[ap] !== undefined).length;
  const loggedApparatusMinutes = apparatusList.reduce((sum, ap) => sum + (durations[ap] ?? 0), 0);
  const scoreParts = [
    meta.energyBefore !== undefined && `${t.daily.energyShort} ${meta.energyBefore}`,
    meta.satisfaction !== undefined && `${t.daily.satisfactionShort} ${meta.satisfaction}`,
    meta.soreness !== undefined && `${t.daily.sorenessShort} ${meta.soreness}`,
  ].filter(Boolean) as string[];
  const hasAny = dayMetaByDate.has(date);

  return (
    <div className="kh-inner space-y-5 p-4">
      <div>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 py-1 text-left"
          onClick={() => setScoresOpen((v) => !v)}
          aria-expanded={scoresOpen}
        >
          <span className="flex items-center gap-2">
            <span className="kh-label !mb-0">{t.daily.scores}</span>
            {!scoresOpen && scoreParts.length > 0 && (
              <span className="kh-tag text-[11px] font-bold tabular-nums">
                {scoreParts.join(' · ')}
              </span>
            )}
          </span>
          <ChevronDown
            size={15}
            className={cn('text-muted/60 transition-transform duration-200', scoresOpen && 'rotate-180')}
          />
        </button>
        <Collapse open={scoresOpen}>
          <div className="space-y-5 pt-3">
            <Field label={t.daily.energy} hint="1–5">
              <RatingPicker value={meta.energyBefore} onChange={(energyBefore) => patch({ energyBefore })} label={t.daily.energy} tone="PB" />
            </Field>
            <Field label={t.daily.satisfaction} hint="1–5">
              <RatingPicker value={meta.satisfaction} onChange={(satisfaction) => patch({ satisfaction })} label={t.daily.satisfaction} tone="FX" />
            </Field>
            <Field label={t.daily.soreness} hint="1–5">
              <RatingPicker value={meta.soreness} onChange={(soreness) => patch({ soreness })} label={t.daily.soreness} tone="PH" />
              {meta.soreness !== undefined && (
                <div className="mt-2.5 space-y-2">
                  <div className="text-xs font-bold text-muted">{t.daily.sorenessAreas}</div>
                  <div role="group" aria-label={t.daily.sorenessAreas} className="flex flex-wrap items-center gap-1.5">
                    {(areasExpanded ? availableAreas : collapsedAreas).map((area) => {
                      const active = selectedAreas.includes(area);
                      return (
                        <span key={area} className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            className="kh-chip pressable"
                            data-tone="PH"
                            aria-pressed={active}
                            onClick={() => toggleArea(area)}
                          >
                            {areaLabel(area)}
                          </button>
                          {areasExpanded && (
                            <button
                              type="button"
                              className="kh-mini-btn pressable !size-6 text-muted hover:text-ink"
                              aria-label={`${t.common.remove} ${areaLabel(area)}`}
                              onClick={() => deleteArea(area)}
                            >
                              <X size={12} strokeWidth={2.6} />
                            </button>
                          )}
                        </span>
                      );
                    })}
                    <button
                      type="button"
                      className="kh-chip pressable"
                      aria-expanded={areasExpanded}
                      aria-label={t.daily.moreAreas}
                      title={t.daily.moreAreas}
                      onClick={() => setAreasExpanded((v) => !v)}
                    >
                      <MoreHorizontal size={15} />
                    </button>
                  </div>
                  {areasExpanded && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        className="kh-input !min-h-9 flex-1 !py-1.5 text-sm"
                        value={newAreaText}
                        placeholder={t.daily.addAreaPlaceholder}
                        onChange={(e) => setNewAreaText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomArea();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="kh-btn pressable"
                        data-size="sm"
                        disabled={!newAreaText.trim()}
                        onClick={addCustomArea}
                        aria-label={t.common.add}
                      >
                        <Plus size={15} strokeWidth={2.6} /> {t.common.add}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </Field>
          </div>
        </Collapse>
      </div>

      <Field label={t.daily.totalDuration}>
        {meta.totalDurationMinutes === undefined ? (
          <button type="button" className="kh-chip pressable" onClick={() => patch({ totalDurationMinutes: defaultSession })}>
            <Plus size={15} strokeWidth={2.6} /> {fmt(t.daily.addDefault, { n: defaultSession })}
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <Stepper
              value={meta.totalDurationMinutes}
              onChange={(totalDurationMinutes) => patch({ totalDurationMinutes })}
              step={5}
              max={600}
              displayValue={(
                <button
                  type="button"
                  className="pressable rounded-lg px-1.5 py-0.5 hover:bg-hover"
                  onClick={() => setKeypadTarget('total')}
                  aria-label={t.daily.totalDuration}
                >
                  {formatMinutes(meta.totalDurationMinutes)}
                </button>
              )}
              label={t.daily.totalDuration}
            />
            <button type="button" className="kh-mini-btn pressable" onClick={() => patch({ totalDurationMinutes: undefined })} aria-label={t.common.clear} title={t.common.clear}><X size={16} /></button>
          </div>
        )}
      </Field>

      <div>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 py-1 text-left"
          onClick={() => setPerApparatusOpen((v) => !v)}
          aria-expanded={perApparatusOpen}
        >
          <span className="flex items-center gap-2">
            <span className="kh-label !mb-0">{t.daily.perApparatus}</span>
            {loggedApparatusCount > 0 && (
              <span className="kh-tag text-[11px] font-bold tabular-nums">
                {loggedApparatusCount} · {formatMinutes(loggedApparatusMinutes)}
              </span>
            )}
          </span>
          <ChevronDown
            size={15}
            className={cn('text-muted/60 transition-transform duration-200', perApparatusOpen && 'rotate-180')}
          />
        </button>
        <Collapse open={perApparatusOpen}>
          <div className="pt-2">
            <div className="flex flex-wrap gap-1.5">
              {apparatusList.map((apparatus) => (
                <button key={apparatus} type="button" className="kh-chip pressable" data-tone={apparatus} aria-pressed={durations[apparatus] !== undefined}
                  aria-label={`${code(apparatus)} · ${apparatusName(apparatus)}`} title={apparatusName(apparatus)}
                  onClick={() => setApparatus(apparatus, durations[apparatus] === undefined ? apparatusMinutes(state.settings, apparatus) : undefined)}>
                  <ApparatusIcon apparatus={apparatus} size={18} />
                </button>
              ))}
            </div>
            {apparatusList.some((apparatus) => durations[apparatus] !== undefined) && (
              <div className="mt-2.5 space-y-1.5">
                {apparatusList.filter((apparatus) => durations[apparatus] !== undefined).map((apparatus) => (
                  <div key={apparatus} className="flex items-center gap-3">
                    <span data-tone={apparatus} className="kh-tag inline-flex !h-7 w-10 items-center justify-center" aria-label={apparatusName(apparatus)} title={apparatusName(apparatus)}>
                      <ApparatusIcon apparatus={apparatus} size={16} />
                    </span>
                    <Stepper
                      value={durations[apparatus]!}
                      onChange={(minutes) => setApparatus(apparatus, minutes)}
                      step={5}
                      min={5}
                      max={300}
                      displayValue={(
                        <button
                          type="button"
                          className="pressable rounded-lg px-1.5 py-0.5 hover:bg-hover"
                          onClick={() => setKeypadTarget(apparatus)}
                          aria-label={apparatusName(apparatus)}
                        >
                          {durations[apparatus]!} {t.common.min}
                        </button>
                      )}
                      label={apparatusName(apparatus)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </Collapse>
      </div>

      <Field label={t.daily.notes}>
        <textarea className="kh-input" rows={3} value={meta.dayNotes ?? ''} placeholder={t.daily.notesPlaceholder}
          onChange={(event) => patch({ dayNotes: event.target.value || undefined })} />
      </Field>

      {hasAny && (
        <button type="button" className="kh-btn pressable" data-variant="danger" data-size="sm"
          onClick={async () => {
            if (await confirm({ title: t.daily.clearLog, message: t.daily.deleteMsg })) {
              const deletedMeta = dayMetaByDate.get(date);
              mutate((s) => deleteDayMeta(s, date));
              if (deletedMeta) {
                offerRemovalUndo(() => mutate((s) => restoreDayMeta(s, deletedMeta)), { label: t.common.deleted });
              }
            }
          }}>
          <Trash2 size={15} /> {t.daily.clearLog}
        </button>
      )}

      {keypadTarget !== null && (
        <DurationKeypadModal
          title={keypadTarget === 'total' ? t.daily.totalDuration : apparatusName(keypadTarget)}
          initialMinutes={
            keypadTarget === 'total'
              ? (meta.totalDurationMinutes ?? defaultSession)
              : (durations[keypadTarget] ?? apparatusMinutes(state.settings, keypadTarget))
          }
          min={keypadTarget === 'total' ? 0 : 5}
          max={keypadTarget === 'total' ? 600 : 300}
          tone={keypadTarget === 'total' ? 'DAILY' : keypadTarget}
          onSave={(minutes) => {
            if (keypadTarget === 'total') patch({ totalDurationMinutes: minutes });
            else setApparatus(keypadTarget, minutes);
          }}
          onClose={() => setKeypadTarget(null)}
        />
      )}
    </div>
  );
}
