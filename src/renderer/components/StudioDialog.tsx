import React, { useEffect, useRef } from 'react';
import { Icon } from './Icon.js';

function isOutsideDialog(dialog: HTMLDialogElement, clientX: number, clientY: number) {
  const rect = dialog.getBoundingClientRect();
  return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
}

export function StudioDialog({ title, onClose, disabled = false, children, wide = false, restoreFocus = true, onKeyDown, visible = true, onMinimize }: {
  title: string;
  onClose: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  wide?: boolean;
  restoreFocus?: boolean;
  onKeyDown?: React.KeyboardEventHandler<HTMLDialogElement>;
  visible?: boolean;
  onMinimize?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pointerStartedInside = useRef(false);
  useEffect(() => {
    pointerStartedInside.current = false;
    if (!visible) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (restoreFocus) previous?.focus();
    };
  }, [restoreFocus, visible]);
  function handleBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    const startedInside = pointerStartedInside.current;
    pointerStartedInside.current = false;
    if (startedInside || e.target !== e.currentTarget) return;
    const isSyntheticClick = e.detail === 0 && e.clientX === 0 && e.clientY === 0;
    if (!isSyntheticClick && !isOutsideDialog(e.currentTarget, e.clientX, e.clientY)) return;
    if (onMinimize) {
      onMinimize();
    } else if (!disabled) {
      onClose();
    }
  }
  const closeButton = <button type="button" className="icon-button" aria-label="Fermer" disabled={disabled} onClick={onClose}><Icon name="close" /></button>;
  return <dialog
    ref={ref}
    aria-label={title}
    className={`studio-dialog ${wide?'wide':''}`}
    onPointerDown={e => {
      pointerStartedInside.current = e.target !== e.currentTarget || !isOutsideDialog(e.currentTarget, e.clientX, e.clientY);
    }}
    onKeyDown={e => {
      onKeyDown?.(e);
      e.stopPropagation();
      if (!e.defaultPrevented && e.key === 'Escape' && !disabled) {
        e.preventDefault();
        onClose();
      }
    }}
    onCancel={e => {
      e.preventDefault();
      if (!disabled) onClose();
    }}
    onClick={handleBackdropClick}
  >
    <header>
      <div><span className="overline">LUNARIA · STUDIO</span><h2>{title}</h2></div>
      {onMinimize ? <div className="studio-dialog-window-actions">
        <button type="button" className="icon-button" aria-label="Réduire" title="Réduire" onClick={onMinimize}><Icon name="minus" /></button>
        {closeButton}
      </div> : closeButton}
    </header>
    {children}
  </dialog>;
}
