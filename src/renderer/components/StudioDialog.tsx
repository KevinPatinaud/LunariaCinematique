import React, { useEffect, useRef } from 'react';
import { Icon } from './Icon.js';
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
  useEffect(() => {
    if (!visible) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (restoreFocus) previous?.focus();
    };
  }, [restoreFocus, visible]);
  const closeButton = <button type="button" className="icon-button" aria-label="Fermer" disabled={disabled} onClick={onClose}><Icon name="close" /></button>;
  return <dialog ref={ref} aria-label={title} className={`studio-dialog ${wide?'wide':''}`} onKeyDown={e=>{onKeyDown?.(e);e.stopPropagation();if(!e.defaultPrevented&&e.key==='Escape'&&!disabled){e.preventDefault();onClose();}}} onCancel={e=>{e.preventDefault();if(!disabled)onClose();}} onClick={e=>{if(e.target===e.currentTarget&&!disabled)onClose();}}>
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
