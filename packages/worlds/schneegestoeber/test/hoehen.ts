import { readFileSync } from 'node:fs';

import { hasRelief, installRelief } from '../src/relief';

const load = async (id: string): Promise<void> => {
  if (!hasRelief(id)) await installRelief(id, readFileSync(new URL(`../data/${id}.bin`, import.meta.url)));
};
/** Höhenfeld der Karte „Uracher Kessel“ aus dem Paket (im Browser lädt es `src/ui/laden.ts`). */
export const loadUrach = (): Promise<void> => load('urach-10m');
/** Höhenfeld der Karte „Achalm“. */
export const loadAchalm = (): Promise<void> => load('achalm-10m');
/** Höhenfeld der Karte „Lichtenstein“. */
export const loadLichtenstein = (): Promise<void> => load('lichtenstein-10m');
