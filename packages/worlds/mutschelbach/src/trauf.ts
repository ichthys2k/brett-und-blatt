/*
 * Probe „Albtrauf“: das Profil der Schichtstufe (flacher Hangfuß, steiler Oberhang, Felskranz aus Weißem Jura,
 * ebene Hochfläche) mit gebuchteter Kante. Rein, ohne three und DOM.
 */
import { albwegDistance } from './geo/ferne';
import { BERGE } from './geo/heimat';
import { landwegDistance } from './geo/kranz';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { inOrtschaft } from './geo/ortschaften';
import { flussDistance } from './geo/heimat';
import { imStausee, seewegAbstand } from './geo/stausee';
import { hochwegDistance } from './geo/hochalb';
import { albSteige, felsFrei, kanteAb, kantenAbstand, steigAnteil, traufAnteil, traufKante } from './geo/trauf';
import { abdachung, aufFlaechenalb, suedAbstand } from './geo/suedkante';
import { valueNoise } from './rng';
import { ganz } from './bauplan';

/* Die Höhen der Stufe stehen in `geo/trauf.ts`. */
export { TRAUF_H, felsFrei, kanteAb, kantenAbstand, inDerAlb, steigAnteil, traufAnteil, traufKante, traufProfil } from './geo/trauf';

export interface Krone {
  x: number;
  z: number;
  /** Halbmesser und Farbe (0..1) der Baumkrone. */
  r: number;
  farbe: number;
  /** Nadelbaum (spitz) statt Buche. */
  nadel: boolean;
}

export interface Fels {
  x: number;
  z: number;
  breite: number;
  hoehe: number;
  dreh: number;
  variante: number;
  /** Richtung aus der Wand hinaus ins Tal (Länge 1). */
  vor: readonly [x: number, z: number];
}

/** Ab hier nach Osten gilt die neue Landschaft ganz; westlich davon bleibt der alte Trauf. */
const NEU_AB = -700;

/** Kante, vor der ein Ort am Trauf steht. */
const stelle = (x: number, vonZ: number) => ({ x, kante: Math.round(NEUE_LANDSCHAFT ? kanteAb(x, vonZ) : traufKante(x)) });

/** Orte am Albtrauf (`felsen/landmarken.ts`) in der geltenden Landschaft. */
type Stelle = { readonly x: number; readonly kante: number };
type Punkt = readonly [x: number, z: number];
export const TRAUF_STELLEN: Readonly<Record<'treppe' | 'aussichtWest' | 'aussichtOst', Stelle> & Record<'steinbruch' | 'quader' | 'spalt' | 'mauerA' | 'mauerB' | 'obst', Punkt>> = NEUE_LANDSCHAFT
  ? { steinbruch: [750, 214], quader: [712, 204], treppe: stelle(610, 260), aussichtWest: stelle(495, 340), aussichtOst: stelle(925, -230), spalt: [390, 640], mauerA: [-626, 744], mauerB: [-606, 757], obst: [-668, 764] }
  : { steinbruch: [-460, 898], quader: [-492, 884], treppe: stelle(-430, 0), aussichtWest: stelle(-510, 0), aussichtOst: stelle(540, 0), spalt: [-360, 828], mauerA: [-626, 744], mauerB: [-606, 757], obst: [-668, 764] };

/** Hier stehen Gebäude, Bahn und Aufstieg unter dem Schlösschen: nichts hinstellen. */
/** Lichtungen um Spaltfels, Steinbruch, Mauern und Obstwiese (`felsen/landmarken.ts`): x, z, Halbmesser. */
const LICHTUNGEN: readonly (readonly [number, number, number])[] = NEUE_LANDSCHAFT
  ? [
      [TRAUF_STELLEN.spalt[0], TRAUF_STELLEN.spalt[1] - 16, 34],
      [TRAUF_STELLEN.steinbruch[0], TRAUF_STELLEN.steinbruch[1] - 18, 46],
      ...[TRAUF_STELLEN.aussichtWest, TRAUF_STELLEN.aussichtOst].flatMap(({ x, kante }) => [[x, kante + 8, 24], [x, kante - 31, 20]] as const),
    ]
  : [[-360, 812, 34], [-460, 880, 46], [-615, 748, 30], [-510, 979, 24], [-510, 940, 20], [540, 1107, 24], [540, 1068, 20]];
const lichtungAbstand = (x: number, z: number): number => Math.min(...LICHTUNGEN.map(([cx, cz, r]) => Math.hypot(x - cx, z - cz) - r));
const belegt = (x: number, z: number): boolean => (x > 140 && x < 385 && z > 900 && z < 1130) || lichtungAbstand(x, z) < 0;

/** Der Buchenwald an den Hängen: eine Krone je Rasterfeld, verwürfelt. */
export function traufWald(raster = 6.2): Krone[] {
  return ganz(waldSuche(raster));
}

/** Wie `traufWald`, aber mit Halt nach jeder Rasterspalte, für den Bau in Häppchen (`ui/spaeter.ts`). */
export function* waldSuche(raster = 6.2): Generator<void, Krone[]> {
  const groesse = raster / 6.2;
  const out: Krone[] = [];
  const setze = (i: number, j: number, x: number, z: number) => {
    const w = (k: number) => valueNoise(k, i * 7.31, j * 5.17, 1);
    const [px, pz] = [x + (w(91) - 0.5) * raster, z + (w(92) - 0.5) * raster];
    if (belegt(px, pz) || albwegDistance(px, pz) < 9) return;
    // Der Steig selbst bleibt frei.
    if (steigAnteil(px) > 0.85) return;
    // Waldwiesen und Schneisen.
    const wiese = valueNoise(93, px, pz, 55);
    if (wiese > 0.78) return;
    // Waldrand: Zu Wiesen, Lichtungen und zum Hangfuß hin werden die Bäume kleiner, außen stehen nur Büsche.
    const rand = Math.max(0.35, Math.min(1, (0.75 - wiese) / 0.15, lichtungAbstand(px, pz) / 16, (pz - traufKante(px) + 128) / 34));
    if (wiese > 0.73 && w(99) > 0.5) return;
    out.push({ x: px, z: pz, r: (3.1 + w(94) * 1.9) * groesse * rand, farbe: valueNoise(95, px, pz, 34) * 0.6 + w(96) * 0.4, nadel: valueNoise(97, px, pz, 80) > 0.64 && w(98) > 0.35 });
  };
  for (let i = 0; i * raster < (NEUE_LANDSCHAFT ? NEU_AB + 900 : 1800); i += 1) {
    const x = -900 + i * raster;
    const kante = traufKante(x);
    for (let j = 0; j * raster < 240; j += 1) {
      const d = -120 + j * raster;
      // Hang unter dem Fels und ein Waldsaum auf der Hochfläche; die Felswand bleibt frei.
      if ((d < -19 && valueNoise(99, x, d, 24) < 0.35 + (d + 120) / 80) || (d >= -19 && d <= 1 && !felsFrei(x, kante)) || (d > 1 && d < 90)) setze(i, j, x, kante + d);
    }
    yield;
  }
  if (NEUE_LANDSCHAFT) out.push(...(yield* albWald(raster * 1.6)));
  for (const [n, b] of BERGE.entries()) {
    // Der Roßberg der neuen Landschaft steht auf der Hochfläche und trägt deren Wald.
    if (NEUE_LANDSCHAFT && n === 1) continue;
    for (let i = 0; i * raster < 2 * b.r; i += 1) {
      for (let j = 0; j * raster < 2 * b.r; j += 1) {
        const [x, z] = [b.x - b.r + i * raster, b.z - b.r + j * raster];
        const d = Math.hypot(x - b.x, z - b.z);
        if (d > b.kuppe + 8 && d < b.r * 0.82) setze(i + 1000 * (n + 1), j, x, z);
      }
      yield;
    }
  }
  return out;
}

/** Feld, in dem die Kante der neuen Alb liegt. */
const ALB_FELD = { x0: NEU_AB, z0: -270, x1: 1260, z1: 1780 } as const;

/** Bleibt hier an der neuen Alb alles frei: Orte, Wege, Flüsse, Lichtungen? */
const amWeg = (x: number, z: number): boolean => belegt(x, z) || inOrtschaft(x, z, 5) || albwegDistance(x, z) < 9 || landwegDistance(x, z) < 9 || hochwegDistance(x, z) < 9 || seewegAbstand(x, z) < 7 || imStausee(x, z, 4) || flussDistance(x, z) < 14;

/** Hangwald der neuen Alb und ein Saum oben an der Kante, eine Krone je Rasterfeld. */
function* albWald(raster: number): Generator<void, Krone[]> {
  const out: Krone[] = [];
  const { x0, z0, x1, z1 } = ALB_FELD;
  for (let i = 0; x0 + i * raster < x1; i += 1) {
    for (let j = 0; z0 + j * raster < z1; j += 1) {
      const w = (k: number) => valueNoise(k, i * 7.31, j * 5.17, 1);
      const [x, z] = [x0 + (i + w(91) - 0.5) * raster, z0 + (j + w(92) - 0.5) * raster];
      const d = kantenAbstand(x, z);
      // Nach Süden läuft die Alb ohne Hang zur Donau aus: Dort stehen Felder und Auwald (`biome/uebergang.ts`).
      if (suedAbstand(x, z) < d + 1 || aufFlaechenalb(x, z)) continue;
      if (d < -84 || d > 34 || Math.hypot(x, z) > 1130 + 400 * Math.max(0, z / 1000)) continue;
      // Die Felswand bleibt frei, die Steigen auch.
      if ((d > -19 && d < 2 && felsFrei(x, z)) || albSteige(x, z) > 0.85) continue;
      if (d < -40 && valueNoise(99, x, z, 24) > 1.25 + (d + 40) / 50) continue;
      const wiese = valueNoise(93, x, z, 55);
      if (wiese > 0.74 || amWeg(x, z)) continue;
      const rand = Math.max(0.4, Math.min(1, (0.75 - wiese) / 0.15, lichtungAbstand(x, z) / 16, (d + 92) / 30));
      // Oben auf der Alb stehen mehr Fichten als am Hang.
      const nadel = valueNoise(97, x, z, 80) > (d > 0 ? 0.45 : 0.68) && w(98) > 0.35;
      out.push({ x, z, r: (3.1 + w(94) * 1.9) * (raster / 6.6) * rand, farbe: valueNoise(95, x, z, 34) * 0.6 + w(96) * 0.4, nadel });
    }
    yield;
  }
  return out;
}

/** Felskranz der neuen Alb: Nadeln dicht vor der Kante, der Wand zugedreht. */
function* albFelsen(): Generator<void, Fels[]> {
  const out: Fels[] = [];
  const schritt = 9;
  const { x0, z0, x1, z1 } = ALB_FELD;
  for (let i = 0; x0 + i * schritt < x1; i += 1) {
    for (let j = 0; z0 + j * schritt < z1; j += 1) {
      const w = (k: number) => valueNoise(k, i * 3.77, j * 4.13, 1);
      let [x, z] = [x0 + (i + (w(71) - 0.5) * 0.5) * schritt, z0 + (j + (w(73) - 0.5) * 0.5) * schritt];
      if (Math.abs(kantenAbstand(x, z) + 10) > 5) continue;
      const [gx, gz] = [kantenAbstand(x + 4, z) - kantenAbstand(x - 4, z), kantenAbstand(x, z + 4) - kantenAbstand(x, z - 4)];
      const lang = Math.hypot(gx, gz);
      if (lang < 3 || !felsFrei(x, z)) continue;
      const vor = [-gx / lang, -gz / lang] as const;
      // Genau auf den Fuß der Wand schieben.
      const ab = (kantenAbstand(x, z) + 11) * (8 / lang);
      [x, z] = [x + vor[0] * ab, z + vor[1] * ab];
      // Wo die Alb sanft ausläuft (zur Donau und im Südosten), gibt es keine Wand.
      if (abdachung(x, z) < 0.8 || (z > 1200 && Math.hypot(x, z) > 1090)) continue;
      if (amWeg(x, z) || Math.hypot(x, z) > 1120 + 400 * Math.max(0, z / 1000)) continue;
      out.push({ x, z, breite: 9 + w(74) * 7, hoehe: 10 + w(75) * 13, dreh: Math.atan2(-vor[0], -vor[1]) + (w(76) - 0.5) * 0.5, variante: (i + j * 3) % 4, vor });
    }
    yield;
  }
  return out;
}

/** Felsnadeln und Bänke entlang der Kante, mit Lücken: der Kranz aus Weißem Jura. */
export function traufFelsen(): readonly Fels[] {
  // Felsen, Schutt und Schotter fragen beim Laden nacheinander; die Suche entlang der Kante ist teuer.
  return (felsen ??= ganz(sucheFelsen()));
}

/** Sucht den Felskranz in Häppchen und merkt ihn; danach liefert `traufFelsen` ihn sofort. */
export function* felsenSuche(): Generator<void, readonly Fels[]> {
  return (felsen ??= yield* sucheFelsen());
}

let felsen: readonly Fels[] | null = null;

function* sucheFelsen(): Generator<void, Fels[]> {
  const out: Fels[] = [];
  if (NEUE_LANDSCHAFT) out.push(...(yield* albFelsen()));
  for (let i = 0; i < 200; i += 1) {
    const w = (k: number) => valueNoise(k, i * 3.77, 11, 1);
    const x = -900 + i * 9 + (w(71) - 0.5) * 5;
    if (NEUE_LANDSCHAFT && x > NEU_AB) break;
    // Felsen stehen in Gruppen, vor allem an den Spornen.
    if (!felsFrei(x, traufKante(x))) continue;
    const z = traufKante(x) - 12 + (w(73) - 0.5) * 6;
    if (belegt(x, z) || traufAnteil(x, z) < 0.6) continue;
    out.push({ x, z, breite: 9 + w(74) * 8, hoehe: 11 + w(75) * 15, dreh: (w(76) - 0.5) * 0.7, variante: i % 4, vor: [0, -1] });
  }
  return out;
}

/** Buchenlaub nach Monat (0 = Januar): Winter graubraun, Frühling hell, Sommer satt, Herbst bunt; `dicht` schrumpft die Kronen. */
export function laubNachMonat(monat: number): { farben: readonly string[]; dicht: number } {
  if (monat <= 1 || monat === 11) return { farben: ['#93826f', '#a2907a', '#b09c83', '#887d70', '#bd9566'], dicht: 0.84 };
  if (monat === 2) return { farben: ['#8f8062', '#9b906c', '#8c9658', '#a89878', '#9dac60'], dicht: 0.88 };
  if (monat <= 4) return { farben: ['#4f8a35', '#66a03d', '#7cb247', '#8fbe52', '#a3c65e'], dicht: 1 };
  if (monat <= 7) return { farben: ['#2f5426', '#3b6a2c', '#4a7c31', '#5b8a37', '#6d8f34'], dicht: 1 };
  if (monat === 8) return { farben: ['#3f6229', '#557730', '#718532', '#8f8c34', '#a58a32'], dicht: 1 };
  return { farben: ['#8a3f1f', '#b0601f', '#c98a26', '#9a7a2a', '#556b2c'], dicht: 0.96 };
}

export interface Schutt {
  x: number;
  z: number;
  r: number;
  dreh: number;
}

/** Schutthalde: helle Brocken am Fuß der Felswände, oben dichter und größer. */
export function traufSchutt(): Schutt[] {
  const out: Schutt[] = [];
  let i = 0;
  for (const f of traufFelsen()) {
    for (let k = 0; k < 7; k += 1) {
      i += 1;
      const w = (s: number) => Math.abs(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1;
      const ab = 3 + w(1) * w(1) * 22;
      const quer = (w(2) - 0.5) * f.breite * 1.4;
      out.push({ x: f.x + f.vor[0] * ab - f.vor[1] * quer, z: f.z + f.vor[1] * ab + f.vor[0] * quer, r: (0.5 + w(3) * 1.3) * (1 - ab / 45), dreh: w(4) * Math.PI * 2 });
    }
  }
  return out;
}

/** Schotter: feines Geröll unter manchen Wänden, auf der Sohle des Steinbruchs und beiderseits der Steintreppe. */
export function traufSchotter(): Schutt[] {
  const out: Schutt[] = [];
  let i = 0;
  const w = (s: number) => Math.abs(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1;
  const streue = (n: number, ort: () => readonly [number, number]) => {
    for (let k = 0; k < n; k += 1) {
      i += 1;
      const [x, z] = ort();
      out.push({ x, z, r: 0.12 + w(3) * w(3) * 0.3, dreh: w(4) * Math.PI * 2 });
    }
  };
  // Schuttfächer: nach unten breiter.
  traufFelsen().forEach((f, n) => {
    if (n % 3 === 0) streue(36, () => { const t = w(1); const [ab, quer] = [8 + t * 30, (w(2) - 0.5) * (3 + t * 14)]; return [f.x + f.vor[0] * ab - f.vor[1] * quer, f.z + f.vor[1] * ab + f.vor[0] * quer]; });
  });
  const { steinbruch, treppe } = TRAUF_STELLEN;
  streue(260, () => { const [a, t] = [w(1) * Math.PI * 2, Math.sqrt(w(2))]; return [steinbruch[0] + Math.cos(a) * t * 14, steinbruch[1] - 9 + Math.sin(a) * t * 9]; });
  const kante = treppe.kante;
  streue(160, () => [treppe.x + (w(1) < 0.5 ? -1 : 1) * (1.6 + w(2) * 2.6), kante - 112 + w(5) * 108]);
  return out;
}

/** Ein Stück Walddach: So groß ist ein Feld und so weit liegen seine Punkte auseinander (Meter). */
export const DACH_FELD = 400;
const DACH_RASTER = 13;

export interface Walddach {
  positions: Float32Array;
  /** Je Punkt die Krone, deren Farbe er trägt (Stelle in der übergebenen Liste). */
  krone: Uint32Array;
  indices: Uint32Array;
  /** Je Punkt: heller oder dunkler (um 1). */
  hell: Float32Array;
  /** Je Punkt die Kronen unter ihm (Stellen in der Liste): fallen sie, sinkt er ein. Leer = über keinem Baum. */
  unter: (readonly number[])[];
}

/**
 * Der Wald aus der Ferne: statt einzelner Bäume eine buckelige Fläche in Höhe der Kronen, je Feld ein Netz. Wo kein Baum
 * steht, taucht sie in den Boden. Etwa ein Dreißigstel der Dreiecke der Bäume. `welle`: weich und unregelmäßig (Punkte
 * versetzt, welliger Rand, gefleckt); `teile` = 2 viertelt jedes Viereck und wölbt einzelne Kronen heraus.
 */
export function waldDach(kronen: readonly Krone[], y: (x: number, z: number) => number, welle = false, teile: 1 | 2 = 1): Walddach[] {
  return ganz(dachBau(kronen, y, welle, teile));
}

const KEINE_KRONEN: readonly number[] = [];

export function* dachBau(kronen: readonly Krone[], y: (x: number, z: number) => number, welle = false, teile: 1 | 2 = 1): Generator<void, Walddach[]> {
  const s = DACH_RASTER;
  // Je Rasterpunkt die höchste Krone in seiner Umgebung, und alle dort.
  const punkte = new Map<string, number>();
  const alle = new Map<string, number[]>();
  kronen.forEach((k, n) => {
    const key = `${Math.round(k.x / s)},${Math.round(k.z / s)}`;
    const da = punkte.get(key);
    if (da === undefined || kronen[da]!.r < k.r) punkte.set(key, n);
    const liste = alle.get(key);
    if (liste) liste.push(n);
    else alle.set(key, [n]);
  });
  /** Fester Zufall −0,5..0,5 je Punkt. */
  const w = (u: number, v: number, nr: number): number => valueNoise(nr, u * 7.31, v * 5.17, 1) - 0.5;
  /** Punkt des groben Rasters: Lage und ob Wald darunter steht. */
  const grob = (u: number, v: number) => {
    const e = `${u},${v}`;
    const n = punkte.get(e);
    const k = n === undefined ? null : kronen[n]!;
    let [x, z] = [k ? (k.x + u * s) / 2 : u * s, k ? (k.z + v * s) / 2 : v * s];
    if (welle) {
      // Leere Punkte bilden den Rand: Sie wandern weit, damit er sich wellt.
      const weit = k ? 3 : 10;
      x += w(u, v, 61) * weit;
      z += w(u, v, 62) * weit;
    }
    return { x, z, hoch: y(x, z) + (k ? k.r * (k.nadel ? 2.6 : 1.9) * (welle ? 1 + w(u, v, 63) * 0.3 : 1) : -1.5), n, liste: alle.get(e) ?? KEINE_KRONEN };
  };
  const felder = new Map<string, { ecken: Map<string, number>; pos: number[]; krone: number[]; indices: number[]; hell: number[]; unter: (readonly number[])[] }>();
  const gesehen = new Set<string>();
  let zahl = 0;
  for (const key of punkte.keys()) {
    if ((zahl += 1) % 64 === 0) yield;
    const [i, j] = key.split(',').map(Number) as [number, number];
    // Alle vier Vierecke um den Punkt, jedes einmal.
    for (const [a, b] of [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]] as const) {
      const viereck = `${a},${b}`;
      if (gesehen.has(viereck)) continue;
      gesehen.add(viereck);
      const feldKey = `${Math.floor((a * s) / DACH_FELD)},${Math.floor((b * s) / DACH_FELD)}`;
      let feld = felder.get(feldKey);
      if (!feld) felder.set(feldKey, (feld = { ecken: new Map(), pos: [], krone: [], indices: [], hell: [], unter: [] }));
      const { ecken, pos, krone, indices, hell, unter } = feld;
      const vier = [grob(a, b), grob(a + 1, b), grob(a, b + 1), grob(a + 1, b + 1)] as const;
      /** Punkt `(p, q)` von `teile` im Viereck; Punkte auf gemeinsamen Kanten sind dieselben. */
      const ecke = (p: number, q: number): number => {
        const [u, v] = [a * teile + p, b * teile + q];
        const e = `${u},${v}`;
        const da = ecken.get(e);
        if (da !== undefined) return da;
        const [tp, tq] = [p / teile, q / teile];
        const anteile = [(1 - tp) * (1 - tq), tp * (1 - tq), (1 - tp) * tq, tp * tq];
        let [x, z, h] = [0, 0, 0];
        let naechste = vier[0];
        let groesste = -1;
        vier.forEach((g, c) => {
          x += g.x * anteile[c]!;
          z += g.z * anteile[c]!;
          h += g.hoch * anteile[c]!;
          const gewicht = anteile[c]! + (g.n === undefined ? 0 : 0.001);
          if (anteile[c]! > 0 && gewicht > groesste) [groesste, naechste] = [gewicht, g];
        });
        const mitte = (teile > 1 && (u % teile !== 0 || v % teile !== 0));
        if (mitte) {
          const rand = vier.some((g, c) => anteile[c]! > 0 && g.n === undefined);
          x += w(u, v, 64) * (rand ? 7 : 3);
          z += w(u, v, 65) * (rand ? 7 : 3);
          // Einzelne Kronen wölben sich heraus, dazwischen Senken.
          h += rand ? w(u, v, 66) * 3 : w(u, v, 66) * 4 + 1.1;
        }
        pos.push(x, h, z);
        krone.push(naechste.n ?? punkte.get(key)!);
        unter.push(naechste.liste);
        hell.push(welle ? 1 + w(u, v, 67) * 0.4 + (mitte ? 0.07 : -0.03) : 1);
        ecken.set(e, krone.length - 1);
        return krone.length - 1;
      };
      for (let p0 = 0; p0 < teile; p0 += 1) {
        for (let q0 = 0; q0 < teile; q0 += 1) {
          const [p, q, r, t] = [ecke(p0, q0), ecke(p0 + 1, q0), ecke(p0, q0 + 1), ecke(p0 + 1, q0 + 1)];
          indices.push(p, r, q, q, r, t);
        }
      }
    }
  }
  return [...felder.values()].map((f) => ({ positions: Float32Array.from(f.pos), krone: Uint32Array.from(f.krone), indices: Uint32Array.from(f.indices), hell: Float32Array.from(f.hell), unter: f.unter }));
}
