import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

interface LibraryDialogProps {
  isOpen: boolean;
  busy?: boolean;
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}

export function LibraryDialog({ isOpen, busy = false, titleId, onClose, children }: LibraryDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const activeElement = document.activeElement;
    const opener = activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-dialog-focus]')?.focus();
    return () => {
      dialog.close();
      requestAnimationFrame(() => {
        if (document.querySelector('dialog[open]')) return;
        const target = opener?.isConnected ? opener
          : (opener?.id && document.getElementById(opener.id)) || document.getElementById('add-game');
        target?.focus();
      });
    };
  }, [isOpen]);

  function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'button, input, select, textarea, a[href], [tabindex]',
    )).filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    const current = document.activeElement;
    if (event.shiftKey ? !controls.some(control => control === current) || current === first : current === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-labelledby={titleId}
      aria-modal="true"
      aria-busy={busy || undefined}
      className="library-dialog fixed inset-0 m-auto w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-2xl max-h-[calc(100dvh-1rem)] open:flex flex-col overflow-hidden bg-surface text-text-primary rounded-2xl border border-border"
      onCancel={event => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={event => {
        if (busy || event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
      onKeyDown={keepFocusInside}
    >
      {children}
    </dialog>
  );
}
