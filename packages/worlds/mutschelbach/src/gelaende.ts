import { landschaftsAnteil } from '@brett-und-blatt/weltbau';
import { AUSSEN, GRUND_Y, INNEN, imStausee, seeLage } from './stausee/form';
import { ALLE_BIOME, landschaftWelt } from './biome/index';
import { DONAU_BREITER, donauDistance, flussDistance } from './geografie';
import { HOCHALB_FELS, hochwegDistance, inHochalb, kalkFrei, schneeAnteil } from './gebirge';
import { hinterDerWand } from './geo/tafelberge';
import { inTuebingen } from './geo/tuebingen';
import { kranzTon, richtung } from './kranz';
import { albFeld } from './geo/boden';
import type { Abbau } from './geo/hoehe';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { suedAbstand } from './geo/suedkante';
import { toeneLinear } from './durchschimmern';
import { BETT_Y, WASSER_Y, type Relief } from './relief';
import { seedNumber, valueNoise } from './rng';
import { felsFrei, inDerAlb } from './trauf';
import { WELT_SEED } from './spec';
import { artAus, bodenFelder, type Boden, type BodenFelder } from './umland';

/*
 * Gelände-Netz aus dem Relief: Kacheln von `KACHEL` Metern, je mit einer Gitterweite (`step`) für die Entfernungsstufe.
 * Nachbardreiecke teilen ihre Eckpunkte; Farbe und Normale gehören zum Gitterpunkt, damit man die Dreiecke nicht sieht. Am Kachelrand
 * hängt ein „Röckchen“ nach unten, damit Kacheln mit verschiedener Gitterweite ohne Naht aneinanderstoßen. Rein, ohne three.
 */

/** Kantenlänge einer Gelände-Kachel in Metern. */
export const KACHEL = 64;
/** Erlaubte Gitterweiten (Meter), fein nach grob; `KACHEL` muss durch sie teilbar sein. */
export const STUFEN = [1, 2, 4, 8, 16] as const;
export type Stufe = (typeof STUFEN)[number];

/** Stufen nach Entfernung (ohne das Meterraster der Feinarbeit). */
const GROBSTUFEN = [2, 4, 8, 16] as const;

/** Entfernungen (Meter), bis zu denen eine Stufe gilt. */
export const STUFEN_BIS: readonly number[] = [110, 260, 480, Infinity];

/** Sparsame Geräte bauen das feinere Gelände nur näher um die Figur: weniger Punkte je Weg und je Bild. */
export const STUFEN_BIS_SPARSAM: readonly number[] = [75, 200, 400, Infinity];

/** Entfernung, bis zu der bearbeitetes Gelände im Meterraster gezeichnet wird (Feinarbeit des Welt-Editors). */
export const FEIN_BIS = 70;

/** Stufe einer Kachel: nah an bearbeitetem Gelände Meterraster (Stufe 1), sonst nach Entfernung. */
export function kachelStufe(relief: Relief, cx: number, cz: number, entfernung: number, sparsam = false): Stufe {
  if (entfernung < FEIN_BIS && relief.bearbeitet?.(cx * KACHEL, cz * KACHEL, (cx + 1) * KACHEL, (cz + 1) * KACHEL)) return 1;
  return stufeFuer(entfernung, sparsam);
}

/** Welche Stufe gehört zu einer Entfernung? */
export function stufeFuer(entfernung: number, sparsam = false): Stufe {
  const i = (sparsam ? STUFEN_BIS_SPARSAM : STUFEN_BIS).findIndex((bis) => entfernung < bis);
  return GROBSTUFEN[i < 0 ? GROBSTUFEN.length - 1 : i]!;
}

export interface KachelNetz {
  /** x, y, z je Eckpunkt. */
  positions: Float32Array;
  /** Normale je Eckpunkt, aus den Höhen ringsum: gleich an beiden Seiten einer Kachelgrenze. */
  normals: Float32Array;
  /** r, g, b (linear) der Bodenart je Eckpunkt. */
  colors: Float32Array;
  /** Für die Mischung im Shader: die Farbe, die Wiese, Acker und Fels an diesem Punkt hätten, je r, g, b. */
  wiese: Float32Array;
  acker: Float32Array;
  fels: Float32Array;
  /** `BodenFelder` je Eckpunkt. */
  felder: Float32Array;
  /** Drei Eckpunkt-Nummern je Dreieck. */
  indices: Uint16Array;
  dreiecke: number;
}

const FARBEN: Record<Boden, readonly [number, number, number]> = {
  wiese: [0x7f, 0xc4, 0x6b],
  acker: [0xcf, 0xb0, 0x6a],
  sand: [0xd8, 0xc6, 0x90],
  fels: [0x90, 0x8c, 0x85],
  weg: [0xb9, 0x97, 0x66],
};

/** Felder auf der Alb: reifes Korn, umgepflügte Erde, junge Saat, Stoppeln. */
const FELD_FARBEN: readonly (readonly [number, number, number])[] = [
  [0xdd, 0xc0, 0x68],
  [0xa8, 0x82, 0x58],
  [0xa2, 0xc4, 0x5c],
  [0xcf, 0xb6, 0x7c],
];

function linear(c: number): number {
  return (c / 255) ** 2.2;
}

const KRANZ_SEED = seedNumber(WELT_SEED);

/** Wie sehr der Boden bei `(x, z)` zu diesem Land gehört. Ferne Länder fransen verrauscht aus, statt am Rechteck zu enden. */
function landAnteil(biom: (typeof ALLE_BIOME)[number], x: number, z: number): number {
  // Die Bambusberge enden am Neckar.
  if (biom.land === 'bambus' && inTuebingen(x, z)) return 0;
  const [wx, wz] = biom.land
    ? [x + (valueNoise(4711, x, z, 110) - 0.5) * 130 + (valueNoise(4713, x, z, 290) - 0.5) * 260, z + (valueNoise(4712, x, z, 110) - 0.5) * 130 + (valueNoise(4714, x, z, 290) - 0.5) * 260]
    : [x, z];
  // Die Farbe der Savanne beginnt erst jenseits der Donau.
  const jenseits = NEUE_LANDSCHAFT && biom.land === 'savanne' ? Math.min(1, Math.max(0, (-suedAbstand(x, z) - 70) / 110)) : 1;
  return jenseits > 0 ? landschaftsAnteil(landschaftWelt(biom), wx, wz) * jenseits : 0;
}

const WUESTE = ALLE_BIOME.find((b) => b.land === 'wueste')!;

/** Wie sandig der Boden der Wüste hier aussieht, 0 bis 1: das Land selbst und der Keil davor. */
export function wuestenAnteil(x: number, z: number): number {
  if (x < 700) return 0;
  const keil = richtung(KRANZ_SEED, x, z) === 'ost' ? (kranzTon(KRANZ_SEED, x, z)?.staerke ?? 0) : 0;
  return Math.max(keil, landAnteil(WUESTE, x, z));
}

/** Bodenfarbe mit der Tönung der Landschaften (#2256): Wiese, Acker und Fels, Wege und Sand bleiben. */
function grundFarbe(boden: Boden, x: number, z: number): readonly [number, number, number] {
  let f = FARBEN[boden];
  if (boden === 'acker') {
    const alb = albFeld(x, z);
    if (alb) return FELD_FARBEN[Math.floor((alb.los / 0.55) * FELD_FARBEN.length)] ?? f;
  }
  if (boden === 'weg' || boden === 'sand') return f;
  // Die Keile zwischen den Graten tragen schon die Farbe ihres Landes (`kranz.ts`).
  const keil = kranzTon(KRANZ_SEED, x, z);
  if (keil && boden !== 'fels') f = [f[0] + (keil.farbe[0] - f[0]) * keil.staerke, f[1] + (keil.farbe[1] - f[1]) * keil.staerke, f[2] + (keil.farbe[2] - f[2]) * keil.staerke];
  for (const biom of ALLE_BIOME) {
    const t = biom.boden;
    // Steile Wände bleiben Fels, wo die Landschaft das will (Nebelschlucht).
    if (boden === 'fels' && t.felsBleibt) continue;
    const a = landAnteil(biom, x, z) * t.staerke;
    const zu = boden === 'fels' && t.fels ? t.fels : t.farbe;
    if (a > 0) f = [f[0] + (zu[0] - f[0]) * a, f[1] + (zu[1] - f[1]) * a, f[2] + (zu[2] - f[2]) * a];
  }
  return f;
}

/** Bodenfarbe in sRGB wie im Gelände, für die Karte (`karte/boden.ts`); `bemalt` = vom Welt-Editor, ohne Tönung. */
export function bodenFarbe(boden: Boden, x: number, z: number, bemalt: boolean, h: number): readonly [number, number, number] {
  let [r, g, b] = bemalt ? FARBEN[boden] : boden === 'fels' && tafelFels(x, z) ? SANDSTEIN : boden === 'fels' && inHochalb(KRANZ_SEED, x, z) ? HOCHALB_FELS : grundFarbe(boden, x, z);
  const s = bemalt ? 0 : schneeAnteil(x, z, h) * (boden === 'fels' ? 0.6 : 1);
  if (s > 0) [r, g, b] = [r + (238 - r) * s, g + (243 - g) * s, b + (251 - b) * s];
  const hoch = Math.min(1, Math.max(0, h / 60));
  if (s > 0.3) return [r, g, b];
  if (boden === 'wiese') return [r + 30 * hoch, g + 5 * hoch, b];
  return boden === 'fels' ? [r + 30 * hoch, g + 30 * hoch, b + 30 * hoch] : [r, g, b];
}

function farbe(boden: Boden, h: number, grund: readonly [number, number, number] = FARBEN[boden]): [number, number, number] {
  const [r, g, b] = grund;
  // Höhere Wiese etwas heller und gelber; Fels oben heller.
  const hoch = Math.min(1, Math.max(0, h / 60));
  const mixR = boden === 'wiese' ? r + 30 * hoch : boden === 'fels' ? r + 30 * hoch : r;
  const mixG = boden === 'wiese' ? g + 5 * hoch : boden === 'fels' ? g + 30 * hoch : g;
  const mixB = boden === 'fels' ? b + 30 * hoch : b;
  return [linear(Math.min(255, mixR)), linear(Math.min(255, mixG)), linear(Math.min(255, mixB))];
}

/** Rötlicher Sandstein der Tafelberge. */
const SANDSTEIN: readonly [number, number, number] = [0xb0, 0x78, 0x5a];
const tafelFels = (x: number, z: number): boolean => hinterDerWand(x, z) > -10;

const SCHNEE: readonly [number, number, number] = [linear(0xee), linear(0xf3), linear(0xfb)];

/** Legt die Schneedecke der Hochalb über eine (lineare) Bodenfarbe. */
function verschneit(f: [number, number, number], x: number, z: number, h: number, steil: number): [number, number, number] {
  const s = schneeAnteil(x, z, h, steil);
  return s > 0 ? [f[0] + (SCHNEE[0] - f[0]) * s, f[1] + (SCHNEE[1] - f[1]) * s, f[2] + (SCHNEE[2] - f[2]) * s] : f;
}

/** Farben von Sand und Weg (linear): sie ändern sich weder mit der Höhe noch mit der Landschaft. */
export const SAND_FARBE: readonly [number, number, number] = farbe('sand', 0);
export const WEG_FARBE: readonly [number, number, number] = farbe('weg', 0);

/** Heller Kalkstein (Weißer Jura). */
const KALK: readonly [number, number, number] = [0xdc, 0xd6, 0xc0];

/** Probe „Albtrauf“: Waldboden an den Hängen, Kalk statt grauem Fels. */
function albFarbe(boden: Boden, h: number, steil: number, grund: readonly [number, number, number]): readonly [number, number, number] {
  if (boden === 'fels') return KALK;
  if (boden !== 'wiese') return grund;
  const wald = Math.min(1, Math.max(0, (h - 8) / 20)) * Math.min(1, Math.max(0, (steil - 0.18) / 0.25));
  return [grund[0] + (0x4a - grund[0]) * wald, grund[1] + (0x72 - grund[1]) * wald, grund[2] + (0x3a - grund[2]) * wald];
}

/** Felder für vom Welt-Editor bemalten Boden: genau diese Art, alle anderen nicht. */
function bemaltFelder(art: Boden): BodenFelder {
  return [art === 'acker' ? 1 : -1, art === 'sand' ? 1 : -1, art === 'fels' ? 1 : -1, art === 'weg' ? 1 : -1];
}

/** Ab dieser Gitterweite werden Flüsse im Netz eingetieft, sonst rutschen sie zwischen den Gitterpunkten durch. */
const FLUSS_AB_STUFE = 8;
/** Wasserlinie der Flüsse, gemessen wie `flussDistance` (Meter). */
const DONAU_UFER = 6.5;

/** Höhe eines Gitterpunkts: Auf grobem Gitter liegt er nahe der Flusslinie unter Wasser, damit ferne Flüsse nicht gestrichelt sind. */
/** Die Wiesenfarbe (linear) an einem Punkt, wie sie das Gelände dort trägt: für Grasdächer, die in den Boden übergehen. */
export function wiesenFarbe(x: number, z: number, h: number): [number, number, number] {
  return toeneLinear(verschneit(farbe('wiese', h, grundFarbe('wiese', x, z)), x, z, h, 0), x, z);
}

function gitterHoehe(relief: Relief, x: number, z: number, step: number): number {
  const h = relief.y(x, z);
  if (step < FLUSS_AB_STUFE) return h;
  // Die breite Donau braucht keine tiefere Rinne. Ihr Ufer läuft auf grobem Gitter als flache Schräge, sonst zeigt es aus der Luft Zacken.
  const ufer = donauDistance(x, z) - DONAU_BREITER - DONAU_UFER;
  if (Math.abs(ufer) < step * 1.5) return WASSER_Y + ufer * 0.1;
  if (!NEUE_LANDSCHAFT) return h > BETT_Y && flussDistance(x, z) < step * 0.65 ? BETT_Y : h;
  // Die schmalen Flüsse ebenso, auf grobem Gitter etwas breiter, damit sie nicht abreißen.
  const schmal = flussDistance(x, z) - Math.max(DONAU_UFER, step * 0.8);
  return schmal < step * 1.2 ? Math.max(BETT_Y, WASSER_Y + schmal * 0.12) : h;
}

/** Punktabstand der Kulisse hinter den Kacheln (Meter) und ihre halbe Breite; die ferne Savanne liegt darin. */
export const KULISSE = { schritt: 96, halb: 3936 } as const;

/**
 * Ein Punkt der groben Kulisse: Sie zeigt das Land jenseits der Kacheln (und dort, wo noch geladen wird), damit dort nicht
 * die Wasserebene wie ein Meer liegt. Land bleibt knapp über dem Wasser, Meer und Teiche behalten ihre Tiefe. Wo abgebaut
 * wurde, sinkt er um das Mittel seiner Umgebung und nimmt anteilig die Farbe des freigelegten Stoffs an: Er steht für ein Stück
 * von 96 m, ein einzelnes Loch darf es nicht umfärben.
 */
export function kulissenPunkt(relief: Relief, seed: number, x: number, z: number, unberuehrt = kulissenGrund(relief.abbau?.grund ?? relief, seed, x, z)): { y: number; farbe: [number, number, number] } {
  const { h, farbe: grund } = unberuehrt;
  const spur = relief.abbau ? abbauSpur(relief, relief.abbau, x, z) : null;
  const y = h + (spur?.hub ?? 0);
  return { y: y > WASSER_Y ? Math.max(0.2, y - 1.5) : y, farbe: spur ? (grund.map((c, k) => c + (spur.farbe[k]! - c) * spur.anteil) as [number, number, number]) : grund };
}

/** Je Richtung so viele Stichproben um einen Punkt der Kulisse. */
const SPUR_PROBEN = 6;

/** Mittlere Höhenänderung (m) um einen Punkt der Kulisse, Anteil des aufgegrabenen Bodens und dessen mittlere Farbe (linear); `null` = unberührt. */
function abbauSpur(relief: Relief, abbau: Abbau, x: number, z: number): { hub: number; anteil: number; farbe: [number, number, number] } | null {
  const je = KULISSE.schritt / SPUR_PROBEN;
  let [hub, n] = [0, 0];
  const farbe: [number, number, number] = [0, 0, 0];
  for (let b = 0; b < SPUR_PROBEN; b += 1) {
    for (let a = 0; a < SPUR_PROBEN; a += 1) {
      const [px, pz] = [x + (a + 0.5) * je - KULISSE.schritt / 2, z + (b + 0.5) * je - KULISSE.schritt / 2];
      const stoff = abbau.stoff(px, pz);
      if (!stoff) continue;
      n += 1;
      hub += relief.y(px, pz) - abbau.grund.y(px, pz);
      stoff.farbe.forEach((c, k) => (farbe[k]! += linear(c)));
    }
  }
  return n === 0 ? null : { hub: hub / SPUR_PROBEN ** 2, anteil: n / SPUR_PROBEN ** 2, farbe: farbe.map((c) => c / n) as [number, number, number] };
}

/**
 * Zieht den Abbau in die fertige Kulisse nach: Reihum werden wenige Punkte je Bild geprüft, und nur wo sich in den Kacheln
 * darunter etwas geändert hat, wird neu gerechnet. `positions`, `colors` und `normals` gehören dem Netz.
 */
export class KulissenAbbau {
  private readonly staende: Float64Array;
  private readonly n = (2 * KULISSE.halb) / KULISSE.schritt + 1;
  /** Unberührte Punkte in Abbaugebieten; ihre Bodenart zu bestimmen ist das Teure. */
  private readonly grund = new Map<number, ReturnType<typeof kulissenGrund>>();
  private naechster = 0;

  constructor(private readonly relief: Relief, private readonly seed: number, private readonly positions: Float32Array, private readonly colors: Float32Array, private readonly normals: Float32Array) {
    this.staende = new Float64Array(this.n * this.n);
  }

  /**
   * Prüft die nächsten `anzahl` Punkte, rechnet höchstens `neu` davon nach und gibt den Bereich geänderter Punkte zurück (`von` bis
   * ausschließlich `bis`).
   */
  pruefe(anzahl: number, neu = Infinity): { von: number; bis: number } | null {
    const { relief, n, staende, positions } = this;
    if (!relief.abbau) return null;
    let [von, bis] = [Infinity, 0];
    for (let k = 0; k < anzahl && neu > 0; k += 1) {
      const p = this.naechster;
      this.naechster = (p + 1) % staende.length;
      const [x, z] = [positions[p * 3]!, positions[p * 3 + 2]!];
      const stand = this.standUm(relief.abbau, x, z);
      if (stand === staende[p]) continue;
      staende[p] = stand;
      neu -= 1;
      let grund = this.grund.get(p);
      if (!grund) this.grund.set(p, (grund = kulissenGrund(relief.abbau.grund, this.seed, x, z)));
      const { y, farbe } = kulissenPunkt(relief, this.seed, x, z, grund);
      if (Math.abs(y - positions[p * 3 + 1]!) < 0.05 && farbe.every((c, i) => Math.abs(c - this.colors[p * 3 + i]!) < 0.004)) continue;
      positions[p * 3 + 1] = y;
      this.colors.set(farbe, p * 3);
      const [i, j] = [p % n, Math.floor(p / n)];
      for (let b = Math.max(0, j - 1); b <= Math.min(n - 1, j + 1); b += 1) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a += 1) this.neige(a, b);
      von = Math.min(von, Math.max(0, p - n - 1));
      bis = Math.max(bis, Math.min(staende.length, p + n + 2));
    }
    return bis > 0 ? { von, bis } : null;
  }

  private standUm(abbau: Abbau, x: number, z: number): number {
    const r = KULISSE.schritt / 2;
    let summe = 0;
    for (let tz = Math.floor((z - r) / KACHEL); tz * KACHEL < z + r; tz += 1) for (let tx = Math.floor((x - r) / KACHEL); tx * KACHEL < x + r; tx += 1) summe += abbau.stand(tx, tz);
    return summe;
  }

  /** Normale eines Punkts aus seinen Nachbarn. */
  private neige(i: number, j: number): void {
    const { n, positions } = this;
    const y = (a: number, b: number) => positions[(b * n + a) * 3 + 1]!;
    const [w, o, no, s] = [Math.max(0, i - 1), Math.min(n - 1, i + 1), Math.max(0, j - 1), Math.min(n - 1, j + 1)];
    const dx = (y(o, j) - y(w, j)) / ((o - w) * KULISSE.schritt);
    const dz = (y(i, s) - y(i, no)) / ((s - no) * KULISSE.schritt);
    const len = Math.hypot(dx, 1, dz);
    this.normals.set([-dx / len, 1 / len, -dz / len], (j * n + i) * 3);
  }
}

/** Höhe und Farbe (linear) eines Punkts der Kulisse ohne Abbau. */
function kulissenGrund(relief: Relief, seed: number, x: number, z: number): { h: number; farbe: [number, number, number] } {
  const h = relief.y(x, z);
  const e = KULISSE.schritt / 4;
  const steil = Math.hypot(relief.y(x + e, z) - relief.y(x - e, z), relief.y(x, z + e) - relief.y(x, z - e)) / (2 * e);
  const art = artAus(bodenFelder(seed, x, z, h, steil, KULISSE.schritt / 4));
  let boden: Boden = art === 'weg' || art === 'sand' ? 'wiese' : art;
  const alb = inDerAlb(x, z);
  if (alb) boden = steil > 1.15 && felsFrei(x, z) ? 'fels' : boden === 'fels' ? 'wiese' : boden;
  const grund = alb ? albFarbe(boden, h, steil, grundFarbe(boden, x, z)) : grundFarbe(boden, x, z);
  const hoch = inHochalb(KRANZ_SEED, x, z);
  if (hoch && kalkFrei(KRANZ_SEED, x, z, h, steil)) boden = 'fels';
  return { h, farbe: verschneit(farbe(boden, h, boden === 'fels' && tafelFels(x, z) ? SANDSTEIN : hoch && boden === 'fels' ? HOCHALB_FELS : grund), x, z, h, steil) };
}

/** Zieht die unteren Punkte des Röckchens den Randpunkten nach. */
function zieheRoeckchen(netz: Omit<KachelNetz, 'indices' | 'dreiecke'>, n: number, step: number): void {
  const w = n + 1;
  const skirt = step * 0.9 + 0.6;
  RAND_PUNKTE.forEach((oben, seite) => {
    for (let i = 0; i <= n; i += 1) {
      const von = oben(i, n);
      const nach = w * w + seite * w + i;
      for (const feld of [netz.positions, netz.normals, netz.colors, netz.wiese, netz.acker, netz.fels]) feld.copyWithin(nach * 3, von * 3, von * 3 + 3);
      netz.felder.copyWithin(nach * 4, von * 4, von * 4 + 4);
      netz.positions[nach * 3 + 1]! -= skirt;
    }
  });
}

/** Die `i`-ten Randpunkte der vier Seiten einer Kachel mit `n` Zellen je Kante. */
const RAND_PUNKTE: readonly ((i: number, n: number) => number)[] = [(i) => i, (i, n) => n * (n + 1) + i, (i, n) => i * (n + 1), (i, n) => i * (n + 1) + n];

/** So steht Gegrabenes und Geschüttetes im Feld „Weg“ (sonst -1 bis 1): Dort bleibt kein Schnee liegen (`ui/gelaendeStoff.ts`). */
export const FRISCH = -3;

/** Kopie eines Netzes, die `zieheAbbauNach` überschreiben darf. */
export function kopiereKachel(netz: KachelNetz): KachelNetz {
  const { positions, normals, colors, wiese, acker, fels, felder } = netz;
  return { ...netz, positions: positions.slice(), normals: normals.slice(), colors: colors.slice(), wiese: wiese.slice(), acker: acker.slice(), fels: fels.slice(), felder: felder.slice() };
}

/**
 * Überträgt den Abbau in ein Netz, das `kopiereKachel` aus `basis` (dem Grundgelände) gemacht hat: Höhen und Normalen aus dem Feld,
 * die Farbe des freigelegten Stoffs, sonst die des Grundgeländes. Um ein Vielfaches schneller als `baueKachel`, denn die Bodenarten
 * werden nicht neu gerechnet. Am Rand zu geschlossenen Kacheln bleibt die Normale des Grundgeländes, sonst sähe man die Naht.
 */
export function zieheAbbauNach(netz: KachelNetz, basis: KachelNetz, relief: Relief, cx: number, cz: number, step: Stufe): void {
  const abbau = relief.abbau;
  if (!abbau) return;
  const n = KACHEL / step;
  const w = n + 1;
  const b = n + 3;
  const [x0, z0] = [cx * KACHEL, cz * KACHEL];
  for (const feld of ['normals', 'colors', 'acker', 'fels', 'felder'] as const) netz[feld].set(basis[feld]);
  const [west, ost, nord, sued] = [abbau.offen(cx - 1, cz), abbau.offen(cx + 1, cz), abbau.offen(cx, cz - 1), abbau.offen(cx, cz + 1)];
  const hoehe = new Float32Array(b * b);
  for (let j = nord ? -1 : 0; j <= (sued ? n + 1 : n); j += 1) {
    for (let i = west ? -1 : 0; i <= (ost ? n + 1 : n); i += 1) hoehe[(j + 1) * b + i + 1] = gitterHoehe(relief, x0 + i * step, z0 + j * step, step);
  }
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      const p = j * w + i;
      const q = (j + 1) * b + i + 1;
      netz.positions[p * 3 + 1] = hoehe[q]!;
      if ((i > 0 || west) && (i < n || ost) && (j > 0 || nord) && (j < n || sued)) {
        const dx = (hoehe[q + 1]! - hoehe[q - 1]!) / (2 * step);
        const dz = (hoehe[q + b]! - hoehe[q - b]!) / (2 * step);
        const len = Math.hypot(dx, 1, dz);
        netz.normals.set([-dx / len, 1 / len, -dz / len], p * 3);
      }
      const stoff = abbau.stoff(x0 + i * step, z0 + j * step);
      if (!stoff) continue;
      // Beim Zuwachsen mischt sich die Farbe von vorher (Gras, Sand, Schnee …) wieder unter die Erde.
      const grown = stoff.grown ?? 0;
      const f = stoff.farbe.map((c, k) => linear(c) * (1 - grown) + basis.colors[p * 3 + k]! * grown);
      netz.colors.set(f, p * 3);
      netz.fels.set(f, p * 3);
      netz.acker.set(f, p * 3);
      netz.felder.set(bemaltFelder(stoff.hart ? 'fels' : 'acker'), p * 4);
      // Zwischen Erde und Fels bleibt so keine Lücke, in der wieder Gras stünde.
      netz.felder[p * 4 + (stoff.hart ? 0 : 2)] = -0.4;
      netz.felder[p * 4 + 3] = FRISCH;
    }
  }
  zieheRoeckchen(netz, n, step);
}

/** Baut das Netz der Kachel `(cx, cz)` mit Gitterweite `step`; in offenen Abbaugebieten samt Abbau. */
export function baueKachel(relief: Relief, seed: number, cx: number, cz: number, step: Stufe): KachelNetz {
  if (relief.abbau) {
    const basis = baueKachel(relief.abbau.grund, seed, cx, cz, step);
    if (!relief.abbau.offen(cx, cz)) return basis;
    const netz = kopiereKachel(basis);
    zieheAbbauNach(netz, basis, relief, cx, cz, step);
    return netz;
  }
  const n = KACHEL / step;
  const x0 = cx * KACHEL;
  const z0 = cz * KACHEL;
  const w = n + 1;
  // Höhen mit einer Reihe Rand, damit auch die Randpunkte ihre Normale aus beiden Nachbarn bekommen.
  const b = n + 3;
  const hoehe = new Float32Array(b * b);
  for (let j = 0; j < b; j += 1) for (let i = 0; i < b; i += 1) hoehe[j * b + i] = gitterHoehe(relief, x0 + (i - 1) * step, z0 + (j - 1) * step, step);
  // Erst das Gitter, dann je Randseite die unteren Punkte des Röckchens.
  const punkte = w * w + 4 * w;
  const positions = new Float32Array(punkte * 3);
  const normals = new Float32Array(punkte * 3);
  const colors = new Float32Array(punkte * 3);
  const wiese = new Float32Array(punkte * 3);
  const acker = new Float32Array(punkte * 3);
  const fels = new Float32Array(punkte * 3);
  const felder = new Float32Array(punkte * 4);
  const dreiecke = 2 * n * n + 8 * n;
  const indices = new Uint16Array(dreiecke * 3);

  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      const p = j * w + i;
      const x = x0 + i * step;
      const z = z0 + j * step;
      const q = (j + 1) * b + i + 1;
      const h = hoehe[q]!;
      const dx = (hoehe[q + 1]! - hoehe[q - 1]!) / (2 * step);
      const dz = (hoehe[q + b]! - hoehe[q - b]!) / (2 * step);
      const len = Math.hypot(dx, 1, dz);
      // Im Stausee liegen Wand und Grund als eigene Flächen darüber; das grobe Geländenetz würde sonst durchstoßen.
      const see = imStausee(x, z, 0) ? seeLage(x, z).d : Infinity;
      positions.set([x, see < INNEN - 0.3 ? GRUND_Y - 1 : see < AUSSEN - 0.5 ? h - 0.2 : h, z], p * 3);
      normals.set([-dx / len, 1 / len, -dz / len], p * 3);
      // Vom Welt-Editor bemalter Boden behält seine Farbe, ohne Tönung der Landschaft.
      const bemalt = relief.boden?.(x, z);
      const f = bemalt ? bemaltFelder(bemalt) : bodenFelder(seed, x, z, h, Math.hypot(dx, dz), step);
      // Alb: Fels nur an wirklich steilen Stellen (heller Kalk), die Hänge darunter tragen dunklen Waldboden.
      const alb = !bemalt && inDerAlb(x, z);
      const steil = Math.hypot(dx, dz);
      if (alb && f[3] < 0) f[2] = steil > 1.15 && felsFrei(x, z) ? 1 : -1;
      // Hochalb: Fels an steilen Flanken, die Wege bleiben als Wege sichtbar.
      const hochalb = !bemalt && inHochalb(KRANZ_SEED, x, z);
      if (hochalb) {
        f[2] = kalkFrei(KRANZ_SEED, x, z, h, steil) ? 1 : -1;
        const weg = hochwegDistance(x, z);
        if (weg < 3.5) f[3] = 3.5 - weg;
      }
      const von = (art: Boden) => {
        const roh = farbe(art, h, bemalt ? FARBEN[art] : art === 'fels' && tafelFels(x, z) ? SANDSTEIN : hochalb && art === 'fels' ? HOCHALB_FELS : alb ? albFarbe(art, h, steil, grundFarbe(art, x, z)) : grundFarbe(art, x, z));
        return bemalt ? roh : verschneit(roh, x, z, h, steil);
      };
      // Über einem Lager schimmert sein Rohstoff durch.
      const g = bemalt ? von('wiese') : toeneLinear(von('wiese'), x, z);
      const a = bemalt ? von('acker') : toeneLinear(von('acker'), x, z);
      const s = bemalt ? von('fels') : toeneLinear(von('fels'), x, z);
      const art = artAus(f);
      wiese.set(g, p * 3);
      acker.set(a, p * 3);
      fels.set(s, p * 3);
      felder.set(f, p * 4);
      colors.set(art === 'wiese' ? g : art === 'acker' ? a : art === 'fels' ? s : art === 'sand' ? SAND_FARBE : WEG_FARBE, p * 3);
    }
  }

  let o = 0;
  const tri = (a: number, c: number, d: number): void => {
    indices.set([a, c, d], o * 3);
    o += 1;
  };
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const p = j * w + i;
      // Beide Dreiecke so gewunden, dass die Oberseite nach oben zeigt (gegen den Uhrzeigersinn von oben, y nach oben).
      tri(p, p + w, p + 1);
      tri(p + 1, p + w, p + w + 1);
    }
  }
  // Röckchen an den vier Rändern: senkrechte Streifen mit Farbe und Licht des Randes, sonst blitzt an der Naht ein Strich.
  RAND_PUNKTE.forEach((oben, seite) => {
    const unten = w * w + seite * w;
    for (let i = 0; i < n; i += 1) {
      tri(oben(i, n), oben(i + 1, n), unten + i);
      tri(oben(i + 1, n), unten + i + 1, unten + i);
    }
  });
  zieheRoeckchen({ positions, normals, colors, wiese, acker, fels, felder }, n, step);
  return { positions, normals, colors, wiese, acker, fels, felder, indices, dreiecke: o };
}
