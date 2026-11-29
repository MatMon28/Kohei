import { ArrowLeft, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';

interface ModalProps {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  /** Explicit parent-step navigation (stacked dialogs: picker -> new skill -> back). */
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** `data-tone` for the dialog subtree (apparatus colours on the logging sheet). */
  tone?: string;
  wide?: boolean;
  headerAction?: ReactNode;
}

const stack: number[] = [];
const closers = new Map<number, () => void>();
let sequence = 0;

/** PageSwiper ignores drags while a dialog is open. */
export const getOpenModalCount = (): number => stack.length;

/** Closes the top-most dialog (Android Back button). Returns false when none is open. */
export function closeTopModal(): boolean {
  const top = stack[stack.length - 1];
  const close = top === undefined ? undefined : closers.get(top);
  if (!close) return false;
  close();
  return true;
}

/** Bottom sheet on phones, centred card on wider screens. Escape and the scrim close the top-most dialog. */
export function Modal({ title, eyebrow, onClose, onBack, children, footer, tone, wide, headerAction }: ModalProps) {
  const { t } = useApp();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    const id = ++sequence;
    stack.push(id);
    closers.set(id, () => close.current());
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (stack.length === 1) {
      document.body.style.overflow = 'hidden';
      document.documentElement.classList.add('kh-sheet-open');
      // The page behind the dialog is inert: no focus, no pointer, hidden from assistive technology.
      document.getElementById('root')?.setAttribute('inert', '');
    }
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
      } else if (event.key === 'Tab' && panel.current) {
        const stops = Array.from(panel.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
        )).filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'));
        if (!stops.length) return;
        const index = stops.indexOf(document.activeElement as HTMLElement);
        if (index === -1 || (event.shiftKey ? index === 0 : index === stops.length - 1)) {
          event.preventDefault();
          stops[event.shiftKey ? stops.length - 1 : 0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const at = stack.indexOf(id);
      if (at >= 0) stack.splice(at, 1);
      closers.delete(id);
      if (!stack.length) {
        document.body.style.overflow = '';
        document.documentElement.classList.remove('kh-sheet-open');
        document.getElementById('root')?.removeAttribute('inert');
      }
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div className="kh-dialog-viewport" data-no-swipe>
      <div className="kh-dialog-scrim anim-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-tone={tone}
        data-wide={wide ? 'true' : undefined} className="kh-dialog anim-dialog">
        <div className="mx-auto mt-2.5 h-1.5 w-12 flex-none rounded-full bg-inset sm:hidden" aria-hidden="true" />
        <header className="flex flex-none items-center gap-2 border-b border-line px-4 pb-3 pt-2.5 sm:px-6 sm:pt-5 sm:pb-4">
          {onBack && (
            <button type="button" onClick={onBack} className="kh-icon-btn pressable -ml-1" aria-label={t.common.back} title={t.common.back}>
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            {eyebrow && <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-muted">{eyebrow}</div>}
            <h2 id={titleId} className="truncate text-xl font-extrabold leading-tight tracking-tight">{title}</h2>
          </div>
          {headerAction}
          <button type="button" onClick={onClose} className="kh-icon-btn pressable -mr-1" aria-label={t.common.close} title={t.common.close}>
            <X size={20} />
          </button>
        </header>
        <div className="kh-dialog-body min-h-0 flex-1" data-dialog-scroll>{children}</div>
        {footer && <footer className="kh-dialog-footer flex-none">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/** Host of the promise-based `confirm()` from the app context. */
export function ConfirmHost() {
  const { pendingConfirm, resolveConfirm, t } = useApp();
  if (!pendingConfirm) return null;
  return (
    <Modal title={pendingConfirm.title} onClose={() => resolveConfirm(false)}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable flex-1" onClick={() => resolveConfirm(false)}>{t.common.cancel}</button>
          <button type="button" className="kh-btn pressable flex-1" data-variant={pendingConfirm.danger === false ? 'solid' : 'danger'} onClick={() => resolveConfirm(true)}>
            {pendingConfirm.confirmLabel ?? t.common.delete}
          </button>
        </div>
      )}>
      <p className="text-[0.9375rem] leading-relaxed text-muted">{pendingConfirm.message}</p>
    </Modal>
  );
}
