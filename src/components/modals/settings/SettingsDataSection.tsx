import {
  AlertCircle, Archive, ArrowLeftRight, CheckCircle2, Database, Download, FileSpreadsheet, Plus, Trash2, Upload, User,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { buildCoachDemoState } from '../../../data/coachDemoData';
import { buildDemoState } from '../../../data/demoData';
import { formatSilverLevelLabel } from '../../../data/silverCatalog';
import { formatGamSilverLevelLabel } from '../../common/GamProfileFields';
import { deleteProfileData, getStorageInfo, loadStateForProfile, saveProfileState, type StorageInfo } from '../../../storage/repository';
import {
  applyUiPreferences,
  backupFilename,
  createBackupJson,
  createMultiAccountBackupJson,
  mergeAppStates,
  parseBackupJson,
  type BackupAccountScope,
  type KoheiBackupEnvelope,
} from '../../../utils/backup';
import { cn } from '../../../utils/cn';
import {
  canShareFile,
  formatStorageBytes,
  saveLocalFile,
  shareLocalFile,
  withSize,
  type ExportResult,
  type NativeExportRecord,
} from '../../../utils/fileExport';
import { fmt } from '../../../utils/search';
import { DeleteDataModal } from '../DeleteDataModal';
import type { ExcelExportSelection } from '../ExcelExportModal';
import { RestorePreviewModal, type MergePriority, type RestoreMode } from '../RestorePreviewModal';
import { SaveOrShareModal } from '../SaveOrShareModal';
import { ActionRow, SettingsSection, SubSection } from './SettingsParts';

const LazyExcelExportModal = lazy(() =>
  import('../ExcelExportModal').then((m) => ({ default: m.ExcelExportModal })),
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

export function SettingsDataSection({
  onClose,
  profileSectionOpen,
  onProfileSectionOpenChange,
  recoveredExport,
  onClearRecoveredExport,
}: {
  onClose: () => void;
  profileSectionOpen: boolean;
  onProfileSectionOpenChange: (open: boolean) => void;
  recoveredExport: NativeExportRecord | null;
  onClearRecoveredExport: () => void;
}) {
  const { state, isCoach, profiles, switchProfile, refreshProfiles, mutate, replaceState, resetAll, t, lang, confirm, openModal } = useApp();
  const { settings } = state;

  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [pendingFile, setPendingFile] = useState<PendingExportFile | null>(null);
  const [restorePreview, setRestorePreview] = useState<KoheiBackupEnvelope | null>(null);
  const [exportScopeOpen, setExportScopeOpen] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void getStorageInfo().then(setInfo); }, [state]);

  const otherProfile = profiles.find((p) => p.id !== state.profile?.id);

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
    onClearRecoveredExport();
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
    onClearRecoveredExport();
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
        const { buildExcelExport } = await import('../../../utils/excelExport');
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
          const oldId = state.profile?.id;
          replaceState(incoming);
          applyUiPreferences(envelope.uiPreferences);
          if (oldId && incoming.profile?.id && oldId !== incoming.profile.id) {
            await deleteProfileData(oldId);
          }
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
      await saveProfileState(finalState, {
        setActive: false,
        replaceAll: mode === 'REPLACE',
        replacedProfileId: mode === 'REPLACE' ? existingProf?.id : undefined,
      });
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

  return (
    <>
      <SettingsSection
        icon={<Database size={17} />}
        tone="VT"
        title={t.settings.profileAndData}
        open={profileSectionOpen}
        onOpenChange={onProfileSectionOpenChange}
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
                  : state.profile.discipline === 'MAG' && state.profile.track === 'SILVER' && state.profile.gamSilverLevel
                    ? `${state.profile.name} · ${t.discipline.MAG} · ${fmt(t.profile.gamSilverSummary, { level: formatGamSilverLevelLabel(state.profile.gamSilverLevel), age: state.profile.gamSilverAgeGroup ? t.gam.ageGroups[state.profile.gamSilverAgeGroup] : t.category[state.profile.category] })}`
                    : state.profile.discipline === 'MAG' && state.profile.category === 'ALLIEVE' && state.profile.gamGoldLevel
                      ? `${state.profile.name} · ${t.discipline.MAG} · ${fmt(t.profile.gamGoldSummary, { level: state.profile.gamGoldLevel })}`
                      : state.profile.track === 'SILVER' && state.profile.silverLevel
                        ? `${state.profile.name} · ${t.discipline[state.profile.discipline]} · ${fmt(t.profile.silverSummary, { level: formatSilverLevelLabel(state.profile.silverLevel) })}`
                        : `${state.profile.name} · ${t.discipline[state.profile.discipline]} · ${state.profile.discipline === 'MAG' && state.profile.category === 'ALLIEVE' ? t.category.ALLIEVI : t.category[state.profile.category]}`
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
            {[[t.settings.engine, info?.engine ?? '…'], [t.settings.used, formatStorageBytes(info?.usedBytes)], [t.settings.records, String(records)]].map(([label, value]) => (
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
    </>
  );
}
