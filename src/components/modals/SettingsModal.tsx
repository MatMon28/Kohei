import {
  AlertCircle, Archive, ArrowLeftRight, BellOff, Calendar, Check, CheckCircle2, ChevronDown, Clock, Database, Download, FileSpreadsheet,
  Globe, GripVertical, Hash, LayoutGrid, Lock, MapPin, Moon, NotebookPen, Palette, PanelBottomClose, Pencil, Plus, ShieldAlert, Sun, SunMoon, Timer, Trash2, Trophy, Upload, User, X,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apparatusMinutes, defaultDock, MAX_DOCK_BUTTONS, normalizeCoachSettings, normalizeFocusModeSettings } from '../../context/appStorage';
import { COACH_TONES } from '../../data/coachDefaults';
import { ColorSwatchPicker } from '../common/ColorSwatchPicker';
import { buildCoachDemoState } from '../../data/coachDemoData';
import { buildDemoState } from '../../data/demoData';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import { upsertCoachPlace, deleteCoachPlace } from '../../context/actions';
import { getStorageInfo, loadStateForProfile, saveProfileState, type StorageInfo } from '../../storage/repository';
import type { Apparatus, CoachPlace, CoachSettings, CoachWidgetId, ColorMode, DockButton, FocusModeSettings, FocusWidgetId, PrepTone, Settings, TabId, WeekdayKey, WeekdayScheduleDefault } from '../../types';
import { isAndroidApp } from '../../utils/android';
import { uid } from '../../utils/ids';
import {
  applyUiPreferences,
  backupFilename,
  createBackupJson,
  createMultiAccountBackupJson,
  mergeAppStates,
  parseBackupJson,
  type BackupAccountScope,
  type KoheiBackupEnvelope,
} from '../../utils/backup';
import { cn } from '../../utils/cn';
import {
  canShareFile,
  onNativeExportFinished,
  saveLocalFile,
  shareLocalFile,
  takeNativeExports,
  withSize,
  type ExportResult,
  type NativeExportRecord,
} from '../../utils/fileExport';
import { hasFocusDndAccess, requestFocusDndAccess } from '../../utils/focusNative';
import { orderedWeekdays } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { MONO_HUES, THEME_LIST } from '../../utils/themes';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { getOrderedCoachTabs, getOrderedGymnastTabs, getVisibleCoachTabs, getVisibleGymnastTabs, TAB_TONE } from '../../data/apparatus';
import { TAB_ICON } from '../common/Header';
import { Segmented, SwitchVisual } from '../common/Controls';
import { GymnasticsGripIcon } from '../common/GymnasticsGripIcon';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { DeleteDataModal } from './DeleteDataModal';
import type { ExcelExportSelection } from './ExcelExportModal';
import { RestorePreviewModal, type MergePriority, type RestoreMode } from './RestorePreviewModal';
import { SaveOrShareModal } from './SaveOrShareModal';
import { DurationKeypadModal } from './settings/DurationKeypadModal';
import { ActionRow, SettingsSection, SubSection, ToggleRow } from './settings/SettingsParts';
import { SettingsPrepSection } from './settings/SettingsPrepSection';

const LazyExcelExportModal = lazy(() =>
  import('./ExcelExportModal').then((m) => ({ default: m.ExcelExportModal })),
);

interface PendingExportFile {
  content: Blob | string;
  name: string;
  savedText: (bytes: number) => string;
  failedText: string;
  onSuccess?: () => void;
}

const withErrorDetail = (text: string, error: unknown): string => {
  const detail = (error as { message?: unknown } | null)?.message;
  return typeof detail === 'string' && detail.trim() ? `${text} (${detail.trim().slice(0, 400)})` : text;
};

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
  const { state, isCoach, profiles, switchProfile, refreshProfiles, mutate, replaceState, resetAll, t, lang, apparatusList, apparatusName, confirm, openModal } = useApp();
  const { settings } = state;
  const patch = (change: Partial<Settings>) => mutate((s) => ({ ...s, settings: { ...s.settings, ...change } }));
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [durationsOpen, setDurationsOpen] = useState(false);
  const [dndNeedsAccess, setDndNeedsAccess] = useState(false);
  const [profileSectionOpen, setProfileSectionOpen] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [recoveredExport, setRecoveredExport] = useState<NativeExportRecord | null>(null);
  const [pendingFile, setPendingFile] = useState<PendingExportFile | null>(null);
  const [restorePreview, setRestorePreview] = useState<KoheiBackupEnvelope | null>(null);
  const [exportScopeOpen, setExportScopeOpen] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [placeFormOpen, setPlaceFormOpen] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [placeName, setPlaceName] = useState('');
  const [placeTone, setPlaceTone] = useState<PrepTone>('FX');
  const fileInputRef = useRef<HTMLInputElement>(null);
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

  useEffect(() => {
    if (!androidApp) return undefined;
    let alive = true;
    const consume = () => {
      void takeNativeExports().then((records) => {
        if (!alive || !records.length) return;
        const latest = records[records.length - 1];
        setRecoveredExport(latest);
        setProfileSectionOpen(true);
        if (latest.status === 'saved' && latest.filename?.endsWith('.json')) {
          const now = new Date().toISOString();
          mutate((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: now } }));
        }
      });
    };
    consume();
    const stopListening = onNativeExportFinished(consume);
    return () => {
      alive = false;
      stopListening();
    };
  }, [androidApp, mutate]);

  const focusMode = normalizeFocusModeSettings(settings.focusMode);
  const patchFocusMode = (change: Partial<FocusModeSettings>) =>
    patch({ focusMode: { ...focusMode, ...change } });

  const coachSettings = normalizeCoachSettings(settings.coach);
  const patchCoachSettings = (change: Partial<CoachSettings>) =>
    patch({ coach: { ...coachSettings, ...change } });

  const otherProfile = profiles.find((p) => p.id !== state.profile?.id);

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

  const records = isCoach
    ? state.coachPeople.length + state.coachGroups.length + state.coachAthletes.length + state.coachInjuries.length +
      state.coachAttendance.length + state.coachNotes.length + state.coachRecurringPlans.length +
      state.coachDayPlans.length + state.coachPlanTemplates.length + state.prepPlans.length + state.prepLogs.length +
      state.coachMusicTracks.length + state.coachMusicFolders.length + state.coachMusicAssignments.length
    : state.skills.length + state.routines.length + state.routineAttempts.length + state.vaultAttempts.length + state.skillAttempts.length +
      state.prepPlans.length + state.prepLogs.length + state.dayMeta.length + state.competitions.length +
      state.dayPlans.length + state.weekPlans.length + state.planTemplates.length +
      state.focusCounterLogs.length + state.focusChallengeLogs.length;

  const loadSample = async () => {
    if (await confirm({ title: t.confirm.sampleTitle, message: t.confirm.sampleMsg, confirmLabel: t.confirm.sampleConfirm, danger: false })) {
      replaceState(isCoach ? buildCoachDemoState(state) : buildDemoState(state));
    }
  };
  const reset = async () => {
    onClose();
    await resetAll();
  };

  const runExport = async (
    save: () => Promise<ExportResult>,
    savedText: (bytes: number) => string,
    failedText: string,
    onSuccess?: () => void,
  ): Promise<void> => {
    setBackupNotice(null);
    setRecoveredExport(null);
    try {
      const result = await save();
      if (result.cancelled || typeof result.bytes !== 'number') return;
      onSuccess?.();
      setBackupNotice({ text: savedText(result.bytes), error: false });
    } catch (error) {
      setBackupNotice({ text: withErrorDetail(failedText, error), error: true });
    }
  };

  const offerFile = async (
    build: () => Blob | string | Promise<Blob | string>,
    name: string,
    savedText: (bytes: number) => string,
    failedText: string,
    onSuccess?: () => void,
  ): Promise<void> => {
    setBackupNotice(null);
    setRecoveredExport(null);
    let content: Blob | string;
    try {
      content = await build();
    } catch (error) {
      setBackupNotice({ text: withErrorDetail(failedText, error), error: true });
      return;
    }
    if (canShareFile(content, name)) {
      setPendingFile({ content, name, savedText, failedText, onSuccess });
    } else {
      await runExport(() => saveLocalFile(content, name), savedText, failedText, onSuccess);
    }
  };

  const pendingBytes = pendingFile
    ? (typeof pendingFile.content === 'string' ? new Blob([pendingFile.content]).size : pendingFile.content.size)
    : 0;

  const savePending = () => {
    if (!pendingFile) return;
    const { content, name, savedText, failedText, onSuccess } = pendingFile;
    setPendingFile(null);
    void runExport(() => saveLocalFile(content, name), savedText, failedText, onSuccess);
  };

  const sharePending = () => {
    if (!pendingFile) return;
    const { content, name, onSuccess } = pendingFile;
    setPendingFile(null);
    void runExport(
      () => shareLocalFile(content, name, 'Kohei'),
      (bytes) => withSize(fmt(t.backup.backupShared, { name }), bytes),
      t.backup.shareError,
      onSuccess,
    );
  };

  const markLastBackup = () => {
    const now = new Date().toISOString();
    mutate((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: now } }));
  };

  const runScopedJsonBackup = async (scope: BackupAccountScope) => {
    setExportScopeOpen(false);
    await offerFile(
      async () => {
        if (scope === 'GYMNAST' && !isCoach) return createBackupJson(state);
        if (scope === 'COACH' && isCoach) return createBackupJson(state);
        const gymProf = profiles.find((p) => p.role !== 'COACH');
        const coachProf = profiles.find((p) => p.role === 'COACH');
        const gymnastState = isCoach
          ? (gymProf ? await loadStateForProfile(gymProf.id) : null) ?? undefined
          : state;
        const coachState = isCoach
          ? state
          : (coachProf ? await loadStateForProfile(coachProf.id) : null) ?? undefined;
        return createMultiAccountBackupJson(
          { gymnast: gymnastState, coach: coachState },
          scope,
          isCoach ? 'COACH' : 'GYMNAST',
        );
      },
      backupFilename(),
      (bytes) => withSize(t.backup.backupSaved, bytes),
      t.backup.exportError,
      markLastBackup,
    );
  };

  const handleJsonBackup = () => {
    if (otherProfile) {
      setExportScopeOpen((v) => !v);
      return;
    }
    void runScopedJsonBackup(isCoach ? 'COACH' : 'GYMNAST');
  };

  const handleExcelExport = (selection: ExcelExportSelection) => {
    setExcelModalOpen(false);
    void offerFile(
      async () => {
        const { buildExcelExport } = await import('../../utils/excelExport');
        return buildExcelExport({
          state,
          lang,
          dateRange: selection.dateRange,
          sheets: selection.sheets,
        });
      },
      `kohei_data_${selection.from}_${selection.to}.xlsx`,
      (bytes) => withSize(t.backup.excelExported, bytes),
      t.backup.exportError,
    );
  };

  const handleBackupFilePick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBackupJson(content);
      if (!parsed.ok) {
        setBackupNotice({
          text: parsed.error === 'UNSUPPORTED_VERSION'
            ? fmt(t.backup.unsupportedVersion, { v: parsed.version ?? '?' })
            : t.backup.invalidBackup,
          error: true,
        });
        return;
      }
      setBackupNotice(null);
      setRestorePreview(parsed.envelope);
    };
    reader.onerror = () => setBackupNotice({ text: t.backup.invalidBackup, error: true });
    reader.readAsText(file);
  };

  const handleApplyRestore = async (mode: RestoreMode, priority: MergePriority, scope: BackupAccountScope) => {
    if (!restorePreview) return;
    const envelope = restorePreview;
    setRestorePreview(null);

    const incomingGymnast = envelope.accounts?.gymnast ?? (envelope.state.profile?.role !== 'COACH' ? envelope.state : undefined);
    const incomingCoach = envelope.accounts?.coach ?? (envelope.state.profile?.role === 'COACH' ? envelope.state : undefined);

    const applyForAccount = async (incoming: typeof envelope.state, targetRole: 'GYMNAST' | 'COACH') => {
      const isActiveAccount = (targetRole === 'COACH') === isCoach;
      if (isActiveAccount) {
        if (mode === 'REPLACE') {
          replaceState(incoming);
          applyUiPreferences(envelope.uiPreferences);
        } else {
          replaceState(mergeAppStates(state, incoming, priority));
        }
        return;
      }
      const existingProf = profiles.find((p) => (targetRole === 'COACH' ? p.role === 'COACH' : p.role !== 'COACH'));
      const existingState = existingProf ? await loadStateForProfile(existingProf.id) : null;
      const finalState =
        mode === 'MERGE' && existingState
          ? mergeAppStates(existingState, incoming, priority)
          : incoming;
      await saveProfileState(finalState, { setActive: false, replaceAll: mode === 'REPLACE' });
    };

    if ((scope === 'GYMNAST' || scope === 'BOTH') && incomingGymnast) {
      await applyForAccount(incomingGymnast, 'GYMNAST');
    }
    if ((scope === 'COACH' || scope === 'BOTH') && incomingCoach) {
      await applyForAccount(incomingCoach, 'COACH');
    }
    await refreshProfiles();
    setBackupNotice({
      text: mode === 'REPLACE' ? t.backup.restoreSuccess : t.backup.restoreMergeSuccess,
      error: false,
    });
  };

  const recoveredNotice = (() => {
    if (!recoveredExport) return null;
    if (recoveredExport.status === 'saved' && typeof recoveredExport.bytes === 'number' && recoveredExport.bytes > 0) {
      const name = recoveredExport.filename || 'export';
      return { text: withSize(fmt(t.backup.recoveredSaved, { name }), recoveredExport.bytes), error: false };
    }
    return {
      text: withErrorDetail(t.backup.recoveredFailed, { message: recoveredExport.detail }),
      error: true,
    };
  })();

  const activeBackupNotice = backupNotice ?? recoveredNotice;

  const lastBackupText = (() => {
    if (!settings.lastBackupAt) return t.backup.lastBackupNever;
    const parsed = new Date(settings.lastBackupAt);
    if (Number.isNaN(parsed.getTime())) return t.backup.lastBackupNever;
    const formatted = new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
    return fmt(t.backup.lastBackup, { date: formatted });
  })();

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

        {/* 2b. Pages (hide & reorder) */}
        <PagesSection isCoach={isCoach} settings={settings} patch={patch} t={t} />

        {/* 3. Training Schedule (Gymnast) OR Places & Default Schedule (Coach) */}
        {isCoach ? (
          <SettingsSection icon={<MapPin size={17} />} tone="DAILY" title={t.coach.settings.placesAndSchedule} defaultOpen={false}>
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

            <SubSection title={t.coach.settings.defaultBlockDuration}>
              <div className="flex justify-end">
                <button
                  type="button"
                  className="kh-btn pressable tabular-nums"
                  data-size="sm"
                  data-variant="tone"
                  data-tone="DAILY"
                  onClick={() =>
                    setDurationEditor({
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
                  <span>{coachSettings.defaultBlockMinutes} {t.common.min}</span>
                  <Pencil size={12} className="opacity-70" />
                </button>
              </div>
            </SubSection>

            <SubSection title={t.coach.settings.placesTitle} hint={t.coach.settings.placesHint}>
              <div className="space-y-1.5">
                {state.coachPlaces.map((place) => (
                  <div key={place.id} className="flex items-center gap-2 rounded-2xl bg-inset px-2.5 py-2">
                    <span data-tone={place.tone ?? 'FX'} data-tone-ink className="grid size-7 flex-none place-items-center rounded-full bg-tone text-tone-ink">
                      <MapPin size={14} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{place.name}</span>
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-7"
                      aria-label={t.common.edit}
                      onClick={() => {
                        setEditingPlaceId(place.id);
                        setPlaceName(place.name);
                        setPlaceTone(place.tone ?? 'FX');
                        setPlaceFormOpen(true);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-7 !text-fail-accent"
                      aria-label={t.common.delete}
                      onClick={async () => {
                        if (await confirm({ title: t.confirm.deleteTitle, message: place.name, danger: true })) {
                          mutate((s) => deleteCoachPlace(s, place.id));
                        }
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={() => {
                    if (placeFormOpen) {
                      setPlaceFormOpen(false);
                    } else {
                      setEditingPlaceId(null);
                      setPlaceName('');
                      setPlaceTone('FX');
                      setPlaceFormOpen(true);
                    }
                  }}
                >
                  {placeFormOpen ? <X size={14} /> : <Plus size={14} />} {t.coach.settings.addPlace}
                </button>
              </div>
              {placeFormOpen && (
                <div className="kh-inner space-y-2.5 p-3">
                  <input
                    type="text"
                    className="kh-input w-full"
                    data-size="sm"
                    value={placeName}
                    onChange={(e) => setPlaceName(e.target.value)}
                    placeholder={t.coach.settings.placeNamePlaceholder}
                    autoFocus
                  />
                  <ColorSwatchPicker tones={COACH_TONES} value={placeTone} onChange={setPlaceTone} ariaLabel={t.coach.groups.toneLabel} />
                  <div className="flex justify-end gap-1.5">
                    <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => setPlaceFormOpen(false)}>
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      data-variant="solid"
                      disabled={!placeName.trim()}
                      onClick={() => {
                        const existing = editingPlaceId ? state.coachPlaces.find((p) => p.id === editingPlaceId) : undefined;
                        const maxOrder = state.coachPlaces.reduce((m, p) => Math.max(m, p.order), -1);
                        const nextPlace: CoachPlace = {
                          id: existing?.id ?? uid(),
                          name: placeName.trim(),
                          tone: placeTone,
                          order: existing?.order ?? maxOrder + 1,
                          updatedAt: new Date().toISOString(),
                        };
                        mutate((s) => upsertCoachPlace(s, nextPlace));
                        setPlaceFormOpen(false);
                        setEditingPlaceId(null);
                        setPlaceName('');
                      }}
                    >
                      {t.common.save}
                    </button>
                  </div>
                </div>
              )}
            </SubSection>
          </SettingsSection>
        ) : (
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
        )}

        {/* 4. Training Page */}
        {isCoach ? (
          <SettingsSection icon={<LayoutGrid size={17} />} tone="COND" title={t.settings.trainingPage} defaultOpen={false}>
            <SubSection title={t.settings.trainingMode.widgetsTitle} hint={t.coach.settings.widgetsHint}>
              {(
                [
                  { id: 'timer1', tone: 'COND', icon: <Timer size={16} />, title: t.coach.widgets.timer1 },
                  { id: 'timer2', tone: 'SR', icon: <Timer size={16} />, title: t.coach.widgets.timer2 },
                  { id: 'counter', tone: 'DAILY', icon: <Hash size={16} />, title: t.focus.counterTitle },
                  { id: 'challenge', tone: 'PB', icon: <Trophy size={16} />, title: t.focus.challengeTitle },
                ] as Array<{ id: CoachWidgetId; tone: string; icon: React.ReactNode; title: string }>
              ).map((widget) => {
                const on = coachSettings.enabledWidgets.includes(widget.id);
                return (
                  <ToggleRow
                    key={widget.id}
                    icon={widget.icon}
                    tone={widget.tone}
                    title={widget.title}
                    on={on}
                    onToggle={() => {
                      const next = on
                        ? coachSettings.enabledWidgets.filter((w) => w !== widget.id)
                        : [...coachSettings.enabledWidgets, widget.id];
                      patchCoachSettings({ enabledWidgets: next });
                    }}
                  />
                );
              })}
            </SubSection>
          </SettingsSection>
        ) : (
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
        )}

        {/* 5. Prep Page */}
        <SettingsPrepSection patch={patch} />

        {/* 6. Training Mode (Focus widgets + Android Pinning / DND) - Gymnast only */}
        {!isCoach && (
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
        )}

        {/* 7. Profile & Data */}
        <SettingsSection
          icon={<Database size={17} />}
          tone="VT"
          title={t.settings.profileAndData}
          open={profileSectionOpen}
          onOpenChange={setProfileSectionOpen}
        >
          <SubSection title={t.profile.title}>
            <ActionRow
              icon={<User size={16} />}
              tone="SR"
              title={t.settings.openProfile}
              description={
                state.profile
                  ? isCoach
                    ? `${state.profile.name} · ${t.onboarding.roleCoach}`
                    : `${state.profile.name} · ${t.discipline[state.profile.discipline]} · ${t.category[state.profile.category]}`
                  : undefined
              }
              onClick={() => openModal({ type: 'profile' })}
            />
            {otherProfile ? (
              <ActionRow
                icon={<ArrowLeftRight size={16} />}
                tone="FX"
                title={otherProfile.role === 'COACH' ? t.profile.switchToCoach : t.profile.switchToGymnast}
                description={otherProfile.name}
                onClick={() => void switchProfile(otherProfile.id)}
              />
            ) : (
              <ActionRow
                icon={<Plus size={16} />}
                tone="FX"
                title={isCoach ? t.profile.addGymnastProfile : t.profile.addCoachProfile}
                onClick={() => openModal({ type: 'profile' })}
              />
            )}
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
              <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => setDeleteModalOpen(true)}>
                <Trash2 size={14} /> {t.deleteData.openBtn}
              </button>
            </div>
          </SubSection>

          <SubSection title={t.settings.backup}>
            {activeBackupNotice && (
              <div
                role={activeBackupNotice.error ? 'alert' : 'status'}
                className={cn(
                  'flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold',
                  activeBackupNotice.error
                    ? 'border-fail-border bg-fail text-fail-ink'
                    : 'border-ok-border bg-ok text-ok-ink',
                )}
              >
                {activeBackupNotice.error ? <AlertCircle size={15} className="shrink-0" /> : <CheckCircle2 size={15} className="shrink-0" />}
                <span className="min-w-0 break-words">{activeBackupNotice.text}</span>
              </div>
            )}

            <p className="text-[11px] font-bold text-muted px-0.5">{lastBackupText}</p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="kh-btn pressable !px-2.5 text-xs"
                data-size="sm"
                data-variant="tone"
                data-tone="FX"
                onClick={handleJsonBackup}
              >
                <Download size={14} className="shrink-0" />
                <span className="truncate">{t.backup.exportJson}</span>
              </button>
              <button
                type="button"
                className="kh-btn pressable !px-2.5 text-xs"
                data-size="sm"
                data-variant="tone"
                data-tone="SR"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} className="shrink-0" />
                <span className="truncate">{t.backup.importJson}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleBackupFilePick}
                className="hidden"
                aria-label={t.backup.importJson}
              />
            </div>

            {exportScopeOpen && otherProfile && (
              <div className="kh-inner space-y-2 p-2.5">
                <div className="text-xs font-extrabold text-ink">{t.backup.accountScope}</div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="kh-btn pressable flex-1" data-size="sm" data-variant="solid" onClick={() => void runScopedJsonBackup('BOTH')}>
                    {t.backup.scopeBoth}
                  </button>
                  <button type="button" className="kh-btn pressable flex-1" data-size="sm" onClick={() => void runScopedJsonBackup('GYMNAST')}>
                    {t.onboarding.roleGymnast}
                  </button>
                  <button type="button" className="kh-btn pressable flex-1" data-size="sm" onClick={() => void runScopedJsonBackup('COACH')}>
                    {t.onboarding.roleCoach}
                  </button>
                </div>
              </div>
            )}

            {!isCoach && (
              <ActionRow
                icon={<FileSpreadsheet size={16} />}
                tone="COND"
                title={t.backup.exportXlsx}
                description={t.backup.exportXlsxHint}
                onClick={() => setExcelModalOpen(true)}
                trailing={<Download size={15} className="shrink-0 text-muted" aria-hidden="true" />}
              />
            )}

            {isCoach && (
              <ActionRow
                icon={<Archive size={16} />}
                tone="PH"
                title={t.coach.settings.musicBundleTitle}
                description={t.coach.settings.musicBundleHint}
                onClick={() => openModal({ type: 'musicBundle' })}
                trailing={<Upload size={15} className="shrink-0 text-muted" aria-hidden="true" />}
              />
            )}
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
      {pendingFile && (
        <SaveOrShareModal
          filename={pendingFile.name}
          bytes={pendingBytes}
          onSave={savePending}
          onShare={sharePending}
          onClose={() => setPendingFile(null)}
        />
      )}
      {restorePreview && (
        <RestorePreviewModal
          envelope={restorePreview}
          onApply={handleApplyRestore}
          onClose={() => setRestorePreview(null)}
        />
      )}
      {excelModalOpen && (
        <Suspense fallback={null}>
          <LazyExcelExportModal
            onClose={() => setExcelModalOpen(false)}
            onExport={handleExcelExport}
          />
        </Suspense>
      )}
      {deleteModalOpen && (
        <DeleteDataModal
          onClose={() => setDeleteModalOpen(false)}
          onDeleted={() => setBackupNotice({ text: t.deleteData.deletedSuccess, error: false })}
          onResetAll={reset}
        />
      )}
    </Modal>
  );
}

function PagesSection({
  isCoach,
  settings,
  patch,
  t,
}: {
  isCoach: boolean;
  settings: Settings;
  patch: (change: Partial<Settings>) => void;
  t: ReturnType<typeof useApp>['t'];
}) {
  const orderedTabs: TabId[] = isCoach ? getOrderedCoachTabs(settings) : getOrderedGymnastTabs(settings);
  const visibleTabs: TabId[] = isCoach ? getVisibleCoachTabs(settings) : getVisibleGymnastTabs(settings);
  const visibleSet = new Set<TabId>(visibleTabs);

  const reorderPages = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= orderedTabs.length || to >= orderedTabs.length) return;
    const next = [...orderedTabs];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    patch({ pageOrder: next });
  };

  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(orderedTabs.length, reorderPages);

  const toggleTab = (tab: TabId) => {
    if (!isCoach && tab === 'training') return;
    const isVisible = visibleSet.has(tab);
    if (isCoach && isVisible && visibleTabs.length <= 1) return;

    const currentHidden = new Set<TabId>(settings.hiddenPages ?? []);
    if (isVisible) {
      currentHidden.add(tab);
    } else {
      currentHidden.delete(tab);
    }
    const nextHidden = Array.from(currentHidden);
    const nextPatch: Partial<Settings> = { hiddenPages: nextHidden };
    if (isCoach && tab === 'music') {
      nextPatch.coachMusicPageEnabled = !isVisible ? true : false;
    }
    patch(nextPatch);
  };

  const resetPages = () => {
    patch({ pageOrder: undefined, hiddenPages: [], coachMusicPageEnabled: true });
  };

  return (
    <SettingsSection icon={<LayoutGrid size={17} />} tone="FX" title={t.settings.pagesTitle} defaultOpen={false}>
      <p className="mb-2 text-xs text-muted">{t.settings.pagesHint}</p>
      <ol className="space-y-1.5">
        {orderedTabs.map((tab, index) => {
          const Icon = TAB_ICON[tab];
          const tone = TAB_TONE[tab];
          const isVisible = visibleSet.has(tab);
          const locked = (!isCoach && tab === 'training') || (isCoach && isVisible && visibleTabs.length <= 1);
          const dragging = dragIndex === index;
          const lockHint = !isCoach && tab === 'training' ? t.settings.pagesTrainingRequired : t.settings.pagesMinOneRequired;
          return (
            <li
              key={tab}
              ref={registerRow(index)}
              {...getRowDragProps(index)}
              className={`flex items-center gap-2 rounded-2xl bg-inset p-1.5 transition-shadow ${dragging ? 'shadow-lg ring-2 ring-tone-border' : ''}`}
            >
              <button
                type="button"
                className="kh-mini-btn !size-8 cursor-grab active:cursor-grabbing text-muted"
                aria-label={`${t.common.dragToReorder}: ${t.nav[tab]}`}
                title={t.common.dragToReorder}
                {...getHandleProps(index)}
              >
                <GripVertical size={16} />
              </button>
              <span
                className="grid size-8 flex-none place-items-center rounded-xl bg-tone text-tone-ink"
                data-tone={tone}
                data-tone-ink
              >
                <Icon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{t.nav[tab]}</span>
                {locked && (
                  <span className="block truncate text-[11px] text-muted">{lockHint}</span>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isVisible}
                aria-label={t.nav[tab]}
                disabled={locked}
                onClick={() => toggleTab(tab)}
                className="pressable disabled:opacity-50"
              >
                <SwitchVisual on={isVisible} />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2.5 flex justify-end">
        <button type="button" className="kh-btn pressable" data-size="sm" onClick={resetPages}>
          {t.settings.pagesReset}
        </button>
      </div>
    </SettingsSection>
  );
}
