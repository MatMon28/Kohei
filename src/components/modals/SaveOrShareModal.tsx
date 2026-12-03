import { Download, Share2 } from 'lucide-react';
import { useAppState } from '../../context/AppContext';
import { formatBytes } from '../../utils/fileExport';
import { Modal } from '../common/Modal';

interface SaveOrShareModalProps {
  filename: string;
  bytes: number;
  onSave: () => void;
  onShare: () => void;
  onClose: () => void;
}

/**
 * Shown after an export file (JSON backup or Excel workbook) has been built when sharing is supported.
 * The file already exists, so tapping Share invokes `navigator.share` synchronously inside the user gesture.
 */
export function SaveOrShareModal({ filename, bytes, onSave, onShare, onClose }: SaveOrShareModalProps) {
  const { t } = useAppState();
  const optionClass = 'kh-btn pressable w-full !h-auto !justify-start !whitespace-normal !px-4 !py-3 text-left';

  return (
    <Modal
      title={t.backup.saveOrShareTitle}
      eyebrow={`${filename} · ${formatBytes(bytes)}`}
      onClose={onClose}
    >
      <div className="space-y-2.5">
        <button type="button" onClick={onShare} className={optionClass} data-variant="solid">
          <Share2 size={18} className="shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-extrabold leading-tight">{t.backup.shareOption}</span>
            <span className="mt-0.5 block text-[11px] font-medium opacity-80">{t.backup.shareOptionDesc}</span>
          </span>
        </button>

        <button type="button" onClick={onSave} className={`${optionClass} border border-line`}>
          <Download size={18} className="shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-extrabold leading-tight text-ink">{t.backup.saveOption}</span>
            <span className="mt-0.5 block text-[11px] font-medium text-muted">{t.backup.saveOptionDesc}</span>
          </span>
        </button>
      </div>
    </Modal>
  );
}
