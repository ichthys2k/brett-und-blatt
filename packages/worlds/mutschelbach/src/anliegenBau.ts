import { toWorld, type Point } from '@brett-und-blatt/anliegen';
import { CELL_M, heightAt } from '@brett-und-blatt/gelaende';
import { giverSpot, jobCentre, jobDistance, jobPoints, type DigWork, type JobSite, type Spot } from '@brett-und-blatt/graben';
import type { KartenEintrag } from './karte/namen';
import type { KlotzFigur } from './ui/figurenKloetze';

/*
 * Die Aufträge der Leute beim Graben (Masterplan Z4): wann sie da sind, wer fragt und was fest steht. Regeln und Texte liefert
 * `packages/anliegen`, die Plätze stehen in `grabgebiete.ts`. Rein, ohne three.
 */

/**
 * Erst wenn Mats' Einstieg durch ist (das erste Werkzeug aus Eisen), damit er allein führt. Wer schon etwas gebracht oder geschafft
 * hat, sieht die Leute weiter.
 */
export const jobsOpen = (work: DigWork): boolean =>
  work.jobSites.length > 0 && (work.gear.tools.axe === 2 || work.gear.tools.hoe === 2 || work.jobSites.some(({ job }) => work.jobRecord(job.id)));

const FIGURES: Readonly<Record<string, KlotzFigur>> = {
  'Baumeister Biber': 'biber', 'Frau Ente': 'ente', 'Briefträger Hase': 'hase', 'Gärtnerin Biene': 'biene', 'Müller Dachs': 'dachs', 'Schäfer Igel': 'igel', 'Spatz Sprosse': 'spatz', 'Herr Igel': 'igel',
};
export const figureOf = ({ job }: JobSite): KlotzFigur => FIGURES[job.giver] ?? 'maus';

/** So nah am Platz gilt ein Auftrag als „hier“ (Meter). */
const NEAR_M = 7;

/** Der nächste Auftrag, an dem man gerade steht. */
export function jobNear(sites: readonly JobSite[], feet: Spot): JobSite | null {
  let best: JobSite | null = null;
  let least = NEAR_M;
  for (const site of sites) {
    const { x, z } = giverSpot(site);
    const far = Math.min(jobDistance(site, feet), Math.hypot(x - feet.x, z - feet.z));
    if (far < least) [best, least] = [site, far];
  }
  return best;
}

export const jobEntries = (work: DigWork): KartenEintrag[] =>
  work.jobSites.map((site) => {
    const { job } = site;
    const done = work.jobRecord(job.id)?.done === true;
    return { id: `auftrag-${job.id}`, name: job.title, zusatz: done ? 'geschafft' : job.giver, ...giverSpot(site), von: 0, bis: 4, rang: 3, art: 'ort', zeichen: 'herz', farbe: done ? '#4b7a3f' : '#c9562c' };
  });

/** Meter um die Mitte → Welt, mit dem Platz gedreht. */
export function around({ job, at }: JobSite, dx: number, dz: number): Spot {
  const p: Point = [(job.size[0] - 1) / 2 + dx / CELL_M, (job.size[1] - 1) / 2 + dz / CELL_M];
  const { i, j } = toWorld(at, p);
  return { x: i * CELL_M, z: j * CELL_M };
}

/** Mitte des Brunnenschachts: die tiefsten Punkte. */
export function shaftOf(site: JobSite, work: DigWork): Spot {
  const scene = work.sceneOf(site);
  const deep = jobPoints(site).filter(({ i, j }) => scene.ground(i, j) - work.cm(i, j) >= 300);
  if (deep.length === 0) return jobCentre(site);
  return { x: (deep.reduce((n, p) => n + p.i, 0) / deep.length) * CELL_M, z: (deep.reduce((n, p) => n + p.j, 0) / deep.length) * CELL_M };
}
/** Oberkante des Pflasters um den Brunnen (Meter): so hoch wie der höchste Rand. */
export function pavingTop({ x, z }: Spot, work: DigWork): number {
  return Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => heightAt(work, x + a! * PAVING_HALF_M, z + b! * PAVING_HALF_M))) + 0.12;
}
export const PAVING_HALF_M = 3.4;

interface JobSolid extends Spot { id: string; half: number; height: number; ground: number }

/** Wer fragt und was nach getaner Arbeit dort steht, als Hindernis. */
export function* jobSolids(work: DigWork): Generator<JobSolid> {
  if (!jobsOpen(work)) return;
  for (const site of work.jobSites) {
    const { id } = site.job;
    const at = giverSpot(site);
    yield { id: `leute-${id}`, ...at, half: 0.35, height: 1.5, ground: heightAt(work, at.x, at.z) };
    if (!work.jobRecord(id)?.done) continue;
    const mid = jobCentre(site);
    const ground = heightAt(work, mid.x, mid.z);
    if (id === 'first-hut') yield { id: 'huette', ...mid, half: 2.1, height: 3, ground };
    else if (id === 'village-well') {
      const shaft = shaftOf(site, work);
      const top = pavingTop(shaft, work);
      yield { id: 'pflaster', ...shaft, half: PAVING_HALF_M, height: 0, ground: top };
      yield { id: 'brunnen', ...shaft, half: 1.2, height: 0.9, ground: top };
    } else if (id === 'threshing-floor') {
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) yield { id: `tenne${a}${b}`, ...around(site, a * 4.5, b * 3.5), half: 0.15, height: 3, ground };
    }
  }
}
