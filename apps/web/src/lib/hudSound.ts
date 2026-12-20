import { setHudSoundSink, type HudSound } from '@brett-und-blatt/hud/light';
import type { SoundName } from '@brett-und-blatt/ui';
import { useEffect } from 'react';
import { sound } from './sound';

/** Klang je HUD-Ereignis (Kenney-Klänge, Katalog `packages/ui/src/audio/catalog.json`). */
export const HUD_SOUND_NAMES: Record<HudSound, SoundName> = {
  'bag-open': 'kenney-hud-beutel-auf',
  'bag-close': 'kenney-hud-beutel-zu',
  slot: 'kenney-hud-leiste',
  move: 'kenney-hud-ablegen',
  denied: 'kenney-hud-geht-nicht',
  'menu-open': 'kenney-menue-auf',
  focus: 'kenney-menue-fokus',
  goal: 'kenney-jingle-ziel',
  best: 'kenney-jingle-bestzeit',
  star: 'kenney-jingle-stern',
};

/** Kürzester Abstand zweier gleicher Klänge (ms); verhindert Doppelklick-Geklapper, etwa beim Fokus (höchstens alle ~60 ms). */
const MIN_GAP_MS = 60;

/**
 * Setzt die Klangsenke des HUDs, solange die Seite steht (Welten, Schauseite): Ereignisse aus `packages/hud` werden
 * auf Klangnamen abgebildet und über den App-Spieler gespielt (Lautstärke-Einstellungen gelten dort).
 */
export function useHudSounds(): void {
  useEffect(() => {
    const last = new Map<HudSound, number>();
    return setHudSoundSink((event) => {
      const now = performance.now();
      if (now - (last.get(event) ?? -Infinity) < MIN_GAP_MS) return;
      last.set(event, now);
      sound.play(HUD_SOUND_NAMES[event]);
    });
  }, []);
}
