/** Eine gemeinsame Stadt auf einem Gerät: rechnet dieselbe Reihe mit denselben Regeln wie der Spieleserver (`stadt.ts`). */
import { DigWork, LiveDigWork } from '@brett-und-blatt/graben';
import type { Worksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace, wholeCity } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { STADT_NEU } from '@brett-und-blatt/world-mutschelbach/stadt-neu';
import { CitySite, cityDigPlace } from './shared/city';
import { loadShared, type SiteCommand } from './shared/site';
import { restoreWorks } from './save';
import { cityStroke } from './stadtSperre';
import type { Works } from './works';

/** Mit `stadt=neu` zeigt das Gerät die Aufträge, die in der Stadt lägen, an ihrem Ersatzplatz davor. */
const devicePlace = () => (STADT_NEU ? { ...cityPlace(), showElsewhere: true } : cityPlace());

/** `own`: öffentliche Stadt, jede Person ändert nur Eigenes. */
export function citySite(worksite: Worksite, you: string, base: LivePoint, send: (command: SiteCommand) => void, own: boolean): CitySite {
  const place = devicePlace();
  const out = STADT_NEU ? (command: SiteCommand) => void (cityStroke(command) || send(command)) : send;
  return new CitySite(new LiveDigWork(wholeCity(worksite), cityDigPlace(place), { ms: base.ms }, you, out), loadShared(worksite, place, DIG_VERSIONS, base.ms), you, place, DIG_VERSIONS, out, own);
}

/** Der gesicherte Stand einer Stadt nur zum Ansehen (`shownEntries`): Niemand gräbt, und nachgeholt wird nichts. */
export function cityView(saved: Worksite): { work: DigWork; works: Works | null } {
  const place = devicePlace();
  const worksite = wholeCity(saved);
  // Offene Aufträge gehören denen, die hier bauen; zu sehen ist, was daraus geworden ist.
  const jobs = (place.jobs ?? []).filter(({ job }) => worksite.jobs.some((record) => record.id === job.id && record.done));
  const read = restoreWorks(worksite, place, DIG_VERSIONS);
  if (!read.ok && read.reason !== 'none') throw new Error(`Die Fabrik der Stadt lässt sich nicht zeigen: ${read.reason}`);
  return { work: new DigWork(worksite, { ...cityDigPlace(place), jobs }), works: read.ok ? read.works : null };
}
