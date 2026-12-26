import { BRUECKE_LANG, BRUECKE_Z, brueckenTeile, BRUECKE_HERKUNFT } from './bruecke';
import { landstrasseAbstand, burgwegDistance, flussDistance, ACHALM, BERGE, LANDSTRASSE_HALB, LICHTUNGEN } from './geografie';
import { albwegDistance } from './ferne';
import { imStausee, seewegAbstand } from './stausee/form';
import { bambusWegWelt, urwaldWegWelt, wuestenWegWelt } from './lande';
import { HEIM_R, landwegDistance } from './kranz';
import { inOrtschaft, ortsPflaster } from './ortschaften';
import { altesRelief } from './relief';
import { HEX_W, STADT_R, WELT_R, type Blocker, type WeltTeil } from './spec';
import { hash2, seedNumber, valueNoise } from './rng';

export { ACHALM, ACHALM_TOP, ECHAZ, echazDistance, traufZ } from './geografie';

/*
 * Umland: Bäume (Fantasy-Town-Kit) und die Brücke über die Echaz auf dem Gelände von `relief.ts`. Wiesen, Hügel,
 * Berge und Wasser sind seit dem Gelände-Umbau keine Kacheln mehr, sondern das glatte Gelände-Netz der Bühne. Rein, ohne three.
 */

const TOWN = 'fantasy-town-kit';

/** Boden-Art an einem Punkt, für Färbung und Baumwuchs. */
export type Boden = 'wiese' | 'acker' | 'sand' | 'fels' | 'weg';

/** Mittelpunkt der Hexzelle in Reihe `row`, Spalte `col` (Reihenabstand 0,866·Breite); Raster der Baumverteilung. */
export function hexCenter(col: number, row: number): [number, number] {
  return [col * HEX_W + (row & 1 ? HEX_W / 2 : 0), row * HEX_W * 0.8660254];
}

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
  const felsAb = z > 850 ? 70 + 42 * Math.min(1, Math.max(0, (Math.hypot(x, z) - HEIM_R) / 90)) : 70;
  // Uferhänge und die Einzelberge (Georgenberg, Roßberg) sind bewachsen: dort erst ab deutlich steileren Hängen Fels.
  const bewachsen = flussDistance(x, z) < 45 || BERGE.some((b) => Math.hypot(x - b.x, z - b.z) < b.r);
  const fels = Math.max((steigung - (bewachsen ? 0.92 : 0.65)) / 0.09, (h - felsAb) / 4, (55 - Math.hypot(x - ACHALM.x, z - ACHALM.z)) / 4);
  const sand = (-0.2 - h) / 0.3;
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

export interface Umland {
  teile: WeltTeil[];
  blocker: Blocker[];
  baeume: number;
}

/**
 * Baut Bäume und Brücke innerhalb `radius`. Die Stadtfläche bleibt frei. Wo Bäume stehen, bestimmt der alte Boden
 * (`altesRelief`), damit der Welt-Editor sie wiedererkennt; `grund.ts` setzt sie auf den heutigen.
 */
export function buildUmland(seedText: string, radius = WELT_R): Umland {
  const relief = altesRelief(seedText);
  const seed = seedNumber(seedText);
  const teile: WeltTeil[] = [];
  const blocker: Blocker[] = [];
  let baeume = 0;
  const rowMax = Math.ceil(radius / (HEX_W * 0.866)) + 1;
  const colMax = Math.ceil(radius / HEX_W) + 1;
  const frei = STADT_R + HEX_W * 0.9;
  // Brücken über Echaz und Neckar (`bruecke.ts`).
  teile.push(...brueckenTeile().filter((t) => Math.hypot(t.pos[0], t.pos[2]) <= radius || (radius >= BRUECKE_Z + BRUECKE_LANG && t.from === BRUECKE_HERKUNFT)));
  for (let row = -rowMax; row <= rowMax; row += 1) {
    for (let col = -colMax; col <= colMax; col += 1) {
      const [x, z] = hexCenter(col, row);
      if (Math.hypot(x, z) > radius) continue;
      if (Math.abs(x) < frei && Math.abs(z) < frei) continue;
      if (Math.hypot(x, z) >= 520 && Math.hypot(x - ACHALM.x, z - ACHALM.z) > 180) continue;
      if (!waldAt(seed, x, z, relief.y(x, z))) continue;
      const hang = relief.y(x, z);
      const n = hang > 6 ? 4 : 7;
      for (let i = 0; i < n; i += 1) {
        const bx = x + (hash2(seed + 1, col * 31 + i, row) - 0.5) * HEX_W * 0.8;
        const bz = z + (hash2(seed + 2, col, row * 31 + i) - 0.5) * HEX_W * 0.7;
        const y = relief.y(bx, bz);
        if (y < -0.2 || relief.steigung(bx, bz) > 0.65 || burgwegDistance(bx, bz) < 4) continue;
        if (inOrtschaft(bx, bz, 3)) continue;
        // Die Burg und der Stausee bleiben baumfrei.
        if (Math.hypot(bx - ACHALM.x, bz - ACHALM.z) < 22 || imStausee(bx, bz, 4)) continue;
        // Ebenso Landstraßen, Wanderwege und die Plätze am Berg.
        if (landwegDistance(bx, bz) < 4 || albwegDistance(bx, bz) < 3 || seewegAbstand(bx, bz) < 3) continue;
        if (LICHTUNGEN.some(([x0, z0, x1, z1]) => bx > x0 - 2 && bx < x1 + 2 && bz > z0 - 2 && bz < z1 + 2)) continue;
        const hoch = hash2(seed + 3, col + i, row) > 0.45;
        const s = 2.6 + hash2(seed + 4, col, row + i) * 1.4;
        teile.push({
          kit: TOWN,
          model: hoch ? 'tree-high-round' : 'tree',
          pos: [bx, y, bz],
          rotY: ([0, 90, 180, 270] as const)[Math.floor(hash2(seed + 5, col + i, row - i) * 4)]!,
          scale: s,
          from: 'wald',
          solid: true,
        });
        baeume += 1;
        blocker.push({ x0: bx - 0.7, z0: bz - 0.7, x1: bx + 0.7, z1: bz + 0.7, from: 'baum', y0: y - 0.5, y1: y + 3.5 });
      }
    }
  }
  return { teile, blocker, baeume };
}
