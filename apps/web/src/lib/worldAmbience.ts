import { useEffect } from 'react';
import { sound } from './sound';

/*
 * Klangkulisse der 3D-Welt (Auswahl vom 27.12.2026): in der Stadt und in den Echaz-Auen rauscht der Bach, in den
 * übrigen Landschaften weht Wind; beim Ankommen in der Stadt schlägt höchstens alle zehn Minuten fern die Glocke.
 * Leise, über die Effekte-Lautstärke; aus bei verborgenem Reiter.
 */
const BELL_PAUSE_MS = 600_000;
let lastBell = -Infinity;

export function useWorldAmbience(place: string | null, muted: boolean): void {
  useEffect(() => {
    if (place === null || muted) return;
    const loop = place === 'stadt' || place === 'echaz-auen' ? 'kulisse-bach' : 'kulisse-wind';
    const apply = () => sound.setLoop(loop, document.hidden ? 0 : 0.22);
    apply();
    // Ton geht erst nach einer Berührung und die Einstellungen können sich ändern: regelmäßig nachführen.
    const timer = window.setInterval(apply, 2000);
    document.addEventListener('visibilitychange', apply);
    if (place === 'stadt' && performance.now() - lastBell > BELL_PAUSE_MS) {
      lastBell = performance.now();
      sound.play('kulisse-glocke', { volume: 0.4, delay: 4 });
    }
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', apply);
      sound.setLoop(loop, 0);
    };
  }, [place, muted]);
}
