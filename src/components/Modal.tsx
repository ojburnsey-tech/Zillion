import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  description?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  role?: 'dialog' | 'alertdialog';
  wide?: boolean;
  variant?: 'results';
}

function isUsable(el: Element | null): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el !== document.body &&
    el !== document.documentElement &&
    el.isConnected &&
    !el.hasAttribute('disabled') &&
    el.getClientRects().length > 0
  );
}

function restoreFocus(opener: Element | null, fallback?: RefObject<HTMLElement | null>) {
  if (isUsable(opener)) opener.focus({ preventScroll: true });
  else fallback?.current?.focus({ preventScroll: true });
}

export function Modal({
  open,
  title,
  onClose,
  children,
  description,
  returnFocusRef,
  initialFocusRef,
  role = 'dialog',
  wide = false,
  variant,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    root?.setAttribute('aria-hidden', 'true');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const target = initialFocusRef?.current ?? panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel;
      target.focus();
    }, 0);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0 || el === document.activeElement,
      );
      if (items.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      root?.removeAttribute('inert');
      root?.removeAttribute('aria-hidden');
      document.body.style.overflow = previousOverflow;
      const opener = openerRef.current;
      window.setTimeout(() => restoreFocus(opener, returnFocusRef), 0);
    };
  }, [open, initialFocusRef, returnFocusRef]);

  if (!open) return null;

  return createPortal(
    <div className={`fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4 ${variant === 'results' ? 'dive-results-shell' : ''}`}>
      <div className={`animate-backdrop absolute inset-0 ${variant === 'results' ? 'dive-results-backdrop' : 'bg-[#03060c]/80 backdrop-blur-[2px]'}`} onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`animate-dialog dive-dialog ${variant === 'results' ? 'dive-results' : ''} relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-line bg-card shadow-2xl shadow-black/60 sm:rounded-2xl ${
          wide ? 'sm:max-w-[560px]' : 'sm:max-w-[440px]'
        }`}
      >
        <div className={`flex items-center justify-between gap-3 border-b border-line px-5 py-3.5 ${variant === 'results' ? 'dive-results-bar' : ''}`}>
          {variant === 'results' && <span className="results-wordmark" aria-hidden="true">ZILLION</span>}
          <h2 id={titleId} className={variant === 'results' ? 'sr-only' : 'font-serif text-lg font-semibold tracking-tight text-text'}>
            {title}
          </h2>
          {variant === 'results' && <span className="results-complete-label">Dive complete</span>}
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
            aria-label="Close"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {description && (
          <p id={descId} className="sr-only">
            {description}
          </p>
        )}
        <div className={`overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 ${variant === 'results' ? 'dive-results-scroll' : ''}`}>
          {variant === 'results' ? <div className="dive-results-content">{children}</div> : children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  returnFocusRef,
}: ConfirmProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      role="alertdialog"
      description={message}
      initialFocusRef={cancelRef}
      returnFocusRef={returnFocusRef}
    >
      <p className="text-[15px] leading-relaxed text-muted">{message}</p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          className="h-11 rounded-xl border border-line-strong px-4 text-sm font-semibold text-text transition-colors hover:bg-raised"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-11 rounded-xl bg-mint px-4 text-sm font-semibold text-ink transition-colors hover:bg-[#a3f0d7]"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Toggle({ children, active, onClick, label }: { children: ReactNode; active: boolean; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors ${
        active ? 'border-mint/60 bg-mint/10 text-mint' : 'border-line text-muted hover:border-line-strong hover:text-text'
      }`}
    >
      {children}
    </button>
  );
}
