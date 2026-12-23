/**
 * Rückfrage beim Rundenende (#2381): Wer noch eine Karte spielen (im Turm auch die Eulenfeder einsetzen) könnte,
 * wird einmal je Runde gefragt. Vorräte zählen nicht, sie darf man aufheben. Keine Regel ändert sich.
 */
import { askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useRef } from 'react';

export const stillPossible = (moves: readonly { type: string }[]) => moves.some((m) => m.type === 'play' || m.type === 'calc' || m.type === 'feather');

/**
 * `token` benennt Platz und Runde. Ist inzwischen eine andere Runde dran (Zeitablauf, anderer Platz), verfällt die Antwort.
 */
export function useEndRound(token: string, moves: readonly { type: string }[], end: () => void, action: string): () => void {
  const latest = useRef<{ token: string; moves: typeof moves; end: () => void } | null>({ token, moves, end });
  useEffect(() => {
    latest.current = { token, moves, end };
  });
  // Verschwindet die Begegnung, verfällt eine offene Frage.
  useEffect(
    () => () => {
      latest.current = null;
    },
    [],
  );
  const asked = useRef<string | null>(null);
  return () => {
    if (!stillPossible(moves) || asked.current === token) return end();
    asked.current = token;
    void askConfirm({ title: 'Zug doch noch nicht fertig?', text: 'Du könntest noch etwas tun.', action, cancel: 'Weiterspielen' }).then((ok) => {
      const now = latest.current;
      if (ok && now && now.token === token && now.moves.some((m) => m.type === 'ready')) now.end();
    });
  };
}
