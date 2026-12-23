import { AlertCircle, CheckCircle2, Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { canShareFile, saveLocalFile, shareLocalFile } from '../../utils/fileExport';
import { exportMusicBundleZip, importMusicBundleZip } from '../../utils/musicBundle';
import { Field } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SaveOrShareModal } from './SaveOrShareModal';

export function MusicBundleModal({ onClose }: { onClose: () => void }) {
  const { state, mutate, lang, t } = useApp();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error?: boolean; text: string } | null>(null);
  const [pendingExport, setPendingExport] = useState<{ blob: Blob; filename: string; bytes: number; trackCount: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    if (state.coachMusicTracks.length === 0) {
      setNotice({ error: true, text: t.music.bundleEmpty });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await exportMusicBundleZip(state, lang);
      if (res.nativeHandled) {
        if (!res.cancelled) {
          setNotice({ text: t.music.bundleExportReady.replace('{n}', String(res.trackCount)) });
        }
        return;
      }
      if (!res.blob) return;
      if (canShareFile(res.blob, res.filename)) {
        setPendingExport({ blob: res.blob, filename: res.filename, bytes: res.bytes, trackCount: res.trackCount });
      } else {
        const saved = await saveLocalFile(res.blob, res.filename);
        if (!saved.cancelled) {
          setNotice({ text: t.music.bundleExportReady.replace('{n}', String(res.trackCount)) });
        }
      }
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setNotice({ error: true, text: `${t.music.bundleError}${detail}` });
    } finally {
      setBusy(false);
    }
  };

  const handleImportPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setNotice(null);
    try {
      const plan = await importMusicBundleZip(file, state, t.music.importedBundleFolder);
      mutate((prev) => ({
        ...prev,
        coachMusicTracks: plan.tracks,
        coachMusicFolders: plan.folders,
        coachMusicAssignments: plan.assignments,
        settings: {
          ...prev.settings,
          coachGymnastMusicOrder: plan.coachGymnastMusicOrder,
        },
      }));
      let msg = t.music.bundleImportDone
        .replace('{added}', String(plan.summary.addedTracks))
        .replace('{reused}', String(plan.summary.reusedTracks))
        .replace('{assignments}', String(plan.summary.addedAssignments));
      if (plan.summary.unmatchedCount > 0) {
        msg += ` ${t.music.bundleUnmatchedNote.replace('{n}', String(plan.summary.unmatchedCount))}`;
      }
      setNotice({ text: msg });
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setNotice({ error: true, text: `${t.music.bundleError}${detail}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal title={t.music.bundleModalTitle} tone="PH" fitContent onClose={onClose}>
        <div className="space-y-3">
          {notice && (
            <div
              role={notice.error ? 'alert' : 'status'}
              className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold ${
                notice.error
                  ? 'border-fail-border bg-fail text-fail-ink'
                  : 'border-ok-border bg-ok text-ok-ink'
              }`}
            >
              {notice.error ? <AlertCircle size={15} className="shrink-0" /> : <CheckCircle2 size={15} className="shrink-0" />}
              <span className="min-w-0 break-words">{notice.text}</span>
            </div>
          )}

          <div className="kh-inner p-3">
            <Field label={t.music.bundleExportBtn} className="space-y-2.5">
              <p className="text-xs font-semibold leading-relaxed text-muted">{t.music.bundleExportDesc}</p>
              <button
                type="button"
                className="kh-btn pressable w-full justify-center"
                data-variant="tone"
                data-tone="PH"
                disabled={busy}
                onClick={() => void handleExport()}
              >
                <Download size={15} />
                <span>{t.music.bundleExportBtn}</span>
              </button>
            </Field>
          </div>

          <div className="kh-inner p-3">
            <Field label={t.music.bundleImportBtn} className="space-y-2.5">
              <p className="text-xs font-semibold leading-relaxed text-muted">{t.music.bundleImportDesc}</p>
              <button
                type="button"
                className="kh-btn pressable w-full justify-center"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={15} />
                <span>{t.music.bundleImportBtn}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => void handleImportPick(e)}
              />
            </Field>
          </div>
        </div>
      </Modal>

      {pendingExport && (
        <SaveOrShareModal
          filename={pendingExport.filename}
          bytes={pendingExport.bytes}
          onSave={() => {
            const target = pendingExport;
            setPendingExport(null);
            void saveLocalFile(target.blob, target.filename)
              .then((res) => {
                if (!res.cancelled) {
                  setNotice({ text: t.music.bundleExportReady.replace('{n}', String(target.trackCount)) });
                }
              })
              .catch((err) => {
                const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
                setNotice({ error: true, text: `${t.music.bundleError}${detail}` });
              });
          }}
          onShare={() => {
            const target = pendingExport;
            setPendingExport(null);
            void shareLocalFile(target.blob, target.filename, t.music.bundleModalTitle)
              .then((res) => {
                if (!res.cancelled) {
                  setNotice({ text: t.music.bundleExportReady.replace('{n}', String(target.trackCount)) });
                }
              })
              .catch((err) => {
                const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
                setNotice({ error: true, text: `${t.music.bundleError}${detail}` });
              });
          }}
          onClose={() => setPendingExport(null)}
        />
      )}
    </>
  );
}
