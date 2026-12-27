/*
 * „Schule“: ein Schulhaus mit zwei Stockwerken und begehbarem Dach, Turnhalle mit Empore und Trampolin, Heizungs- und
 * Vorratskeller und davor der Pausenhof mit Hofmauer und Schultor. Ein Stromschalter im Eingang legt den Strom vom
 * Licht auf den Aufzug. Nur Daten wie bei der Burg: Alles, was die Sicht versperrt, ist ein Kasten und wird genau so
 * gezeichnet (`decor.ts` füllt Möbel-Kästen `f:<modell>` mit dem Kenney-Modell).
 *
 * Maße in Metern, x nach Osten, z nach Süden; y = 0 ist der Pausenhof, 4 das Obergeschoss, 8 das Dach, −3,6 der Keller.
 */
import type { FzBox, FzLadder, FzMap } from '../map';
import type { Vec3 } from '../types';

type Rect = [x0: number, x1: number, z0: number, z1: number];
type Wall = NonNullable<FzBox['wall']>;
/** Öffnung in einer Wand: Anfang und Ende entlang der Wand, Unter- und Oberkante. */
type Hole = [from: number, to: number, y0: number, y1: number];

const SMOOTH: Wall = { noJump: true, noLedge: true };
const r = (v: number) => Math.round(v * 1000) / 1000;

function box(look: string, [x0, x1, z0, z1]: Rect, y0: number, y1: number, wall?: Wall): FzBox {
  return { x: r((x0 + x1) / 2), y: r(y0), z: r((z0 + z1) / 2), w: r(x1 - x0), h: r(y1 - y0), d: r(z1 - z0), look, ...(wall ? { wall } : {}) };
}

/** Rechtecke ohne die Aussparungen (Decken und Böden mit Luken). */
function cut(area: Rect, holes: readonly Rect[]): Rect[] {
  let rects: Rect[] = [area];
  for (const [hx0, hx1, hz0, hz1] of holes) {
    rects = rects.flatMap(([x0, x1, z0, z1]): Rect[] => {
      if (hx0 >= x1 || hx1 <= x0 || hz0 >= z1 || hz1 <= z0) return [[x0, x1, z0, z1]];
      const cx0 = Math.max(x0, hx0);
      const cx1 = Math.min(x1, hx1);
      const out: Rect[] = [];
      if (x0 < cx0) out.push([x0, cx0, z0, z1]);
      if (cx1 < x1) out.push([cx1, x1, z0, z1]);
      if (z0 < hz0) out.push([cx0, cx1, z0, hz0]);
      if (hz1 < z1) out.push([cx0, cx1, hz1, z1]);
      return out;
    });
  }
  return rects;
}

/** Wand entlang `axis` (Dicke `t0`–`t1` quer dazu) mit Türen und Fenstern. */
function wall(look: string, axis: 'x' | 'z', [from, to]: [number, number], [t0, t1]: [number, number], y0: number, y1: number, holes: readonly Hole[] = [], tags?: Wall): FzBox[] {
  const at = (a: number, b: number, lo: number, hi: number) => box(look, axis === 'x' ? [a, b, t0, t1] : [t0, t1, a, b], lo, hi, tags);
  const out: FzBox[] = [];
  let pos = from;
  for (const [a, b, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (a > pos) out.push(at(pos, a, y0, y1));
    if (lo > y0) out.push(at(a, b, y0, lo));
    if (hi < y1) out.push(at(a, b, hi, y1));
    pos = b;
  }
  if (to > pos) out.push(at(pos, to, y0, y1));
  return out;
}

/** Leiter an einer Wandfläche: `face` ist der Punkt an der Wand, `n` zeigt von ihr weg. */
function ladder(face: [number, number], n: Vec3, y0: number, y1: number): FzLadder {
  const [fx, fz] = face;
  const thick = 0.4;
  return { x: r(fx + (n[0] * thick) / 2), y: y0, z: r(fz + (n[2] * thick) / 2), w: n[0] ? thick : 1, h: r(y1 - y0), d: n[2] ? thick : 1, n };
}

/** Möbel: ein Kasten, den `decor.ts` mit dem Kenney-Modell füllt. */
const item = (model: string, x: number, z: number, w: number, d: number, h: number, y = 0): FzBox => box(`f:${model}`, [x - w / 2, x + w / 2, z - d / 2, z + d / 2], y, y + h);

/** Wie `item`, mit einem Modell aus einem anderen Kenney-Paket (`k:<paket>/<modell>`). */
const piece = (kit: string, model: string, x: number, z: number, w: number, d: number, h: number, y = 0): FzBox => box(`k:${kit}/${model}`, [x - w / 2, x + w / 2, z - d / 2, z + d / 2], y, y + h);

const bench = (x: number, z: number, alongX = true): FzBox => piece('holiday-kit', 'bench', x, z, alongX ? 2 : 0.7, alongX ? 0.7 : 2, 0.55);
const crate = (x: number, z: number, size: number, y = 0): FzBox => piece('platformer-kit', 'crate', x, z, size, size, size, y);
/** Baum: schlanker Stamm, darüber die Krone. Beides sind Kästen, die Krone verdeckt also auch von oben. */
const tree = (x: number, z: number): FzBox[] => [
  box('stamm', [x - 0.3, x + 0.3, z - 0.3, z + 0.3], 0, 2.4),
  box('laub', [x - 1.4, x + 1.4, z - 1.4, z + 1.4], 2.4, 3.9),
  box('laub', [x - 0.8, x + 0.8, z - 0.8, z + 0.8], 3.9, 4.6),
];

// Luken und Öffnungen in Böden und Decken.
const HATCH_A: Rect = [-18.6, -17.2, -19, -17.6];
const HATCH_STORE: Rect = [3, 4.4, -18, -16.6];
const STAIR_HOLE: Rect = [0.2, 2.2, -19, -14.2];
export const LIFT_SHAFT: Rect = [5.3, 7.5, -21.5, -19.3];
const HATCH_ROOF_FLUR: Rect = [-18.6, -17.2, -12, -10.6];
const HATCH_ROOF_MUSIK: Rect = [-12.6, -11.2, -20, -18.6];

const HOUSE: Rect = [-20, 8, -22, -2];
const GYM: Rect = [10, 24, -22, -2];

/** Boden: Pausenhof und Erdgeschoss (mit den beiden Kellerluken), Keller darunter. */
const ground: FzBox[] = [
  ...cut([-24, 24, -28, 24], [HOUSE, GYM, HATCH_A, HATCH_STORE]).map((q) => box('boden', q, -0.4, 0)),
  ...cut(HOUSE, [HATCH_A, HATCH_STORE]).map((q) => box('diele', q, -0.4, 0)),
  box('parkett', GYM, -0.4, 0),
  box('strasse', [-24, 24, 24, 30], -0.4, 0),
  box('grund', [-24, 8, -24, -10], -4.6, -3.6),
];

/** Keller: Heizungskeller (West), Vorratskeller (Ost) und der Lüftungsschacht dazwischen. */
const cellar: FzBox[] = [
  ...wall('keller', 'x', [-19.4, -7.6], [-20.4, -20], -3.6, -0.4),
  ...wall('keller', 'x', [-19.4, -7.6], [-13, -12.6], -3.6, -0.4),
  box('keller', [-19.8, -19.4, -20.4, -12.6], -3.6, -0.4),
  ...wall('keller', 'z', [-20.4, -12.6], [-8, -7.6], -3.6, -0.4, [[-17.6, -16.2, -3.6, -2.6]]),
  // Schacht (geduckt).
  box('blech', [-7.6, -4.4, -18, -17.6], -3.6, -2.2),
  box('blech', [-7.6, -4.4, -16.2, -15.8], -3.6, -2.2),
  box('blech', [-7.6, -4.4, -17.6, -16.2], -2.6, -2.2),
  ...wall('keller', 'z', [-20.4, -12.6], [-4.4, -4], -3.6, -0.4, [[-17.6, -16.2, -3.6, -2.6]]),
  ...wall('keller', 'x', [-4, 5.4], [-20.4, -20], -3.6, -0.4),
  ...wall('keller', 'x', [-4, 5.4], [-13, -12.6], -3.6, -0.4),
  box('keller', [5, 5.4, -20, -13], -3.6, -0.4),
  // Rückwände der freistehenden Leitern.
  box('holz', [-18.8, -18.6, -18.8, -17.8], -3.6, -0.4, SMOOTH),
  box('holz', [4.4, 4.6, -17.8, -16.8], -3.6, -0.4, SMOOTH),
  item('washerDryerStacked', -14, -19.4, 1.4, 1.1, 2.4, -3.6),
  item('washerDryerStacked', -12.4, -19.4, 1.4, 1.1, 2.4, -3.6),
  item('cardboardBoxClosed', -15.5, -14, 1.2, 1.2, 1.2, -3.6),
  item('cardboardBoxClosed', 1, -18.5, 1.4, 1.4, 1.4, -3.6),
  item('bookcaseClosedWide', 0, -13.5, 2.4, 0.6, 2, -3.6),
];

const DOOR = (a: number, b: number): Hole => [a, b, 0, 2.6];
const DOOR2 = (a: number, b: number): Hole => [a, b, 4, 6.6];
const WINDOW = (a: number, b: number): Hole => [a, b, 1, 2.6];
const WINDOW2 = (a: number, b: number): Hole => [a, b, 5, 6.6];

/** Schulhaus, x −20…8, z −22…−2: Flur in der Mitte, Räume nördlich und südlich, zwei Stockwerke, begehbares Dach. */
const house: FzBox[] = [
  // Außenwände Erdgeschoss.
  ...wall('haus', 'x', [-20, 8], [-22, -21.6], 0, 3.6, [WINDOW(-18, -16), WINDOW(-6, -4), DOOR(2.6, 4.6)]),
  ...wall('haus', 'x', [-20, 8], [-2.4, -2], 0, 3.6, [WINDOW(-15, -13), [-5.5, -2.5, 0, 2.8], WINDOW(3, 5)]),
  ...wall('haus', 'z', [-21.6, -2.4], [-20, -19.6], 0, 3.6, [DOOR(-12, -10)]),
  ...wall('haus', 'z', [-21.6, -2.4], [7.6, 8], 0, 3.6, [DOOR(-12, -10)]),
  // Flur und Zimmerwände.
  ...wall('wand', 'x', [-19.6, 7.6], [-13.2, -12.8], 0, 3.6, [DOOR(-13, -11), DOOR(-3, -1), [2.6, 5.6, 0, 3.2]]),
  ...wall('wand', 'x', [-19.6, 7.6], [-9.2, -8.8], 0, 3.6, [DOOR(-12, -10), [-6, -2, 0, 3], DOOR(2, 4)]),
  box('wand', [-10.2, -9.8, -21.6, -13.2], 0, 3.6),
  box('wand', [-0.2, 0.2, -21.6, -13.2], 0, 3.6),
  box('wand', [-8.2, -7.8, -8.8, -2.4], 0, 3.6),
  box('wand', [-0.2, 0.2, -8.8, -2.4], 0, 3.6),
  // Decke zum Obergeschoss: Treppenloch und Aufzugschacht.
  ...cut([-20, 8, -22, -2], [STAIR_HOLE, LIFT_SHAFT]).map((q) => box('decke', q, 3.6, 4)),
  // Treppe (16 Stufen).
  ...Array.from({ length: 16 }, (_, i) => box('treppe', [0.2, 2.2, -14.2 - 0.3 * (i + 1), -14.2 - 0.3 * i], 0, 0.25 * (i + 1))),
  // Außenwände Obergeschoss: Balkontür im Norden (Leiter), Fenster zum Hof (Sprung hinab).
  ...wall('haus', 'x', [-20, 8], [-22, -21.6], 4, 7.6, [DOOR2(-16, -14), WINDOW2(-6, -4)]),
  ...wall('haus', 'x', [-20, 8], [-2.4, -2], 4, 7.6, [WINDOW2(-15, -13), WINDOW2(-5, -3), WINDOW2(3, 5)]),
  ...wall('haus', 'z', [-21.6, -2.4], [-20, -19.6], 4, 7.6),
  ...wall('haus', 'z', [-21.6, -2.4], [7.6, 8], 4, 7.6, [WINDOW2(-7, -5)]),
  ...wall('wand', 'x', [-19.6, 7.6], [-13.2, -12.8], 4, 7.6, [DOOR2(-13, -11), DOOR2(-6, -4), [2.6, 5.6, 4, 7.2]]),
  ...wall('wand', 'x', [-19.6, 7.6], [-9.2, -8.8], 4, 7.6, [DOOR2(-12, -10), DOOR2(2, 4)]),
  box('wand', [-10.2, -9.8, -21.6, -13.2], 4, 7.6),
  box('wand', [-0.2, 0.2, -21.6, -19], 4, 7.6),
  ...wall('wand', 'z', [-8.8, -2.4], [-0.2, 0.2], 4, 7.6, [DOOR2(-6.6, -4.6)]),
  // Dach mit Luken über Flur und Musikraum.
  ...cut([-20, 8, -22, -2], [LIFT_SHAFT, HATCH_ROOF_FLUR, HATCH_ROOF_MUSIK]).map((q) => box('dach', q, 7.6, 8)),
  // Rückwände der Dachleitern.
  box('holz', [-18.8, -18.6, -11.8, -10.8], 4, 7.6, SMOOTH),
  box('holz', [-12.8, -12.6, -19.8, -18.8], 4, 7.6, SMOOTH),
  // Brüstung: Lücken an der Feuerleiter (West) und zur Gasse (Ost).
  ...wall('haus', 'z', [-22, -2], [-20, -19.7], 8, 8.6, [[-6.8, -5.2, 8, 8.6]]),
  ...wall('haus', 'z', [-22, -2], [7.7, 8], 8, 8.6, [[-9, -3, 8, 8.6]]),
  ...wall('haus', 'x', [-19.7, 7.7], [-22, -21.7], 8, 8.6),
  ...wall('haus', 'x', [-19.7, 7.7], [-2.3, -2], 8, 8.6, [[-12, -9, 8, 8.6]]),
  // Schornstein als Deckung auf dem Dach.
  box('turm', [-7, -5.6, -13, -11.6], 8, 9.6),
];

/** Einrichtung des Schulhauses. */
const furniture: FzBox[] = [
  // Klassenraum A und B: Pulte.
  ...[-16, -13.6].flatMap((x) => [item('kitchenBar', x, -16.6, 1.5, 0.7, 0.75), item('kitchenBar', x, -18.8, 1.5, 0.7, 0.75)]),
  ...[-7, -3.6].flatMap((x) => [item('kitchenBar', x, -16.6, 1.5, 0.7, 0.75), item('kitchenBar', x, -18.8, 1.5, 0.7, 0.75)]),
  item('kitchenCabinet', -12, -20.8, 2, 0.8, 0.95),
  item('bookcaseClosedDoors', -9.2, -20.6, 1, 0.6, 2.1),
  item('bookcaseClosedDoors', -9.2, -19.6, 1, 0.6, 2.1),
  // Bibliothek: Regale als Verstecke.
  item('bookcaseClosedWide', -17, -6, 3, 0.6, 2.2),
  item('bookcaseClosedWide', -12, -6, 3, 0.6, 2.2),
  item('bookcaseClosedWide', -19.1, -4.2, 0.9, 2.4, 2.2),
  // Lehrerzimmer.
  item('kitchenCabinet', 4, -6, 2.4, 1.2, 0.9),
  item('bookcaseClosedDoors', 7.1, -4, 0.9, 1.6, 2.2),
  // Spinde im Flur (beide Stockwerke).
  item('bookcaseClosedDoors', -16, -12.4, 2.4, 0.7, 2),
  item('bookcaseClosedDoors', -8, -12.4, 2.4, 0.7, 2),
  item('bookcaseClosedDoors', -7, -9.6, 2, 0.7, 2, 4),
  // Obergeschoss: Musikraum, Physikraum, Aula, Zeichensaal.
  item('bookcaseClosedWide', -17.4, -15.4, 2.4, 0.6, 1.8, 4),
  item('kitchenBar', -7, -16, 2, 0.8, 0.9, 4),
  item('kitchenBar', -3.4, -18.4, 2, 0.8, 0.9, 4),
  item('cardboardBoxClosed', -1.2, -20.8, 1.2, 1.2, 1.2, 4),
  item('kitchenBar', -14, -5.4, 2.6, 0.8, 0.8, 4),
  item('kitchenBar', -8, -5.4, 2.6, 0.8, 0.8, 4),
  item('cardboardBoxClosed', 6.6, -3.4, 1.4, 1.4, 1.4, 4),
];

/** Turnhalle, x 10…24, z −22…−2, mit Empore, Trampolin und Geräteraum. */
const gym: FzBox[] = [
  ...wall('halle', 'x', [10, 24], [-22, -21.6], 0, 7),
  ...wall('halle', 'x', [10, 24], [-2.4, -2], 0, 7, [[15, 18, 0, 3]]),
  ...wall('halle', 'z', [-21.6, -2.4], [10, 10.4], 0, 7, [DOOR(-12, -10)]),
  ...wall('halle', 'z', [-21.6, -2.4], [23.6, 24], 0, 7),
  box('dach', [10, 24, -22, -2], 7, 7.4),
  ...wall('halle', 'x', [10, 24], [-22, -21.7], 7.4, 8),
  ...wall('halle', 'x', [10, 24], [-2.3, -2], 7.4, 8),
  // Empore.
  box('holz', [10.4, 23.6, -21.6, -17], 3.2, 3.6),
  // Trampolin: wer darauftritt, fliegt hoch.
  { ...box('matte', [16, 18, -15.6, -13.6], 0, 0.3), bounce: 14.5 },
  // Sprungkasten und Matten als Deckung.
  box('holz', [20.4, 21.8, -13.4, -11.8], 0, 1.2),
  box('matte', [11, 13, -5.6, -3.4], 0, 1),
  item('cardboardBoxClosed', 12.2, -20.4, 1.4, 1.4, 1.4),
  // Geräteraum: Tür mit Trittplatte, hinten eine Klappe zum Durchkriechen.
  ...wall('wand', 'z', [-7.2, -2.4], [18.8, 19.2], 0, 2.8, [DOOR(-5.6, -3.8)]),
  ...wall('wand', 'x', [19.2, 23.6], [-7.2, -6.8], 0, 2.8, [[21, 22.4, 0, 1]]),
  box('holz', [18.8, 23.6, -7.2, -2.4], 2.8, 3.2),
  item('cardboardBoxClosed', 23, -3, 1, 1, 1),
];

/** Pausenhof: Außenmauer, Hofmauer mit Gittertor, Kriechloch und Leitern, Kletterturm, Fahrradschuppen. */
const yard: FzBox[] = [
  ...wall('mauer', 'z', [-28, 24], [-24.6, -24], 0, 4, [], SMOOTH),
  ...wall('mauer', 'z', [-28, 24], [24, 24.6], 0, 4, [], SMOOTH),
  ...wall('mauer', 'x', [-24.6, 24.6], [-28.6, -28], 0, 4, [], SMOOTH),
  ...wall('mauer', 'x', [-24.6, 24.6], [24, 24.6], 0, 4, [[-2, 2, 0, 3.2]], SMOOTH),
  // Hofmauer quer über den Hof.
  ...wall('mauer', 'x', [-24, 24], [10.5, 11.7], 0, 3.2, [[-12, -10.4, 0, 1], [-1.5, 1.5, 0, 2.6]], SMOOTH),
  // Kriechloch: länger als die Mauer.
  box('holz', [-12.4, -12, 9.3, 12.9], 0, 1.3, SMOOTH),
  box('holz', [-10.4, -10, 9.3, 12.9], 0, 1.3, SMOOTH),
  box('holz', [-12, -10.4, 9.3, 10.5], 1, 1.3),
  box('holz', [-12, -10.4, 11.7, 12.9], 1, 1.3),
  // Kletterturm: Westseite für den Wandlauf, Ostseite mit Leiter.
  box('turm', [14, 15, 14, 18], 0, 3.4, { run: true }),
  box('turm', [15, 18, 14, 18], 0, 3.4, SMOOTH),
  // Fahrradschuppen: von Norden und von Osten offen.
  ...wall('holz', 'x', [-22, -15], [15, 15.4], 0, 2.6, [[-21, -19, 0, 2.6]]),
  ...wall('holz', 'z', [15.4, 21], [-15.4, -15], 0, 2.6, [[17, 19, 0, 2.6]]),
  box('holz', [-22, -15, 21, 21.4], 0, 2.6),
  box('dach', [-22, -15, 15, 21.4], 2.6, 2.9),
  // Deckung: Hecken, Kisten, Tischtennisplatten.
  box('hecke', [-6, -3, 17, 18], 0, 1.6),
  box('hecke', [3, 6, 19, 20], 0, 1.6),
  box('hecke', [-18, -17, -1, 3], 0, 1.8),
  box('hecke', [17, 21, 4, 5], 0, 1.8),
  box('stein', [-14, -12, 5, 6.4], 0, 0.9),
  box('stein', [12, 14, 5, 6.4], 0, 0.9),
  item('cardboardBoxClosed', -22.8, 8, 1.4, 1.4, 1.4),
  item('cardboardBoxClosed', 22.6, 22.4, 1.6, 1.6, 1.6),
  item('cardboardBoxClosed', -8, -26.6, 1.4, 1.4, 1.4),
  box('hecke', [10, 11, -27.2, -24], 0, 1.8),
];

/** Spielgeräte, Bänke und Bäume: Deckung, Sichtschutz und Wege zum Klettern. */
const playground: FzBox[] = [
  // Klettergerüst im Westen: Plattform auf Pfosten (man kann darunter durch), Sprossenwand mit Leiter.
  box('geruest', [-20, -16.5, 4.5, 7.5], 2, 2.2),
  ...[[-20, 4.5], [-20, 7.2], [-16.8, 4.5], [-16.8, 7.2]].map(([x, z]) => box('pfosten', [x!, x! + 0.3, z!, z! + 0.3], 0, 2)),
  box('geruest', [-16.7, -16.5, 5.2, 6.8], 0, 2),
  box('holz', [-20, -19.8, 4.8, 7.2], 0, 1.2),
  // Trampolin im Hof: von hier trägt es über die Hofmauer.
  { ...box('matte', [3, 5, 8.2, 10.2], 0, 0.3), bounce: 13 },
  // Tischtennisplatten.
  box('platte', [13.6, 16.4, 7.2, 8.7], 0, 0.76),
  box('platte', [19, 21.8, 7.2, 8.7], 0, 0.76),
  // Bänke.
  bench(-23.2, -3, false),
  bench(-23.2, 2, false),
  bench(23.2, 3, false),
  bench(-6, 9.7),
  bench(12.5, -1.4),
  bench(-4, 14),
  bench(7.2, 9.7),
  // Fahrradständer neben dem Schuppen.
  ...[19.6, 20.6, 21.6].map((z) => piece('platformer-kit', 'fence-straight', -13, z, 2, 0.16, 0.7)),
  // Skaterkasten.
  piece('mini-skate', 'obstacle-box', 20, -0.4, 2.4, 1.2, 0.5),
  // Bäume.
  ...tree(-13.5, 1.5),
  ...tree(12.5, 2.5),
  ...tree(21.5, 2),
  ...tree(-20, 22),
  ...tree(5.5, 22),
  ...tree(21.5, 21),
  ...tree(-12, -26),
  ...tree(-2.8, 7.4),
  // Container und Kisten: Deckung mit Stufen zum Hinaufspringen.
  piece('watercraft-kit', 'cargo-container-a', -6.5, 21, 2.2, 4, 2.2),
  crate(-4.9, 21, 1),
  piece('watercraft-kit', 'cargo-container-b', 10, 20.5, 2.2, 4, 2.2),
  crate(8.4, 20.5, 1),
  crate(-21.8, 13, 1.2),
  crate(-21.8, 14.2, 1.2),
  crate(21, 13.2, 1.2),
  piece('watercraft-kit', 'cargo-container-a', 16, -26, 2.2, 3.6, 2),
  crate(-1.5, -26.8, 1.2),
];

const solids = [...ground, ...cellar, ...house, ...furniture, ...gym, ...yard, ...playground];

export const SCHULE: FzMap = {
  id: 'schule',
  name: 'Schule',
  playMs: 240_000,
  bounds: { min: [-25, -5, -29], max: [25, 20, 30] },
  solids,
  spawns: Array.from({ length: 32 }, (_, i): Vec3 => [-10.5 + (i % 8) * 3, 0, [0, 1.8, 3.8, 5.6][Math.floor(i / 8)]!]),
  seals: [
    { id: 'dach', pos: [-14, 8, -12] },
    { id: 'empore', pos: [15, 3.6, -19.5] },
    { id: 'keller', pos: [-10, -3.6, -18.5] },
    { id: 'musik', pos: [-15, 4, -17] },
  ],
  exit: { pos: [0, 0, 27], radius: 1.6, gate: box('gatter', [-2, 2, 24.05, 24.55], 0, 3.2), lift: true },
  winches: [
    { id: 'turm', name: 'Winde auf dem Kletterturm', pos: [16, 3.4, 16], radius: 1.1 },
    { id: 'fahrrad', name: 'Winde im Fahrradschuppen', pos: [-18, 0, 18], radius: 1.1 },
  ],
  doors: [
    // Zeitschalter: eine Platte je Seite, danach bleibt das Gitter kurz offen.
    { id: 'gittertor', box: box('gatter', [-1.5, 1.5, 10.95, 11.25], 0, 2.6), plate: { pos: [-7.5, 0, 8.5], radius: 0.9 }, back: { pos: [6, 0, 13.5], radius: 0.9 }, holdMs: 6000, lift: true },
    // Trittplatte: nur offen, solange jemand darauf steht.
    { id: 'geraete', box: box('gatter', [18.85, 19.15, -5.6, -3.8], 0, 2.6), plate: { pos: [15.5, 0, -4.7], radius: 0.9 }, lift: true },
  ],
  power: { pos: [-6.8, 0, -7.4], radius: 1.6, darkMs: 25_000, cooldownMs: 35_000 },
  lifts: [{ id: 'aufzug', box: box('aufzug', [5.4, 7.4, -21.4, -19.4], 0, 0.2), top: 7.8, periodMs: 12_000 }],
  secrets: [
    // Schrank in Klassenraum B in den Heizungskeller.
    { id: 'schrank', a: [-8, 0, -20.4], b: [-17.8, -3.6, -14.2] },
    // Lose Bretter hinter dem Sprungkasten auf den Hof.
    { id: 'bretter', a: [22.4, 0, -12], b: [-22.4, 0, 5] },
  ],
  traces: [
    { id: 'schacht', box: box('', [-7.6, -4.4, -17.6, -16.2], -3.7, -2.6), noise: 'duct' },
    { id: 'kriechloch', box: box('', [-12, -10.4, 10.4, 11.8], -0.1, 1), noise: 'duct' },
    { id: 'klappe', box: box('', [21, 22.4, -7.3, -6.7], -0.1, 1), noise: 'duct' },
    { id: 'trampolin', box: box('', [16, 18, -15.6, -13.6], 0.2, 1.6), noise: 'spring' },
    { id: 'hoftrampolin', box: box('', [3, 5, 8.2, 10.2], 0.2, 1.6), noise: 'spring' },
    { id: 'dachziegel', box: box('', [-20, 8, -22, -2], 7.9, 11), noise: 'tiles' },
  ],
  ladders: [
    // Kohlenschacht (Klassenraum A) und Luke im Treppenhaus in den Keller.
    ladder([-18.6, -18.3], [1, 0, 0], -3.6, 0.2),
    ladder([4.4, -17.3], [-1, 0, 0], -3.6, 0.2),
    // Feuerleiter aufs Dach und Balkonleiter zum Musikraum.
    ladder([-20, -6], [-1, 0, 0], 0, 8.2),
    ladder([-15, -22], [0, 0, -1], 0, 4.2),
    // Dachluken aus Flur und Musikraum.
    ladder([-18.6, -11.3], [1, 0, 0], 4, 8.2),
    ladder([-12.6, -19.3], [1, 0, 0], 4, 8.2),
    // Empore.
    ladder([22, -17], [0, 0, 1], 0, 3.8),
    // Hofmauer, von beiden Seiten.
    ladder([9, 11.7], [0, 0, 1], 0, 3.4),
    ladder([9, 10.5], [0, 0, -1], 0, 3.4),
    // Kletterturm.
    ladder([18, 16], [1, 0, 0], 0, 3.6),
    // Sprossenwand des Klettergerüsts.
    ladder([-16.5, 6], [1, 0, 0], 0, 2.4),
  ],
  crawls: [box('', [-12, -10.4, 8.9, 13.3], 0, 1), box('', [-8.3, -3.7, -17.6, -16.2], -3.6, -2.6), box('', [21, 22.4, -7.9, -6.1], 0, 1)],
  barriers: [
    box('grenze', [-25.2, -24.6, -29, 30], 4, 22, SMOOTH),
    box('grenze', [24.6, 25.2, -29, 30], 4, 22, SMOOTH),
    box('grenze', [-25, 25, -29.2, -28.6], 4, 22, SMOOTH),
    box('grenze', [-25, 25, 29.4, 30], 0, 22, SMOOTH),
    box('grenze', [-25.2, -24, 24, 30], 0, 22, SMOOTH),
    box('grenze', [24, 25.2, 24, 30], 0, 22, SMOOTH),
    box('grenze', [-24.6, -2, 24, 24.6], 4, 22, SMOOTH),
    box('grenze', [2, 24.6, 24, 24.6], 4, 22, SMOOTH),
  ],
};
