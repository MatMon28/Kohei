import { AlertCircle, CheckCircle2, Download, FileDown } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useAppState } from '../../../context/AppContext';
import { cn } from '../../../utils/cn';
import { isGroupArchived } from '../../../utils/coachGroups';
import { buildCoachPdfModel, type CoachPdfExportOptions } from '../../../utils/coachPdfModel';
import {
  canShareFile,
  saveLocalFile,
  shareLocalFile,
  withSize,
  type ExportResult,
} from '../../../utils/fileExport';
import { fmt } from '../../../utils/search';
import { Segmented, SwitchRow } from '../../common/Controls';
import { DatePickerField } from '../../common/DateTimeFields';
import { Modal } from '../../common/Modal';
import { SaveOrShareModal } from '../../modals/SaveOrShareModal';

export interface CoachSchedulePdfModalProps {
  initialMode: 'DAY' | 'WEEK';
  initialDate: string;
  initialGroupIds: string[];
  athleteId?: string;
  dockId?: string;
  onClose: () => void;
}

interface PendingPdfFile {
  blob: Blob;
  filename: string;
}

const withErrorDetail = (text: string, error: unknown): string => {
  const detail = (error as { message?: unknown } | null)?.message;
  return typeof detail === 'string' && detail.trim() ? `${text} (${detail.trim().slice(0, 400)})` : text;
};

export function CoachSchedulePdfModal({
  initialMode,
  initialDate,
  initialGroupIds,
  athleteId,
  dockId,
  onClose,
}: CoachSchedulePdfModalProps): ReactElement {
  const { state, lang, t } = useAppState();
  const targetAthlete = athleteId
    ? state.coachAthletes.find((a) => a.id === athleteId)
    : undefined;
  const lockedGroup = targetAthlete
    ? state.coachGroups.find((g) => g.id === initialGroupIds[0])
    : undefined;
  const availableGroups = useMemo(
    () => state.coachGroups.filter((g) => !isGroupArchived(g) || initialGroupIds.includes(g.id)),
    [state.coachGroups, initialGroupIds],
  );

  const [mode, setMode] = useState<'DAY' | 'WEEK'>(initialMode);
  const [date, setDate] = useState(initialDate);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(() => {
    const valid = initialGroupIds.filter((id) => availableGroups.some((g) => g.id === id));
    return valid.length > 0 ? valid : availableGroups.map((g) => g.id);
  });
  const [hideDate, setHideDate] = useState(false);
  const [separateTimetablePerGroup, setSeparateTimetablePerGroup] = useState(false);
  const [showRestDays, setShowRestDays] = useState(false);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [includeCoach, setIncludeCoach] = useState(false);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [pendingFile, setPendingFile] = useState<PendingPdfFile | null>(null);

  const validSelectedGroupIds = useMemo(
    () =>
      targetAthlete && lockedGroup
        ? [lockedGroup.id]
        : availableGroups.filter((g) => selectedGroupIds.includes(g.id)).map((g) => g.id),
    [targetAthlete, lockedGroup, availableGroups, selectedGroupIds],
  );

  const allSelected =
    availableGroups.length > 0 && validSelectedGroupIds.length === availableGroups.length;

  const options = useMemo<CoachPdfExportOptions>(
    () => ({
      mode,
      date,
      groupIds: validSelectedGroupIds,
      ...(targetAthlete ? { athleteId: targetAthlete.id } : {}),
      hideDate,
      separateTimetablePerGroup: targetAthlete ? false : separateTimetablePerGroup,
      showRestDays,
      includeLocation,
      includeCoach,
    }),
    [
      mode,
      date,
      validSelectedGroupIds,
      targetAthlete,
      hideDate,
      separateTimetablePerGroup,
      showRestDays,
      includeLocation,
      includeCoach,
    ],
  );

  const previewModel = useMemo(
    () => buildCoachPdfModel(state, lang, t, options),
    [state, lang, t, options],
  );

  const toggleGroup = (groupId: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    );
  };

  const toggleAllGroups = () => {
    setSelectedGroupIds(allSelected ? [] : availableGroups.map((g) => g.id));
  };

  const runExport = async (
    action: () => Promise<ExportResult>,
    savedText: (bytes: number) => string,
    failedText: string,
  ): Promise<void> => {
    setNotice(null);
    try {
      const result = await action();
      if (result.cancelled || typeof result.bytes !== 'number') return;
      setNotice({ text: savedText(result.bytes), error: false });
    } catch (error) {
      setNotice({ text: withErrorDetail(failedText, error), error: true });
    }
  };

  const handleExport = async () => {
    if (validSelectedGroupIds.length === 0 || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const { buildCoachSchedulePdf, coachSchedulePdfFilename } = await import(
        '../../../utils/coachPdfExport'
      );
      const blob = buildCoachSchedulePdf(state, lang, t, options);
      const filename = coachSchedulePdfFilename(
        options,
        state.settings.weekStartsOnMonday,
        targetAthlete?.name,
      );
      if (canShareFile(blob, filename)) {
        setPendingFile({ blob, filename });
      } else {
        await runExport(
          () => saveLocalFile(blob, filename),
          (bytes) => withSize(t.coach.pdf.exported, bytes),
          t.backup.exportError,
        );
      }
    } catch (error) {
      setNotice({ text: withErrorDetail(t.backup.exportError, error), error: true });
    } finally {
      setBusy(false);
    }
  };

  const savePending = () => {
    if (!pendingFile) return;
    const { blob, filename } = pendingFile;
    setPendingFile(null);
    void runExport(
      () => saveLocalFile(blob, filename),
      (bytes) => withSize(t.coach.pdf.exported, bytes),
      t.backup.exportError,
    );
  };

  const sharePending = () => {
    if (!pendingFile) return;
    const { blob, filename } = pendingFile;
    setPendingFile(null);
    void runExport(
      () => shareLocalFile(blob, filename, t.coach.pdf.modalTitle),
      (bytes) => withSize(fmt(t.backup.backupShared, { name: filename }), bytes),
      t.backup.shareError,
    );
  };

  const summaryText =
    previewModel.totalRotations > 0
      ? targetAthlete
        ? fmt(t.coach.pdf.summaryAthleteStats, {
            rotations: previewModel.totalRotations,
            plans: previewModel.totalLinkedPlans,
          })
        : fmt(t.coach.pdf.summaryStats, {
            groups: validSelectedGroupIds.length,
            rotations: previewModel.totalRotations,
            plans: previewModel.totalLinkedPlans,
          })
      : t.coach.pdf.summaryNoRotations;

  const modalEyebrow = targetAthlete && lockedGroup
    ? `${lockedGroup.name} · ${targetAthlete.name}`
    : t.coach.pdf.modalEyebrow;

  return (
    <>
      <Modal
        title={t.coach.pdf.modalTitle}
        eyebrow={modalEyebrow}
        tone={lockedGroup?.tone}
        wide
        dockId={dockId}
        onClose={onClose}
        footer={(
          <button
            type="button"
            disabled={validSelectedGroupIds.length === 0 || busy}
            className="kh-btn pressable w-full"
            data-variant="tone"
            data-tone={lockedGroup?.tone ?? 'COND'}
            onClick={() => void handleExport()}
          >
            <FileDown size={16} />
            <span>{busy ? t.coach.pdf.generating : t.coach.pdf.generateBtn}</span>
            <Download size={15} />
          </button>
        )}
      >
        <div className="space-y-4">
          {/* Period */}
          <div className="space-y-2">
            <span className="kh-label">{t.coach.pdf.modeLabel}</span>
            <Segmented
              value={mode}
              label={t.coach.pdf.modeLabel}
              options={[
                { value: 'DAY', label: t.coach.pdf.dayOption },
                { value: 'WEEK', label: t.coach.pdf.weekOption },
              ]}
              onChange={setMode}
            />
          </div>

          {/* Date / Week */}
          <div className="space-y-2">
            <span className="kh-label">
              {mode === 'WEEK' ? t.coach.pdf.weekLabel : t.coach.pdf.dateLabel}
            </span>
            <DatePickerField
              mode={mode === 'WEEK' ? 'week' : 'day'}
              value={date}
              onChange={setDate}
              label={mode === 'WEEK' ? t.coach.pdf.weekLabel : t.coach.pdf.dateLabel}
            />
          </div>

          {/* Hide date */}
          <SwitchRow
            label={t.coach.pdf.hideDate}
            hint={t.coach.pdf.hideDateHint}
            checked={hideDate}
            onChange={setHideDate}
          />

          {/* Groups (hidden when exporting an individual gymnast's plan) */}
          {!targetAthlete && (
            <div className="space-y-2 border-t border-line pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="kh-label !mb-0">{t.coach.pdf.groupsLabel}</span>
                <button
                  type="button"
                  disabled={availableGroups.length === 0}
                  onClick={toggleAllGroups}
                  className="kh-btn pressable !min-h-0 !py-1 !px-2.5 text-[11px]"
                >
                  {allSelected ? t.common.clearAll : t.common.selectAll}
                </button>
              </div>
              <div role="group" aria-label={t.coach.pdf.groupsLabel} className="flex flex-wrap gap-1.5">
                {availableGroups.map((group) => {
                  const selected = validSelectedGroupIds.includes(group.id);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      className="kh-chip pressable"
                      data-tone={group.tone}
                      aria-pressed={selected}
                      onClick={() => toggleGroup(group.id)}
                    >
                      {group.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Weekly layout options */}
          {mode === 'WEEK' && (
            <div className="space-y-3 border-t border-line pt-4">
              <span className="kh-label">{t.coach.pdf.weeklyOptionsLabel}</span>
              {!targetAthlete && validSelectedGroupIds.length >= 2 && (
                <SwitchRow
                  label={t.coach.pdf.separatePerGroup}
                  hint={t.coach.pdf.separatePerGroupHint}
                  checked={separateTimetablePerGroup}
                  onChange={setSeparateTimetablePerGroup}
                />
              )}
              <SwitchRow
                label={t.coach.pdf.showRestDays}
                hint={t.coach.pdf.showRestDaysHint}
                checked={showRestDays}
                onChange={setShowRestDays}
              />
            </div>
          )}

          {/* Plan details options */}
          <div className="space-y-3 border-t border-line pt-4">
            <span className="kh-label">{t.coach.pdf.detailsOptionsLabel}</span>
            <SwitchRow
              label={t.coach.pdf.includeLocation}
              checked={includeLocation}
              onChange={setIncludeLocation}
            />
            <SwitchRow
              label={t.coach.pdf.includeCoach}
              checked={includeCoach}
              onChange={setIncludeCoach}
            />
          </div>

          {/* Live summary */}
          <div className="kh-inner rounded-xl px-3 py-2.5 text-xs font-bold text-muted tabular-nums">
            {summaryText}
          </div>

          {/* Status / error notice */}
          {notice && (
            <div
              role={notice.error ? 'alert' : 'status'}
              className={cn(
                'flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold',
                notice.error
                  ? 'border-fail-border bg-fail text-fail-ink'
                  : 'border-ok-border bg-ok text-ok-ink',
              )}
            >
              {notice.error ? (
                <AlertCircle size={15} className="shrink-0" />
              ) : (
                <CheckCircle2 size={15} className="shrink-0" />
              )}
              <span className="min-w-0 break-words">{notice.text}</span>
            </div>
          )}
        </div>
      </Modal>

      {pendingFile && (
        <SaveOrShareModal
          filename={pendingFile.filename}
          bytes={pendingFile.blob.size}
          onSave={savePending}
          onShare={sharePending}
          onClose={() => setPendingFile(null)}
        />
      )}
    </>
  );
}
