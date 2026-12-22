import { useEffect, useId, useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';

export interface KnsDialogProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  onClose: () => void;
  /** Knöpfe unten (z. B. „Abbrechen“ und die Hauptaktion). */
  actions?: ReactNode;
  size?: 's' | 'm' | 'l';
  /** Zusätzliche Klasse der Ebene (z. B. Schublade, #666). */
  layerClassName?: string;
  children: ReactNode;
}

/**
 * Fenster der Konsole (#636): abgedunkelter Hintergrund, Titel, Schließen-Knopf, Aktionen unten. `aria-modal`
 * sorgt über `ModalFocusManager` für Anfangsfokus, Fokusfalle, B und die Rückkehr des Fokus. Im Hochformat kommt
 * das Fenster von unten über die volle Breite (CSS).
 */
export function KnsDialog({ title, onClose, actions, size = 'm', layerClassName = '', children, className = '', onKeyDown, ...rest }: KnsDialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  // Escape schließt nur, wenn der Fokus im Fenster steht. Nach einem Mausklick bleibt er sonst auf dem auslösenden
  // Knopf hinter dem Fenster; dann bekommt das Fenster selbst den Fokus (die Fokusverwaltung darf vorher ein Ziel wählen).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const dialog = ref.current;
      if (dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  // Ein offenes Fenster braucht den Zeiger: Hat eine 3D-Welt die Maus gefangen (Pointer Lock), gibt sie das Fenster frei (wie Minecraft).
  useEffect(() => {
    if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
  }, []);
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return (
    <div className={`kns-dialog-layer ${layerClassName}`.trim()}>
      <div className="kns-dialog-shade" aria-hidden="true" onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`kns-dialog kns-dialog-${size} ${className}`.trim()} onKeyDown={keyDown} {...rest}>
        <header className="kns-dialog-head">
          <h2 id={titleId} className="kns-dialog-title">
            {title}
          </h2>
          <button type="button" className="kns-dialog-close" aria-label="Schließen" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="kns-dialog-body" data-scroll-container>
          {children}
        </div>
        {actions && <footer className="kns-dialog-actions">{actions}</footer>}
      </div>
    </div>
  );
}
