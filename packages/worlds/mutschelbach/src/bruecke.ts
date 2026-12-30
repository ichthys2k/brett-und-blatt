import { WASSERLOCH } from './ferne';
import { BRUECKEN, type BrueckenOrt } from './brueckenOrte';
import { LAGEN, rectWelt, toWelt } from './lage';
import { haengeWelt, urwaldDeckWelt } from './lande';
import { BOGEN } from './bambus';
import { FLUSS } from './regenwald';
import { WASSER_Y, type Relief } from './relief';
import { OASEN } from './wueste';
import { WELT_R, WELT_SUED, type WeltTeil } from './spec';
import type { WorldSensorSpec, WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

/*
 * Brücken über Echaz und Neckar (`brueckenOrte.ts`) und das Wasser zum Schwimmen (#2249). Jede Brücke ist ein Holzsteg mit ebener Mitte, unter
 * dem man hindurchschwimmt, und flachen Stufen an beiden Enden (jede niedriger als die Stufenhöhe der Figur). Aus denselben
 * Maßen kommen Zeichnung, Physik und das einfache Gehen (`gehe`). Reine Daten ohne three und Rapier.
 */

const [HAUPT] = BRUECKEN as readonly [BrueckenOrt, ...BrueckenOrt[]];
/** Mitte der Brücke am Burgweg (x = 0). */
export const BRUECKE_Z = HAUPT.z;
/** Halbe Breite des Stegs. */
export const BRUECKE_HALB = 3;
/** Oberkante der ebenen Mitte und Dicke des Stegs; darunter bleibt Platz für Schwimmer. */
export const BRUECKE_OBEN = 0.75;
export const BRUECKE_DICKE = 0.3;
/** Oberkante der Bahnbrücken: knapp über dem Boden, damit an den Enden nichts flimmert. */
export const EBEN_OBEN = 0.05;
/** Zahl der Stufen (je 1 m) an jedem Ende: sechs, bei höheren Brücken so viele, dass jede unter 0,19 m bleibt. */
const stufenZahl = (b: BrueckenOrt): number => (b.oben ? Math.ceil(b.oben / 0.19) - 1 : 6);
/** Halbe Länge einer ganzen Brücke. */
export const halbeLaenge = (b: BrueckenOrt): number => b.mitteHalb + (b.eben ? 0 : stufenZahl(b));
/** Oberkante der ebenen Mitte einer Brücke. */
const obenVon = (b: BrueckenOrt): number => (b.eben ? EBEN_OBEN : (b.oben ?? BRUECKE_OBEN));
/** Halbe Länge der Brücke am Burgweg. */
export const BRUECKE_LANG = halbeLaenge(HAUPT);

interface Stueck {
  /** Mitte und Länge entlang der Brücke (Weltkoordinate der Achse) und Oberkante. */
  z: number;
  lang: number;
  oben: number;
}

/** Die Bohlenstücke einer Brücke, der Achse nach. */
export function brueckenStuecke(b: BrueckenOrt = HAUPT): Stueck[] {
  const m = b.achse === 'z' ? b.z : b.x;
  if (b.eben) return [{ z: m, lang: b.mitteHalb * 2, oben: EBEN_OBEN }];
  const n = stufenZahl(b);
  const stufen = Array.from({ length: n }, (_, i) => ({ abstand: b.mitteHalb + i + 0.5, oben: (obenVon(b) * (n - i)) / (n + 1) }));
  return [
    ...stufen.map((s) => ({ z: m - s.abstand, lang: 1, oben: s.oben })).reverse(),
    { z: m, lang: b.mitteHalb * 2, oben: obenVon(b) },
    ...stufen.map((s) => ({ z: m + s.abstand, lang: 1, oben: s.oben })),
  ];
}

/** Lage von `(x, z)` zur Brücke: quer zur Gehrichtung und entlang (Weltkoordinate). */
const quer = (b: BrueckenOrt, x: number, z: number): number => Math.abs(b.achse === 'z' ? x - b.x : z - b.z);
const laengs = (b: BrueckenOrt, x: number, z: number): number => (b.achse === 'z' ? z : x);
const mitte = (b: BrueckenOrt): number => (b.achse === 'z' ? b.z : b.x);

/** Oberkante einer Brücke bei `(x, z)` oder `null`. */
export function brueckenHoehe(x: number, z: number): number | null {
  for (const b of BRUECKEN) {
    const l = laengs(b, x, z);
    if (quer(b, x, z) > BRUECKE_HALB || Math.abs(l - mitte(b)) > halbeLaenge(b)) continue;
    return brueckenStuecke(b).find((s) => Math.abs(l - s.z) <= s.lang / 2)?.oben ?? null;
  }
  return null;
}

/** Höhe, auf der man beim einfachen Gehen (ohne Physik) steht: Gelände oder Brücke. */
export function standHoehe(relief: Pick<Relief, 'y'>, x: number, z: number): number {
  const boden = relief.y(x, z);
  const oben = brueckenHoehe(x, z) ?? haengeWelt(x, z) ?? urwaldDeckWelt(x, z);
  return oben === null ? boden : Math.max(boden, oben);
}

/** Herkunft der Brückenteile: Der Welt-Editor lässt sie weder löschen noch verschieben (ihre Collider stehen fest). */
export const BRUECKE_HERKUNFT = 'bruecke';
/** Die übrigen Brücken: auch fest, bleiben aber stehen, wenn am Burgweg die alte Brücke wiederkommt. */
export const FLUSSBRUECKE_HERKUNFT = 'flussbruecke';

/** Teile, die wie das Umland weit sichtbar gezeichnet werden. */
export const istFerne = (t: Pick<WeltTeil, 'from'>): boolean => t.from === 'umland' || t.from === BRUECKE_HERKUNFT || t.from === FLUSSBRUECKE_HERKUNFT;

/** Zeichnung: Bohlen, Pfosten und Handläufe aus dem Fantasy-Town-Kit. */
export function brueckenTeile(): WeltTeil[] {
  const teile: WeltTeil[] = [];
  const kit = 'fantasy-town-kit';
  // Die Steinbrücke von Poltringen zeichnen die Ammerauen selbst.
  for (const b of BRUECKEN.filter((o) => o.id !== 'poltringen')) {
    const from = b === HAUPT ? BRUECKE_HERKUNFT : FLUSSBRUECKE_HERKUNFT;
    // Aus Lage quer und entlang der Brücke wird die Weltlage.
    const ort = (q: number, y: number, l: number): [number, number, number] => (b.achse === 'z' ? [b.x + q, y, l] : [l, y, b.z + q]);
    // Die Bohle ist 1 × 0,06 × 1 groß.
    const bohle = (q: number, unten: number, l: number, breit: number, dick: number, lang: number): void => {
      const scale: [number, number, number] = b.achse === 'z' ? [breit, dick / 0.06, lang] : [lang, dick / 0.06, breit];
      teile.push({ kit, model: 'planks', pos: ort(q, unten, l), scale, from, solid: false });
    };
    for (const s of brueckenStuecke(b)) bohle(0, s.oben - BRUECKE_DICKE, s.z, BRUECKE_HALB * 2, BRUECKE_DICKE, s.lang);
    for (const seite of [-1, 1]) {
      const q = seite * GELAENDER_X;
      for (let d = -b.mitteHalb; d <= b.mitteHalb; d += 3) {
        teile.push({ kit, model: 'pillar-wood', pos: ort(q, obenVon(b), mitte(b) + d), scale: [1, GELAENDER, 1], from, solid: false });
      }
      bohle(q, obenVon(b) + GELAENDER - 0.1, mitte(b), 0.16, 0.1, b.mitteHalb * 2);
    }
  }
  return teile;
}

const GELAENDER = 0.8;
/** Geländer knapp außerhalb der Bohlen: Wer geradeaus über den Steg läuft, gleitet an ihrem Ende nach innen ab. */
const GELAENDER_X = BRUECKE_HALB + 0.1;

/** Feste Körper der Brücken: die Bohlenstücke und die beiden Geländer über der Mitte. */
export function brueckenColliders(ohneHaupt = false): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [];
  for (const b of BRUECKEN) {
    if (ohneHaupt && b === HAUPT) continue;
    const id = b === HAUPT ? 'bruecke' : `flussbruecke-${b.id}`;
    const ort = (q: number, y: number, l: number): [number, number, number] => (b.achse === 'z' ? [b.x + q, y, l] : [l, y, b.z + q]);
    const halb = (q: number, y: number, l: number): [number, number, number] => (b.achse === 'z' ? [q, y, l] : [l, y, q]);
    brueckenStuecke(b).forEach((s, i) => out.push({ kind: 'cuboid', id: `${id}-${i}`, position: ort(0, s.oben - BRUECKE_DICKE / 2, s.z), half: halb(BRUECKE_HALB, BRUECKE_DICKE / 2, s.lang / 2) }));
    for (const seite of [-1, 1]) {
      // Kürzer als das gezeichnete Geländer: Endet es genau an der ersten Stufe, bleibt die Figur dort stehen.
      out.push({ kind: 'cuboid', id: `${id}-gelaender${seite}`, position: ort(seite * GELAENDER_X, obenVon(b) + GELAENDER / 2, mitte(b)), half: halb(0.08, GELAENDER / 2, b.mitteHalb - 0.4) });
    }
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
    zone('wasser', 0, (WELT_SUED - WELT_R) / 2, WELT_R + 10, (WELT_R + WELT_SUED) / 2 + 10),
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
  const nahe = BRUECKEN.find((b) => quer(b, x, z) < BRUECKE_HALB + 12 && Math.abs(laengs(b, x, z) - mitte(b)) < Math.max(10, b.mitteHalb));
  return nahe ? obenVon(nahe) - BRUECKE_DICKE - 0.25 : null;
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
