/** Eine gemeinsame Stadt auf einem Gerät: rechnet dieselbe Reihe mit denselben Regeln wie der Spieleserver (`stadt.ts`). */
import { LiveDigWork } from '@brett-und-blatt/graben';
import type { Worksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace, wholeCity } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { CitySite } from './shared/city';
import { loadShared, type SiteCommand } from './shared/site';

/** `own`: öffentliche Stadt, jede Person ändert nur Eigenes. */
export function citySite(worksite: Worksite, you: string, base: LivePoint, send: (command: SiteCommand) => void, own: boolean): CitySite {
  const place = cityPlace();
  return new CitySite(new LiveDigWork(wholeCity(worksite), place, { ms: base.ms }, you, send), loadShared(worksite, place, DIG_VERSIONS, base.ms), you, place, DIG_VERSIONS, send, own);
}
