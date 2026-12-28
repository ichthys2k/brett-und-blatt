/*
 * Bodenart und Waldgebiete: wo Weg, Fels, Sand, Acker oder Wiese liegt und wo Wald wächst. Reine Formeln, ohne three
 * und DOM; die Bäume selbst stellt `../umland.ts`, die Farben `../gelaende.ts`.
 */
import { hash2, valueNoise } from '../rng';
import { albwegDistance } from './ferne';
import { ACHALM, BERGE, burgwegDistance, flussDistance, LANDSTRASSE_HALB, landstrasseAbstand } from './heimat';
import { HEIM_R, landwegDistance } from './kranz';
import { bambusWegWelt, urwaldWegWelt, wuestenWegWelt } from './laender';
import { inOrtschaft, ortsPflaster } from './ortschaften';
import { seewegAbstand } from './stausee';
import { NEUE_LANDSCHAFT } from './landschaft';
import { inDerAlb } from './trauf';

/** Boden-Art an einem Punkt, für Färbung und Baumwuchs. */
export type Boden = 'wiese' | 'acker' | 'sand' | 'fels' | 'weg';

/**
 * Wie deutlich eine Bodenart an einem Punkt gilt, je -1 bis 1 in der Reihenfolge Acker, Sand, Fels, Weg; über 0 gilt sie.
 * Zwischen den Gitterpunkten interpoliert, liegt die Grenze damit dort, wo sie hingehört, und nicht an den Dreieckskanten.
 */
export type BodenFelder = [acker: number, sand: number, fels: number, weg: number];

/** Halbe Breite der Fußwege in Metern. */
const ALBWEG_HALB = 2.4;
const PFAD_HALB = 2.2;
const BURGWEG_HALB = 2.4;

const feld = (v: number): number => Math.min(1, Math.max(-1, v));

/**
 * Felder der Bodenarten bei `(x, z)`. `zelle` ist die Gitterweite des Netzes: Wege werden auf grobem Gitter so breit,
 * dass sie nicht in einzelne Flecken zerfallen.
 */
export function bodenFelder(seed: number, x: number, z: number, h: number, steigung: number, zelle = 0): BodenFelder {
  const pfad = (abstand: number, halb: number): number => {
    const breit = Math.max(halb, zelle * 0.75);
    return feld((breit - abstand) / breit);
  };
  const flach = (grenze: number): number => (grenze - steigung) / 0.15;
  const ueberWasser = (h + 0.2) / 0.3;
  let weg = Math.min(pfad(landstrasseAbstand(x, z), LANDSTRASSE_HALB), flach(0.6));
  // Albweg zum Pass und in die Savanne: nur Farbe, das Gelände bleibt.
  weg = Math.max(weg, Math.min(pfad(albwegDistance(x, z), ALBWEG_HALB), flach(1), ueberWasser));
  const abstand = Math.min(bambusWegWelt(x, z), urwaldWegWelt(x, z), wuestenWegWelt(x, z), landwegDistance(x, z));
  if (abstand < Infinity) weg = Math.max(weg, Math.min(pfad(abstand, PFAD_HALB), flach(1)));
  // Wanderweg zum Stausee.
  weg = Math.max(weg, Math.min(pfad(seewegAbstand(x, z), BURGWEG_HALB), flach(0.9), ueberWasser));
  // Burgweg: gestampfter Pfad bis zum Tor der Burg; in steilem und hohem Fels endet er.
  weg = Math.max(weg, Math.min(pfad(burgwegDistance(x, z), BURGWEG_HALB), flach(0.65), ueberWasser, (70 - h) / 4));
  // Die Orte der Umgebung: gepflasterter Platz und Weg dorthin.
  weg = Math.max(weg, Math.min(ortsPflaster(x, z, zelle * 0.75), ueberWasser));
  // Fels: steil, hoch oder der nackte Gipfel der Achalm rund um die Burg.
  // Jenseits der Heimat trägt die Albhochfläche im Süden Wiese: Fels nur, wo es steil ist oder die Gipfel aufragen.
  const felsAb = NEUE_LANDSCHAFT && inDerAlb(x, z) ? 125 : z > 850 ? 70 + 42 * Math.min(1, Math.max(0, (Math.hypot(x, z) - HEIM_R) / 90)) : 70;
  // Uferhänge und die Einzelberge (Georgenberg, Roßberg) sind bewachsen: dort erst ab deutlich steileren Hängen Fels.
  const bewachsen = flussDistance(x, z) < 45 || BERGE.some((b) => Math.hypot(x - b.x, z - b.z) < b.r);
  const fels = Math.max((steigung - (bewachsen ? 0.92 : 0.65)) / 0.09, (h - felsAb) / 4, (55 - Math.hypot(x - ACHALM.x, z - ACHALM.z)) / 4);
  // Neue Landschaft: ein Kiesstreifen am Wasser, mal breiter, mal schmaler.
  const kies = NEUE_LANDSCHAFT ? Math.min((8 + 6 * valueNoise(seed + 32, x, z, 38) - flussDistance(x, z)) / 6, (0.5 - steigung) / 0.4, (1.6 - h) / 1.5) : -1;
  const sand = Math.max((-0.2 - h) / 0.3, kies);
  const acker = Math.min((valueNoise(seed + 31, x, z, 180) - 0.55) / 0.03, (520 - Math.hypot(x, z)) / 8, (4 - h) / 0.5, (0.15 - steigung) / 0.05);
  return [feld(inOrtschaft(x, z) ? -1 : acker), feld(sand), feld(fels), feld(weg)];
}

/** Die Bodenart, die nach den Feldern gilt: Weg vor Fels vor Sand vor Acker, sonst Wiese. */
export function artAus(felder: BodenFelder): Boden {
  const [acker, sand, fels, weg] = felder;
  if (weg > 0) return 'weg';
  if (fels > 0) return 'fels';
  if (sand > 0) return 'sand';
  return acker > 0 ? 'acker' : 'wiese';
}

/** Boden-Art bei `(x, z)`; reine Funktion von Seed, Höhe und Steigung. */
export function bodenAt(seed: number, x: number, z: number, h: number, steigung: number): Boden {
  return artAus(bodenFelder(seed, x, z, h, steigung));
}

/** Wächst hier Wald? Auf Hügeln und in feuchten Mulden dichter. */
export function waldAt(seed: number, x: number, z: number, h: number): boolean {
  if (h < -0.2) return false;
  if (burgwegDistance(x, z) < 6) return false;
  // Bewaldete Hänge der Achalm.
  const dA = Math.hypot(x - ACHALM.x, z - ACHALM.z);
  if (dA > 60 && dA < 150) return true;
  return valueNoise(seed + 41, x, z, 150) > (h > 6 ? 0.35 : 0.58);
}
