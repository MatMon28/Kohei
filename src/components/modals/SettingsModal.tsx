import {
  BellOff, Calendar, Check, ChevronDown, Clock, Database, Download, FileSpreadsheet,
  Globe, GripVertical, Hash, LayoutGrid, Lock, Moon, NotebookPen, Palette, PanelBottomClose, Pencil, Plus, ShieldAlert, Sun, SunMoon, Timer, Trash2, Trophy, User, X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes, defaultDock, MAX_DOCK_BUTTONS, normalizeFocusModeSettings } from '../../context/appStorage';
import { buildDemoState } from '../../data/demoData';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import { getStorageInfo, type StorageInfo } from '../../storage/repository';
import type { Apparatus, ColorMode, DockButton, FocusModeSettings, FocusWidgetId, Settings, WeekdayKey, WeekdayScheduleDefault } from '../../types';
import { isAndroidApp } from '../../utils/android';
import { cn } from '../../utils/cn';
import { hasFocusDndAccess, requestFocusDndAccess } from '../../utils/focusNative';
import { orderedWeekdays } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { MONO_HUES, THEME_LIST } from '../../utils/themes';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented } from '../common/Controls';
import { GymnasticsGripIcon } from '../common/GymnasticsGripIcon';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { DurationKeypadModal } from './settings/DurationKeypadModal';
import { ActionRow, SettingsSection, SubSection, ToggleRow } from './settings/SettingsParts';
import { SettingsPrepSection } from './settings/SettingsPrepSection';

const formatBytes = (bytes: number | undefined): string => {
  if (bytes === undefined) return '–';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Settings: 5 top-level collapsed sections (Language, Theme, Training Schedule, Training Page, Profile & Data),
 * with subsections expanded by default and icon-first controls.
 */
export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { state, mutate, replaceState, resetAll, t, lang, apparatusList, apparatusName, confirm, openModal } = useApp();
  const { settings } = state;
  const patch = (change: Partial<Settings>) => mutate((s) => ({ ...s, settings: { ...s.settings, ...change } }));
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [durationsOpen, setDurationsOpen] = useState(false);
  const [dndNeedsAccess, setDndNeedsAccess] = useState(false);
  const [durationEditor, setDurationEditor] = useState<{
    title: string;
    initialMinutes: number;
    min: number;
    max: number;
    tone?: string;
    onSave: (minutes: number) => void;
  } | null>(null);
  const formatDurationHm = (minutes: number) => {
    const safe = Math.max(0, Math.round(minutes));
    return `${Math.floor(safe / 60)}h ${String(safe % 60).padStart(2, '0')} ${t.common.min}`;
  };
  const androidApp = isAndroidApp();
  useEffect(() => { void getStorageInfo().then(setInfo); }, [state]);

  const focusMode = normalizeFocusModeSettings(settings.focusMode);
  const patchFocusMode = (change: Partial<FocusModeSettings>) =>
    patch({ focusMode: { ...focusMode, ...change } });

  useEffect(() => {
    if (!androidApp || !dndNeedsAccess) return;
    const recheck = async () => {
      if (document.visibilityState === 'hidden') return;
      const { granted } = await hasFocusDndAccess();
      if (granted) {
        setDndNeedsAccess(false);
        mutate((s) => ({
          ...s,
          settings: {
            ...s.settings,
            focusMode: { ...normalizeFocusModeSettings(s.settings.focusMode), androidDnd: true },
          },
        }));
      }
    };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [androidApp, dndNeedsAccess, mutate]);

  const toggleDnd = async () => {
    if (focusMode.androidDnd) {
      setDndNeedsAccess(false);
      patchFocusMode({ androidDnd: false });
      return;
    }
    const { granted } = await hasFocusDndAccess();
    if (granted) {
      setDndNeedsAccess(false);
      patchFocusMode({ androidDnd: true });
    } else {
      setDndNeedsAccess(true);
      await requestFocusDndAccess();
    }
  };

  const dock = settings.trainingDockButtons;
  const prepCandidates: DockButton[] = state.prepCategories.map((c): DockButton => `PREP:${c.id}`);
  const candidates: DockButton[] = [...apparatusList, 'DAILY_LOG', ...prepCandidates];
  const available = candidates.filter((button) => !dock.includes(button));
  const prepCatOf = (button: DockButton) => (button.startsWith('PREP:') ? state.prepCategories.find((c) => c.id === button.slice(5)) : undefined);
  const dockLabel = (button: DockButton) => {
    if (button === 'DAILY_LOG') return t.settings.DAILY_LOG;
    const cat = prepCatOf(button);
    if (cat) return prepCategoryName(cat, lang);
    return apparatusName(button as Apparatus);
  };
  const dockTone = (button: DockButton) => {
    if (button === 'DAILY_LOG') return 'DAILY';
    const cat = prepCatOf(button);
    if (cat) return cat.tone;
    return button;
  };
  const dockIcon = (button: DockButton, size = 16) => {
    if (button === 'DAILY_LOG') return <NotebookPen size={size} />;
    const cat = prepCatOf(button);
    if (cat) return <PrepIcon id={cat.icon} size={size} />;
    return <ApparatusIcon apparatus={button as Apparatus} size={size} />;
  };

  const reorderDock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= dock.length || to >= dock.length) return;
    const next = [...dock];
    const [button] = next.splice(from, 1);
    next.splice(to, 0, button);
    patch({ trainingDockButtons: next });
  };
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(dock.length, reorderDock);

  const records = state.skills.length + state.routines.length + state.routineAttempts.length + state.vaultAttempts.length + state.skillAttempts.length +
    state.prepPlans.length + state.prepLogs.length + state.dayMeta.length + state.competitions.length +
    state.dayPlans.length + state.weekPlans.length + state.planTemplates.length +
    state.focusCounterLogs.length + state.focusChallengeLogs.length;

  const loadSample = async () => {
    if (await confirm({ title: t.confirm.sampleTitle, message: t.confirm.sampleMsg, confirmLabel: t.confirm.sampleConfirm, danger: false })) {
      replaceState(buildDemoState(state));
    }
  };
  const reset = async () => {
    if (await confirm({ title: t.confirm.resetTitle, message: t.confirm.resetMsg, confirmLabel: t.confirm.resetConfirm })) {
      onClose();
      await resetAll();
    }
  };

  const modes: Array<{ value: ColorMode; label: string; icon: React.ReactNode }> = [
    { value: 'light', label: t.settings.light, icon: <Sun size={14} /> },
    { value: 'lite-dark', label: t.settings.liteDark, icon: <SunMoon size={14} /> },
    { value: 'dark', label: t.settings.dark, icon: <Moon size={14} /> },
  ];

  const hiddenApparatusSet = new Set(settings.hiddenApparatus ?? []);
  const showDailyLog = settings.showDailyLog ?? true;

  return (
    <Modal title={t.settings.title} onClose={onClose} wide
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>{t.common.done}</button>}>
      <div className="space-y-3">
        {/* 1. Language */}
        <SettingsSection icon={<Globe size={17} />} tone="SR" title={t.settings.language} defaultOpen={false}>
          <Segmented
            value={lang}
            label={t.settings.language}
            options={[{ value: 'en', label: 'English' }, { value: 'it', label: 'Italiano' }]}
            onChange={(language) => mutate((s) => (s.profile ? { ...s, profile: { ...s.profile, language } } : s))}
          />
        </SettingsSection>

        {/* 2. Theme */}
        <SettingsSection icon={<Palette size={17} />} tone="HB" title={t.settings.appearance} defaultOpen={false}>
          <SubSection title={t.settings.mode}>
            <div role="group" aria-label={t.settings.mode} className="flex gap-1.5">
              {modes.map((m) => {
                const active = settings.colorMode === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => patch({ colorMode: m.value })}
                    className={`pressable flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border py-2 px-1 text-center text-[11px] font-extrabold transition-colors ${
                      active
                        ? 'border-ink bg-ink text-on-ink'
                        : 'border-line bg-inset text-muted hover:bg-hover'
                    }`}
                  >
                    {m.icon}
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </SubSection>

          <SubSection title={t.settings.theme}>
            <div role="group" aria-label={t.settings.theme} className="grid grid-cols-2 gap-1.5">
              {THEME_LIST.map((theme) => {
                const active = settings.theme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => patch({ theme: theme.id })}
                    className={`pressable flex min-w-0 flex-col gap-1 rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${active ? 'border-ink bg-card' : 'border-line bg-inset hover:bg-hover'}`}
                  >
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {theme.swatches.map((swatch) => (
                        <span key={swatch} className="size-3.5 rounded-full border border-line" style={{ backgroundColor: swatch }} />
                      ))}
                      {active && <Check size={13} className="ml-auto text-ink" strokeWidth={3} />}
                    </span>
                    <span className="truncate text-xs font-extrabold text-ink">{theme.name[lang]}</span>
                    {active && <span className="sr-only">{t.settings.themeSelected}</span>}
                  </button>
                );
              })}
            </div>
          </SubSection>

          {settings.theme === 'mono' && (
            <SubSection title={t.settings.monoHue} hint={t.settings.monoHueHint}>
              <div role="group" aria-label={t.settings.monoHue} className="flex flex-wrap gap-2">
                {MONO_HUES.map((hue) => {
                  const active = settings.monoHue === hue.hex;
                  return (
                    <button
                      key={hue.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={hue.label[lang]}
                      title={hue.label[lang]}
                      onClick={() => patch({ monoHue: hue.hex })}
                      className={`pressable grid size-9 place-items-center rounded-full border-2 ${active ? 'border-ink' : 'border-line'}`}
                    >
                      <span className="size-6 rounded-full" style={{ backgroundColor: hue.hex }} />
                    </button>
                  );
                })}
              </div>
            </SubSection>
          )}
        </SettingsSection>

        {/* 3. Training Schedule */}
        <SettingsSection icon={<Calendar size={17} />} tone="DAILY" title={t.settings.trainingSchedule} defaultOpen={false}>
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
                            setDurationEditor({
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
                          <span>{formatDurationHm(dayMinutes)}</span>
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
                    setDurationEditor({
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
                  <span>{formatDurationHm(settings.defaultSessionDurationMinutes)}</span>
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
                            setDurationEditor({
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
                          <span>{formatDurationHm(apMins)}</span>
                          <Pencil size={12} className="opacity-70" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </Collapse>
            </div>
          </SubSection>
        </SettingsSection>

        {/* 4. Training Page */}
        <SettingsSection icon={<LayoutGrid size={17} />} tone="COND" title={t.settings.trainingPage} defaultOpen={false}>
          <SubSection title={t.settings.dock} hint={`${t.settings.dockHint} (${fmt(t.settings.dockCount, { n: dock.length })})`}>
            <ol className="space-y-1.5">
              {dock.map((button, index) => {
                const dragging = dragIndex === index;
                return (
                  <li
                    key={button}
                    ref={registerRow(index)}
                    {...getRowDragProps(index)}
                    className={`flex items-center gap-1.5 rounded-2xl bg-inset p-1.5 transition-shadow ${dragging ? 'shadow-lg ring-2 ring-tone-border' : ''}`}
                  >
                    <button
                      type="button"
                      className="kh-mini-btn !size-8 cursor-grab active:cursor-grabbing text-muted"
                      aria-label={`${t.common.dragToReorder}: ${dockLabel(button)}`}
                      title={t.common.dragToReorder}
                      {...getHandleProps(index)}
                    >
                      <GripVertical size={15} />
                    </button>
                    <span data-tone={dockTone(button)} className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink shadow-[inset_0_0_0_var(--tile-border-width)_var(--tone-border)]">{dockIcon(button)}</span>
                    <span className="min-w-0 flex-1 break-words whitespace-normal text-xs font-extrabold leading-snug">
                      {dockLabel(button)}
                    </span>
                    <button type="button" className="kh-mini-btn pressable !size-8" disabled={dock.length === 1} onClick={() => patch({ trainingDockButtons: dock.filter((entry) => entry !== button) })} aria-label={`${t.common.remove}: ${dockLabel(button)}`}><X size={15} /></button>
                  </li>
                );
              })}
            </ol>
            {available.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {available.map((button) => (
                  <button key={button} type="button" className="kh-chip pressable" data-tone={dockTone(button)} disabled={dock.length >= MAX_DOCK_BUTTONS} title={dock.length >= MAX_DOCK_BUTTONS ? t.settings.dockFull : undefined}
                    onClick={() => { if (dock.length < MAX_DOCK_BUTTONS) patch({ trainingDockButtons: [...dock, button] }); }}>
                    <Plus size={13} strokeWidth={2.8} /> {dockIcon(button, 14)} {dockLabel(button)}
                  </button>
                ))}
              </div>
            )}
            {dock.length >= MAX_DOCK_BUTTONS && available.length > 0 && <p className="text-xs font-medium text-muted">{t.settings.dockFull}</p>}
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => patch({ trainingDockButtons: defaultDock(state.profile?.discipline ?? 'MAG') })}>{t.settings.resetDock}</button>
          </SubSection>

          <SubSection title={t.settings.trainingTiles} hint={t.settings.trainingTilesHint}>
            <div className="grid grid-cols-3 gap-1.5">
              {apparatusList.map((ap) => {
                const active = !hiddenApparatusSet.has(ap);
                return (
                  <button
                    key={ap}
                    type="button"
                    data-tone={active ? ap : undefined}
                    aria-pressed={active}
                    onClick={() => {
                      const next = active
                        ? [...(settings.hiddenApparatus ?? []), ap]
                        : (settings.hiddenApparatus ?? []).filter((item) => item !== ap);
                      patch({ hiddenApparatus: next });
                    }}
                    className={cn(
                      'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                      active
                        ? 'border-tone-border bg-tone text-tone-ink'
                        : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
                    )}
                  >
                    <span data-tone-ink={active ? '' : undefined}><ApparatusIcon apparatus={ap} size={18} /></span>
                    <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{apparatusName(ap)}</span>
                  </button>
                );
              })}

              {sortPrepCategories(state.prepCategories).map((cat) => {
                const active = settings.visiblePrepCategories.includes(cat.id);
                const label = prepCategoryName(cat, lang);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-tone={active ? cat.tone : undefined}
                    aria-pressed={active}
                    onClick={() => {
                      const next = active
                        ? settings.visiblePrepCategories.filter((id) => id !== cat.id)
                        : [...settings.visiblePrepCategories, cat.id];
                      patch({ visiblePrepCategories: next });
                    }}
                    className={cn(
                      'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                      active
                        ? 'border-tone-border bg-tone text-tone-ink'
                        : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
                    )}
                  >
                    <span data-tone-ink={active ? '' : undefined}><PrepIcon id={cat.icon} size={18} /></span>
                    <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                data-tone={showDailyLog ? 'DAILY' : undefined}
                aria-pressed={showDailyLog}
                onClick={() => patch({ showDailyLog: !showDailyLog })}
                className={cn(
                  'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                  showDailyLog
                    ? 'border-tone-border bg-tone text-tone-ink'
                    : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
                )}
              >
                <span data-tone-ink={showDailyLog ? '' : undefined}><NotebookPen size={18} /></span>
                <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{t.daily.title}</span>
              </button>
            </div>
          </SubSection>
        </SettingsSection>

        {/* 5. Prep Page */}
        <SettingsPrepSection patch={patch} />

        {/* 6. Training Mode (Focus widgets + Android Pinning / DND) */}
        <SettingsSection icon={<GymnasticsGripIcon size={17} />} tone="FX" title={t.settings.trainingMode.title} defaultOpen={false}>
          <SubSection title={t.settings.trainingMode.widgetsTitle} hint={t.settings.trainingMode.widgetsHint}>
            {(
              [
                { id: 'timer', tone: 'COND', icon: <Timer size={16} />, title: t.settings.trainingMode.widgetTimer },
                { id: 'counter', tone: 'DAILY', icon: <Hash size={16} />, title: t.settings.trainingMode.widgetCounter },
                { id: 'challenge', tone: 'PB', icon: <Trophy size={16} />, title: t.settings.trainingMode.widgetChallenge },
              ] as Array<{ id: FocusWidgetId; tone: string; icon: React.ReactNode; title: string }>
            ).map((widget) => {
              const on = focusMode.enabledWidgets.includes(widget.id);
              return (
                <ToggleRow
                  key={widget.id}
                  icon={widget.icon}
                  tone={widget.tone}
                  title={widget.title}
                  on={on}
                  onToggle={() => {
                    const next = on
                      ? focusMode.enabledWidgets.filter((w) => w !== widget.id)
                      : [...focusMode.enabledWidgets, widget.id];
                    patchFocusMode({ enabledWidgets: next });
                  }}
                />
              );
            })}
            <ToggleRow
              icon={<PanelBottomClose size={16} />}
              tone="COND"
              title={t.settings.trainingMode.hideDockInFullTitle}
              description={t.settings.trainingMode.hideDockInFullDesc}
              on={focusMode.hideDockInFull}
              onToggle={() => patchFocusMode({ hideDockInFull: !focusMode.hideDockInFull })}
            />
          </SubSection>

          {androidApp && (
            <SubSection title={t.settings.trainingMode.blockingTitle} hint={t.settings.trainingMode.blockingHint}>
              <ToggleRow
                icon={<Lock size={16} />}
                tone="SR"
                title={t.settings.trainingMode.pinTitle}
                description={t.settings.trainingMode.pinDesc}
                on={focusMode.androidPinScreen}
                onToggle={() => patchFocusMode({ androidPinScreen: !focusMode.androidPinScreen })}
              />
              <ToggleRow
                icon={<BellOff size={16} />}
                tone="HB"
                title={t.settings.trainingMode.dndTitle}
                description={t.settings.trainingMode.dndDesc}
                on={focusMode.androidDnd}
                onToggle={() => void toggleDnd()}
              />
              {dndNeedsAccess && !focusMode.androidDnd && (
                <ActionRow
                  icon={<ShieldAlert size={16} />}
                  tone="PB"
                  title={t.settings.trainingMode.grantDndAccess}
                  description={t.settings.trainingMode.dndPermissionHint}
                  onClick={() => void requestFocusDndAccess()}
                />
              )}
            </SubSection>
          )}
        </SettingsSection>

        {/* 6. Profile & Data */}
        <SettingsSection icon={<Database size={17} />} tone="VT" title={t.settings.profileAndData} defaultOpen={false}>
          <SubSection title={t.profile.title}>
            <ActionRow
              icon={<User size={16} />}
              tone="SR"
              title={t.settings.openProfile}
              description={state.profile ? `${state.profile.name} · ${t.discipline[state.profile.discipline]} · ${t.category[state.profile.category]}` : undefined}
              onClick={() => openModal({ type: 'profile' })}
            />
          </SubSection>

          <SubSection title={t.settings.storage} hint={t.settings.storageHint}>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[[t.settings.engine, info?.engine ?? '…'], [t.settings.used, formatBytes(info?.usedBytes)], [t.settings.records, String(records)]].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-inset px-2 py-2.5">
                  <dt className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] text-muted">{label}</dt>
                  <dd className="truncate text-xs font-extrabold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => void loadSample()}>{t.settings.loadSample}</button>
              <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void reset()}><Trash2 size={14} /> {t.settings.resetAll}</button>
            </div>
          </SubSection>

          <SubSection title={t.settings.backup}>
            {[[t.settings.backupJson, <Download size={16} key="json" />], [t.settings.exportXlsx, <FileSpreadsheet size={16} key="xlsx" />]].map(([label, icon]) => (
              <div key={String(label)} className="flex min-h-[52px] items-center gap-3 rounded-2xl bg-inset px-3 py-2.5 opacity-70" aria-disabled="true">
                <span className="grid size-8 flex-none place-items-center rounded-full bg-card text-muted">{icon}</span>
                <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{label}</span>
                <span className="kh-tag flex-none">{t.common.comingSoon}</span>
              </div>
            ))}
          </SubSection>
        </SettingsSection>

        <p className="text-center text-xs font-semibold text-muted">{fmt(t.settings.version, { n: state.schemaVersion })}</p>
      </div>
      {durationEditor && (
        <DurationKeypadModal
          title={durationEditor.title}
          initialMinutes={durationEditor.initialMinutes}
          min={durationEditor.min}
          max={durationEditor.max}
          tone={durationEditor.tone}
          onSave={durationEditor.onSave}
          onClose={() => setDurationEditor(null)}
        />
      )}
    </Modal>
  );
}
