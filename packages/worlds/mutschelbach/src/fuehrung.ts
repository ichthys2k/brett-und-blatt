/*
 * Der Begleiter führt zum gewählten Ziel (Etappe 3 des Wegweiser-Plans): Er läuft ein Stück voraus, wartet und geht um
 * Häuser herum. Geplant wird nur ein Ausschnitt um ihn (A* aus welt3d), dazu Zwischenziele an Stadttoren und auf den
 * Landwegen. Rein, ohne three, React und DOM; nichts wird gespeichert oder gesendet.
 */
import { createFlatNavGrid, findPath } from '@brett-und-blatt/welt3d/light';
import { standHoehe } from './bruecke';
import { ALBWEG } from './ferne';
import { MAX_STEIGUNG } from './relief';
import { STADT_R } from './spec';
import { zeigtAuf } from './wegweiser';
import type { Welt } from './welt';

export type Punkt = readonly [number, number];

/** So weit läuft der Begleiter höchstens voraus, dann wartet er. */
export const WARTE_AB = 9;
/** Ist man ihm näher gekommen als so, läuft er weiter. */
export const WEITER_AB = 6;
/** Überholt man ihn so weit, setzt er sich wieder davor. */
export const ABGEHAENGT = 16;
/** So nah am Ziel ist er angekommen. */
export const AM_ZIEL = 4;
const ZELLE = 1.5;
/** Halbe Breite des Planungsausschnitts in Feldern (rund 40 m). */
const HALB = 27;
/** So weit voraus liegt das Teilziel einer Planung. */
const VORAUS = 34;

/** Lange Wege zu Ländern hinter den Bergen; jeder beginnt in Stadtnähe. */
export const LANDWEGE: readonly (readonly Punkt[])[] = [ALBWEG];

const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const drinnen = (p: Punkt) => Math.abs(p[0]) < STADT_R && Math.abs(p[1]) < STADT_R;

/** Nächstes Zwischenziel auf dem Weg von `von` nach `ziel`: Stadttor, Punkt eines Landwegs oder das Ziel selbst. */
export function zwischenziel(von: Punkt, ziel: Punkt, wege: readonly (readonly Punkt[])[] = LANDWEGE): Punkt {
  if (drinnen(von) && !drinnen(ziel)) {
    const tor = zeigtAuf(von[0], von[1], { x: ziel[0], z: ziel[1] });
    // Ein Stück vor dem Tor hinaus, damit er nicht in der Mauer stehen bleibt.
    const l = Math.hypot(tor[0], tor[1]) || 1;
    return [tor[0] + (tor[0] / l) * 6, tor[1] + (tor[1] / l) * 6];
  }
  for (const weg of wege) {
    const ende = weg[weg.length - 1]!;
    if (abstand(von, ziel) < 250 || abstand(ende, ziel) > abstand(von, ziel) * 0.6) continue;
    let naechster = 0;
    for (let i = 1; i < weg.length; i += 1) if (abstand(von, weg[i]!) < abstand(von, weg[naechster]!)) naechster = i;
    if (abstand(von, weg[naechster]!) > 250) return weg[0]!;
    const i = abstand(von, weg[naechster]!) < 14 ? naechster + 1 : naechster;
    if (i < weg.length) return weg[i]!;
  }
  return ziel;
}

/** Wegpunkte von `von` in Richtung `nach`, um Hindernisse und steile Hänge herum. Leer, wenn er eingeschlossen ist. */
export function planeStrecke(welt: Welt, von: Punkt, nach: Punkt): Punkt[] {
  const d = abstand(von, nach);
  const teil: Punkt = d <= VORAUS ? nach : [von[0] + ((nach[0] - von[0]) / d) * VORAUS, von[1] + ((nach[1] - von[1]) / d) * VORAUS];
  const origin: [number, number] = [Math.floor(von[0] / ZELLE) - HALB, Math.floor(von[1] / ZELLE) - HALB];
  const hoehe = (x: number, z: number) => standHoehe(welt.relief, x, z);
  const gesperrt = (cx: number, cz: number) => {
    const x = (cx + 0.5) * ZELLE;
    const z = (cz + 0.5) * ZELLE;
    if (welt.kollision.blocked(x, z, 0.5)) return true;
    const h = hoehe(x, z);
    return [[ZELLE, 0], [0, ZELLE]].some(([dx, dz]) => Math.abs(hoehe(x + dx!, z + dz!) - h) / ZELLE > MAX_STEIGUNG);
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
