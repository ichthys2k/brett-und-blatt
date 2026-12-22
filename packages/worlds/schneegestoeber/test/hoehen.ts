import { readFileSync } from 'node:fs';

import { hasRelief, installRelief } from '../src/relief';

/** Höhenfeld der Karte „Uracher Kessel“ aus dem Paket (im Browser lädt es `src/ui/laden.ts`). */
export async function loadUrach(): Promise<void> {
  if (!hasRelief('urach-10m')) await installRelief('urach-10m', readFileSync(new URL('../data/urach-10m.bin', import.meta.url)));
}
