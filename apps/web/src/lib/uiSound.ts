import { useEffect } from 'react';
import { sound } from './sound';

/*
 * Bedienklänge der Konsole (Familie „Holz“, Auswahl vom 27.12.2026): leises Klacken beim Antippen, eigene Klänge für
 * die Hauptaktion und für „Zurück“. Lautstärke und Schalter sind die der Effekte; am Spieltisch bleibt es beim Spielklang.
 */
export function useUiSounds(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('button, a[href]') : null;
      if (!target?.closest('.kns-frame') || target.matches(':disabled')) return;
      if (target.matches('.kns-game-back')) sound.play('ui-holz-abbrechen');
      else if (target.matches('.kns-button-primary')) sound.play('ui-holz-bestaetigen');
      else sound.play('ui-holz-tippen');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
}
