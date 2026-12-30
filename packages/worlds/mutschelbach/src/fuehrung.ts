/*
 * Der Begleiter führt zum gewählten Ziel (Etappe 3 des Wegweiser-Plans): Er läuft ein Stück voraus, wartet und geht um
 * Häuser herum. Geplant wird nur ein Ausschnitt um ihn (A* aus welt3d), dazu Zwischenziele an Stadttoren und auf den
 * Landwegen. Rein, ohne three, React und DOM; nichts wird gespeichert oder gesendet.
 */
import { createFlatNavGrid, findPath } from '@brett-und-blatt/welt3d/light';
import { standHoehe } from './bruecke';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { MAX_STEIGUNG } from './relief';
import { weglaenge, zwischenziel, type Punkt } from './route';
import { WEGE_GEMESSEN } from './wegeGemessen';
import type { Welt } from './welt';

export { LANDWEGE, zwischenziel, type Punkt } from './route';

/** So weit läuft der Begleiter höchstens voraus, dann wartet er. */
export const WARTE_AB = 9;
/** Ist man ihm näher gekommen als so, läuft er weiter. */
export const WEITER_AB = 6;
/** Überholt man ihn so weit, setzt er sich wieder davor. */
export const ABGEHAENGT = 16;
/** So nah am Ziel ist er angekommen. */
export const AM_ZIEL = 4;
const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ZELLE = 1.5;
/** Halbe Breite des Planungsausschnitts in Feldern (rund 40 m). */
const HALB = 27;
/** So weit voraus liegt das Teilziel einer Planung. */
const VORAUS = 34;

/**
 * Schon geprüfte Felder einer Messreihe in derselben, unveränderten Welt: Die Ausschnitte überlappen sich stark, und die
 * Höhe zu bestimmen ist teuer (die Wegweiser messen beim Laden hunderte Strecken).
 */
export interface Merker {
  hoehen: Map<number, number>;
  gesperrt: Map<number, boolean>;
}

export const neuerMerker = (): Merker => ({ hoehen: new Map(), gesperrt: new Map() });

/** Eine Zahl je Feld; die Welt ist viel kleiner als ±32 000 Felder. */
const feld = (cx: number, cz: number) => (cx + 32768) * 65536 + cz + 32768;

/** Wegpunkte von `von` in Richtung `nach`, um Hindernisse und steile Hänge herum. Leer, wenn er eingeschlossen ist. */
export function planeStrecke(welt: Welt, von: Punkt, nach: Punkt, merker: Merker = neuerMerker()): Punkt[] {
  const d = abstand(von, nach);
  const teil: Punkt = d <= VORAUS ? nach : [von[0] + ((nach[0] - von[0]) / d) * VORAUS, von[1] + ((nach[1] - von[1]) / d) * VORAUS];
  const origin: [number, number] = [Math.floor(von[0] / ZELLE) - HALB, Math.floor(von[1] / ZELLE) - HALB];
  /** Höhe in der Mitte des Feldes. */
  const hoehe = (cx: number, cz: number) => {
    const k = feld(cx, cz);
    let h = merker.hoehen.get(k);
    if (h === undefined) merker.hoehen.set(k, (h = standHoehe(welt.relief, (cx + 0.5) * ZELLE, (cz + 0.5) * ZELLE)));
    return h;
  };
  const pruefe = (cx: number, cz: number) => {
    if (welt.kollision.blocked((cx + 0.5) * ZELLE, (cz + 0.5) * ZELLE, 0.5)) return true;
    const h = hoehe(cx, cz);
    return Math.abs(hoehe(cx + 1, cz) - h) / ZELLE > MAX_STEIGUNG || Math.abs(hoehe(cx, cz + 1) - h) / ZELLE > MAX_STEIGUNG;
  };
  const gesperrt = (cx: number, cz: number) => {
    const k = feld(cx, cz);
    let zu = merker.gesperrt.get(k);
    if (zu === undefined) merker.gesperrt.set(k, (zu = pruefe(cx, cz)));
    return zu;
  };
  const grid = createFlatNavGrid([HALB * 2 + 1, HALB * 2 + 1], gesperrt, { cellSize: ZELLE, origin });
  const { points } = findPath(grid, [von[0], 0, von[1]], [teil[0], 0, teil[1]], { maxNodes: 2500 });
  return points.slice(1).map((p) => [p[0], p[2]] as const);
}

export interface Fuehrung {
  pos: Punkt;
  yaw: number;
  strecke: Punkt[];
  /** Er steht und schaut zurück. */
  wartet: boolean;
  /** Er steht beim Ziel. */
  da: boolean;
}

/** Startet ein Stück vor der Figur in Richtung Ziel. */
export function starte(welt: Welt, figur: Punkt, ziel: Punkt): Fuehrung {
  const z = zwischenziel(figur, ziel);
  const d = abstand(figur, z) || 1;
  let pos = figur;
  for (const s of [3, 2, 1]) {
    const p: Punkt = [figur[0] + ((z[0] - figur[0]) / d) * s, figur[1] + ((z[1] - figur[1]) / d) * s];
    if (!welt.kollision.blocked(p[0], p[1], 0.4)) {
      pos = p;
      break;
    }
  }
  return { pos, yaw: Math.atan2(z[0] - figur[0], z[1] - figur[1]), strecke: [], wartet: false, da: false };
}

/** Ein Schritt von `dt` Sekunden; `tempo` in Metern je Sekunde. */
export function schritt(welt: Welt, f: Fuehrung, figur: Punkt, ziel: Punkt, dt: number, tempo: number): Fuehrung {
  const zurFigur = () => Math.atan2(figur[0] - f.pos[0], figur[1] - f.pos[1]);
  const weg = abstand(f.pos, figur);
  if (abstand(f.pos, ziel) <= AM_ZIEL) return { ...f, strecke: [], wartet: true, da: true, yaw: zurFigur() };
  // Die Figur ist weit vorbeigelaufen: wieder davorsetzen.
  if (weg > ABGEHAENGT && abstand(figur, ziel) < abstand(f.pos, ziel)) return starte(welt, figur, ziel);
  if (weg > (f.wartet ? WEITER_AB : WARTE_AB)) return { ...f, wartet: true, da: false, yaw: zurFigur() };

  let strecke = f.strecke;
  if (strecke.length === 0) {
    const naechstes = zwischenziel(f.pos, ziel);
    strecke = planeStrecke(welt, f.pos, naechstes);
    // Eingeschlossen: geradeaus weiter, statt in jedem Bild neu zu suchen.
    if (strecke.length === 0) strecke = [naechstes];
  }
  let [x, z] = f.pos;
  let yaw = f.yaw;
  let rest = tempo * Math.min(dt, 0.1);
  while (rest > 1e-4 && strecke.length > 0) {
    const [px, pz] = strecke[0]!;
    const d = Math.hypot(px - x, pz - z);
    if (d > 1e-4) yaw = Math.atan2(px - x, pz - z);
    if (d <= rest) {
      [x, z] = [px, pz];
      rest -= d;
      strecke = strecke.slice(1);
    } else {
      x += ((px - x) / d) * rest;
      z += ((pz - z) / d) * rest;
      rest = 0;
    }
  }
  return { pos: [x, z], yaw, strecke, wartet: false, da: false };
}

/** Bis zu dieser Länge wird der Fußweg um Häuser herum ausgemessen; weiter draußen reichen die Zwischenziele. */
const GENAU_BIS = 200;

/** Fußweg in Metern, wie ihn der Begleiter gehen würde. */
export function fussweg(welt: Welt, von: Punkt, ziel: Punkt, merker: Merker = neuerMerker()): number {
  const grob = weglaenge(von, ziel);
  if (grob > GENAU_BIS) return grob;
  let hier = von;
  let summe = 0;
  for (let i = 0; i < 20 && abstand(hier, ziel) > AM_ZIEL; i += 1) {
    const strecke = planeStrecke(welt, hier, zwischenziel(hier, ziel), merker);
    if (strecke.length === 0) break;
    for (const p of strecke) {
      summe += abstand(hier, p);
      hier = p;
    }
  }
  // Der Rest bis zum Ziel: das letzte Stück oder, wenn der Weg nicht durchkommt, die Zwischenziele.
  return Math.max(grob, summe + weglaenge(hier, ziel));
}

/** Schon ausgemessene Wege der Wegweiser (`wegeGemessen.ts`); gilt nur für die heutige Landschaft. */
const gemessen = new Map<string, number>(NEUE_LANDSCHAFT ? Object.entries(WEGE_GEMESSEN) : []);

/** Für den Test, der `wegeGemessen.ts` prüft und neu schreibt. */
export const wegeMerker = { vergessen: (): void => gemessen.clear(), alle: (): Record<string, number> => Object.fromEntries(gemessen) };

/** `fussweg` für feste Punkte (Wegweiser), einmal je Paar gemessen. */
export function fusswegFest(welt: Welt, von: Punkt, ziel: Punkt, merker?: Merker): number {
  const k = `${von[0]},${von[1]}>${ziel[0]},${ziel[1]}`;
  let m = gemessen.get(k);
  if (m === undefined) gemessen.set(k, (m = fussweg(welt, von, ziel, merker)));
  return m;
}
