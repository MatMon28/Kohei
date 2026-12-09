import { DatabaseBackup, Download, X } from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { loadStateForProfile } from '../../storage/repository';
import { backupFilename, createBackupJson, createMultiAccountBackupJson, shouldShowBackupReminder } from '../../utils/backup';
import { canShareFile, saveLocalFile, shareLocalFile } from '../../utils/fileExport';
import { SaveOrShareModal } from './SaveOrShareModal';

/**
 * Compact, dismissible 7-day backup reminder shown on Training when Focus Mode is off.
 */
export function BackupReminderBanner() {
  const { state, profiles, isCoach, mutate, t } = useAppState();
  const { focusActive } = useFocus();
  const [pendingBackup, setPendingBackup] = useState<{ content: string; name: string; bytes: number } | null>(null);

  if (!shouldShowBackupReminder(state, focusActive) && !pendingBackup) return null;

  const markBackedUp = () => {
    const now = new Date().toISOString();
    mutate((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: now } }));
  };

  const dismiss = () => {
    const now = new Date().toISOString();
    mutate((s) => ({ ...s, settings: { ...s.settings, backupReminderDismissedAt: now } }));
  };

  const handleBackupNow = async () => {
    let content: string;
    if (profiles.length > 1) {
      const otherProfile = profiles.find((p) => p.id !== state.profile?.id);
      const otherState = otherProfile ? await loadStateForProfile(otherProfile.id) : null;
      const gymnast = isCoach ? (otherState ?? undefined) : state;
      const coach = isCoach ? state : (otherState ?? undefined);
      content = createMultiAccountBackupJson({ gymnast, coach }, 'BOTH', isCoach ? 'COACH' : 'GYMNAST');
    } else {
      content = createBackupJson(state);
    }
    const name = backupFilename();
    const bytes = new Blob([content]).size;
    if (canShareFile(content, name)) {
      setPendingBackup({ content, name, bytes });
      return;
    }
    void saveLocalFile(content, name)
      .then((res) => {
        if (!res.cancelled && res.bytes) markBackedUp();
      })
      .catch(() => undefined);
  };

  const handleSave = () => {
    if (!pendingBackup) return;
    const { content, name } = pendingBackup;
    setPendingBackup(null);
    void saveLocalFile(content, name)
      .then((res) => {
        if (!res.cancelled && res.bytes) markBackedUp();
      })
      .catch(() => undefined);
  };

  const handleShare = () => {
    if (!pendingBackup) return;
    const { content, name } = pendingBackup;
    setPendingBackup(null);
    void shareLocalFile(content, name, 'Kohei')
      .then((res) => {
        if (!res.cancelled && res.bytes) markBackedUp();
      })
      .catch(() => undefined);
  };

  return (
    <>
      {shouldShowBackupReminder(state, focusActive) && (
        <aside
          aria-label={t.backup.reminderTitle}
          data-tone="DAILY"
          className="kh-card flex items-start gap-3 p-3.5"
        >
          <span
            className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink"
            data-tone-ink
            aria-hidden="true"
          >
            <DatabaseBackup size={16} strokeWidth={2.3} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold leading-snug text-ink">{t.backup.reminderTitle}</div>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{t.backup.reminderBody}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant="tone"
                data-tone="DAILY"
                onClick={() => void handleBackupNow()}
              >
                <Download size={14} />
                <span>{t.backup.backupNow}</span>
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={dismiss}
              >
                {t.backup.dismiss}
              </button>
            </div>
          </div>
          <button
            type="button"
            className="kh-mini-btn pressable -mr-1 -mt-1 !size-7"
            aria-label={t.backup.dismiss}
            onClick={dismiss}
          >
            <X size={15} />
          </button>
        </aside>
      )}
      {pendingBackup && (
        <SaveOrShareModal
          filename={pendingBackup.name}
          bytes={pendingBackup.bytes}
          onSave={handleSave}
          onShare={handleShare}
          onClose={() => setPendingBackup(null)}
        />
      )}
    </>
  );
}
