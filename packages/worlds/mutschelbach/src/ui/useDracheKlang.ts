/* Klänge zum eigenen Drachen: Ruf, Überflug, Landung, Aufsprung, Feuer und je sichtbarem Flügelschlag ein Schlag. */
import { useEffect, useRef } from 'react';
import type { DracheSzene } from './useDrache';

export type DracheKlang = 'drache-ruf' | 'drache-ueberflug' | 'drache-landung' | 'drache-aufsprung' | 'drache-feuer' | 'drache-fluegel';

const ALLE: DracheKlang[] = ['drache-ruf', 'drache-ueberflug', 'drache-landung', 'drache-aufsprung', 'drache-feuer', 'drache-fluegel'];

export function useDracheKlang(
  drache: Pick<DracheSzene, 'klang' | 'kommt'>,
  onSound: ((name: DracheKlang) => void) | undefined,
  onSoundPreload: ((names: DracheKlang[]) => void) | undefined,
): void {
  const { klang, kommt } = drache;
  const preload = useRef(onSoundPreload);
  preload.current = onSoundPreload;
  klang.current = (name) => onSound?.(name);

  useEffect(() => preload.current?.(ALLE), []);
  useEffect(() => {
    if (kommt) klang.current('drache-ruf');
  }, [kommt, klang]);
}
