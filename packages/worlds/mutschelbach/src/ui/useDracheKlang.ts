/* Klänge zum eigenen Drachen: Ruf, Überflug, Landung, Aufsprung, Feuer und im Flug der Flügelschlag. */
import { useEffect, useRef, useState } from 'react';
import type { DracheSzene } from './useDrache';

export type DracheKlang = 'drache-ruf' | 'drache-ueberflug' | 'drache-landung' | 'drache-aufsprung' | 'drache-feuer';

const ALLE: (DracheKlang | 'drache-fluegel')[] = ['drache-ruf', 'drache-ueberflug', 'drache-landung', 'drache-aufsprung', 'drache-feuer', 'drache-fluegel'];

export function useDracheKlang(
  drache: Pick<DracheSzene, 'klang' | 'kommt' | 'stand'>,
  onSound: ((name: DracheKlang) => void) | undefined,
  onSoundLoop: ((name: 'drache-fluegel', volume: number) => void) | undefined,
  onSoundPreload: ((names: (DracheKlang | 'drache-fluegel')[]) => void) | undefined,
): void {
  const { klang, kommt, stand } = drache;
  const loop = useRef(onSoundLoop);
  loop.current = onSoundLoop;
  const preload = useRef(onSoundPreload);
  preload.current = onSoundPreload;
  klang.current = (name) => onSound?.(name);

  useEffect(() => preload.current?.(ALLE), []);
  useEffect(() => {
    if (kommt) klang.current('drache-ruf');
  }, [kommt, klang]);

  // Im verborgenen Reiter steht das Spiel: dann auch der Flügelschlag.
  const [sichtbar, setSichtbar] = useState(true);
  useEffect(() => {
    const pruefe = () => setSichtbar(!document.hidden);
    document.addEventListener('visibilitychange', pruefe);
    return () => document.removeEventListener('visibilitychange', pruefe);
  }, []);
  const luft = stand?.luft === true;
  useEffect(() => {
    loop.current?.('drache-fluegel', luft && sichtbar ? 1 : 0);
  }, [luft, sichtbar]);
  useEffect(() => () => loop.current?.('drache-fluegel', 0), []);
}
