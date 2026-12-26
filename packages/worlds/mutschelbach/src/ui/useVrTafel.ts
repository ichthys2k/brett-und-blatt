/*
 * Meldet die VR-Tafel eines Fensters an die Bühne: neu nur, wenn sich ihr Inhalt ändert; der Druck führt immer den Stand
 * des letzten Bildes aus. Ohne Sitzung (`vr` fehlt) passiert nichts.
 */
import { useEffect, useRef } from 'react';
import type { TafelModel } from '@brett-und-blatt/hud/light';
import type { VrBruecke } from '../vrTurm';

export function useVrTafel(vr: VrBruecke | undefined, model: TafelModel | null, onPress: (id: string) => void): void {
  const druck = useRef(onPress);
  druck.current = onPress;
  const stand = useRef(model);
  stand.current = model;
  const kennung = model ? JSON.stringify(model) : '';
  const zeigen = vr?.zeigen;
  useEffect(() => {
    zeigen?.(stand.current ? { model: stand.current, onPress: (id) => druck.current(id) } : null);
  }, [kennung, zeigen]);
  useEffect(() => () => zeigen?.(null), [zeigen]);
}
