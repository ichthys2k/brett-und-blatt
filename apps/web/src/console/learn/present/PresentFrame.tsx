import { KnsButton, useInputContext, useInputIntent, type InputIntent, type InputSourceMode } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './present.css';

/*
 * Vollbild-Rahmen zum Vorführen (#2247): eigene Schicht als Fenster (`aria-modal`), damit Steuerkreuz und Tab darin bleiben. Esc bzw. B
 * beenden. `onIntent` sieht Eingaben vor der allgemeinen Fokus-Steuerung.
 */

export function PresentFrame({ title, onClose, onIntent, controls, children }: { title: string; onClose: () => void; onIntent?: (intent: InputIntent, source: InputSourceMode) => boolean; controls?: ReactNode; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));
  const input = useInputContext();

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    const change = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    // Ohne Eingabe-Kontext (Tests) oder wenn der Fokus verloren geht, bleibt Esc trotzdem wirksam.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const wasFull = Boolean(document.fullscreenElement);
    return () => {
      document.removeEventListener('fullscreenchange', change);
      document.body.style.overflow = overflow;
      // Ein selbst eingeschaltetes Vollbild endet mit dem Vorführen.
      if (!wasFull && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  useInputIntent((intent, source) => {
    if (intent === 'cancel') {
      onClose();
      return true;
    }
    return onIntent?.(intent, source) ?? false;
  }, 30);

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return createPortal(
    <div ref={root} className="kns-vf" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-input={input?.inputSource}>
      <div className="kns-vf-top">
        <strong className="kns-vf-name">{title}</strong>
        {controls}
        {'requestFullscreen' in document.documentElement && (
          <KnsButton variant="quiet" aria-label="Vollbild" aria-pressed={full} onClick={toggleFull}>
            ⛶<span className="kns-vf-label"> Vollbild</span>
          </KnsButton>
        )}
        <KnsButton aria-label="Schließen" onClick={onClose}>
          ✕<span className="kns-vf-label"> Beenden</span>
        </KnsButton>
      </div>
      {children}
    </div>,
    document.body,
  );
}
