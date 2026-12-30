/*
 * Greifenreisen (#2409): An den Horsten wartet ein Greif; er fliegt über ein festes Netz zu jeder anderen Station, mit
 * Umsteigen ohne Landung. Hier stehen die Stationen, die Verbindungen, die Flugbahn und das Tempo. Nichts wird gespeichert.
 * Stationen und Zwischenpunkte stehen auch in `MUTSCHELBACH_FLIGHT_PATHS` (packages/online): Nur nahe dieser Linien lässt
 * der Raum das Flugtempo zu (Test `greifen.test.ts`). Reine Rechnung ohne three, React und DOM.
 */
import { amBerg } from './geografie';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { standHoehe } from './bruecke';
import { LAGEN, toWelt, type LandId } from './lage';
import { BOXEN } from './parcours';
import type { Welt } from './welt';

type Punkt = readonly [number, number];

export interface GreifStation {
  id: string;
  name: string;
  farbe: string;
  /** Der Horst steht nur, wenn dieses Gebäude gebaut ist (Kennung seiner Blocker), etwa das Gestüt. */
  nur?: string;
  /** Plätze des Horsts in Wunschreihenfolge: Ist einer verbaut, gilt der nächste. Der erste ist der Knoten im Netz. */
  plaetze: readonly Punkt[];
}

/** Ein Punkt in den Koordinaten eines fernen Landes (`lage.ts`). */
const ort = (land: LandId, x: number, z: number): Punkt => toWelt(LAGEN[land], x, z);

const ALTE_STATIONEN: readonly GreifStation[] = [
  { id: 'stadt', name: 'Stadt', farbe: '#e0684b', plaetze: [[-28, 33], [-30, 36], [-27, 32]] },
  { id: 'echaz-auen', name: 'Echaz-Auen', farbe: '#4fa8d6', plaetze: [[14, 230.5], [17.5, 228.5], [20.5, 230.5]] },
  { id: 'buchenwald', name: 'Buchenwald', farbe: '#2f7d46', plaetze: [[-222, -165], [-230.5, -168], [-213, -144]] },
  { id: 'sonnensteine', name: 'Sonnensteine', farbe: '#d9822b', plaetze: [[-217, 139], [-220, 142], [-215, 135.5]] },
  { id: 'streuobstwiese', name: 'Streuobstwiese', farbe: '#8fbf3f', plaetze: [[124.5, 92], [121, 96], [117.5, 94]] },
  { id: 'achalm', name: 'Achalm', farbe: '#8a6fb3', plaetze: [amBerg(-30, -140), amBerg(-24, -140), amBerg(-33, -135)] },
  { id: 'savanne', name: 'Savanne', farbe: '#d9b462', plaetze: [ort('savanne', -166, 2124), ort('savanne', -160, 2124), ort('savanne', -169, 2129)] },
  { id: 'bambusberge', name: 'Bambusberge', farbe: '#8fbc72', plaetze: [ort('bambus', -850, 2430), ort('bambus', -844, 2430), ort('bambus', -847, 2435)] },
  { id: 'regenwald', name: 'Regenwald', farbe: '#4f8f52', plaetze: [ort('regen', 532, 2405), ort('regen', 530, 2398), ort('regen', 526.5, 2396.5)] },
  { id: 'wueste', name: 'Wüste', farbe: '#e09a55', plaetze: [ort('wueste', 1439, 2511), ort('wueste', 1438, 2506), ort('wueste', 1434, 2509.5)] },
  // Oben am Start der Schlittenbahn.
  { id: 'mutschelhorn', name: 'Mutschelhorn', farbe: '#8db8e8', plaetze: [[-1529, 1347], [-1526, 1353], [-1550, 1344]] },
];

/** Städte, Dörfer, Abbauberge und Ausflugsziele der neuen Landschaft (30.12.2026); in der früheren gibt es sie nicht. */
const NEUE_STATIONEN: readonly GreifStation[] = [
  { id: 'betzingen', name: 'Betzingen', farbe: '#c0504d', plaetze: [[-387.5, -15], [-381.5, -16], [-376.5, -16]] },
  { id: 'pfullingen', name: 'Pfullingen', farbe: '#4f7fc4', plaetze: [[226.5, 422.5], [224.5, 426.5], [219, 429.5]] },
  { id: 'metzingen', name: 'Metzingen', farbe: '#8d6bb5', plaetze: [[571.5, -514], [575, -512], [567, -512.5]] },
  { id: 'tuebingen', name: 'Tübingen', farbe: '#b5533c', plaetze: [[-1038, -915], [-1034, -915], [-1037.5, -911]] },
  { id: 'ammerbuch', name: 'Ammerbuch', farbe: '#3f9a72', plaetze: [[-1566, -1727.5], [-1561.5, -1724], [-1562.5, -1729.5]] },
  { id: 'mittelstadt', name: 'Mittelstadt', farbe: '#3f88a8', plaetze: [[216, -808], [215.5, -804], [215.5, -812]] },
  { id: 'goenningen', name: 'Gönningen', farbe: '#d14f7a', plaetze: [[-454.5, 756], [-455.5, 760], [-455.5, 765.5]] },
  { id: 'lichtenstein', name: 'Lichtenstein', farbe: '#6a86a8', plaetze: [[281, 989.5], [275.5, 991], [271.5, 992]] },
  { id: 'stausee', name: 'Stausee Glems', farbe: '#2b7bbd', plaetze: [[886, -24], [890, -23], [882, -25]] },
  { id: 'gestuet', name: 'Gestüt Marbach', farbe: '#a0522d', nur: 'marbach', plaetze: [[744, 672], [748, 672], [744.5, 676]] },
  { id: 'bodensee', name: 'Bodensee', farbe: '#3a6ea5', plaetze: [[-200, 2660], [-196, 2660], [-199.5, 2664]] },
  { id: 'schieferberg', name: 'Schieferberg', farbe: '#5f6670', plaetze: [[-636, -66], [-632, -66], [-635.5, -62]] },
  { id: 'kalkberg', name: 'Kalkberg', farbe: '#8f8262', plaetze: [[414, 312], [418, 312], [414.5, 316]] },
  { id: 'steinberg', name: 'Steinberg', farbe: '#7a6a58', plaetze: [[936, -852], [940, -852], [936.5, -848]] },
  { id: 'erzberg', name: 'Erzberg', farbe: '#9a4a2c', plaetze: [[-1323.5, 756.5], [-1320, 760], [-1325.5, 752]] },
];

export const GREIF_STATIONEN: readonly GreifStation[] = NEUE_LANDSCHAFT ? [...ALTE_STATIONEN, ...NEUE_STATIONEN] : ALTE_STATIONEN;

export interface GreifVerbindung {
  von: string;
  nach: string;
  /** Zwischenpunkte von `von` nach `nach`; sie führen über Täler, Pass und Schluchten. */
  ueber: readonly Punkt[];
}

const ALTE_VERBINDUNGEN: readonly GreifVerbindung[] = [
  { von: 'stadt', nach: 'echaz-auen', ueber: [[-10, 110]] },
  { von: 'stadt', nach: 'buchenwald', ueber: [[-110, -70]] },
  { von: 'stadt', nach: 'sonnensteine', ueber: [[-120, 75]] },
  { von: 'stadt', nach: 'streuobstwiese', ueber: [[55, 60]] },
  { von: 'streuobstwiese', nach: 'achalm', ueber: [[230, 30], [300, -100]] },
  { von: 'echaz-auen', nach: 'achalm', ueber: [[120, 100], [260, -90]] },
  { von: 'buchenwald', nach: 'sonnensteine', ueber: [[-270, -20]] },
  { von: 'sonnensteine', nach: 'echaz-auen', ueber: [[-110, 205]] },
  // Die Alb hinauf und durch den Sattel, dem Albweg nach.
  { von: 'echaz-auen', nach: 'savanne', ueber: [[-60, 420], [-150, 640], [-200, 860], [-234, 1070], [-200, 1190], [-200, 1480]] },
  // Durch die Pässe zu den Ländern im Westen, Norden und Osten, den Wegen nach (`kranz.ts`).
  { von: 'buchenwald', nach: 'bambusberge', ueber: [[-320, -262], [-420, -345], [-600, -300], [-790, -250], [-960, -240]] },
  { von: 'stadt', nach: 'regenwald', ueber: [[0, -430], [-110, -690], [40, -1000]] },
  // Vom Buchenwald im Bogen nach Norden: sonst müsste der Greif über der Stadt scharf kehrtmachen.
  { von: 'buchenwald', nach: 'regenwald', ueber: [[-140, -200], [-50, -300], [0, -440], [-110, -690], [40, -1000]] },
  { von: 'streuobstwiese', nach: 'wueste', ueber: [[280, -20], [700, -290], [1010, -250]] },
  { von: 'achalm', nach: 'wueste', ueber: [[470, -230], [700, -290], [1010, -250]] },
  // Rundflug von Land zu Nachbarland, je durch den Sattel im Grat dazwischen (`kranz.ts`).
  { von: 'regenwald', nach: 'wueste', ueber: [[400, -1370], [800, -1340], [1040, -1240], [1174, -1174], [1310, -980], [1410, -700], [1440, -420]] },
  { von: 'wueste', nach: 'savanne', ueber: [[1450, 200], [1410, 600], [1310, 940], [1174, 1174], [950, 1380], [600, 1550], [200, 1660]] },
  { von: 'savanne', nach: 'bambusberge', ueber: [[-500, 1690], [-800, 1560], [-1030, 1350], [-1174, 1174], [-1300, 900], [-1370, 550], [-1360, 150]] },
  { von: 'bambusberge', nach: 'regenwald', ueber: [[-1330, -550], [-1270, -900], [-1174, -1174], [-1000, -1300], [-750, -1380], [-380, -1400]] },
  // Hinauf aufs Mutschelhorn: aus den Echaz-Auen über das Gebirgstal und von den Bambusbergen her.
  { von: 'echaz-auen', nach: 'mutschelhorn', ueber: [[-60, 420], [-150, 640], [-450, 800], [-800, 920], [-1100, 1100], [-1350, 1300]] },
  { von: 'bambusberge', nach: 'mutschelhorn', ueber: [[-1360, 150], [-1370, 550], [-1340, 900], [-1450, 1150]] },
  { von: 'savanne', nach: 'mutschelhorn', ueber: [[-500, 1690], [-900, 1600], [-1350, 1500]] },
  // Südlich der Stadt.
  { von: 'echaz-auen', nach: 'streuobstwiese', ueber: [[75, 170]] },
];

const NEUE_VERBINDUNGEN: readonly GreifVerbindung[] = [
  // Westlich der Stadt.
  { von: 'stadt', nach: 'betzingen', ueber: [[-200, -20]] },
  { von: 'betzingen', nach: 'schieferberg', ueber: [[-510, -55]] },
  { von: 'buchenwald', nach: 'betzingen', ueber: [[-330, -110]] },
  { von: 'schieferberg', nach: 'bambusberge', ueber: [[-800, -180], [-1050, -230]] },
  { von: 'schieferberg', nach: 'sonnensteine', ueber: [[-420, 60]] },
  // Nach Tübingen und ins Ammertal.
  { von: 'betzingen', nach: 'tuebingen', ueber: [[-600, -250], [-850, -600]] },
  { von: 'bambusberge', nach: 'tuebingen', ueber: [[-1200, -560]] },
  { von: 'tuebingen', nach: 'ammerbuch', ueber: [[-1300, -1180], [-1500, -1500]] },
  { von: 'tuebingen', nach: 'regenwald', ueber: [[-750, -1080], [-380, -1330]] },
  { von: 'ammerbuch', nach: 'regenwald', ueber: [[-1100, -1650], [-500, -1480]] },
  // Am Neckar und nach Osten.
  { von: 'stadt', nach: 'mittelstadt', ueber: [[0, -430], [80, -650]] },
  { von: 'mittelstadt', nach: 'regenwald', ueber: [[120, -1080]] },
  { von: 'mittelstadt', nach: 'metzingen', ueber: [[380, -680]] },
  { von: 'metzingen', nach: 'achalm', ueber: [[500, -360]] },
  { von: 'metzingen', nach: 'steinberg', ueber: [[750, -650]] },
  { von: 'steinberg', nach: 'wueste', ueber: [[1180, -700], [1360, -430]] },
  { von: 'metzingen', nach: 'stausee', ueber: [[760, -300]] },
  { von: 'achalm', nach: 'stausee', ueber: [[650, -100]] },
  { von: 'stausee', nach: 'kalkberg', ueber: [[650, 150]] },
  // Die Echaz hinauf und auf die Alb.
  { von: 'echaz-auen', nach: 'pfullingen', ueber: [[110, 320]] },
  { von: 'streuobstwiese', nach: 'pfullingen', ueber: [[180, 240]] },
  { von: 'pfullingen', nach: 'kalkberg', ueber: [[320, 350]] },
  { von: 'pfullingen', nach: 'lichtenstein', ueber: [[160, 600], [220, 820]] },
  { von: 'pfullingen', nach: 'goenningen', ueber: [[0, 560], [-250, 700]] },
  { von: 'sonnensteine', nach: 'goenningen', ueber: [[-380, 420]] },
  { von: 'lichtenstein', nach: 'savanne', ueber: [[100, 1300], [-100, 1600]] },
  { von: 'lichtenstein', nach: 'gestuet', ueber: [[500, 850]] },
  { von: 'kalkberg', nach: 'gestuet', ueber: [[600, 500]] },
  { von: 'gestuet', nach: 'wueste', ueber: [[950, 550], [1200, 250]] },
  // Damit beim Umsteigen niemand scharf kehrtmachen muss.
  { von: 'achalm', nach: 'kalkberg', ueber: [[430, 80]] },
  { von: 'sonnensteine', nach: 'betzingen', ueber: [[-320, 60]] },
  { von: 'buchenwald', nach: 'mittelstadt', ueber: [[-90, -230], [-20, -520]] },
  { von: 'streuobstwiese', nach: 'kalkberg', ueber: [[260, 200]] },
  { von: 'lichtenstein', nach: 'goenningen', ueber: [[50, 930], [-230, 850]] },
  { von: 'bambusberge', nach: 'erzberg', ueber: [[-1420, 250]] },
  { von: 'tuebingen', nach: 'schieferberg', ueber: [[-900, -560], [-740, -280]] },
  { von: 'wueste', nach: 'stausee', ueber: [[1150, -80]] },
  // Nach Südwesten und ganz in den Süden.
  { von: 'goenningen', nach: 'erzberg', ueber: [[-850, 780]] },
  { von: 'erzberg', nach: 'mutschelhorn', ueber: [[-1450, 1000]] },
  { von: 'savanne', nach: 'bodensee', ueber: [[-180, 2300]] },
  { von: 'lichtenstein', nach: 'bodensee', ueber: [[380, 1400], [250, 2000], [0, 2400]] },
];

export const GREIF_VERBINDUNGEN: readonly GreifVerbindung[] = NEUE_LANDSCHAFT ? [...ALTE_VERBINDUNGEN, ...NEUE_VERBINDUNGEN] : ALTE_VERBINDUNGEN;

export const greifStation = (id: string): GreifStation | undefined => GREIF_STATIONEN.find((s) => s.id === id);

/** So lang ist eine Verbindung über ihre Stützpunkte. */
function linie(v: GreifVerbindung): Punkt[] {
  return [greifStation(v.von)!.plaetze[0]!, ...v.ueber, greifStation(v.nach)!.plaetze[0]!];
}

const laenge = (p: readonly Punkt[]): number => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1]), 0);

/** Alle Verbindungen als Linien aus Stützpunkten (wie in `packages/online`). */
export const greifLinien = (): Punkt[][] => GREIF_VERBINDUNGEN.map(linie);

/**
 * Weg durchs Netz als Folge von Stationen: eine direkte Verbindung, sonst der kürzeste (Dijkstra); `null` bei unbekannter
 * Station oder `von === nach`.
 */
export function greifRoute(von: string, nach: string): string[] | null {
  if (von === nach || !greifStation(von) || !greifStation(nach)) return null;
  if (GREIF_VERBINDUNGEN.some((v) => (v.von === von && v.nach === nach) || (v.von === nach && v.nach === von))) return [von, nach];
  const dist = new Map<string, number>([[von, 0]]);
  const vor = new Map<string, string>();
  const offen = new Set(GREIF_STATIONEN.map((s) => s.id));
  while (offen.size > 0) {
    let id: string | null = null;
    for (const k of offen) if (dist.has(k) && (id === null || dist.get(k)! < dist.get(id)!)) id = k;
    if (id === null) break;
    offen.delete(id);
    for (const v of GREIF_VERBINDUNGEN) {
      const nb = v.von === id ? v.nach : v.nach === id ? v.von : null;
      if (nb === null) continue;
      const d = dist.get(id)! + laenge(linie(v));
      if (d < (dist.get(nb) ?? Infinity)) {
        dist.set(nb, d);
        vor.set(nb, id);
      }
    }
  }
  if (!vor.has(nach)) return null;
  const route = [nach];
  while (route[0] !== von) route.unshift(vor.get(route[0]!)!);
  return route;
}

/** Höchste Kante je Rasterfeld: alles, was auf der Welt steht (auch Gebautes aus dem Welt-Editor) und der Parcours. */
const ZELLE = 8;
const dachCache = new WeakMap<Welt, Map<string, { x0: number; z0: number; x1: number; z1: number; top: number }[]>>();

function daecher(welt: Welt) {
  let raster = dachCache.get(welt);
  if (raster) return raster;
  raster = new Map();
  const dazu = (x0: number, z0: number, x1: number, z1: number, top: number) => {
    const k = { x0, z0, x1, z1, top };
    for (let i = Math.floor(x0 / ZELLE); i <= Math.floor(x1 / ZELLE); i += 1) {
      for (let j = Math.floor(z0 / ZELLE); j <= Math.floor(z1 / ZELLE); j += 1) {
        const key = `${i},${j}`;
        const liste = raster!.get(key);
        if (liste) liste.push(k);
        else raster!.set(key, [k]);
      }
    }
  };
  for (const t of welt.teile) {
    const b = placementBox(t);
    dazu(b.min[0], b.min[2], b.max[0], b.max[2], b.max[1]);
  }
  for (const b of welt.blocker) dazu(b.x0, b.z0, b.x1, b.z1, b.y1 ?? welt.relief.y(b.x0, b.z0) + 12);
  for (const b of BOXEN) dazu(b.x0, b.z0, b.x1, b.z1, b.y1);
  dachCache.set(welt, raster);
  return raster;
}

/** Höchste Kante im Umkreis `r` um `(x, z)`; `-Infinity`, wo nichts steht. */
export function dachHoehe(welt: Welt, x: number, z: number, r: number): number {
  const raster = daecher(welt);
  let top = -Infinity;
  for (let i = Math.floor((x - r) / ZELLE); i <= Math.floor((x + r) / ZELLE); i += 1) {
    for (let j = Math.floor((z - r) / ZELLE); j <= Math.floor((z + r) / ZELLE); j += 1) {
      for (const k of raster.get(`${i},${j}`) ?? []) {
        if (k.top > top && x > k.x0 - r && x < k.x1 + r && z > k.z0 - r && z < k.z1 + r) top = k.top;
      }
    }
  }
  return top;
}

export interface Horst {
  id: string;
  x: number;
  y: number;
  z: number;
}

/** So viel Platz braucht ein Horst ringsum. */
export const HORST_FREI = 2.5;
/** So nah muss man stehen, um den Greif zu rufen. */
export const HORST_REICHWEITE = 3.8;

/** Ist der Boden ringsum frei von Gebautem, Gepflanztem (Stadt und Baustelle) und ungeformt? */
export function platzFrei(welt: Welt, x: number, z: number, d = HORST_FREI): boolean {
  const y = standHoehe(welt.relief, x, z);
  return !welt.relief.boden?.(x, z) && !welt.relief.bearbeitet?.(x - d, z - d, x + d, z + d) && !welt.kollision.blockedAt(x, z, d, y) && dachHoehe(welt, x, z, d) < y + 0.4;
}

/** Die Horste, die gerade stehen: Ist jeder Platz einer Station verbaut, gibt es dort keinen (überflogen wird sie trotzdem). */
export function greifHorste(welt: Welt): Horst[] {
  return GREIF_STATIONEN.flatMap((s) => {
    if (s.nur && !welt.blocker.some((b) => b.from === s.nur)) return [];
    const p = s.plaetze.find(([x, z]) => platzFrei(welt, x, z));
    return p ? [{ id: s.id, x: p[0], y: standHoehe(welt.relief, p[0], p[1]), z: p[1] }] : [];
  });
}

export function horstAn(horste: readonly Horst[], x: number, z: number): Horst | null {
  return horste.find((h) => Math.hypot(h.x - x, h.z - z) <= HORST_REICHWEITE) ?? null;
}

/** Abstand der FlugBahn über Boden und Dächern, fern der Stationen. */
const HOCH = 22;
/** So steil (Höhe je Meter Weg) steigt und sinkt die FlugBahn unterwegs bzw. beim Abheben und Landen. */
const SANFT = 0.45;
const STEIL = 1.4;
const SCHRITT = 4;

export interface FlugBahn {
  route: readonly string[];
  /** Stützpunkte im Abstand von rund `SCHRITT` Metern. */
  punkte: readonly (readonly [number, number, number])[];
  /** Weg in Metern (räumlich) bis zu jedem Punkt. */
  weg: readonly number[];
  /** Stationen entlang der FlugBahn mit ihrem Weg; die erste ist der Start. `dx`/`dz` führen von der runden Bahn zum Horst. */
  halte: readonly { id: string; s: number; y: number; dx: number; dz: number }[];
  laenge: number;
}

/** Zentripetale Catmull-Rom-Kurve durch die Stützpunkte: ohne Schlaufen und nah an den Geraden. */
export function glaetten(p: readonly Punkt[], schritt = SCHRITT): Punkt[] {
  const out: Punkt[] = [p[0]!];
  const spiegel = (a: Punkt, b: Punkt): Punkt => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  for (let i = 0; i + 1 < p.length; i += 1) {
    const [p1, p2] = [p[i]!, p[i + 1]!];
    const p0 = p[i - 1] ?? spiegel(p1, p2);
    const p3 = p[i + 2] ?? spiegel(p2, p1);
    const knoten = (a: Punkt, b: Punkt) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    const t1 = knoten(p0, p1);
    const t2 = t1 + knoten(p1, p2);
    const t3 = t2 + knoten(p2, p3);
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / schritt));
    for (let k = 1; k <= n; k += 1) {
      const t = t1 + ((t2 - t1) * k) / n;
      const misch = (a: Punkt, b: Punkt, ta: number, tb: number): Punkt => {
        const w = (t - ta) / (tb - ta);
        return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
      };
      const a1 = misch(p0, p1, 0, t1);
      const a2 = misch(p1, p2, t1, t2);
      const a3 = misch(p2, p3, t2, t3);
      out.push(misch(misch(a1, a2, 0, t2), misch(a2, a3, t1, t3), t1, t2));
    }
  }
  return out;
}

/** Halbe Fensterbreite (Stützpunkte) beim Ausrunden der Kurven; zwei Durchgänge ergeben einen weichen Bogen. */
const RUNDUNG = 15;
/** Ab diesem Richtungswechsel (Bogenmaß, rund 80°) wird eine Zwischenstation innen umflogen. */
const KEHRE = 1.4;
const ABKUERZUNG = 80;

/**
 * Rundet die Ecken der Bahn zu weiten Bögen (gleitendes Mittel). Zu den Enden hin wird das Fenster kleiner, sie bleiben
 * genau an ihrem Platz. Die Bahn schneidet die Kurven damit um höchstens rund 40 m ab (der Raum lässt 45 m zu).
 */
export function ausrunden(p: readonly Punkt[]): Punkt[] {
  let out: Punkt[] = [...p];
  for (let lauf = 0; lauf < 2; lauf += 1) {
    const sx = [0];
    const sz = [0];
    for (const [x, z] of out) {
      sx.push(sx[sx.length - 1]! + x);
      sz.push(sz[sz.length - 1]! + z);
    }
    out = out.map((q, i) => {
      const n = Math.min(RUNDUNG, i, out.length - 1 - i);
      return n === 0 ? q : [(sx[i + n + 1]! - sx[i - n]!) / (2 * n + 1), (sz[i + n + 1]! - sz[i - n]!) / (2 * n + 1)];
    });
  }
  return out;
}

/** Die Flugbahn entlang der Route; Start und Ziel liegen am Boden der Horste. */
export function greifBahn(welt: Welt, route: readonly string[]): FlugBahn {
  const horste = greifHorste(welt);
  const ort = (id: string): Punkt => {
    const h = horste.find((e) => e.id === id);
    return h ? [h.x, h.z] : greifStation(id)!.plaetze[0]!;
  };
  // Erst alle Stützpunkte zu einer Linie, dann glätten und ausrunden: So gibt es auch beim Umsteigen keinen Knick.
  const linieRoute: Punkt[] = [ort(route[0]!)];
  const stationen = [0];
  for (let i = 0; i + 1 < route.length; i += 1) {
    const v = GREIF_VERBINDUNGEN.find((e) => (e.von === route[i] && e.nach === route[i + 1]) || (e.nach === route[i] && e.von === route[i + 1]))!;
    linieRoute.push(...(v.von === route[i] ? v.ueber : [...v.ueber].reverse()), ort(route[i + 1]!));
    stationen.push(linieRoute.length - 1);
  }
  // Wo die Route an einer Station scharf kehrtmacht, fliegt der Greif innen vorbei, statt eine enge Schleife zu drehen.
  const kehre = (k: number): boolean => {
    const [a, b, c] = [linieRoute[k - 1]!, linieRoute[k]!, linieRoute[k + 1]!];
    const w = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]);
    // Nur, wo die Abkürzung nahe an der Station (und damit im Korridor des Raums) bleibt.
    const [dx, dz] = [c[0] - a[0], c[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) > KEHRE && Math.hypot(b[0] - a[0] - t * dx, b[1] - a[1] - t * dz) < ABKUERZUNG;
  };
  const ausgelassen = new Set(stationen.slice(1, -1).filter(kehre));
  const fein = glaetten(linieRoute.filter((_, k) => !ausgelassen.has(k)));
  // Wo in der feinen Linie liegen die Stationen? Ausgelassene: am nächsten Punkt dahinter.
  const marken: number[] = [];
  let ab = 0;
  for (const k of stationen) {
    const [x, z] = linieRoute[k]!;
    const d = (i: number) => Math.hypot(fein[i]![0] - x, fein[i]![1] - z);
    if (ausgelassen.has(k)) {
      // Nur bis kurz hinter die Kehre suchen: Weiter hinten kann die Route wieder nahe vorbeikommen.
      let best = ab;
      for (let i = ab; i < fein.length && d(i) <= d(best) + 40; i += 1) if (d(i) < d(best)) best = i;
      ab = best;
    } else while (d(ab) > 1e-3) ab += 1;
    marken.push(ab);
  }
  const flach = ausrunden(fein);
  const eben = [0];
  for (let i = 1; i < flach.length; i += 1) eben.push(eben[i - 1]! + Math.hypot(flach[i]![0] - flach[i - 1]![0], flach[i]![1] - flach[i - 1]![1]));
  const boden = flach.map(([x, z]) => standHoehe(welt.relief, x, z));
  // Nötige Höhe je Punkt (Boden und alles darauf, auch knapp daneben), dann als Hülle mit begrenzter Steigung.
  const hoch = flach.map(([x, z], i) => Math.max(boden[i]!, dachHoehe(welt, x, z, 6), 0) + HOCH);
  for (let i = 1; i < hoch.length; i += 1) hoch[i] = Math.max(hoch[i]!, hoch[i - 1]! - SANFT * (eben[i]! - eben[i - 1]!));
  for (let i = hoch.length - 2; i >= 0; i -= 1) hoch[i] = Math.max(hoch[i]!, hoch[i + 1]! - SANFT * (eben[i + 1]! - eben[i]!));
  const rund = hoch.map((_, i) => {
    const t = hoch.slice(Math.max(0, i - 4), i + 5);
    return t.reduce((a, b) => a + b, 0) / t.length;
  });
  const ende = eben[eben.length - 1]!;
  const [y0, y1] = [boden[0]!, boden[boden.length - 1]!];
  const punkte = flach.map(([x, z], i) => {
    const y = Math.min(rund[i]!, y0 + STEIL * eben[i]!, y1 + STEIL * (ende - eben[i]!));
    return [x, Math.max(boden[i]!, y), z] as const;
  });
  const weg = [0];
  for (let i = 1; i < punkte.length; i += 1) {
    const [a, b] = [punkte[i - 1]!, punkte[i]!];
    weg.push(weg[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const halte = marken.map((m, i) => {
    const [x, z] = linieRoute[stationen[i]!]!;
    return { id: route[i]!, s: weg[m]!, y: standHoehe(welt.relief, x, z), dx: x - flach[m]![0], dz: z - flach[m]![1] };
  });
  return { route, punkte, weg, halte, laenge: weg[weg.length - 1]! };
}

/** Flugtempo in m/s entlang der FlugBahn: sanft an, sanft ab. */
export const FLUG_TEMPO = 30;
const FLUG_START = 3;
const FLUG_SCHUB = 6;

/** Anflug: die letzten Meter schwebt der Greif ein (Tempo höchstens `LANDE_TEMPO` plus `LANDE_ZUG` je Meter Rest). */
const LANDE_TEMPO = 1.8;
const LANDE_ZUG = 0.5;

export function flugTempo(s: number, ende: number): number {
  return Math.min(FLUG_TEMPO, LANDE_TEMPO + LANDE_ZUG * Math.max(0, ende - s), Math.sqrt(FLUG_START ** 2 + 2 * FLUG_SCHUB * Math.max(0, s)), Math.sqrt(FLUG_START ** 2 + 2 * FLUG_SCHUB * Math.max(0, ende - s)));
}

/** Ein laufender Flug: `ende` ist der Weg, an dem gelandet wird (Ziel oder früherer Halt). */
export interface Flug {
  bahn: FlugBahn;
  s: number;
  ende: number;
  ziel: string;
}

export function flugStart(welt: Welt, von: string, nach: string): Flug | null {
  const route = greifRoute(von, nach);
  if (!route) return null;
  const bahn = greifBahn(welt, route);
  return { bahn, s: 0, ende: bahn.laenge, ziel: nach };
}

export interface FlugLage {
  /** Fußpunkt des Greifs. */
  pos: [number, number, number];
  /** Geschwindigkeit (m/s); die Richtung gilt auch im Stand. */
  vel: [number, number, number];
  /** Blickrichtung (0 = +z). */
  yaw: number;
}

/** So lange vor einer früheren Landung schwenkt die runde Bahn zum Horst ein. */
const EINSCHWENKEN = 90;

/** Ort des Greifs nach `c` Metern. */
function ortBei(flug: Flug, c: number): [number, number, number] {
  const { punkte, weg, halte } = flug.bahn;
  let lo = 0;
  let hi = weg.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (weg[m]! <= c) lo = m;
    else hi = m;
  }
  const [a, b] = [punkte[lo]!, punkte[hi]!];
  const t = (c - weg[lo]!) / Math.max(1e-6, weg[hi]! - weg[lo]!);
  const halt = halte.find((h) => h.s === flug.ende)!;
  const y = Math.min(a[1] + (b[1] - a[1]) * t, halt.y + STEIL * (flug.ende - c));
  const boden = Math.min(a[1], b[1]);
  const u = Math.max(0, Math.min(1, (c - (flug.ende - EINSCHWENKEN)) / EINSCHWENKEN));
  const w = u * u * (3 - 2 * u);
  return [a[0] + (b[0] - a[0]) * t + halt.dx * w, Math.max(y, Math.min(boden, halt.y)), a[2] + (b[2] - a[2]) * t + halt.dz * w];
}

/** Lage des Greifs nach `s` Metern; vor einer früheren Landung sinkt er zum Halt. */
export function flugLage(flug: Flug, s = flug.s): FlugLage {
  const c = Math.max(0, Math.min(flug.ende, s));
  // Die Richtung über ein paar Meter gemittelt: So dreht der Greif stetig und nicht in Stufen.
  const [a, b] = [ortBei(flug, Math.max(0, c - 3)), ortBei(flug, Math.min(flug.ende, c + 3))];
  const len = Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  const v = flugTempo(c, flug.ende) / len;
  return { pos: ortBei(flug, c), vel: [(b[0] - a[0]) * v, (b[1] - a[1]) * v, (b[2] - a[2]) * v], yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) };
}

/** Fliegt `dt` Sekunden weiter; `true`, wenn gelandet. */
export function flugSchritt(flug: Flug, dt: number): boolean {
  flug.s = Math.min(flug.ende, flug.s + flugTempo(flug.s, flug.ende) * dt);
  return flug.ende - flug.s < 0.05;
}

/** Bremsweg aus vollem Tempo. */
const BREMSWEG = (FLUG_TEMPO ** 2 - FLUG_START ** 2) / (2 * FLUG_SCHUB) + 6;

/** Der nächste Halt, an dem der Greif noch sanft landen kann (höchstens das bisherige Ziel). */
export function naechsterHalt(flug: Flug): { id: string; s: number } {
  const { halte } = flug.bahn;
  const y = flugLage(flug).pos[1];
  const ziel = halte.find((h) => h.s === flug.ende)!;
  return halte.find((h) => h.s > flug.s + BREMSWEG && h.s < flug.ende && y <= h.y + STEIL * (h.s - flug.s)) ?? ziel;
}

/** „Am nächsten Halt absteigen“. */
export function absteigen(flug: Flug): void {
  const halt = naechsterHalt(flug);
  flug.ende = halt.s;
  flug.ziel = halt.id;
}

/** Ungefähre Flugdauer in Sekunden. */
export function flugDauer(bahn: FlugBahn): number {
  // Dazu kommt das Einschweben am Ende (rund drei Sekunden).
  return bahn.laenge / FLUG_TEMPO + (FLUG_TEMPO - FLUG_START) / FLUG_SCHUB + 3;
}
