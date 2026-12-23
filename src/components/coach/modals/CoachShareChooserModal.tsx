import { FileDown, Link2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAppState } from '../../../context/AppContext';
import { Modal } from '../../common/Modal';

export interface CoachShareChooserModalProps {
  eyebrow?: string;
  onShareLink: () => void;
  onSharePdf: () => void;
  onClose: () => void;
}

/**
 * Chooses between sharing an importable Coach plan link or exporting a printable Schedule PDF.
 */
export function CoachShareChooserModal({
  eyebrow,
  onShareLink,
  onSharePdf,
  onClose,
}: CoachShareChooserModalProps): ReactElement {
  const { t } = useAppState();
  const optionClass = 'kh-btn pressable w-full !h-auto !justify-start !whitespace-normal !px-4 !py-3 text-left';

  return (
    <Modal
      title={t.coach.share.chooserTitle}
      eyebrow={eyebrow}
      onClose={onClose}
    >
      <div className="space-y-2.5">
        <button type="button" onClick={onShareLink} className={optionClass} data-variant="solid">
          <Link2 size={18} className="shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-extrabold leading-tight">{t.coach.share.asLinkTitle}</span>
            <span className="mt-0.5 block text-[11px] font-medium opacity-80">{t.coach.share.asLinkDesc}</span>
          </span>
        </button>

        <button type="button" onClick={onSharePdf} className={`${optionClass} border border-line`}>
          <FileDown size={18} className="shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-extrabold leading-tight text-ink">{t.coach.share.asPdfTitle}</span>
            <span className="mt-0.5 block text-[11px] font-medium text-muted">{t.coach.share.asPdfDesc}</span>
          </span>
        </button>
      </div>
    </Modal>
  );
}
