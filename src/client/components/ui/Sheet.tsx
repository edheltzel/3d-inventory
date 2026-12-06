import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface SheetProps {
  label?: string;
  labelledBy?: string;
  className?: string;
  role?: 'dialog' | 'alertdialog';
  side?: boolean;
  onClose: () => void;
  children: ReactNode;
}

const sideClasses = 'sm:fixed sm:inset-y-3 sm:right-3 sm:left-auto sm:m-0 sm:h-auto sm:max-h-none sm:w-[min(560px,calc(100vw-24px))] sm:max-w-none sm:rounded-3xl sm:animate-sheet-in';

export function Sheet({ label, labelledBy, className = '', role, side = false, onClose, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      role={role}
      aria-label={label}
      aria-labelledby={labelledBy}
      className={`m-auto max-h-[92dvh] w-full animate-rise overflow-hidden bg-surface text-ink shadow-float backdrop:bg-ink/30 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-t-3xl max-sm:rounded-b-none ${side ? sideClasses : ''} ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
