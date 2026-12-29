import { mitAlbtrauf } from './albtrauf';
import { BRUECKEN } from './bruecken';
import { linienAbstand } from '../linie';
import { ACHALM, ACHALM_TOP, BERGE, DONAU_BREITER, donauDistance, echazDistance, NECKAR_BREITER, ermsDistance, AMMER_OBERLAUF, flussDistance, FURTEN, neckarDistance, traufZ } from './heimat';
import { fernHoehe } from './ferne';
import { bergHoehe, gebirgsHoehe } from './hochalb';
import { baueBahn, bettHoehe, graber, type Bahn } from './schlittenbahn';
import { ebneOrtschaften, mitMuehlkanal } from './ortschaften';
import { seedNumber, valueNoise } from '../rng';
import { mitBodensee } from './bodensee';
import { mitSchlucht } from './schlucht';
import { mitTafelbergen } from './tafelberge';
import { mitDuenen } from './sandsturm';
import { mitKueste } from './kranz';
import { STADT_R, WELT_SEED } from '../spec';
import { NEUE_LANDSCHAFT } from './landschaft';
import { ALB_FUSS, albGilt, albProfil, kantenAbstand, traufAnteil, traufKante, traufProfil } from './trauf';
import { abdachung, kuppenAnteil, trockental } from './suedkante';
import { stauseeHoehe } from './stausee';
import { tuebingenHoehe } from './tuebingen';

/*
 * Relief von Mutschelland: eine einzige, reine Höhenfunktion `groundY(x, z)` (Meter, ohne three und DOM). Aus ihr kommen
 * das Gelände-Netz der Bühne, die Fußhöhe der Figuren, die Platzierung von Bäumen und Wahrzeichen und die Steigungsgrenze.
 * Sie hängt nur vom Seed ab und ist auf allen Geräten gleich; übertragen wird nichts.
 *
 * Aufbau: sanfte Hügel im Umland, Planierung unter der Stadt (Höhe 0), Achalm als Kegel mit ebener Kuppe für die Burg,
 * Georgenberg und Roßberg, Albtrauf als Bergkette im Süden, Echaz und Neckar als schwimmbar tiefe Flussbetten (Brücken aus `bruecke.ts`),
 * verrauschte Küste. Außerhalb der Heimat liegen die fernen Länder und die Grate dazwischen (`ferne.ts`, `kranz.ts`).
 */

/**
 * Fassung der Höhenfunktion. Jede Änderung an einer Höhe erhöht sie (`test/hoehenfassung.test.ts` passt darauf auf), weil
 * das Abbaugelände beim Erschließen Höhen festschreibt (`docs/spiele/gelaende-vertrag.md`).
 */
export const HEIGHT_VERSION: number = NEUE_LANDSCHAFT ? 10 : 1;

/** Höhe der ebenen Kuppe der Achalm (trägt die Burg, `wahrzeichen.ts`). */
export const ACHALM_KUPPE = ACHALM_TOP * 0.8;
/** Halbe Breite der Kuppe, Radius des ganzen Kegels. */
const KUPPE_R = 24;
const KEGEL_R = 150;
/** Größte begehbare Steigung (Höhe je Meter Weg, 1 = 45°). */
export const MAX_STEIGUNG = 1;
/** Wasserspiegel der Echaz. */
export const WASSER_Y = -0.45;
/** Höhe, von der aus die Ufer weich ansteigen (3 bis 15 m neben der Flusslinie). */
const UFER_Y = -1.2;
/** Sohle der Echaz: gut 2 m unter dem Spiegel, zum Schwimmen und Tauchen (#2249). */
export const BETT_Y = -2.6;

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export interface Relief {
  /** Höhe des Bodens bei `(x, z)` in Metern. */
  y(x: number, z: number): number;
  /** Steigung (Höhe je Meter) bei `(x, z)`, größte Richtung. */
  steigung(x: number, z: number): number;
  /** Vom Welt-Editor überschriebene Bodenart bei `(x, z)` (Terraforming) oder `null`. */
  boden?(x: number, z: number): 'wiese' | 'acker' | 'sand' | 'fels' | 'weg' | null;
  /** Hat das Rechteck (Meter) bearbeitetes Gelände? Dort baut die Bühne ein feineres Netz. */
  bearbeitet?(x0: number, z0: number, x1: number, z1: number): boolean;
  /** Zählt Änderungen; ändert sie sich, baut die Bühne das Gelände neu. */
  version?: number;
  /** Stand der jüngsten Änderung im Rechteck; damit baut die Bühne nur betroffene Kacheln neu. */
  stand?(x0: number, z0: number, x1: number, z1: number): number;
  /** Abbaugelände (`../abbau.ts`): Nur in offenen Gebieten weicht `y` vom Grundgelände ab. */
  abbau?: Abbau;
}

/** Was Bühne und Physik über offene Abbaugebiete wissen müssen; Kacheln haben 64 m wie das Geländenetz. */
export interface Abbau {
  /** Das Gelände ohne Abbau. Bodenarten und Farben unberührter Stellen kommen immer von hier. */
  grund: Relief;
  /** Liegt die Kachel in einem offenen Gebiet? */
  offen(tx: number, tz: number): boolean;
  /** Ändert sich mit jeder Änderung in der Kachel; 0 außerhalb der Gebiete. */
  stand(tx: number, tz: number): number;
  /** Freigelegter oder geschütteter Stoff am nächsten Rasterpunkt, `null` = unberührt. `hart`: gewachsener Fels statt Erde. */
  stoff(x: number, z: number): { farbe: readonly [number, number, number]; hart: boolean; grown?: number | undefined } | null;
}

/** Sanfte Hügel; im Tal bleibt der Boden knapp über dem Wasserspiegel (keine Tümpel außerhalb der Flüsse). */
const vorland = (seed: number, x: number, z: number): number => 18 * smooth(0.45, 0.85, valueNoise(seed + 21, x, z, 260)) + (valueNoise(seed + 22, x, z, 70) - 0.5) * 2 + 0.9;

/** Sanfte Hügel samt Albtrauf, noch ohne Einzelberge. */
function grundHuegel(seed: number, x: number, z: number): number {
  let h = vorland(seed, x, z);
  // Albtrauf: Anstieg nach Süden mit rauer Kante.
  const t = traufZ(x);
  const s = smooth(t - 120, t + 100, z);
  h += s * (90 + (valueNoise(seed + 23, x, z, 60) - 0.5) * 24);
  return h;
}

/** Mischt in `h` einen Kegel mit ebener Kuppe der Höhe `hoehe`. */
function kegel(h: number, d: number, kuppe: number, radius: number, hoehe: number): number {
  const w = 1 - smooth(kuppe, radius, d);
  return h * (1 - w) + hoehe * w;
}

/** Legt die Schichtstufe des Albtraufs in die weiche Welle `h`, soweit `traufAnteil` das zulässt. */
function mitStufe(seed: number, x: number, z: number, h: number): number {
  const a = traufAnteil(x, z);
  if (a <= 0) return h;
  const d = z - traufKante(x);
  // Die sanften Hügel davor laufen zur Stufe hin aus, oben ist die Alb fast eben.
  const davor = h - smooth(traufZ(x) - 120, traufZ(x) + 100, z) * (90 + (valueNoise(seed + 23, x, z, 60) - 0.5) * 24);
  const stufe = davor * (1 - smooth(-150, -10, d)) + traufProfil(x, d) + smooth(-10, 40, d) * (valueNoise(seed + 23, x, z, 60) - 0.5) * 7;
  return h + (stufe - h) * a;
}

/** Vorland und Albhochfläche der neuen Landschaft statt der Kette im Süden (im Westen geht sie in die alte Form über). */
function mitHochflaeche(seed: number, x: number, z: number): number {
  const w = albGilt(x, z);
  // Zur Hochalb hin senkt sich auch die alte Form mit zur Donau.
  const alt = w < 1 ? mitStufe(seed, x, z, grundHuegel(seed, x, z)) * (1 - (1 - abdachung(x, z)) * smooth(-1120, -900, x)) : 0;
  if (w <= 0) return alt;
  const d = kantenAbstand(x, z);
  let h = vorland(seed, x, z);
  if (d > -ALB_FUSS) {
    // Oben ist die Alb fast eben, mit flachen Kuppen.
    const kuppen = 9 * smooth(0.45, 0.85, valueNoise(seed + 24, x, z, 170)) + (valueNoise(seed + 23, x, z, 60) - 0.5) * 4;
    h = h * (1 - smooth(-ALB_FUSS, -10, d)) + albProfil(x, z, d) + smooth(-5, 60, d) * (kuppen * kuppenAnteil(x, z) - trockental(x, z));
  }
  return alt + (h - alt) * w;
}

/** Hügel, Albtrauf und Berge, noch ohne Flüsse, Stadt und Rand. */
function huegel(seed: number, x: number, z: number): number {
  let h = NEUE_LANDSCHAFT ? mitHochflaeche(seed, x, z) : mitStufe(seed, x, z, grundHuegel(seed, x, z));
  // Georgenberg und Roßberg heben nur an (am Albtrauf kann der Boden schon höher sein).
  for (const b of BERGE) h = Math.max(h, kegel(h, Math.hypot(x - b.x, z - b.z), b.kuppe, b.r, b.hoehe));
  return kegel(h, Math.hypot(x - ACHALM.x, z - ACHALM.z), KUPPE_R, KEGEL_R, ACHALM_KUPPE);
}

function planiereStadt(x: number, z: number, h: number): number {
  // Stadt: Planierung auf Höhe 0 innerhalb der Mauer, weicher Rand.
  return h * smooth(STADT_R + 8, STADT_R + 90, Math.max(Math.abs(x), Math.abs(z)));
}

function steigungVon(y: (x: number, z: number) => number, x: number, z: number): number {
  const e = 1;
  return Math.hypot((y(x + e, z) - y(x - e, z)) / (2 * e), (y(x, z + e) - y(x, z - e)) / (2 * e));
}

/** Weiche Ufer und darin die tiefe Rinne im Abstand `d` von der Flusslinie. */
function flussbett(h0: number, d: number): number {
  let h = UFER_Y + (h0 - UFER_Y) * smooth(3, 15, d);
  // Die Rinne wirkt nur bis 8,5 m neben der Flusslinie.
  h -= (UFER_Y - BETT_Y) * (1 - smooth(3.5, 8.5, d));
  // Wo Hügel an den Fluss stoßen, bleibt ein begehbarer Hang (rund 35°), damit man überall wieder an Land kommt.
  return Math.min(h, Math.max(BETT_Y, 0.2 + 0.7 * (d - 9)));
}

/** Sohle der Furten: knietiefes Wasser. */
const FURT_Y = WASSER_Y - 0.35;

/** Hebt die Sohle an den Furten so weit, dass man hindurchwaten kann. */
function mitFurten(x: number, z: number, h: number): number {
  if (h >= FURT_Y) return h;
  for (const f of FURTEN) {
    if (Math.abs(x - f.x) > 30 || Math.abs(z - f.z) > 30) continue;
    const laengs = Math.abs((x - f.x) * f.laengs[0] + (z - f.z) * f.laengs[1]);
    return h + (FURT_Y - h) * (1 - smooth(5, 12, laengs));
  }
  return h;
}

/** Hügel samt Zufahrten und Flüssen, noch ohne Stadt, Rand, Küste und Länder. */
function mitFluessen(seed: number, x: number, z: number): number {
  let h = tuebingenHoehe(seed, x, z, huegel(seed, x, z));
  // An den Brücken liegen die Zufahrten eben auf Höhe 0.
  for (const b of BRUECKEN) {
    // Die Bahnbrücken liegen auf den ohnehin ebenen Streifen.
    if (b.eben) continue;
    // Die Tübinger Brücke liegt auf der Höhe eines anderen Neckarbogens: Sie ebnet nur ihre eigenen Ufer.
    if (b.id === 'tuebingen' && Math.abs(x - b.x) > 100) continue;
    // Die Ammerbrücke ebenso: nur an ihrer Stelle den Flusslauf messen.
    if (b.id === 'poltringen' && Math.abs(x - b.x) > 80) continue;
    const quer = Math.abs(b.achse === 'z' ? x - b.x : z - b.z);
    if (quer >= 26) continue;
    const d = b.fluss === 'echaz' ? echazDistance(x, z) : b.fluss === 'erms' ? ermsDistance(x, z) : b.fluss === 'donau' ? donauDistance(x, z) - DONAU_BREITER : b.fluss === 'ammer' ? linienAbstand(x, z, AMMER_OBERLAUF) : neckarDistance(x, z) - NECKAR_BREITER;
    h *= 1 - (1 - smooth(14, 26, quer)) * (1 - smooth(14, b.zufahrt, d));
  }
  // Die Talaue der Donau ist flach und breit, das Land dahinter steigt erst allmählich.
  const aue = donauDistance(x, z);
  if (aue < 170) h = 1.7 + (h - 1.7) * smooth(35, 170, aue);
  return mitMuehlkanal(x, z, mitFurten(x, z, flussbett(mitAlbtrauf(x, z, ebneOrtschaften(x, z, h)), flussDistance(x, z))));
}

interface MitBahn {
  bahn: Bahn;
  davor: (x: number, z: number) => number;
  graben: (x: number, z: number, h: number) => number;
}

const bahnen = new Map<number, MitBahn>();

/** Die Schlittenbahn und der Berg darunter, noch ungegraben (je Seed einmal gebaut). */
function mitBahn(seed: number): MitBahn {
  let b = bahnen.get(seed);
  if (!b) {
    const land = (x: number, z: number): number => mitBodensee(x, z, mitSchlucht(x, z, mitTafelbergen(x, z, mitDuenen(x, z, fernHoehe(seed, x, z, mitKueste(seed, x, z, planiereStadt(x, z, mitFluessen(seed, x, z))))))));
    const bahn = baueBahn((x, z) => bergHoehe(seed, x, z, land));
    const kreuzt = bettHoehe(bahn);
    bahnen.set(seed, (b = { bahn, davor: (x, z) => gebirgsHoehe(seed, x, z, land, kreuzt), graben: graber(bahn) }));
  }
  return b;
}

/** Die Schlittenbahn am Mutschelhorn. */
export const schlittenBahn = (seedText: string = WELT_SEED): Bahn => mitBahn(seedNumber(seedText)).bahn;

/** Baut das Relief für einen Seed; Ergebnisse sind rein, die Schlittenbahn wird je Seed einmal gebaut. */
export function buildRelief(seedText: string = WELT_SEED): Relief {
  const seed = seedNumber(seedText);
  const { davor, graben } = mitBahn(seed);
  const y = (x: number, z: number): number => stauseeHoehe(x, z, graben(x, z, davor(x, z)));
  return { y, steigung: (x, z) => steigungVon(y, x, z) };
}
