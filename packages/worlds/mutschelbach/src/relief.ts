import { mitAlbtrauf } from './albtrauf';
import { ALT_ACHALM, altEchazDistance } from './altGeografie';
import { BRUECKEN } from './brueckenOrte';
import { ACHALM, ACHALM_TOP, BERGE, echazDistance, NECKAR_BREITER, flussDistance, neckarDistance, traufZ } from './geografie';
import { fernHoehe } from './ferne';
import { bergHoehe, gebirgsHoehe } from './gebirge';
import { baueBahn, bettHoehe, graber, type Bahn } from './schlitten/bahn';
import { ebneOrtschaften, mitMuehlkanal } from './ortschaften';
import { seedNumber, valueNoise } from './rng';
import { mitKueste } from './kranz';
import { STADT_R, WELT_ALT, WELT_SEED } from './spec';
import { traufAnteil, traufKante, traufProfil } from './trauf';
import { stauseeHoehe } from './stausee/form';

/*
 * Relief von Mutschelland: eine einzige, reine Höhenfunktion `groundY(x, z)` (Meter, ohne three und DOM). Aus ihr kommen
 * das Gelände-Netz der Bühne, die Fußhöhe der Figuren, die Platzierung von Bäumen und Wahrzeichen und die Steigungsgrenze.
 * Sie hängt nur vom Seed ab und ist auf allen Geräten gleich; übertragen wird nichts.
 *
 * Aufbau: sanfte Hügel im Umland, Planierung unter der Stadt (Höhe 0), Achalm als Kegel mit ebener Kuppe für die Burg,
 * Georgenberg und Roßberg, Albtrauf als Bergkette im Süden, Echaz und Neckar als schwimmbar tiefe Flussbetten (Brücken aus `bruecke.ts`),
 * verrauschte Küste. Außerhalb der Heimat liegen die fernen Länder und die Grate dazwischen (`ferne.ts`, `kranz.ts`).
 */

/** Höhe der ebenen Kuppe der Achalm (trägt die Burg, `wahrzeichen.ts`). */
export const ACHALM_KUPPE = ACHALM_TOP * 0.8;
/** Halbe Breite der Kuppe, Radius des ganzen Kegels. */
const KUPPE_R = 24;
const KEGEL_R = 150;
/** Radius des früheren Kegels (Bestandsschutz). */
const ALT_KEGEL_R = 170;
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
  /** Liegt `(x, z)` bei Gebautem, für das der Boden von vor dem Klimakranz bleibt (`grund.ts`)? Dort wächst nichts Neues. */
  geschuetzt?(x: number, z: number): boolean;
  /** Hier steht noch die alte Brücke (`grund.ts`): kein Steg, keine Collider der neuen. */
  ohneBruecke?: boolean;
}

/** Sanfte Hügel samt Albtrauf, noch ohne Einzelberge. */
function grundHuegel(seed: number, x: number, z: number): number {
  // Sanfte Hügel; im Tal bleibt der Boden knapp über dem Wasserspiegel (keine Tümpel außerhalb der Flüsse).
  let h = 18 * smooth(0.45, 0.85, valueNoise(seed + 21, x, z, 260)) + (valueNoise(seed + 22, x, z, 70) - 0.5) * 2 + 0.9;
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
  const vorland = h - smooth(traufZ(x) - 120, traufZ(x) + 100, z) * (90 + (valueNoise(seed + 23, x, z, 60) - 0.5) * 24);
  const stufe = vorland * (1 - smooth(-150, -10, d)) + traufProfil(x, d) + smooth(-10, 40, d) * (valueNoise(seed + 23, x, z, 60) - 0.5) * 7;
  return h + (stufe - h) * a;
}

/** Hügel, Albtrauf und Berge, noch ohne Flüsse, Stadt und Rand. */
function huegel(seed: number, x: number, z: number): number {
  let h = mitStufe(seed, x, z, grundHuegel(seed, x, z));
  // Georgenberg und Roßberg heben nur an (am Albtrauf kann der Boden schon höher sein).
  for (const b of BERGE) h = Math.max(h, kegel(h, Math.hypot(x - b.x, z - b.z), b.kuppe, b.r, b.hoehe));
  return kegel(h, Math.hypot(x - ACHALM.x, z - ACHALM.z), KUPPE_R, KEGEL_R, ACHALM_KUPPE);
}

/** Wie `huegel` vor dem Umbau der Geografie (Bestandsschutz, nicht ändern). */
function altHuegel(seed: number, x: number, z: number): number {
  return kegel(grundHuegel(seed, x, z), Math.hypot(x - ALT_ACHALM.x, z - ALT_ACHALM.z), KUPPE_R, ALT_KEGEL_R, ACHALM_KUPPE);
}

/** `rand`: wie stark der Boden am Rand der früheren Welt absinkt (1 wie früher, heute 0: Das Land geht weiter bis zur Küste). */
function randUndStadt(x: number, z: number, h0: number, rand = 1): number {
  // Stadt: Planierung auf Höhe 0 innerhalb der Mauer, weicher Rand.
  const rStadt = Math.max(Math.abs(x), Math.abs(z));
  const h = h0 * smooth(STADT_R + 8, STADT_R + 90, rStadt);
  return h - 7 * rand * smooth(WELT_ALT - 150, WELT_ALT + 60, Math.hypot(x, z));
}

/**
 * Höhe des Bodens, wie er vor der schwimmbaren Echaz (#2249) war: flacher Einschnitt mit Damm bei x = 0. Gebraucht,
 * damit Gebautes aus dem Welt-Editor nicht verrutscht (`grund.ts`) und die Bäume ihre Kennungen behalten. Nicht ändern.
 */
export function altesRelief(seedText: string = WELT_SEED): Pick<Relief, 'y' | 'steigung'> {
  const seed = seedNumber(seedText);
  const y = (x: number, z: number): number => {
    let h = altHuegel(seed, x, z);
    const d = altEchazDistance(x, z);
    h = UFER_Y + (h - UFER_Y) * smooth(3, 15, d);
    h *= 1 - (1 - smooth(14, 26, Math.abs(x))) * (1 - smooth(14, 24, d));
    return randUndStadt(x, z, h);
  };
  return { y, steigung: (x, z) => steigungVon(y, x, z) };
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

/** Die frühere Fassung mit alter Echaz und Damm bei x = 0 (Bestandsschutz, nicht ändern). */
function altMitEchaz(seed: number, x: number, z: number): number {
  let h = altHuegel(seed, x, z);
  const d = altEchazDistance(x, z);
  h *= 1 - (1 - smooth(14, 26, Math.abs(x))) * (1 - smooth(14, 24, d));
  return flussbett(h, d);
}

/** Hügel samt Zufahrten und Flüssen, noch ohne Stadt, Rand, Küste und Länder. */
function mitFluessen(seed: number, x: number, z: number): number {
  let h = huegel(seed, x, z);
  // An den Brücken liegen die Zufahrten eben auf Höhe 0.
  for (const b of BRUECKEN) {
    // Die Bahnbrücken liegen auf den ohnehin ebenen Streifen.
    if (b.eben) continue;
    const quer = Math.abs(b.achse === 'z' ? x - b.x : z - b.z);
    if (quer >= 26) continue;
    const d = b.fluss === 'echaz' ? echazDistance(x, z) : neckarDistance(x, z) - NECKAR_BREITER;
    h *= 1 - (1 - smooth(14, 26, quer)) * (1 - smooth(14, b.zufahrt, d));
  }
  return mitMuehlkanal(x, z, flussbett(mitAlbtrauf(x, z, ebneOrtschaften(x, z, h)), flussDistance(x, z)));
}

/**
 * Höhe des Bodens, wie er vor dem Klimakranz war (Stand der veröffentlichten Welt): mit abfallendem Weltrand, ohne Grate,
 * Küste und verschobene Länder. Gilt für `z` bis 1488 (südlich davon begann das ferne Land), also überall, wo man bauen
 * kann. Gebraucht für den Bestandsschutz (`grund.ts`); durch `test/kranzGrund.test.ts` festgehalten. Nicht ändern.
 */
export function reliefVorKranz(seedText: string = WELT_SEED): Pick<Relief, 'y' | 'steigung'> {
  const seed = seedNumber(seedText);
  const y = (x: number, z: number): number => randUndStadt(x, z, altMitEchaz(seed, x, z));
  return { y, steigung: (x, z) => steigungVon(y, x, z) };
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
    const vorland = (x: number, z: number): number => fernHoehe(seed, x, z, mitKueste(seed, x, z, randUndStadt(x, z, mitFluessen(seed, x, z), 0)));
    const bahn = baueBahn((x, z) => bergHoehe(seed, x, z, vorland));
    const kreuzt = bettHoehe(bahn);
    bahnen.set(seed, (b = { bahn, davor: (x, z) => gebirgsHoehe(seed, x, z, vorland, kreuzt), graben: graber(bahn) }));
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
