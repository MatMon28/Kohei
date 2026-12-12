import { Calendar, ChevronDown, Clock, MapPin, Moon, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { apparatusMinutes, normalizeCoachSettings } from '../../../context/appStorage';
import type { CoachSettings, PlanBlockTapBehavior, Settings, WeekdayKey, WeekdayScheduleDefault } from '../../../types';
import { cn } from '../../../utils/cn';
import { formatMinutes } from '../../../utils/dates';
import { orderedWeekdays } from '../../../utils/planning';
import { CoachPlacesManager } from '../../coach/CoachPlacesManager';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Collapse } from '../../common/Collapse';
import { Segmented } from '../../common/Controls';
import { SettingsSection, SubSection } from './SettingsParts';

export interface DurationEditorConfig {
  title: string;
  initialMinutes: number;
  min: number;
  max: number;
  tone?: string;
  onSave: (minutes: number) => void;
}

export function SettingsScheduleSection({
  patch,
  onEditDuration,
}: {
  patch: (change: Partial<Settings>) => void;
  onEditDuration: (config: DurationEditorConfig) => void;
}) {
  const { state, isCoach, t, apparatusList, apparatusName } = useApp();
  const { settings } = state;
  const [durationsOpen, setDurationsOpen] = useState(false);

  const coachSettings = normalizeCoachSettings(settings.coach);
  const patchCoachSettings = (change: Partial<CoachSettings>) =>
    patch({ coach: { ...coachSettings, ...change } });

  return (
    <SettingsSection
      icon={isCoach ? <MapPin size={17} /> : <Calendar size={17} />}
      tone="DAILY"
      title={isCoach ? t.coach.settings.placesAndSchedule : t.settings.trainingSchedule}
      defaultOpen={false}
    >
      <SubSection title={t.settings.weekStart}>
        <Segmented
          value={settings.weekStartsOnMonday ? 'MON' : 'SUN'}
          label={t.settings.weekStart}
          options={[
            { value: 'MON', label: t.settings.monday },
            { value: 'SUN', label: t.settings.sunday },
          ]}
          onChange={(val) => patch({ weekStartsOnMonday: val === 'MON' })}
        />
      </SubSection>

      <SubSection title={t.plan.tapBehaviorTitle} hint={t.plan.tapBehaviorHint}>
        <Segmented<PlanBlockTapBehavior>
          value={settings.planBlockTapBehavior ?? 'ADD'}
          label={t.plan.tapBehaviorTitle}
          className="[&>button]:!px-2 [&>button]:!text-xs"
          options={[
            { value: 'ADD', label: t.plan.tapBehaviorAdd },
            { value: 'TOGGLE', label: t.plan.tapBehaviorToggle },
          ]}
          onChange={(planBlockTapBehavior) => patch({ planBlockTapBehavior })}
        />
      </SubSection>

      {isCoach ? (
        <>
          <SubSection title={t.coach.settings.defaultBlockDuration}>
            <div className="flex justify-end">
              <button
                type="button"
                className="kh-btn pressable tabular-nums"
                data-size="sm"
                data-variant="tone"
                data-tone="DAILY"
                onClick={() =>
                  onEditDuration({
                    title: t.coach.settings.defaultBlockDuration,
                    initialMinutes: coachSettings.defaultBlockMinutes,
                    min: 5,
                    max: 240,
                    tone: 'DAILY',
                    onSave: (defaultBlockMinutes) => patchCoachSettings({ defaultBlockMinutes }),
                  })
                }
              >
                <Clock size={13} />
                <span>{formatMinutes(coachSettings.defaultBlockMinutes, t.common.min)}</span>
                <Pencil size={12} className="opacity-70" />
              </button>
            </div>
          </SubSection>

          <SubSection title={t.coach.settings.placesTitle} hint={t.coach.settings.placesHint}>
            <CoachPlacesManager variant="settings" />
          </SubSection>
        </>
      ) : (
        <>
          <SubSection title={t.settings.weeklySchedule} hint={t.settings.weeklyScheduleHint}>
            <div className="space-y-2">
              {orderedWeekdays(settings.weekStartsOnMonday).map((wd: WeekdayKey) => {
                const entry: WeekdayScheduleDefault = settings.weekdayScheduleDefaults?.[wd] ?? { mode: 'GENERIC' };
                const isRest = Boolean(entry.isRest);
                const dayMinutes = entry.customMinutes ?? settings.defaultSessionDurationMinutes;
                const setWeekday = (next: WeekdayScheduleDefault) => {
                  const map = { ...(settings.weekdayScheduleDefaults ?? {}) };
                  map[wd] = next;
                  patch({ weekdayScheduleDefaults: map });
                };
                return (
                  <div
                    key={wd}
                    data-tone={isRest ? 'SR' : 'FX'}
                    className="space-y-2 rounded-2xl border border-tone-border bg-tone px-3 py-2.5 text-tone-ink"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex-none" data-tone-ink>
                          {isRest ? <Moon size={15} /> : <Clock size={15} />}
                        </span>
                        <span className="text-xs font-extrabold" data-tone-ink>{t.plan.weekdays[wd]}</span>
                      </span>
                      <Segmented
                        value={isRest ? 'REST' : 'TRAIN'}
                        label={t.plan.weekdays[wd]}
                        onTile
                        className="!w-auto shrink-0"
                        options={[
                          { value: 'REST', label: t.plan.rest },
                          { value: 'TRAIN', label: t.settings.train },
                        ]}
                        onChange={(val) => {
                          if (val === 'REST') {
                            setWeekday({ ...entry, isRest: true });
                          } else {
                            setWeekday({
                              ...entry,
                              isRest: false,
                              mode: 'GENERIC',
                              customMinutes: undefined,
                            });
                          }
                        }}
                      />
                    </div>
                    {!isRest && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          className="kh-btn pressable tabular-nums"
                          data-size="sm"
                          data-variant="tone"
                          data-tone="FX"
                          onClick={() =>
                            onEditDuration({
                              title: `${t.plan.weekdays[wd]} · ${t.settings.session}`,
                              initialMinutes: dayMinutes,
                              min: 15,
                              max: 480,
                              tone: 'FX',
                              onSave: (customMinutes) =>
                                setWeekday(
                                  customMinutes === settings.defaultSessionDurationMinutes
                                    ? { ...entry, isRest: false, mode: 'GENERIC', customMinutes: undefined }
                                    : { ...entry, isRest: false, mode: 'CUSTOM', customMinutes },
                                ),
                            })
                          }
                        >
                          <Clock size={13} />
                          <span>{formatMinutes(dayMinutes, t.common.min)}</span>
                          <Pencil size={12} className="opacity-70" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </SubSection>

          <SubSection title={t.settings.durations}>
            <div className="rounded-2xl border border-line bg-inset overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setDurationsOpen((v) => !v)}
                  aria-expanded={durationsOpen}
                  className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
                >
                  <ChevronDown
                    size={15}
                    className={cn('flex-none text-muted transition-transform duration-200', durationsOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                  <span className="truncate text-xs font-extrabold">{t.settings.session}</span>
                </button>
                <button
                  type="button"
                  className="kh-btn pressable tabular-nums"
                  data-size="sm"
                  data-variant="tone"
                  data-tone="DAILY"
                  onClick={() =>
                    onEditDuration({
                      title: t.settings.session,
                      initialMinutes: settings.defaultSessionDurationMinutes,
                      min: 15,
                      max: 480,
                      tone: 'DAILY',
                      onSave: (defaultSessionDurationMinutes) => patch({ defaultSessionDurationMinutes }),
                    })
                  }
                >
                  <Clock size={13} />
                  <span>{formatMinutes(settings.defaultSessionDurationMinutes, t.common.min)}</span>
                  <Pencil size={12} className="opacity-70" />
                </button>
              </div>
              <Collapse open={durationsOpen}>
                <div className="space-y-1.5 border-t border-line px-2.5 pb-2.5 pt-2">
                  {apparatusList.map((apparatus) => {
                    const apMins = apparatusMinutes(settings, apparatus);
                    return (
                      <div key={apparatus} className="flex items-center justify-between gap-2 rounded-xl bg-card px-2.5 py-1.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span data-tone={apparatus} className="grid size-7 flex-none place-items-center rounded-full bg-tone text-tone-ink" data-tone-ink>
                            <ApparatusIcon apparatus={apparatus} size={15} />
                          </span>
                          <span className="truncate text-xs font-bold text-ink">{apparatusName(apparatus)}</span>
                        </span>
                        <button
                          type="button"
                          className="kh-btn pressable tabular-nums"
                          data-size="sm"
                          data-variant="tone"
                          data-tone={apparatus}
                          onClick={() =>
                            onEditDuration({
                              title: apparatusName(apparatus),
                              initialMinutes: apMins,
                              min: 5,
                              max: 240,
                              tone: apparatus,
                              onSave: (minutes) =>
                                patch({ defaultApparatusDurationMinutes: { ...settings.defaultApparatusDurationMinutes, [apparatus]: minutes } }),
                            })
                          }
                        >
                          <Clock size={13} />
                          <span>{formatMinutes(apMins, t.common.min)}</span>
                          <Pencil size={12} className="opacity-70" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </Collapse>
            </div>
          </SubSection>
        </>
      )}
    </SettingsSection>
  );
}
