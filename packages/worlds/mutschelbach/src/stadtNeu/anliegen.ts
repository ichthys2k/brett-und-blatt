/*
 * Aufträge der Leute, die in der neuen Stadt lägen (#2577): Wer noch nicht angefangen hat, findet sie vor
 * der Mauer. Angefangene und fertige bleiben, wo sie sind. Der Speicherstand kennt keine Orte und bleibt unverändert; welches
 * Gerät den Ersatzplatz schon gezeigt hat, merkt sich die App daneben (`gemerkt`).
 *
 * `auftragsPlaetze` verlegt nur am eigenen Werkort auf diesem Gerät. In gemeinsamen Städten zählen beide Plätze
 * (`stadtBoden.ts`, `jobsElsewhere`), weil sich eine Stadt auch Geräte ohne den Schalter teilen.
 */
import { DigWork, jobPoints, jobSite, type JobSite, type WorkPlace } from '@brett-und-blatt/graben';
import type { Worksite } from '@brett-und-blatt/werkort';
import { STADT_NEU } from './an';

/** Ersatzplätze (Rasterpunkt der Ecke und Drehung). Wie die alten Plätze nicht mehr verschieben. */
export const ERSATZPLAETZE: readonly JobSite[] = [
  jobSite('ditch-bridge', 221, -118, 0),
  jobSite('sun-dial', 230, -95, 0),
  jobSite('pancake-feast', 142, -68, 2),
  // Nördlich vom Glockenlauf.
  jobSite('glass-garden', 76, -62, 0),
  // Wo es Hang oder Sand braucht, auf den Lagern im Süden.
  // Nicht an den Steilhang: Dort steht der Buchenwald.
  jobSite('herb-terraces', -58, 140, 0),
  jobSite('wash-place', -60, 108, 3),
  jobSite('sheep-wash', -34, 142, 1),
  jobSite('sand-box', -48, 110, 1),
];

/** `place` mit den Plätzen, die für diesen Stand gelten, und die Aufträge, die jetzt am Ersatzplatz liegen. */
export function auftragsPlaetze(worksite: Worksite, place: WorkPlace, gemerkt: readonly string[], an = STADT_NEU): { place: WorkPlace; gemerkt: string[] } {
  const begun = (id: string): boolean => worksite.jobs.some((record) => record.id === id);
  // Ohne den Schalter liegt alles am alten Platz; wer dort anfängt, bleibt auch später dort.
  if (!an) return { place, gemerkt: gemerkt.filter(begun) };
  const work = new DigWork(worksite, place);
  /** Wurde auf diesem Platz schon gegraben oder geschüttet? */
  const changed = (site: JobSite): boolean => {
    const { field, ground } = work.sceneOf(site);
    return jobPoints(site).some(({ i, j }) => field.cm(i, j) !== ground(i, j));
  };
  const moved: string[] = [];
  const jobs = (place.jobs ?? []).map((site) => {
    const { id } = site.job;
    const other = ERSATZPLAETZE.find((s) => s.job.id === id);
    if (!other) return site;
    const use = gemerkt.includes(id) ? begun(id) || !changed(site) || changed(other) : !begun(id) && !changed(site);
    if (!use) return site;
    moved.push(id);
    return other;
  });
  return { place: { ...place, jobs }, gemerkt: moved };
}
