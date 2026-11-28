/**
 * Raumklang der Taverne (T1, #908): Kaminfeuer knistert am Kamin (zwei leicht verschieden schnelle
 * Schleifen übereinander, nah am Feuer zusätzlich das lautere Feuer), leiser Regen an den Fenstern.
 * Startet erst, wenn der Ton freigeschaltet ist (erste Berührung) und der Schalter „🔥 Raumklang“
 * an ist; in Mixed Reality nie. Die Uhr schlägt in `WallClock`.
 */
import { useXR } from '@react-three/xr';
import { useEffect, useState } from 'react';
import { audioReady, startLoop } from '../../sound';
import { isAmbienceOn, onUiStateChange } from '../../ui-state';
import { FIRE_POSITION, WINDOWS } from '../../world';

export function Ambience() {
  const mixed = useXR((s) => s.mode) === 'immersive-ar';
  const [on, setOn] = useState(isAmbienceOn);
  const [ready, setReady] = useState(audioReady);
  useEffect(() => onUiStateChange(() => setOn(isAmbienceOn())), []);
  useEffect(() => {
    if (ready) return;
    const id = window.setInterval(() => audioReady() && setReady(true), 1000);
    return () => window.clearInterval(id);
  }, [ready]);
  useEffect(() => {
    if (!on || !ready || mixed) return;
    const fire: [number, number, number] = [FIRE_POSITION[0], 0.4, FIRE_POSITION[2]];
    const stops = [
      startLoop('kaminfeuer', { at: fire, gain: 1.6, refDistance: 1.2, rolloff: 1.1, rate: 1 }),
      startLoop('kaminfeuer', { at: fire, gain: 1.2, refDistance: 1.2, rolloff: 1.1, rate: 0.83 }),
      startLoop('kaminfeuer-nah', { at: fire, gain: 0.08, refDistance: 0.4, rolloff: 2.5, rate: 0.9 }),
      ...WINDOWS.flatMap((w, i) => [
        startLoop('regen', { at: w.center, gain: 1.5, refDistance: 1.0, rolloff: 1.4, rate: 1 + i * 0.04 }),
        startLoop('regen', { at: w.center, gain: 1.0, refDistance: 1.0, rolloff: 1.4, rate: 0.91 - i * 0.03 }),
      ]),
    ];
    return () => stops.forEach((stop) => stop());
  }, [on, ready, mixed]);
  return null;
}
