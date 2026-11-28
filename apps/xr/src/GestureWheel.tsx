/**
 * Gestenrad für Rechner und Handy (VR-Taverne T5, #912): Knopf „🙂“ unten in der Szene oder Taste G
 * öffnet sechs Gesten im Kreis (Winken, Daumen hoch, Klatschen, Jubeln, Nachdenken, Lachen). Eine Wahl
 * schickt die Reaktion an alle; die eigene Figur spielt bei den anderen die passende Bewegung.
 * In der Brille gibt es dafür Handgesten (#386) und das Handgelenk-Menü.
 */
import { useEffect, useState } from 'react';
import type { ClientMessage } from '@brett-und-blatt/online';
import { WHEEL } from './controller-fingers';

export function GestureWheel({ send }: { send: (m: ClientMessage) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setOpen((o) => !o);
      else if (e.code === 'Escape') setOpen(false);
      else if (open && /^Digit[1-6]$/.test(e.code)) {
        const g = WHEEL[Number(e.code.slice(5)) - 1];
        if (g) {
          send({ type: 'react', emoji: g.emoji });
          setOpen(false);
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, send]);
  return (
    <div className="xr-wheel">
      {open && (
        <div className="xr-wheel-ring" role="menu" aria-label="Gesten">
          {WHEEL.map((g, i) => {
            const a = (i / WHEEL.length) * Math.PI * 2 - Math.PI / 2;
            return (
              <button
                key={g.emoji}
                type="button"
                role="menuitem"
                aria-label={`${g.label} (${i + 1})`}
                title={`${g.label} (${i + 1})`}
                style={{ transform: `translate(${Math.cos(a) * 72}px, ${Math.sin(a) * 72}px)` }}
                onClick={() => {
                  send({ type: 'react', emoji: g.emoji });
                  setOpen(false);
                }}
              >
                {g.emoji}
              </button>
            );
          })}
        </div>
      )}
      <button type="button" className="xr-wheel-toggle" aria-expanded={open} aria-label="Gesten (G)" title="Gesten (G)" onClick={() => setOpen((o) => !o)}>
        {open ? '✕' : '🙂'}
      </button>
    </div>
  );
}
