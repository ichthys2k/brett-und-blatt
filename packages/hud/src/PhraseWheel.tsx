import { useEffect, useRef } from 'react';
import { HudIconView } from './HudIconView';
import type { HudIcon } from './light';

/* Zurufe fürs eigene Team: feste Zeichen und feste Sätze (kein Freitext, docs/jugendschutz.md). */
export interface PhraseWheelProps {
  open: boolean;
  pings: readonly { id: string; label: string; icon: HudIcon }[];
  phrases: readonly string[];
  onPing: (id: string) => void;
  onPhrase: (index: number) => void;
  onClose: () => void;
}

export function PhraseWheel({ open, pings, phrases, onPing, onPhrase, onClose }: PhraseWheelProps) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  if (!open) return null;
  return (
    <div className="hud-phrases bub-game-panel" role="dialog" aria-label="Zurufe an dein Team" data-hud-phrases="">
      <div className="hud-phrases-head">
        <b>Zurufe ans Team</b>
        <button type="button" className="hud-phrases-close bub-game-button" aria-label="Zurufe schließen" onMouseDown={(e) => e.preventDefault()} onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="hud-phrases-pings" role="group" aria-label="Zeichen auf der Karte">
        {pings.map((p) => (
          <button key={p.id} type="button" className="hud-phrases-ping bub-game-button" data-hud-ping={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => onPing(p.id)}>
            <HudIconView icon={p.icon} />
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      <div className="hud-phrases-list" role="group" aria-label="Sätze">
        {phrases.map((phrase, i) => (
          <button key={phrase} type="button" className="hud-phrases-phrase bub-game-button" data-hud-phrase={i} onMouseDown={(e) => e.preventDefault()} onClick={() => onPhrase(i)}>
            {phrase}
          </button>
        ))}
      </div>
    </div>
  );
}
