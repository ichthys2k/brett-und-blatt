import { useEffect, useRef, useState } from 'react';

import type { ArenaOwn } from '../game';
import { loadTips, saveTips } from './settings';

/* Hinweiskarten der ersten Runden: eine nach der anderen, abgehakt, sobald man es getan hat. */

export type TipDevice = 'maus' | 'finger' | 'pad';
export interface Tip {
  id: string;
  title: string;
  text: Readonly<Record<TipDevice, string>>;
  /** Erst zeigen, wenn es passt. */
  when?: (own: ArenaOwn) => boolean;
}

export const ARENA_TIPS: readonly Tip[] = [
  { id: 'laufen', title: 'Laufen', text: { maus: 'Klick mit der rechten Maustaste dorthin, wo du hinwillst.', finger: 'Zieh den Kreis links in die Richtung, in die du willst.', pad: 'Lauf mit dem linken Stick.' } },
  { id: 'werfen', title: 'Schneeball werfen', when: (o) => o.home === 0, text: { maus: 'Rechtsklick auf eine Figur von Team Blatt oder ihren Schneemann. Wer stehen bleibt, wirft von selbst.', finger: 'Tippe auf den großen Schneeball. Wer stehen bleibt, wirft von selbst.', pad: 'Drück A oder RT. Wer stehen bleibt, wirft von selbst.' } },
  { id: 'stufe', title: 'Fähigkeit verbessern', when: (o) => o.points > 0, text: { maus: 'Klick auf das Plus an einer Fähigkeit oder drück Umschalt und Q, W, E oder R.', finger: 'Tippe auf das Plus an einer Fähigkeit.', pad: 'Halte LB und drück X, Y, B oder RB.' } },
  { id: 'faehigkeit', title: 'Fähigkeit einsetzen', when: (o) => o.ready.some(Boolean) && o.home === 0, text: { maus: 'Halte Q, W oder E, ziel mit der Maus und lass los.', finger: 'Zieh einen Fähigkeitsknopf in die Richtung, in die es gehen soll – oder tippe ihn nur an.', pad: 'Halte X, Y oder B, ziel mit dem rechten Stick und lass los.' } },
  { id: 'kekse', title: 'Kekse sammeln', when: (o) => o.home === 0 && o.level >= 1, text: { maus: 'Für jeden nassen Helfer gibt es Kekse. Die Bude am Ofen tauscht sie gegen Mützen und Handschuhe.', finger: 'Für jeden nassen Helfer gibt es Kekse. Die Bude am Ofen tauscht sie gegen Mützen und Handschuhe.', pad: 'Für jeden nassen Helfer gibt es Kekse. Die Bude am Ofen tauscht sie gegen Mützen und Handschuhe.' } },
  { id: 'heimweg', title: 'Trocknen gehen', when: (o) => o.wet <= 0 && o.home === 0 && o.dry < o.max * 0.45, text: { maus: 'Du bist ganz schön nass. B bringt dich in fünf Sekunden zum Ofen.', finger: 'Du bist ganz schön nass. Der Knopf mit dem Haus bringt dich zum Ofen.', pad: 'Du bist ganz schön nass. Steuerkreuz links bringt dich zum Ofen.' } },
];

/** Nächster offener Hinweis, der gerade passt. */
export function nextTip(done: readonly string[], own: ArenaOwn): Tip | null {
  return ARENA_TIPS.find((t) => !done.includes(t.id) && (!t.when || t.when(own))) ?? null;
}

export function useTips(own: ArenaOwn | null, on: boolean): { tip: Tip | null; ticked: boolean; did: (what: string) => void; skip: () => void } {
  const [done, setDone] = useState<readonly string[]>(loadTips);
  const [ticked, setTicked] = useState<Tip | null>(null);
  const shown = useRef<Tip | null>(null);
  const tip = ticked ?? (on && own ? nextTip(done, own) : null);
  shown.current = tip;
  const finish = (id: string) =>
    setDone((list) => {
      if (list.includes(id)) return list;
      const next = [...list, id];
      saveTips(next);
      return next;
    });
  useEffect(() => {
    if (!ticked) return undefined;
    const t = window.setTimeout(() => setTicked(null), 1400);
    return () => window.clearTimeout(t);
  }, [ticked]);
  return {
    tip,
    ticked: ticked !== null,
    did: (what) => {
      const now = shown.current;
      if (!ARENA_TIPS.some((t) => t.id === what)) return;
      if (now?.id === what && on) setTicked(now);
      finish(what);
    },
    skip: () => {
      if (shown.current) finish(shown.current.id);
      setTicked(null);
    },
  };
}

export function TipCard({ tip, ticked, device, onSkip }: { tip: Tip; ticked: boolean; device: TipDevice; onSkip: () => void }) {
  return (
    <div className={`sba-tip bub-game-panel${ticked ? ' sba-tip-done' : ''}`} role="status" data-arena-tip={tip.id}>
      <span className="sba-tip-check" aria-hidden="true">
        {ticked ? '✓' : ''}
      </span>
      <span className="sba-tip-text">
        <b>{tip.title}</b>
        <span>{ticked ? 'Geschafft!' : tip.text[device]}</span>
      </span>
      {!ticked && (
        <button type="button" className="sba-tip-close bub-game-button" aria-label="Hinweis schließen" onMouseDown={(e) => e.preventDefault()} onClick={onSkip}>
          ✕
        </button>
      )}
    </div>
  );
}
