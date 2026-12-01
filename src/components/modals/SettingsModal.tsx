import {
  Calendar, Check, Database, Download, FileSpreadsheet,
  Globe, GripVertical, Monitor, Moon, NotebookPen, Palette, Plus, Sun, SunMoon, Trash2, User, X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes, defaultDock, MAX_DOCK_BUTTONS } from '../../context/appStorage';
import { buildDemoState } from '../../data/demoData';
import { prepCategoryName } from '../../data/prepCategories';
import { getStorageInfo, type StorageInfo } from '../../storage/repository';
import type { Apparatus, ColorMode, DockButton, Settings, WeekdayKey, WeekdayScheduleDefault } from '../../types';
import { orderedWeekdays } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { MONO_HUES, THEME_LIST } from '../../utils/themes';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Segmented, Stepper } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { ActionRow, SettingsSection, SubSection, ToggleRow } from './settings/SettingsParts';

const formatBytes = (bytes: number | undefined): string => {
  if (bytes === undefined) return '–';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Settings (Kakcal parity): grouped collapsible sections for Appearance (Light | Lite Dark | Dark | System),
 * Training & Dock (pointer-event DnD + arrow fallbacks), and Profile & Data.
 */
export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { state, mutate, replaceState, resetAll, t, lang, apparatusList, code, apparatusName, confirm, openModal } = useApp();
  const { settings } = state;
  const patch = (change: Partial<Settings>) => mutate((s) => ({ ...s, settings: { ...s.settings, ...change } }));
  const [info, setInfo] = useState<StorageInfo | null>(null);
  useEffect(() => { void getStorageInfo().then(setInfo); }, [state]);

  const dock = settings.trainingDockButtons;
  const prepCandidates: DockButton[] = state.prepCategories.map((c): DockButton => `PREP:${c.id}`);
  const candidates: DockButton[] = [...apparatusList, 'DAILY_LOG', ...prepCandidates];
  const available = candidates.filter((button) => !dock.includes(button));
  const prepCatOf = (button: DockButton) => (button.startsWith('PREP:') ? state.prepCategories.find((c) => c.id === button.slice(5)) : undefined);
  const dockLabel = (button: DockButton) => {
    if (button === 'DAILY_LOG') return t.settings.DAILY_LOG;
    const cat = prepCatOf(button);
    if (cat) return prepCategoryName(cat, lang);
    return code(button as Apparatus);
  };
  const dockTone = (button: DockButton) => {
    if (button === 'DAILY_LOG') return 'DAILY';
    const cat = prepCatOf(button);
    if (cat) return cat.tone;
    return button;
  };
  const dockIcon = (button: DockButton) => {
    if (button === 'DAILY_LOG') return <NotebookPen size={16} />;
    const cat = prepCatOf(button);
    if (cat) return <PrepIcon id={cat.icon} size={16} />;
    return <ApparatusIcon apparatus={button as Apparatus} size={16} />;
  };

  const reorderDock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= dock.length || to >= dock.length) return;
    const next = [...dock];
    const [button] = next.splice(from, 1);
    next.splice(to, 0, button);
    patch({ trainingDockButtons: next });
  };
  const { dragIndex, dragOffsetY, getHandleProps, registerRow } = usePointerReorder(dock.length, reorderDock);

  const records = state.skills.length + state.routines.length + state.routineAttempts.length + state.vaultAttempts.length + state.skillAttempts.length +
    state.prepPlans.length + state.prepLogs.length + state.dayMeta.length + state.competitions.length +
    state.dayPlans.length + state.weekPlans.length + state.planTemplates.length;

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
    { value: 'system', label: t.settings.system, icon: <Monitor size={14} /> },
  ];

  return (
    <Modal title={t.settings.title} onClose={onClose} wide
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>{t.common.done}</button>}>
      <div className="space-y-4">
        <SettingsSection icon={<Palette size={17} />} tone="HB" title={t.settings.appearance} defaultOpen>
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

          <SubSection title={t.settings.theme} hint={t.settings.themeHint}>
            <div role="group" aria-label={t.settings.theme} className="grid grid-cols-2 gap-2">
              {THEME_LIST.map((theme) => {
                const active = settings.theme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => patch({ theme: theme.id })}
                    className={`pressable flex min-w-0 flex-col gap-1.5 rounded-2xl border-2 p-2.5 text-left transition-colors ${active ? 'border-ink bg-card' : 'border-line bg-inset hover:bg-hover'}`}
                  >
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {theme.swatches.map((swatch) => (
                        <span key={swatch} className="size-4 rounded-full border border-line" style={{ backgroundColor: swatch }} />
                      ))}
                      {active && <Check size={14} className="ml-auto text-ink" strokeWidth={3} />}
                    </span>
                    <span className="truncate text-sm font-extrabold text-ink">{theme.name[lang]}</span>
                    <span className="truncate text-[11px] font-semibold text-muted">{theme.tag[lang]}</span>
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

          <SubSection title={t.settings.language}>
            <div className="flex items-center gap-2">
              <span data-tone="SR" className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true"><Globe size={16} /></span>
              <div className="min-w-0 flex-1">
                <Segmented value={lang} label={t.settings.language} options={[{ value: 'en', label: 'English' }, { value: 'it', label: 'Italiano' }]}
                  onChange={(language) => mutate((s) => (s.profile ? { ...s, profile: { ...s.profile, language } } : s))} />
              </div>
            </div>
          </SubSection>
        </SettingsSection>

        <SettingsSection icon={<PrepIcon id="DUMBBELL" size={17} />} tone="COND" title={t.settings.trainingAndDock}>
          <SubSection title={t.settings.general}>
            <ToggleRow
              icon={<Calendar size={16} />}
              tone="DAILY"
              title={t.settings.week}
              on={settings.weekStartsOnMonday}
              onToggle={() => patch({ weekStartsOnMonday: !settings.weekStartsOnMonday })}
            />
          </SubSection>

          <SubSection title={t.settings.dock} hint={`${t.settings.dockHint} (${fmt(t.settings.dockCount, { n: dock.length })})`}>
            <ol className="space-y-1.5">
              {dock.map((button, index) => {
                const dragging = dragIndex === index;
                return (
                  <li
                    key={button}
                    ref={registerRow(index)}
                    style={dragging ? { transform: `translate3d(0, ${dragOffsetY}px, 0)`, zIndex: 10, position: 'relative' } : undefined}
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
                      {dockLabel(button)}{button !== 'DAILY_LOG' && !button.startsWith('PREP:') ? <span className="font-semibold text-muted"> · {apparatusName(button as Apparatus)}</span> : null}
                    </span>
                    <button type="button" className="kh-mini-btn pressable !size-8" disabled={dock.length === 1} onClick={() => patch({ trainingDockButtons: dock.filter((entry) => entry !== button) })} aria-label={`${t.common.remove}: ${dockLabel(button)}`}><X size={15} /></button>
                  </li>
                );
              })}
            </ol>
            {available.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {available.map((button) => (
                  <button key={button} type="button" className="kh-chip pressable" disabled={dock.length >= MAX_DOCK_BUTTONS} title={dock.length >= MAX_DOCK_BUTTONS ? t.settings.dockFull : undefined}
                    onClick={() => { if (dock.length < MAX_DOCK_BUTTONS) patch({ trainingDockButtons: [...dock, button] }); }}>
                    <Plus size={14} strokeWidth={2.8} /> {dockLabel(button)}
                  </button>
                ))}
              </div>
            )}
            {dock.length >= MAX_DOCK_BUTTONS && available.length > 0 && <p className="text-xs font-medium text-muted">{t.settings.dockFull}</p>}
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => patch({ trainingDockButtons: defaultDock(state.profile?.discipline ?? 'MAG') })}>{t.settings.resetDock}</button>
          </SubSection>

          <SubSection title={t.settings.trainingTiles} hint={t.settings.trainingTilesHint}>
            <div className="flex flex-wrap gap-1.5">
              {state.prepCategories.map((cat) => {
                const active = settings.visiblePrepCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className="kh-chip pressable"
                    data-tone={cat.tone}
                    aria-pressed={active}
                    onClick={() => {
                      const next = active
                        ? settings.visiblePrepCategories.filter((id) => id !== cat.id)
                        : [...settings.visiblePrepCategories, cat.id];
                      patch({ visiblePrepCategories: next });
                    }}
                  >
                    <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
                  </button>
                );
              })}
            </div>
          </SubSection>

          <SubSection title={t.settings.durations}>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-inset px-3 py-2">
              <span className="text-xs font-extrabold">{t.settings.session}</span>
              <Stepper value={settings.defaultSessionDurationMinutes} onChange={(defaultSessionDurationMinutes) => patch({ defaultSessionDurationMinutes })} step={15} min={15} max={480} suffix={t.common.min} label={t.settings.session} />
            </div>
            <div className="space-y-1.5">
              {apparatusList.map((apparatus) => (
                <div key={apparatus} className="flex items-center justify-between gap-3 rounded-2xl bg-inset px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="kh-tag !h-7 w-11 flex-none justify-center !text-[0.8125rem] font-extrabold" data-tone={apparatus}>{code(apparatus)}</span>
                    <span className="truncate text-xs font-bold text-muted">{apparatusName(apparatus)}</span>
                  </span>
                  <Stepper value={apparatusMinutes(settings, apparatus)} step={5} min={5} max={240} suffix={t.common.min} label={apparatusName(apparatus)}
                    onChange={(minutes) => patch({ defaultApparatusDurationMinutes: { ...settings.defaultApparatusDurationMinutes, [apparatus]: minutes } })} />
                </div>
              ))}
            </div>
          </SubSection>

          <SubSection title={t.settings.weeklySchedule} hint={t.settings.weeklyScheduleHint}>
            <div className="space-y-1.5">
              {orderedWeekdays(settings.weekStartsOnMonday).map((wd: WeekdayKey) => {
                const entry: WeekdayScheduleDefault = settings.weekdayScheduleDefaults?.[wd] ?? { mode: 'GENERIC' };
                const isRest = Boolean(entry.isRest);
                const isCustom = entry.mode === 'CUSTOM';
                const setWeekday = (next: WeekdayScheduleDefault) => {
                  const map = { ...(settings.weekdayScheduleDefaults ?? {}) };
                  map[wd] = next;
                  patch({ weekdayScheduleDefaults: map });
                };
                return (
                  <div key={wd} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-inset px-3 py-2">
                    <span className="min-w-[5.5rem] text-xs font-extrabold">{t.plan.weekdays[wd]}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                        data-tone={isRest ? 'DAILY' : undefined}
                        aria-pressed={isRest}
                        onClick={() => setWeekday({ ...entry, isRest: !isRest })}
                      >
                        <Moon size={13} /> {t.plan.rest}
                      </button>
                      {!isRest && (
                        <>
                          <button
                            type="button"
                            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                            aria-pressed={!isCustom}
                            onClick={() => setWeekday({ ...entry, mode: 'GENERIC' })}
                          >
                            {t.settings.scheduleDefault}
                          </button>
                          <button
                            type="button"
                            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                            data-tone={isCustom ? 'HB' : undefined}
                            aria-pressed={isCustom}
                            onClick={() => setWeekday({
                              ...entry,
                              mode: 'CUSTOM',
                              customMinutes: entry.customMinutes ?? settings.defaultSessionDurationMinutes,
                            })}
                          >
                            {t.settings.scheduleCustom}
                          </button>
                          {isCustom && (
                            <Stepper
                              value={entry.customMinutes ?? settings.defaultSessionDurationMinutes}
                              onChange={(customMinutes) => setWeekday({ ...entry, mode: 'CUSTOM', customMinutes })}
                              step={15}
                              min={15}
                              max={480}
                              suffix={t.common.min}
                              label={`${t.plan.weekdays[wd]} ${t.settings.session}`}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SubSection>
        </SettingsSection>

        <SettingsSection icon={<Database size={17} />} tone="VT" title={t.settings.profileAndData}>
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
    </Modal>
  );
}
