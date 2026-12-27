/*
 * Häuser und Wahrzeichen der zehn Dörfer (Lage in `ortschaften.ts`): je 6 bis 10 Häuser um einen kleinen Platz. Die
 * Häuser weichen dem Weg und den Trassen von selbst aus; das Wahrzeichen steht im Norden hinter dem Portal. Die Häuser
 * sind schlichter als in den Kleinstädten (weniger Dreiecke). Kenney-Teile auf Höhe 0, rein, ohne three und DOM.
 */
import { ALBTRAUF_HOEHE, felsKante } from './albtrauf';
import { platte, satteldach, turm, type Bau, type Seite } from './bau';
import { fachwerkhaus } from './haus';
import { linienAbstand } from './linie';
import { ORTSCHAFTEN, ortschaft, type DorfId, type Ortschaft, type OrtsFlaeche, type WeilerId } from './ortschaften';
import { WASSER_Y } from './relief';
import { CELL } from './spec';
import { TRASSEN, TRASSE_STREIFEN } from './trassen';

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';
const NATUR = 'nature-kit';

/** Tafel „Schlösschen“ am Fuß des Aufstiegs. */
export const LICHTENSTEIN_TAFEL = { x: 257, z: 981 } as const;

type Haus = readonly [dx: number, dz: number, w: number, d: number, front: Seite, etagen: 1 | 2];

/** Mögliche Bauplätze rund um den Platz, die besten zuerst; das Feld im Norden gehört dem Wahrzeichen. */
const PLAETZE: readonly Haus[] = [
  [-18, -13, 6, 5.4, 's', 1],
  [18, -13, 6.4, 5.4, 's', 2],
  [-20, 2, 5.4, 6, 'o', 1],
  [20, 2, 5.4, 6, 'w', 1],
  [-16, 17, 6.4, 5.4, 'n', 2],
  [16, 17, 6, 5.4, 'n', 1],
  [-5, 24, 6, 5.4, 'n', 1],
  [9, 27, 6, 5, 'n', 1],
  [-29, -12, 5, 5.6, 'o', 1],
  [29, -12, 5, 5.6, 'w', 1],
  [-29, 14, 5, 5.6, 'o', 1],
  [29, 14, 5, 5.6, 'w', 1],
  [-27, -27, 6, 5, 's', 1],
  [27, -27, 6, 5, 's', 1],
  [-27, 28, 6, 5, 'n', 1],
  [27, 28, 6, 5, 'n', 1],
];

/** Bauplätze eines Weilers: enger um den kleinen Platz. */
const WEILER_PLAETZE: readonly Haus[] = [
  [-14, -6, 6, 5.4, 'o', 1],
  [14, -6, 6, 5.4, 'w', 2],
  [-14, 11, 6, 5.4, 'o', 1],
  [14, 11, 6, 5.4, 'w', 1],
  [-2, 17, 6.4, 5.4, 'n', 1],
  [10, 19, 5.4, 5, 'n', 1],
  [-16, 19, 5, 5, 'n', 1],
];

/** Gewünschte Zahl der Häuser je Dorf und Weiler. */
const ANZAHL: Readonly<Record<DorfId | WeilerId, number>> = {
  orschelhagen: 5, oferdingen: 4, sickenhausen: 4, degerschlacht: 3, reicheneck: 4, bronnweiler: 5, glems: 3,
  eningen: 10, wannweil: 8, rommelsbach: 9, sondelfingen: 9, ohmenhausen: 8, goenningen: 9, altenburg: 6, mittelstadt: 8, lichtenstein: 7, hohbuch: 6,
};

/** Flächen, die ein Haus frei lassen muss (Versatz zur Platzmitte): etwa Tulpenfelder. */
const SPERREN: Partial<Record<DorfId | WeilerId, readonly OrtsFlaeche[]>> = {
  goenningen: [{ x0: 12, z0: 6, x1: 34, z1: 34 }],
  lichtenstein: [{ x0: -16, z0: -36, x1: 16, z1: -14 }],
  hohbuch: [{ x0: -16, z0: -36, x1: 16, z1: -14 }],
};

const ueberlappt = (a: OrtsFlaeche, b: OrtsFlaeche): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** Liegt die Fläche weit genug von allen Linienzügen? Geprüft an einem 1-m-Raster. */
function abseits(f: OrtsFlaeche, linie: readonly (readonly [number, number])[], abstand: number): boolean {
  for (let x = f.x0; x <= f.x1 + 0.5; x += 1) for (let z = f.z0; z <= f.z1 + 0.5; z += 1) if (linienAbstand(x, z, linie) < abstand) return false;
  return true;
}

function waehle(o: Ortschaft): Haus[] {
  const id = o.id as DorfId | WeilerId;
  const out: Haus[] = [];
  for (const h of o.weiler ? WEILER_PLAETZE : PLAETZE) {
    if (out.length >= ANZAHL[id]) break;
    const [dx, dz, w, d] = h;
    const lokal = { x0: dx - w / 2, z0: dz - d / 2, x1: dx + w / 2, z1: dz + d / 2 };
    if (SPERREN[id]?.some((s) => ueberlappt(lokal, s))) continue;
    const welt = { x0: o.x + lokal.x0, z0: o.z + lokal.z0, x1: o.x + lokal.x1, z1: o.z + lokal.z1 };
    if (!abseits(welt, o.weg, 3.6)) continue;
    if (TRASSEN.some((t) => !abseits(welt, t.punkte, TRASSE_STREIFEN / 2 + 1))) continue;
    out.push(h);
  }
  return out;
}

const HAEUSER = new Map<DorfId | WeilerId, Haus[]>(ORTSCHAFTEN.filter((o) => o.dorf).map((o) => [o.id as DorfId | WeilerId, waehle(o)]));

/** Grundrisse der Häuser eines Dorfs in der Welt. */
export function dorfHausFlaechen(id: DorfId | WeilerId): OrtsFlaeche[] {
  const o = ortschaft(id);
  return HAEUSER.get(id)!.map(([dx, dz, w, d]) => ({ x0: o.x + dx - w / 2, z0: o.z + dz - d / 2, x1: o.x + dx + w / 2, z1: o.z + dz + d / 2 }));
}

/** Ein großer Block mit Satteldach und Tor nach Süden (Lagerhaus, Kirchenschiff, Hörsaal). */
function halle(b: Bau, cx: number, cz: number, w: number, d: number, h: number, holz = false, dach = 3.2): void {
  b.put(TOWN, holz ? 'wall-wood-block' : 'wall-block', [cx, 0, cz], 0, [w, h, d], true);
  satteldach(b, TOWN, 'roof-high', cx - w / 2 - 0.3, cz - d / 2 - 0.3, cx + w / 2 + 0.3, cz + d / 2 + 0.3, h, dach);
  platte(b, holz ? 'wall-wood-doorway-square-wide' : 'wall-doorway-square-wide', 's', cz + d / 2, cx, 3, 0, 3);
  for (const s of [-1, 1]) platte(b, 'wall-window-glass', 's', cz + d / 2, cx + s * (w / 2 - 1.6), 2.2, 0.6, 2.2);
}

/** Zwei Marktstände mit Karren und Kisten. */
function stand(b: Bau, x: number, z: number, farbe: 'stall-red' | 'stall-green'): void {
  b.put(TOWN, farbe, [x, 0, z], 0, CELL, true);
  b.put('survival-kit', 'box', [x + 1.8, 0, z + 0.4], 0, CELL, true);
}

/** Gestreute Blumen als Reihen: ein Feld von `nx` × `nz` Büscheln. */
function feld(b: Bau, x: number, z: number, nx: number, nz: number, modell: string, s = 2.6): void {
  for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) b.put(NATUR, modell, [x + i * 1.2, 0, z + j * 1.4], 0, s);
}

type Wahrzeichen = (b: Bau, x: number, z: number, o: Ortschaft) => void;

/** `x`, `z`: Mitte des Felds nördlich des Platzes. */
const WAHRZEICHEN: Readonly<Record<DorfId | WeilerId, Wahrzeichen>> = {
  // Riesenwürfel mit Augen aus Steinen.
  orschelhagen: (b, x, z) => {
    for (const [dx, dz, s, augen] of [[-3.4, 0, 4, 5], [2.6, 1, 2.8, 3], [-2.6, 0.4, 2, 2]] as const) {
      const y = augen === 2 ? 4 : 0;
      b.put(TOWN, 'wall-block', [x + dx, y, z + dz], 0, [s, s, s], true);
      const punkte = augen === 5 ? [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]] : augen === 3 ? [[-1, -1], [0, 0], [1, 1]] : [[-1, -1], [1, 1]];
      for (const [px, py] of punkte) b.put(NATUR, 'stone_smallA', [x + dx + px! * s * 0.27, y + s * 0.5 + py! * s * 0.27 - 0.1, z + dz + s / 2], 0, s * 0.8);
    }
  },
  // Schachfeld aus hellen und dunklen Platten mit zwei Türmen.
  oferdingen: (b, x, z) => {
    for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) b.put(TOWN, (i + j) % 2 === 0 ? 'wall-block' : 'wall-wood-block', [x - 4.2 + i * 1.2, 0, z - 4.2 + j * 1.2], 0, [1.2, 0.08, 1.2]);
    for (const s of [-1, 1]) turm(b, x + s * 7, z, CELL * 0.9, 1);
  },
  // Aufgestellte Dominosteine, der letzte schon gekippt.
  sickenhausen: (b, x, z) => {
    for (let i = 0; i < 6; i += 1) {
      const dx = -6 + i * 2.4;
      b.put(TOWN, 'wall-block', [x + dx, 0, z + Math.sin(i * 0.8) * 1.5], 0, [1.6, 3.2, 0.5], true);
      for (const py of [0.7, 2.3]) b.put(NATUR, 'stone_smallA', [x + dx + (i % 2 === 0 ? 0 : 0.3), py, z + Math.sin(i * 0.8) * 1.5 + 0.25], 0, 1.6);
    }
  },
  // Rübenbeete und ein voll beladener Karren.
  degerschlacht: (b, x, z) => {
    for (let i = 0; i < 5; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        b.put(NATUR, 'crops_dirtRow', [x - 6 + i * 3, 0, z - 4 + j * 2.4], 0, 2.4);
        b.put(NATUR, 'crops_leafsStageB', [x - 6 + i * 3, 0.1, z - 4 + j * 2.4], 0, 2.4);
      }
    }
    b.put(TOWN, 'cart-high', [x + 9.5, 0, z], 90, CELL, true);
  },
  // Vier Marktstände mit Kisten und Fässern.
  reicheneck: (b, x, z) => {
    for (const [i, dx] of [-7.5, -2.5, 2.5, 7.5].entries()) stand(b, x + dx - 0.9, z + (i % 2) * 1.2, i % 2 === 0 ? 'stall-red' : 'stall-green');
    for (const dx of [-5, 0, 5]) b.put('survival-kit', 'barrel', [x + dx, 0, z - 3], 0, CELL * 1.2, true);
  },
  // Eine Kette aus Bänken rund um eine hohe Laterne: Jede Karte führt zur nächsten.
  bronnweiler: (b, x, z) => {
    b.put(TOWN, 'lantern', [x, 0, z], 0, CELL * 2, true);
    for (let i = 0; i < 8; i += 1) {
      const w = (i / 8) * Math.PI * 2;
      b.put(TOWN, i % 2 === 0 ? 'stall-bench' : 'stall-stool', [x + Math.cos(w) * 5, 0, z + Math.sin(w) * 4.5], 0, CELL * 0.9);
    }
    for (const s of [-1, 1]) b.put(TOWN, 'tree-high', [x + s * 9, 0, z], 0, 3, true);
  },
  // Glockenstuhl mit Dach, ringsum Obstbäume.
  glems: (b, x, z) => {
    for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [x + s * 1.8, 0, z], 0, [CELL * 0.8, 4.2, CELL * 0.8], true);
    b.put(TOWN, 'wall-wood-block', [x, 4.2, z], 0, [4.4, 0.4, 0.6]);
    satteldach(b, TOWN, 'roof-high', x - 2.6, z - 1.2, x + 2.6, z + 1.2, 4.6, 1.8);
    b.put('survival-kit', 'bucket', [x, 2.6, z], 0, CELL * 2.6);
    for (const [dx, dz] of [[-9, -2], [-6, 4], [6, 4], [9, -2], [-4, -5], [4, -5]] as const) {
      b.put(NATUR, 'tree_fat', [x + dx, 0, z + dz], 0, 4, true);
      b.put(NATUR, 'flower_redA', [x + dx + 1.1, 0, z + dz + 1], 0, 2.4);
    }
  },
  // Krämerlager mit Ständen und hoch beladenem Karren.
  eningen: (b, x, z) => {
    halle(b, x, z - 2, 10, 7, 4.2, true);
    stand(b, x - 8.5, z + 2, 'stall-red');
    stand(b, x + 7, z + 2, 'stall-green');
    b.put(TOWN, 'cart-high', [x + 9, 0, z - 4], 90, CELL, true);
    for (const [dx, dz] of [[-6.6, 3], [-6.2, -4.6], [6, -4.8]] as const) b.put('survival-kit', 'barrel', [x + dx, 0, z + dz], 0, CELL * 1.2, true);
  },
  // Turmruine ohne Dach, Trümmer und eine Schlange aus Steinen (Sage).
  wannweil: (b, x, z) => {
    const s = CELL * 2;
    b.put(CASTLE, 'tower-square-base', [x, 0, z], 0, s, true);
    b.put(CASTLE, 'tower-square-mid-open', [x, 1.01 * s, z], 0, s);
    for (const [dx, dz, m] of [[-4.2, 1.6, 'rock_largeA'], [4, -1.5, 'rock_largeB'], [3.6, 2.6, 'rock_smallA']] as const) b.put(NATUR, m, [x + dx, 0, z + dz], 0, 3, true);
    for (let i = 0; i < 12; i += 1) b.put(NATUR, 'stone_smallA', [x - 7 + i * 0.9, 0, z + 5.4 + Math.sin(i * 0.9) * 1.1], 0, i === 11 ? 5 : 3.2);
  },
  // Obstbäume und Tuchbahnen der Weber.
  rommelsbach: (b, x, z) => {
    for (const [dx, dz] of [[-8, -3], [-3, -5], [3, -3], [8, -5], [-9, 3], [9, 3]] as const) {
      b.put(NATUR, 'tree_fat', [x + dx, 0, z + dz], 0, 4.2, true);
      b.put(NATUR, 'flower_redA', [x + dx + 1.2, 0, z + dz + 1], 0, 2.4);
    }
    for (const [dx, f] of [[-2.4, 'red'], [0, 'green'], [2.4, 'red']] as const) {
      b.put(TOWN, 'pillar-wood', [x + dx, 0, z + 1.5], 0, [CELL * 0.5, 3, CELL * 0.5], true);
      b.put(TOWN, `banner-${f}`, [x + dx - 0.9, 0, z + 1.5], 0, CELL);
    }
    b.put(TOWN, 'cart', [x - 6, 0, z + 5], 90, CELL * 0.9, true);
  },
  // Stephanuskirche: Turm mit Kirchenschiff.
  sondelfingen: (b, x, z) => {
    halle(b, x + 2.5, z - 1, 9, 6.4, 4.6, false, 3.6);
    turm(b, x - 5, z - 1, CELL * 1.5, 2);
    for (const s of [-1, 1]) b.put(TOWN, 'tree-high', [x + s * 10.5, 0, z + 2], 0, 2.6, true);
  },
  // Dörrofen und Trockengestelle für die Hutzeln.
  ohmenhausen: (b, x, z) => {
    halle(b, x - 4, z - 2, 6, 5, 3, false, 2.4);
    b.put(TOWN, 'chimney', [x - 2.5, 4.2, z - 3], 0, CELL * 1.6);
    b.put(NATUR, 'campfire_stones', [x - 4, 0, z + 2], 0, 3);
    for (let i = 0; i < 3; i += 1) {
      b.put(NATUR, 'log_stack', [x + 3 + i * 3, 0, z - 3], 0, 2.6, true);
      b.put('survival-kit', 'barrel', [x + 3 + i * 3, 0, z + 1], 0, CELL * 1.2, true);
    }
    for (const dx of [-10, 10]) b.put(TOWN, 'tree', [x + dx, 0, z + 2], 0, 3, true);
  },
  // Tulpenfelder und der Stand des Samenhändlers.
  goenningen: (b, x, z, o) => {
    halle(b, x - 2, z - 2, 8, 6, 3.6, true);
    stand(b, x + 6, z + 1, 'stall-red');
    for (const [i, m] of (['flower_redA', 'flower_yellowA', 'flower_purpleA', 'flower_redB', 'flower_yellowB'] as const).entries()) feld(b, o.x + 14 + i * 4, o.z + 9, 3, 15, m);
    feld(b, x - 14, z, 5, 4, 'flower_yellowA');
  },
  // Römisches Landgut: Säulenreihen, Mauerreste und eine Statue.
  altenburg: (b, x, z) => {
    for (let i = -3; i <= 3; i += 1) {
      b.put(TOWN, 'pillar-stone', [x + i * 2.6, 0, z + 3], 0, [CELL * 0.8, 3.4, CELL * 0.8], true);
      b.put(TOWN, 'pillar-stone', [x + i * 2.6, 0, z - 4], 0, [CELL * 0.8, i % 2 === 0 ? 3.4 : 1.4, CELL * 0.8], true);
    }
    b.put(TOWN, 'wall-block', [x, 3.4, z + 3], 0, [17, 0.6, 1]);
    b.put(TOWN, 'wall-block', [x - 8.8, 0, z - 0.5], 0, [0.6, 1.6, 6], true);
    b.put(TOWN, 'wall-block', [x + 8.8, 0, z - 0.5], 0, [0.6, 1, 6], true);
    b.put(NATUR, 'statue_obelisk', [x, 0, z - 0.5], 0, 3.6, true);
  },
  // Lagerhaus am Neckar und der Anleger mit Kahn (der Fluss liegt nördlich, außerhalb des Orts).
  mittelstadt: (b, x, z, o) => {
    halle(b, x, z - 1, 9, 6, 3.6, true);
    for (const dx of [-6.6, 6.4, 8]) b.put('survival-kit', 'barrel', [o.x + dx, 0, z + 1], 0, CELL * 1.2, true);
    // Bohlen vom Ort ans Ufer und in den Fluss.
    for (let zz = o.z - 40; zz >= o.z - 58; zz -= 2.4) b.put(TOWN, 'planks', [o.x, 0, zz], 0, CELL);
    for (const s of [-1, 1]) for (const dz of [-52, -58]) b.put(TOWN, 'pillar-wood', [o.x + s * 1.5, WASSER_Y - 0.8, o.z + dz], 0, [CELL * 0.4, 2.2, CELL * 0.4]);
    b.put(NATUR, 'canoe', [o.x + 3.4, WASSER_Y, o.z - 60], 0, 3.4);
  },
  // Schlösschen auf einem Felsen an der Kante des Albtraufs (`albtrauf.ts`), darunter die Felswand.
  lichtenstein: (b, x) => {
    const [z, y] = [felsKante(x) + 7, ALBTRAUF_HOEHE];
    // Felsbrocken am Fuß der Wand; die Wand selbst ist das steile Gelände.
    for (const [fx, m, hoch] of [[266, 'rock_largeA', 3], [283, 'rock_tallB', 4], [297, 'rock_largeB', 3.4], [316, 'rock_tallA', 3.6], [334, 'rock_largeA', 4]] as const) b.put(NATUR, m, [fx, 0, felsKante(fx) - 7], 0, hoch, true);
    // Gemauerter Sockel auf der Felsnase.
    b.stoff = 'kalk';
    b.put(TOWN, 'wall-block', [x + 0.5, y - 4, z - 2.5], 0, [10, 9, 7], true);
    for (const [dx, dz] of [[-7.4, 1], [7.4, 0], [-9, 8]] as const) b.put(NATUR, 'rock_tallA', [x + dx, y, z + dz], 0, 4, true);
    b.put(TOWN, 'wall-block', [x + 0.6, y + 5, z - 2], 0, [6.4, 3.4, 5]);
    satteldach(b, TOWN, 'roof-high', x - 2.9, z - 4.8, x + 4.1, z + 0.8, y + 8.4, 2.6);
    const top = turm(b, x - 3.6, z - 2, CELL, 2, false, y + 5);
    b.put(CASTLE, 'flag', [x - 3.6, top, z - 2], 0, CELL);
    for (const dx of [-0.8, 2.2]) platte(b, 'wall-window-glass', 'n', z - 4.5, x + dx, 2, y + 5.6, 2);
    delete b.stoff;
    for (const [dx, dz] of [[14, 8], [22, 14], [-2, 26], [34, 10], [46, 18], [18, 34]] as const) b.put(TOWN, 'tree-high', [x + dx, y, z + dz], 0, 3, true);
    // Pfosten der Tafel am Fuß des Aufstiegs.
    for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [LICHTENSTEIN_TAFEL.x + s * 2, 0, LICHTENSTEIN_TAFEL.z + 0.1], 0, [CELL * 0.4, 3.2, CELL * 0.4]);
  },
  // Hochschulcampus: zwei Hörsäle, Säulengang und Bänke.
  hohbuch: (b, x, z) => {
    halle(b, x - 8, z - 3, 10, 6, 5.4, false, 2);
    halle(b, x + 8, z - 3, 10, 6, 4.2, true, 2);
    for (let i = -2; i <= 2; i += 1) b.put(TOWN, 'pillar-stone', [x + i * 2.4, 0, z + 2.5], 0, [CELL * 0.6, 3, CELL * 0.6], true);
    b.put(TOWN, 'wall-block', [x, 3, z + 2.5], 0, [11, 0.4, 1.4]);
    for (const dx of [-9, 9]) b.put(TOWN, 'stall-bench', [x + dx, 0, z + 4.5], 0, CELL * 0.8);
  },
};

/** Mitte des Wahrzeichens nördlich der Platzmitte. */
export const WAHRZEICHEN_NORD = 24;
const WAHRZEICHEN_NORD_WEILER = 16;

export function baueDorf(b: Bau, o: Ortschaft): void {
  const id = o.id as DorfId | WeilerId;
  const { x, z, platz } = o;
  const nord = o.weiler ? WAHRZEICHEN_NORD_WEILER : WAHRZEICHEN_NORD;
  HAEUSER.get(id)!.forEach(([dx, dz, w, d, front, etagen], i) => {
    fachwerkhaus(b, { cx: x + dx, cz: z + dz, w, d, front, etagen, dachH: 2 + (i % 3) * 0.4, from: `${id}-haus-${i}`, schornstein: i % 3 === 0, schlicht: true });
  });
  b.from = `${id}-platz`;
  // Brunnen seitlich der Mitte: Der Weg endet auf dem Platz.
  // In Weilern in die Ecke, die am weitesten vom Weg liegt.
  const [bx, bz] = o.weiler
    ? ([[3.4, 3.4], [-3.4, 3.4], [3.4, -3.4], [-3.4, -3.4]] as const).map(([dx, dz]) => [x + dx, z + dz] as const).reduce((a, c) => (linienAbstand(c[0], c[1], o.weg) > linienAbstand(a[0], a[1], o.weg) + 0.1 ? c : a))
    : [x + 4.6, z + 4.6];
  b.put(TOWN, 'fountain-round', [bx, 0, bz], 0, CELL * (o.weiler ? 0.6 : 0.8), true);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.put(TOWN, 'lantern', [x + sx * (platz - 1), 0, z + sz * (platz - 1)], 0, CELL);
  b.from = `${id}-wahrzeichen`;
  WAHRZEICHEN[id](b, x, z - nord, o);
}
