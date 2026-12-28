/* Klänge zum Schlittenrennen: Startsignal, Kufen, Fahrtwind, Landung, Sterne, Ziel und die Gondel. */
import { useEffect, useRef, useState } from 'react';
import type { SchlittenErgebnis, SchlittenStand } from './useSchlitten';

export type SchlittenKlang = 'schlitten-start' | 'schlitten-landung' | 'schlitten-stern' | 'schlitten-ziel' | 'gondel-glocke' | 'gondel-tuer' | 'gondel-rollen' | 'gondel-ankunft';
export type SchlittenSchleife = 'schlitten-kufen' | 'schlitten-wind' | 'schlitten-gondel';

const ALLE: (SchlittenKlang | SchlittenSchleife)[] = ['schlitten-start', 'schlitten-landung', 'schlitten-stern', 'schlitten-ziel', 'schlitten-kufen', 'schlitten-wind', 'schlitten-gondel', 'gondel-glocke', 'gondel-tuer', 'gondel-rollen', 'gondel-ankunft'];

const anteil = (x: number): number => Math.max(0, Math.min(1, x));

/** Lautstärke der Schleifen: Kufen nur am Boden, der Wind erst ab etwa 25 km/h. */
export function schleifen(stand: Pick<SchlittenStand, 'aktiv' | 'wartet' | 'kmh' | 'luft'>, inGondel: boolean): Record<SchlittenSchleife, number> {
  const faehrt = stand.aktiv && stand.wartet === 0;
  return {
    'schlitten-kufen': faehrt && !stand.luft ? anteil(stand.kmh / 50) * 0.7 : 0,
    'schlitten-wind': faehrt ? anteil((stand.kmh - 25) / 55) : 0,
    'schlitten-gondel': inGondel ? 0.8 : 0,
  };
}

export function useSchlittenKlang(
  schlitten: { stand: SchlittenStand; ergebnis: SchlittenErgebnis | null; inGondel: boolean; masten: number; ankunft: number; station: unknown },
  onSound: ((name: SchlittenKlang, opts?: { volume?: number }) => void) | undefined,
  onSoundLoop: ((name: SchlittenSchleife, volume: number) => void) | undefined,
  onSoundPreload: ((names: (SchlittenKlang | SchlittenSchleife)[]) => void) | undefined,
): void {
  const { stand, ergebnis, inGondel, masten, ankunft, station } = schlitten;
  const sound = useRef(onSound);
  sound.current = onSound;
  const loop = useRef(onSoundLoop);
  loop.current = onSoundLoop;
  const preload = useRef(onSoundPreload);
  preload.current = onSoundPreload;

  const nah = station !== null || stand.aktiv || inGondel;
  useEffect(() => {
    if (nah) preload.current?.(ALLE);
  }, [nah]);

  const vorher = useRef({ wartet: 0, sterne: 0, landungen: 0, fertig: false });
  useEffect(() => {
    const v = vorher.current;
    // Das Signal hat drei Töne im Sekundenabstand und passt so auf den Countdown.
    if (stand.aktiv && stand.wartet === 3 && v.wartet !== 3) sound.current?.('schlitten-start');
    if (stand.sterne > v.sterne) sound.current?.('schlitten-stern');
    if (stand.landungen > v.landungen) sound.current?.('schlitten-landung');
    if (ergebnis && !v.fertig) sound.current?.('schlitten-ziel');
    vorher.current = { wartet: stand.aktiv ? stand.wartet : 0, sterne: stand.sterne, landungen: stand.landungen, fertig: ergebnis !== null };
  }, [stand, ergebnis]);

  // Seilbahn: erst die Abfahrtsglocke, dann fällt die Tür zu.
  useEffect(() => {
    if (!inGondel) return undefined;
    sound.current?.('gondel-glocke');
    const tuer = setTimeout(() => sound.current?.('gondel-tuer'), 900);
    return () => clearTimeout(tuer);
  }, [inGondel]);
  useEffect(() => {
    if (masten > 0) sound.current?.('gondel-rollen');
  }, [masten]);
  useEffect(() => {
    if (ankunft > 0) sound.current?.('gondel-ankunft');
  }, [ankunft]);

  // Im verborgenen Reiter steht das Spiel: dann auch die Schleifen still.
  const [sichtbar, setSichtbar] = useState(true);
  useEffect(() => {
    const pruefe = () => setSichtbar(!document.hidden);
    document.addEventListener('visibilitychange', pruefe);
    return () => document.removeEventListener('visibilitychange', pruefe);
  }, []);
  useEffect(() => {
    for (const [name, laut] of Object.entries(schleifen(stand, inGondel))) loop.current?.(name as SchlittenSchleife, sichtbar ? laut : 0);
  }, [stand, inGondel, sichtbar]);
  useEffect(
    () => () => {
      for (const name of ['schlitten-kufen', 'schlitten-wind', 'schlitten-gondel'] as const) loop.current?.(name, 0);
    },
    [],
  );
}
