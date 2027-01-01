/*
 * Häuser der drei Kleinstädte (Maße und Lage in `ortschaften.ts`): je 15 Häuser um einen Platz, dazu die Wahrzeichen.
 * Alles sind Kenney-Teile in `Welt.teile`; die Bühne fasst sie wie in der Stadt zu wenigen Netzen zusammen. Die Orte
 * liegen auf Höhe 0. Portale stehen in `orte.ts`. Rein, ohne three und DOM.
 */
import { Bau, bannerLage, platte, satteldach, turm, type Seite } from './bau';
import { baueDorf } from './doerferBau';
import { fachwerkhaus } from './haus';
import { ORTSCHAFTEN, PLATZ_HALB, ortschaft, type DorfId, type WeilerId, type Ortschaft, type OrtsFlaeche } from './ortschaften';
import { RAD_R, RAD_SKALA } from './muehle';
import { WASSER_Y } from './relief';
import { CELL } from './spec';

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';

/** Ein Haus: Versatz zur Platzmitte, Breite, Tiefe, Seite der Tür, Stockwerke. */
type StadtId = Exclude<Ortschaft['id'], DorfId | WeilerId>;
type Haus = readonly [dx: number, dz: number, w: number, d: number, front: Seite, etagen: 1 | 2];

/** Nord- und Seitenreihen sind in allen drei Orten gleich; die Lücken lassen Wege und Wahrzeichen durch. */
const REIHEN: readonly Haus[] = [
  [-22, -22, 7, 6, 's', 2],
  [-11, -22, 6, 5.4, 's', 1],
  [11, -22, 6.6, 6, 's', 2],
  [22, -22, 7, 5.4, 's', 2],
  [-25, -9, 6, 7, 'o', 2],
  [-25, 9, 6, 6.4, 'o', 1],
  [25, -9, 6, 6.4, 'w', 1],
  [25, 9, 6, 7, 'w', 2],
  [-22, 22, 7, 5.4, 'n', 2],
  [-11, 22, 6.4, 6, 'n', 1],
  [11, 22, 7, 5.4, 'n', 2],
  [22, 22, 6.4, 6, 'n', 1],
];

const HAEUSER: Readonly<Record<StadtId, readonly Haus[]>> = {
  betzingen: [...REIHEN, [0, 24, 6.4, 6, 'n', 2], [-37, -20, 6, 6.4, 'o', 1], [-37, 20, 6, 7, 'o', 2]],
  pfullingen: [...REIHEN, [0, 24, 6.4, 6, 'n', 2], [-22, -37, 7, 5.4, 's', 1], [20, -37, 6.4, 5.4, 's', 2]],
  // Metzingen: Der Weg kommt von Süden in die Mitte.
  metzingen: [...REIHEN, [-37, -20, 6, 6.4, 'o', 2], [-37, 20, 6, 6.4, 'o', 1], [37, -20, 6, 6.4, 'w', 1]],
};

/** Scheune (Zehntscheuer, Kelter): hoher Holzbau mit großem Dach und breitem Tor zur Seite `front`. */
function scheune(b: Bau, cx: number, cz: number, w: number, d: number, front: Seite): void {
  b.put(TOWN, 'wall-block', [cx, 0, cz], 0, [w, 1.2, d], true);
  b.put(TOWN, 'wall-wood-block', [cx, 1.2, cz], 0, [w, 3.6, d], true);
  satteldach(b, TOWN, 'roof-high', cx - w / 2 - 0.3, cz - d / 2 - 0.3, cx + w / 2 + 0.3, cz + d / 2 + 0.3, 4.8, 4.2);
  const quer = front === 'n' || front === 's';
  const kante = front === 'o' ? cx + w / 2 : front === 'w' ? cx - w / 2 : front === 'n' ? cz - d / 2 : cz + d / 2;
  const mitte = quer ? cx : cz;
  const lang = quer ? w : d;
  platte(b, 'wall-wood-doorway-square-wide', front, kante, mitte, 3.6, 0, 3.6);
  for (const s of [-1, 1]) platte(b, 'wall-wood-detail-cross', front, kante, mitte + s * (lang / 2 - 1.4), 2.4, 1.2, 2.4);
}

function fass(b: Bau, x: number, z: number, s = CELL): void {
  b.put('survival-kit', 'barrel', [x, 0, z], 0, s * 1.3, true);
}

/** Pfosten mit Fahne: Tücher der Weber, Häute der Gerber. */
function tuch(b: Bau, x: number, z: number, farbe: 'red' | 'green'): void {
  b.put(TOWN, 'pillar-wood', [x, 0, z], 0, [CELL * 0.5, 3, CELL * 0.5], true);
  b.put(TOWN, `banner-${farbe}`, [x - 0.9, 0, z], 0, CELL);
}

/** Wassermühle: Fachwerkhaus mit Rad an der Ostseite, die Nabe bei `radX`. */
function wassermuehle(b: Bau, cx: number, cz: number, radX: number): void {
  fachwerkhaus(b, { cx, cz, w: 6, d: 6, front: 'w', etagen: 2, dachH: 2.6 });
  b.put(TOWN, 'watermill', [radX, WASSER_Y + RAD_R - 0.15, cz], 0, RAD_SKALA);
  // Welle vom Rad ins Haus und ein Steg-Pfosten davor.
  b.put(TOWN, 'wall-wood-block', [(cx + 3 + radX) / 2, WASSER_Y + RAD_R - 0.3, cz], 0, [radX - cx - 3, 0.3, 0.3]);
  b.block(radX - 0.9, cz - RAD_R, radX + 0.9, cz + RAD_R);
}

function platz(b: Bau, o: Ortschaft): void {
  const { x, z } = o;
  b.put(TOWN, 'fountain-round', [x, 0, z], 0, CELL * 1.2, true);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    b.put(TOWN, 'lantern', [x + sx * (PLATZ_HALB - 1.5), 0, z + sz * (PLATZ_HALB - 1.5)], 0, CELL);
    b.put(TOWN, 'tree', [x + sx * 17, 0, z + sz * 15], 0, 3, true);
  }
  for (const s of [-1, 1]) b.put(TOWN, 'stall-bench', [x + s * 5, 0, z + 5], 0, CELL * 0.8);
  b.put(TOWN, 'stall-red', [x - 9, 0, z + 9], 90, CELL, true);
  b.put(TOWN, 'stall-green', [x + 9, 0, z + 9], 90, CELL, true);
}

/** Ortsschild am Eingang: zwei Pfosten; die Schrift zeichnet die Bühne (`schilder.ts`). */
function ortsschild(b: Bau, o: Ortschaft): void {
  const { x, z, drehung } = o.schild;
  const laengsX = drehung === 0 || drehung === 180;
  for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [laengsX ? x + s * 2.1 : x, 0, laengsX ? z : z + s * 2.1], 0, [CELL * 0.6, 3.6, CELL * 0.6], true);
}

function betzingen(b: Bau, o: Ortschaft): void {
  const { x, z } = o;
  // Zehntscheuer hinter der Nordreihe.
  b.from = 'betzingen-zehntscheuer';
  scheune(b, x, z - 36, 16, 9, 's');
  for (const [dx, dz] of [[-9.4, -31], [-9.4, -32.4], [9.4, -31]] as const) fass(b, x + dx, z + dz);
  // Mühle am Mühlkanal: Das Rad taucht in den Kanal im Osten.
  b.from = 'betzingen-muehle';
  wassermuehle(b, x + 42, z + 24, x + 48);
  // Weberdorf: Tücher zum Trocknen.
  b.from = 'betzingen-weber';
  for (const [dx, dz, f] of [[-17, -17, 'red'], [17, -17, 'green'], [-17, 17, 'green'], [17, 17, 'red']] as const) tuch(b, x + dx, z + dz, f);
  for (const [dx, f] of [[-34, 'red'], [-31, 'green'], [-28, 'red']] as const) tuch(b, x + dx, z - 2, f);
}

function pfullingen(b: Bau, o: Ortschaft): void {
  const { x, z } = o;
  // Trachtenmuseum: das größte Haus, hinter dem Platz im Norden.
  b.from = 'pfullingen-museum';
  fachwerkhaus(b, { cx: x, cz: z - 37, w: 14, d: 8, front: 's', etagen: 2, dachH: 3.8 });
  for (const s of [-1, 1]) {
    b.put('mini-shop', 'mannequin', [x + s * 5, 0, z - 31.6], 0, 2.4);
    b.put('mini-shop', 'clothing-rack', [x + s * 7.6, 0, z - 31.8], 0, 2.2);
    // Flach an der Südwand (Fensterläden stehen 24 cm vor dem Mauerblock).
    const fahne = bannerLage(x + s * 3.2, z - 32.76, 's', CELL);
    b.put(TOWN, 'banner-red', [fahne.x, 0, fahne.z], fahne.rotY, CELL);
  }
  // Mühlen an der Echaz im Osten.
  b.from = 'pfullingen-muehlen';
  for (const dz of [-22, 24]) wassermuehle(b, x + 52, z + dz, x + 59.5);
  // Urschelstein: Stein der Sage am Platzrand.
  b.from = 'pfullingen-urschel';
  b.put('nature-kit', 'rock_largeA', [x - 8, 0, z - 8], 0, 3.4, true);
  b.put('nature-kit', 'statue_obelisk', [x - 8, 0.8, z - 8], 0, 3.4);
  for (const [dx, dz] of [[-10.2, -6.6], [-6, -6.2], [-9.6, -10]] as const) b.put('nature-kit', 'flower_purpleA', [x + dx, 0, z + dz], 0, 3);
  b.put('nature-kit', 'rock_tallB', [x - 10.4, 0, z - 8.6], 90, 2);
}

function metzingen(b: Bau, o: Ortschaft): void {
  const { x, z } = o;
  // Drei Keltern um den Kelternplatz.
  b.from = 'metzingen-keltern';
  scheune(b, x, z - 36, 16, 9, 's');
  scheune(b, x - 40, z, 9, 13, 'o');
  scheune(b, x + 40, z + 4, 9, 13, 'w');
  for (const [dx, dz] of [[-9.4, -31], [-10.8, -31.4], [9.4, -31], [-33.6, -5], [-33.6, 5], [33.6, -1], [33.6, 9], [-6, -10], [6, -10]] as const) fass(b, x + dx, z + dz);
  b.put(TOWN, 'cart', [x + 8, 0, z - 6], 90, CELL * 0.9, true);
  b.put(TOWN, 'cart', [x - 33, 0, z + 10], 0, CELL * 0.9, true);
  // Gerberhäuser: aufgespannte Häute vor der Südreihe.
  b.from = 'metzingen-gerber';
  for (const [dx, f] of [[-20, 'red'], [-16, 'green'], [16, 'red'], [20, 'green']] as const) tuch(b, x + dx, z + 16, f);
  // Kelternturm als Wahrzeichen von weitem.
  b.from = 'metzingen-turm';
  b.stoff = 'kalk';
  const top = turm(b, x + 37, z + 22, CELL * 1.6, 2);
  delete b.stoff;
  b.put(CASTLE, 'flag', [x + 37, top, z + 22], 0, CELL);
}

const WAHRZEICHEN: Readonly<Record<StadtId, (b: Bau, o: Ortschaft) => void>> = { betzingen, pfullingen, metzingen };

export const HAEUSER_JE_ORT = (id: StadtId): number => HAEUSER[id].length;

/** Grundriss der Häuser eines Orts in der Welt. */
export function hausFlaechen(id: StadtId): OrtsFlaeche[] {
  const o = ortschaft(id);
  return HAEUSER[id].map(([dx, dz, w, d]) => ({ x0: o.x + dx - w / 2, z0: o.z + dz - d / 2, x1: o.x + dx + w / 2, z1: o.z + dz + d / 2 }));
}

export function baueOrtschaften(b: Bau): void {
  for (const o of ORTSCHAFTEN) {
    b.from = `${o.id}-schild`;
    ortsschild(b, o);
    if (o.dorf) {
      baueDorf(b, o);
      continue;
    }
    const id = o.id as StadtId;
    HAEUSER[id].forEach(([dx, dz, w, d, front, etagen], i) => {
      fachwerkhaus(b, { cx: o.x + dx, cz: o.z + dz, w, d, front, etagen, dachH: 2.2 + (i % 3) * 0.4, from: `${o.id}-haus-${i}`, schornstein: i % 3 !== 1 });
    });
    b.from = `${o.id}-platz`;
    platz(b, o);
    WAHRZEICHEN[id](b, o);
  }
}
