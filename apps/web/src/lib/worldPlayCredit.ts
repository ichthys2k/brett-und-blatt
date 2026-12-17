import { useEffect } from 'react';
import { WORLD_ROUND_SECONDS, creditWorldRound } from './brezelbachReward';

/*
 * Welt-Runden bringen Backzeit (E6, #1703): Solange eine Welt offen ist und du tippst, klickst, die Maus bewegst oder
 * einen Knopf drückst, zählt die Zeit; alle 5 Minuten aktiver Eingabe gibt es eine halbe Backzeit-Runde. Nichts Verdecktes,
 * keine Daten der Welt: nur die Zahl der aktiven Sekunden.
 */

/** So lange nach der letzten Eingabe zählt die Zeit noch als aktiv (Sekunden). */
export const WORLD_IDLE_GRACE_S = 10;

/** Zählt aktive Sekunden und gibt alle `WORLD_ROUND_SECONDS` eine Runde gut, solange `enabled` gilt. */
export function useWorldPlayCredit(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    let lastInput = 0;
    let active = 0;
    let rounds = 0;
    const touch = () => {
      lastInput = Date.now();
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'gamepadconnected'] as const;
    for (const name of events) window.addEventListener(name, touch, { passive: true });
    const timer = window.setInterval(() => {
      const now = Date.now();
      let padActive = false;
      try {
        padActive = Array.from(navigator.getGamepads?.() ?? []).some((pad) => pad?.buttons.some((b) => b.pressed) || pad?.axes.some((a) => Math.abs(a) > 0.3));
      } catch {
        padActive = false;
      }
      if (padActive) lastInput = now;
      if (document.visibilityState !== 'visible' || now - lastInput > WORLD_IDLE_GRACE_S * 1000) return;
      active += 1;
      if (active >= WORLD_ROUND_SECONDS) {
        active = 0;
        rounds += 1;
        try {
          creditWorldRound(`${sessionId}:${rounds}`, now);
        } catch {
          // Brezelbach ist eine Zugabe und darf nie die Welt stören.
        }
      }
    }, 1000);
    return () => {
      window.clearInterval(timer);
      for (const name of events) window.removeEventListener(name, touch);
    };
  }, [enabled]);
}
