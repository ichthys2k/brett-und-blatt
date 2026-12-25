import { WASSERLOCH } from './ferne';
import { LAGEN, rectWelt, toWelt } from './lage';
import { haengeWelt, urwaldDeckWelt } from './lande';
import { BOGEN } from './bambus';
import { FLUSS } from './regenwald';
import { WASSER_Y, type Relief } from './relief';
import { OASEN } from './wueste';
import { WELT_R, type WeltTeil } from './spec';
import type { WorldSensorSpec, WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

/*
 * Brücke über die Echaz bei x = 0 und das Wasser zum Schwimmen (#2249). Die Brücke ist ein Holzsteg mit ebener Mitte, unter
 * dem man hindurchschwimmt, und flachen Stufen an beiden Enden (jede niedriger als die Stufenhöhe der Figur). Aus denselben
 * Maßen kommen Zeichnung, Physik und das einfache Gehen (`gehe`). Reine Daten ohne three und Rapier.
 */

/** Mitte der Brücke: dort kreuzt die Flusslinie den Burgweg (x = 0). */
export const BRUECKE_Z = 280;
/** Halbe Breite des Stegs. */
export const BRUECKE_HALB = 3;
/** Oberkante der ebenen Mitte und Dicke des Stegs; darunter bleibt Platz für Schwimmer. */
export const BRUECKE_OBEN = 0.75;
export const BRUECKE_DICKE = 0.3;
/** Halbe Länge der ebenen Mitte und Zahl der Stufen (je 1 m) an jedem Ende. */
const MITTE_HALB = 9;
const STUFEN = 6;
/** Halbe Länge der ganzen Brücke. */
export const BRUECKE_LANG = MITTE_HALB + STUFEN;

interface Stueck {
  /** Mitte in z, Länge in z und Oberkante. */
  z: number;
  lang: number;
  oben: number;
}

/** Die Bohlenstücke von Norden nach Süden. */
export function brueckenStuecke(): Stueck[] {
  const stufen = Array.from({ length: STUFEN }, (_, i) => ({ abstand: MITTE_HALB + i + 0.5, oben: (BRUECKE_OBEN * (STUFEN - i)) / (STUFEN + 1) }));
  return [
    ...stufen.map((s) => ({ z: BRUECKE_Z - s.abstand, lang: 1, oben: s.oben })).reverse(),
    { z: BRUECKE_Z, lang: MITTE_HALB * 2, oben: BRUECKE_OBEN },
    ...stufen.map((s) => ({ z: BRUECKE_Z + s.abstand, lang: 1, oben: s.oben })),
  ];
}

/** Oberkante der Brücke bei `(x, z)` oder `null`, wenn dort keine ist. */
export function brueckenHoehe(x: number, z: number): number | null {
  if (Math.abs(x) > BRUECKE_HALB || Math.abs(z - BRUECKE_Z) > BRUECKE_LANG) return null;
  return brueckenStuecke().find((s) => Math.abs(z - s.z) <= s.lang / 2)?.oben ?? null;
}

/** Höhe, auf der man beim einfachen Gehen (ohne Physik) steht: Gelände oder Brücke. */
export function standHoehe(relief: Pick<Relief, 'y' | 'ohneBruecke'>, x: number, z: number): number {
  const boden = relief.y(x, z);
  const oben = (relief.ohneBruecke ? null : brueckenHoehe(x, z)) ?? haengeWelt(x, z) ?? urwaldDeckWelt(x, z);
  return oben === null ? boden : Math.max(boden, oben);
}

/** Herkunft der Brückenteile: Der Welt-Editor lässt sie weder löschen noch verschieben (ihre Collider stehen fest). */
export const BRUECKE_HERKUNFT = 'bruecke';

/** Teile, die wie das Umland weit sichtbar gezeichnet werden. */
export const istFerne = (t: Pick<WeltTeil, 'from'>): boolean => t.from === 'umland' || t.from === BRUECKE_HERKUNFT;

/** Zeichnung: Bohlen, Pfosten und Handläufe aus dem Fantasy-Town-Kit. */
export function brueckenTeile(): WeltTeil[] {
  const teile: WeltTeil[] = [];
  const kit = 'fantasy-town-kit';
  // Die Bohle ist 1 × 0,06 × 1 groß.
  const bohle = (x: number, unten: number, z: number, breit: number, dick: number, lang: number): void => {
    teile.push({ kit, model: 'planks', pos: [x, unten, z], scale: [breit, dick / 0.06, lang], from: BRUECKE_HERKUNFT, solid: false });
  };
  for (const s of brueckenStuecke()) {
    bohle(0, s.oben - BRUECKE_DICKE, s.z, BRUECKE_HALB * 2, BRUECKE_DICKE, s.lang);
  }
  for (const seite of [-1, 1]) {
    const x = seite * GELAENDER_X;
    for (let dz = -MITTE_HALB; dz <= MITTE_HALB; dz += 3) {
      teile.push({ kit, model: 'pillar-wood', pos: [x, BRUECKE_OBEN, BRUECKE_Z + dz], scale: [1, GELAENDER, 1], from: BRUECKE_HERKUNFT, solid: false });
    }
    bohle(x, BRUECKE_OBEN + GELAENDER - 0.1, BRUECKE_Z, 0.16, 0.1, MITTE_HALB * 2);
  }
  return teile;
}

const GELAENDER = 0.8;
/** Geländer knapp außerhalb der Bohlen: Wer geradeaus über den Steg läuft, gleitet an ihrem Ende nach innen ab. */
const GELAENDER_X = BRUECKE_HALB + 0.1;

/** Feste Körper der Brücke: die Bohlenstücke und die beiden Geländer über der Mitte. */
export function brueckenColliders(): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = brueckenStuecke().map((s, i) => ({
    kind: 'cuboid',
    id: `bruecke-${i}`,
    position: [0, s.oben - BRUECKE_DICKE / 2, s.z],
    half: [BRUECKE_HALB, BRUECKE_DICKE / 2, s.lang / 2],
  }));
  for (const seite of [-1, 1]) {
    out.push({
      kind: 'cuboid',
      id: `bruecke-gelaender${seite}`,
      position: [seite * GELAENDER_X, BRUECKE_OBEN + GELAENDER / 2, BRUECKE_Z],
      half: [0.08, GELAENDER / 2, MITTE_HALB],
    });
  }
  return out;
}

/** Tiefste Stelle der Wasserzone (unter dem abfallenden Rand der Welt). */
const WASSER_UNTEN = -12;

/**
 * Eine Wasserzone über die ganze Welt: Unter dem Spiegel liegen nur die Echaz und der abfallende Rand, der ohnehin als
 * Wasser gezeichnet ist. Dazu das Wasserloch der Savanne (`ferne.ts`) der Fluss im Regenwald (`regenwald.ts`) und die Oasen (`wueste.ts`).
 */
export function wasserSensoren(): WorldSensorSpec[] {
  const halb = (WASSER_Y - WASSER_UNTEN) / 2;
  const zone = (id: string, x: number, z: number, hx: number, hz = hx): WorldSensorSpec => ({ id, kind: 'water', position: [x, WASSER_Y - halb, z], half: [hx, halb, hz] });
  const fluss = rectWelt(LAGEN.regen, { x0: FLUSS.x - FLUSS.kante - BOGEN - 2, z0: FLUSS.z0, x1: FLUSS.x + FLUSS.kante + BOGEN + 2, z1: FLUSS.z1 });
  return [
    zone('wasser', 0, 0, WELT_R + 10),
    zone('wasserloch', ...toWelt(LAGEN.savanne, WASSERLOCH.x, WASSERLOCH.z), WASSERLOCH.r + 20),
    zone('regenfluss', (fluss.x0 + fluss.x1) / 2, (fluss.z0 + fluss.z1) / 2, (fluss.x1 - fluss.x0) / 2, (fluss.z1 - fluss.z0) / 2),
    ...OASEN.map((o, i) => zone(`oase-${i}`, ...toWelt(LAGEN.wueste, o.x, o.z), o.r + 6)),
  ];
}

/**
 * Höchste Kamerahöhe im Wasser oder `null` für die normale Kamera: beim Tauchen knapp unter dem Spiegel, beim Schwimmen
 * nahe der Brücke knapp unter dem Steg.
 */
export function kameraHoehe(taucht: boolean, x: number, z: number): number | null {
  if (taucht) return WASSER_Y - 0.25;
  return Math.abs(x) < BRUECKE_HALB + 12 && Math.abs(z - BRUECKE_Z) < 10 ? BRUECKE_OBEN - BRUECKE_DICKE - 0.25 : null;
}

/** Kamera höchstens auf `hoehe` und so weit zur Figur hin, bis unter ihr freier Raum ist (nicht im Ufer). */
export function tiefeKamera(
  relief: Pick<Relief, 'y'>,
  kamera: readonly [number, number, number],
  ziel: readonly [number, number, number],
  hoehe: number,
): [number, number, number] {
  const y = Math.min(kamera[1], hoehe);
  for (let t = 0; t < 1; t += 0.1) {
    const x = kamera[0] + (ziel[0] - kamera[0]) * t;
    const z = kamera[2] + (ziel[2] - kamera[2]) * t;
    if (relief.y(x, z) < y - 0.2) return [x, y, z];
  }
  return [ziel[0], y, ziel[2]];
}
