import { figureReaction, reactionClip, reactionUnlock } from '@brett-und-blatt/engine';
import type { WorldReaction } from '@brett-und-blatt/welt3d/light';
import { useEffect, useMemo, useState } from 'react';
import { crestProgress } from '../../lib/crestStore';
import { useWheel } from '../../lib/wheelStore';

/*
 * Reaktionsrad in 3D-Welten (#1585): Ein Knopf unten links klappt die acht Reaktionen des eigenen Rads auf. Antippen
 * reicht die Bewegung an die Bühne; sie spielt sie bei der eigenen Figur, und weil die Welt den Clip mitsendet, sehen sie
 * alle im Raum. Gesperrte Reaktionen bleiben gesperrt (Zähler wie im Pass), nach jeder Reaktion kurze Pause.
 */

const COOLDOWN_MS = 1500;
const OPEN_KEY = 'r';

export function WorldReactions({ onReact }: { onReact: (reaction: WorldReaction) => void }) {
  const [open, setOpen] = useState(false);
  const [cooling, setCooling] = useState(false);
  const wheel = useWheel();
  const progress = useMemo(() => crestProgress(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (event.key.toLowerCase() === OPEN_KEY) setOpen((v) => !v);
      else if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => setCooling(false), COOLDOWN_MS);
    return () => window.clearTimeout(timer);
  }, [cooling]);

  const play = (id: string) => {
    if (cooling) return;
    onReact({ clip: reactionClip(id), at: Date.now() });
    setCooling(true);
    setOpen(false);
  };

  return (
    <div className="bub-world-reactions" data-action="world-reactions">
      <button
        type="button"
        className="bub-world-reactions-toggle"
        aria-expanded={open}
        aria-keyshortcuts="R"
        onClick={() => setOpen((v) => !v)}
      >
        Reaktionen
      </button>
      {open && (
        <div className="bub-world-reactions-list" role="menu" aria-label="Reaktionen">
          {wheel.map((id, slot) => {
            const lock = reactionUnlock(id, progress);
            const label = figureReaction(id)?.label ?? id;
            return (
              <button
                key={`${slot}-${id}`}
                type="button"
                role="menuitem"
                disabled={cooling || lock.locked}
                className="bub-world-reactions-item"
                onClick={() => play(id)}
              >
                {lock.locked ? `${label} (${lock.text})` : label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
