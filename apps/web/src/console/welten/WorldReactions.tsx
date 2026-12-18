import { figureReaction, reactionClip, reactionUnlock } from '@brett-und-blatt/engine';
import type { WorldReaction, WorldReactionChoice } from '@brett-und-blatt/welt3d/light';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { crestProgress } from '../../lib/crestStore';
import { useWheel } from '../../lib/wheelStore';

/*
 * Reaktionsrad in 3D-Welten (#1585): Ein Knopf unten links klappt die acht Reaktionen des eigenen Rads auf. Antippen
 * reicht die Bewegung an die Bühne; sie spielt sie bei der eigenen Figur, und weil die Welt den Clip mitsendet, sehen sie
 * alle im Raum. Gesperrte Reaktionen bleiben gesperrt (Zähler wie im Pass), nach jeder Reaktion kurze Pause.
 * Welten mit eigenem HUD (`WorldInfo.hud`, H2 #1805) zeigen die Reaktionen in ihrem Radialmenü (Taste G): Sie bekommen
 * die Einträge aus `useReactionChoices`, der Knopf hier entfällt dort (sonst lag er über Ereignisband und Sternen).
 */

const COOLDOWN_MS = 1500;
const OPEN_KEY = 'r';

/** Einträge des eigenen Rads mit Sperre und Pause; `pick` löst eine Reaktion aus (gesperrte und während der Pause nicht). */
export function useReactionChoices(onReact: (reaction: WorldReaction) => void): { choices: WorldReactionChoice[]; pick: (id: string) => boolean; cooling: boolean } {
  const [cooling, setCooling] = useState(false);
  const wheel = useWheel();
  const progress = useMemo(() => crestProgress(), []);

  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => setCooling(false), COOLDOWN_MS);
    return () => window.clearTimeout(timer);
  }, [cooling]);

  const choices = useMemo(
    () =>
      wheel.map((id) => {
        const lock = reactionUnlock(id, progress);
        const label = figureReaction(id)?.label ?? id;
        return { id, label, locked: cooling || lock.locked, ...(lock.locked ? { note: lock.text } : cooling ? { note: 'kurze Pause' } : {}) };
      }),
    [wheel, progress, cooling],
  );

  const pick = useCallback(
    (id: string) => {
      if (cooling || reactionUnlock(id, progress).locked) return false;
      onReact({ clip: reactionClip(id), at: Date.now() });
      setCooling(true);
      return true;
    },
    [cooling, progress, onReact],
  );

  return { choices, pick, cooling };
}

export function WorldReactions({ onReact }: { onReact: (reaction: WorldReaction) => void }) {
  const [open, setOpen] = useState(false);
  const { choices, pick } = useReactionChoices(onReact);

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

  const play = (id: string) => {
    if (pick(id)) setOpen(false);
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
          {choices.map((choice, slot) => (
            <button
              key={`${slot}-${choice.id}`}
              type="button"
              role="menuitem"
              disabled={choice.locked}
              className="bub-world-reactions-item"
              onClick={() => play(choice.id)}
            >
              {choice.note && choice.note !== 'kurze Pause' ? `${choice.label} (${choice.note})` : choice.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
