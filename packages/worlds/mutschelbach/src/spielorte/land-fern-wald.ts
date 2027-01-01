/* Ferne Länder im Dschungel: Maya-Pyramide, Dschungeltempel, Baumdorf, Forscherlager. */
import { REGENWALD } from '../biome/regenwald';
import { LAGEN, toWelt } from '../lage';
import { urwaldTeile } from '../regenwald';
import { SCHAUPLAETZE } from '../schauplaetze';
import { landOrt } from './land';
import { BURG, LAGERKIT, TIERE, biomKopie, bunt, dach, imPlatz, natur, quader, saeule, type Farbe } from './land-fern-teile';
import { NATUR, TOWN, teil, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

const KALK: Farbe = [188, 180, 154];
const KALK_DUNKEL: Farbe = [150, 146, 122];
const MOOS: Farbe = [112, 132, 82];
const TEMPEL: Farbe = [132, 124, 108];
const TEMPEL_DUNKEL: Farbe = [104, 100, 88];
const LAUB: Farbe = [70, 138, 70];
const LAUB_HELL: Farbe = [104, 166, 72];
const HOLZ: Farbe = [128, 92, 58];
const GOLD: Farbe = [232, 190, 70];
const ROT: Farbe = [170, 72, 52];

const STREU_WALD = (saat: number) => [{ modelle: ['nature-kit/tree_tall_dark', 'nature-kit/tree_detailed_dark', 'nature-kit/tree_palmDetailedTall'], anzahl: 55, groesse: [5, 8] as [number, number], saat, ring: [38, 62] as [number, number] }];
const HIMMEL_WALD = { oben: '#6fb0c8', horizont: '#d5e8d0' };

const urwaldbaum = (i: number, x: number, z: number, g: number): Bauwerk => ({
  name: `baum-${i}`,
  teile: [natur(i % 2 ? 'tree_detailed' : 'tree_tall', x, z, g, i * 90, i % 2 ? LAUB : LAUB_HELL, 0, true), natur('plant_flatTall', x + 1.6, z + 0.8, 7, 0, LAUB_HELL)],
});

function mayaPyramide(x: number, z: number): Bauwerk[] {
  const stufen = 7;
  const h = 2;
  const teile: OrtTeil[] = [];
  for (let i = 0; i < stufen; i += 1) {
    const k = 26 - i * 2.8;
    teile.push(quader(i % 2 ? KALK_DUNKEL : KALK, x, i * h, z, k, h, k, i < 2), quader(KALK, x, i * h + h - 0.25, z, k + 0.5, 0.25, k + 0.5));
  }
  // Die große Treppe an der Südseite.
  for (let i = 0; i < 14; i += 1) {
    const tiefe = 13 - (i * 9.2) / 13;
    teile.push(quader(KALK, x, i, z + tiefe, 4, 1, 1.2, i < 2));
    for (const s of [-1, 1]) teile.push(quader(MOOS, x + s * 2.4, i, z + tiefe, 0.8, 1.35, 1.2));
  }
  const oben = stufen * h;
  teile.push(
    quader(KALK, x, oben, z - 0.5, 7, 3, 5),
    quader([50, 44, 36], x, oben, z + 2.05, 2, 2.2, 0.1),
    quader(ROT, x, oben + 3, z - 0.5, 7.6, 0.6, 5.6),
    quader(KALK, x, oben + 3.6, z - 0.5, 6, 2, 2),
    quader(ROT, x, oben + 5.6, z - 0.5, 6.4, 0.4, 2.4),
    ...[-2, 0, 2].map((dx) => quader(KALK_DUNKEL, x + dx, oben + 6, z - 0.5, 1, 1, 1.4)),
  );
  return [{ name: 'pyramide', teile }];
}

const stele = (i: number, x: number, z: number): Bauwerk => ({ name: `stele-${i}`, teile: [quader(KALK_DUNKEL, x, 0, z, 1.8, 0.4, 1.4, true), natur('statue_obelisk', x, z, [4, 4, 3], 0, KALK, 0.35), quader(MOOS, x, 2.2, z + 0.5, 0.8, 0.8, 0.15)] });

const maya = (): SpielOrt =>
  landOrt({
    id: 'maya-pyramide',
    name: 'Steintisch an der Maya-Pyramide',
    text: 'Vor den Stufen der Pyramide wird Feld in Feld gedacht.',
    tisch: [0, 16],
    spiele: [{ id: 'ultimate-tic-tac-toe', knopf: 'Ultimate Tic-Tac-Toe spielen' }],
    schmuck: [
      [TOWN, 'pillar-stone', -4, -2, [3, 2.2, 3], 0, true],
      [TOWN, 'pillar-stone', 4, -2, [3, 1.4, 3], 0, true],
      [NATUR, 'pot_large', -5, 0.4, 2.4, 0, true],
      [NATUR, 'stone_largeA', 5, 0.4, 2, 0, true],
      [NATUR, 'plant_bushLarge', -5.4, 3, 2.6],
      [NATUR, 'flower_redA', 4.8, 2.4, 3],
      [NATUR, 'flower_yellowA', 5.4, 3.4, 3],
      [NATUR, 'log', -4, 4.6, 2.4, 90, true],
    ],
    bauten: () => [
      ...mayaPyramide(0, -18),
      stele(0, -15, 4),
      stele(1, 15, 4),
      stele(2, -18, -6),
      stele(3, 18, -6),
      ...([[-27, -28, 12], [27, -28, 13], [-29, -12, 10], [29, -10, 11], [-28, 5, 9], [28, 8, 10], [-19, -31, 9], [20, -31, 10]] as const).map(([x, z, g], i) => urwaldbaum(i, x, z, g)),
    ],
    boden: '#6f9650',
    himmel: HIMMEL_WALD,
    streu: STREU_WALD(51),
  });

/** Ein Turm wie eine Lotosknospe. */
function prasat(name: string, x: number, z: number, b: number, sockel: number): Bauwerk {
  const teile: OrtTeil[] = [quader(TEMPEL_DUNKEL, x, 0, z, b + 1.6, sockel, b + 1.6, true)];
  let y = sockel;
  for (const [i, f] of [1, 0.92, 0.8, 0.66, 0.5, 0.34].entries()) {
    const h = i === 0 ? b * 0.7 : b * 0.35;
    teile.push(quader(i % 2 ? TEMPEL_DUNKEL : TEMPEL, x, y, z, b * f, h, b * f), quader(TEMPEL, x, y + h - 0.2, z, b * f + 0.5, 0.35, b * f + 0.5));
    y += h;
  }
  teile.push(dach(TEMPEL, x, y, z, b * 0.34, b * 0.5), quader([40, 36, 30], x, sockel, z + b / 2 + 0.02, b * 0.3, b * 0.45, 0.1));
  return { name, teile };
}

/** Galeriemauer, über die Wurzeln kriechen. */
function wurzelmauer(name: string, x0: number, x1: number, z: number, h: number): Bauwerk {
  const teile: OrtTeil[] = [];
  const n = Math.round((x1 - x0) / 3);
  const b = (x1 - x0) / n;
  for (let i = 0; i < n; i += 1) {
    const x = x0 + (i + 0.5) * b;
    teile.push(quader(i % 2 ? TEMPEL : TEMPEL_DUNKEL, x, 0, z, b, h, 1.4, true), quader(MOOS, x, h, z, b, 0.3, 1.7));
    if (i % 2 === 0) teile.push(quader(HOLZ, x, 0, z + 0.85, 0.35, h + 0.5, 0.3), quader(HOLZ, x + 0.5, h * 0.4, z + 0.85, 0.25, h * 0.7, 0.25), natur('log_large', x + 0.4, z + 1.4, [2.6, 2, 1.6], 90, HOLZ));
  }
  return { name, teile };
}

const dschungeltempel = (): SpielOrt =>
  landOrt({
    id: 'dschungeltempel',
    name: 'Tempeltisch im Dschungel',
    text: 'Wo Wurzeln über die Mauern wachsen, reiht man Stein an Stein.',
    tisch: [0, 16],
    spiele: [{ id: 'five-wins', knopf: '5 gewinnt spielen' }],
    schmuck: [
      [TOWN, 'lantern', -3.8, -2.4, 2.4, 0, true],
      [TOWN, 'lantern', 3.8, -2.4, 2.4, 0, true],
      [NATUR, 'stump_old', -5, 0.6, 3, 0, true],
      [NATUR, 'log_large', 5.2, -0.4, 2.4, 90, true],
      [NATUR, 'stone_smallA', -4.4, 2.4, 3],
      [NATUR, 'mushroom_redGroup', 4.6, 2.6, 3],
      [NATUR, 'plant_flatTall', -5.4, -1.4, 7],
      [NATUR, 'plant_bushLarge', 5.4, -3, 2.6],
    ],
    bauten: () => [
      prasat('turm-mitte', 0, -23, 7, 4),
      prasat('turm-west', -11, -19, 4.6, 2.4),
      prasat('turm-ost', 11, -19, 4.6, 2.4),
      prasat('turm-nordwest', -17, -29, 3.6, 2),
      prasat('turm-nordost', 17, -29, 3.6, 2),
      wurzelmauer('mauer-west', -24, -3, -11, 3),
      wurzelmauer('mauer-ost', 3, 24, -11, 3),
      // Das Tor in der Mitte.
      { name: 'tor', teile: [quader(TEMPEL_DUNKEL, -2.4, 0, -11, 1.2, 4, 2, true), quader(TEMPEL_DUNKEL, 2.4, 0, -11, 1.2, 4, 2, true), quader(TEMPEL, 0, 4, -11, 6.6, 1, 2.2), dach(TEMPEL, 0, 5, -11, 3.6, 2.4, 2)] },
      ...([[-22, -13.5, 13], [21, -13, 11], [-28, -24, 11], [27, -22, 12], [-29, 2, 9], [29, 4, 10], [-8, -30.5, 9], [9, -30.5, 10]] as const).map(([x, z, g], i) => urwaldbaum(i, x, z, g)),
    ],
    boden: '#65894a',
    himmel: HIMMEL_WALD,
    streu: STREU_WALD(53),
  });

/** Stege, Plattformen und Treppen des Baumdorfs aus der Welt, für die Miniaturwelt. */
function baumdorfStege(): Bauwerk {
  const platz = SCHAUPLAETZE.find((p) => p.id === 'baumdorf')!;
  const teile = urwaldTeile().map((t): OrtTeil => {
    const [x, z] = toWelt(LAGEN.regen, t.pos[0], t.pos[2]);
    // Die Teile stehen auf absoluten Höhen; das Dorf liegt im Tal bei 10 m.
    return { ...t, pos: [x - platz.x, t.pos[1] - 10, z - platz.z], rotY: 90, scale: t.scale ?? 1, solid: false };
  });
  return { name: 'stege', teile: imPlatz('baumdorf', teile.filter((t) => t.pos[1] > -1 && Math.abs(t.pos[0]) < 35 && Math.abs(t.pos[2]) < 35)), nurMiniatur: true };
}

const baumdorf = (): SpielOrt =>
  landOrt({
    id: 'baumdorf',
    name: 'Kartentisch im Baumdorf',
    text: 'Unter den Hängebrücken fliegen die Karten.',
    tisch: [-4, 30],
    spiele: [{ id: 'uno', knopf: 'Eins! spielen' }],
    schmuck: [
      [TOWN, 'lantern', -3.8, -2.6, 2.4, 0, true],
      [TOWN, 'lantern', 3.8, -2.6, 2.4, 0, true],
      [LAGERKIT, 'box', -5, 0, 3.4, 0, true],
      [LAGERKIT, 'barrel', 5, 0, 3, 0, true],
      [NATUR, 'stump_round', -4.6, 2.4, 3, 0, true],
      [NATUR, 'mushroom_tanGroup', 4.6, 2.6, 3],
      [NATUR, 'plant_bushLarge', -5.4, -3, 2.6],
      [NATUR, 'flower_redA', 5.2, -3, 3],
    ],
    bauten: () => [
      baumdorfStege(),
      biomKopie('baumdorf', REGENWALD, 'baumdorf'),
      ...([[-29, -26, 12], [29, -20, 13], [-28, 8, 10], [28, 12, 11], [-16, -30, 10], [20, -30, 9]] as const).map(([x, z, g], i) => urwaldbaum(i, x, z, g)),
    ],
    boden: '#5f8a48',
    himmel: HIMMEL_WALD,
    streu: STREU_WALD(57),
  });

/** Funkmast mit Glocke unter einem kleinen Dach. */
function funkglocke(x: number, z: number): Bauwerk {
  const teile: OrtTeil[] = [];
  for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) teile.push(bunt(HOLZ, TOWN, 'pillar-wood', x + dx, 0, z + dz, [2, 5, 2], 0, true));
  teile.push(
    quader(HOLZ, x, 4.8, z, 4, 0.3, 4),
    bunt(GOLD, BURG, 'tower-hexagon-base', x, 2.9, z, [2, 0.9, 2]),
    dach(GOLD, x, 4.05, z, 1.5, 0.8),
    quader(GOLD, x, 2.5, z, 0.4, 0.4, 0.4),
    dach(ROT, x, 5.1, z, 5, 2.4),
    saeule([150, 154, 160], x, 7.2, z, 0.35, 6),
    ...[9, 11, 13].map((y) => quader([150, 154, 160], x, y, z, 2.2 - (y - 9) * 0.35, 0.15, 0.15)),
    quader(ROT, x, 13.2, z, 0.6, 0.6, 0.6),
  );
  return { name: 'funkglocke', teile };
}

const zelt = (i: number, x: number, z: number, g: number): Bauwerk => ({ name: `zelt-${i}`, teile: [natur('tent_detailedOpen', x, z, g, 0, undefined, 0, true), teil(LAGERKIT, 'box', x + g * 0.6, 0, z + 0.6, 3.6, 0, true), teil(LAGERKIT, 'bedroll', x - g * 0.6, 0, z + 0.8, 3)] });

const forscherlager = (): SpielOrt =>
  landOrt({
    id: 'forscherlager',
    name: 'Funktisch im Forscherlager',
    text: 'Zwischen Zelten und Funkglocke: Wer drückt zuerst?',
    tisch: [0, 14],
    spiele: [{ id: 'button-quiz', knopf: 'Button Quiz spielen', flach: true }],
    schmuck: [
      [LAGERKIT, 'workbench', -4.6, -1.4, 3, 0, true],
      [LAGERKIT, 'box', -5, 1, 3.4, 0, true],
      [LAGERKIT, 'barrel', 4.8, -2, 3, 0, true],
      [LAGERKIT, 'signpost', 5, 1, 3, 0, true],
      [LAGERKIT, 'tool-shovel', 4.6, 3, 3],
      [LAGERKIT, 'bucket', -4.4, 3, 3],
      [TOWN, 'lantern', -3.6, -3.4, 2.4, 0, true],
      [TOWN, 'lantern', 3.6, -3.4, 2.4, 0, true],
    ],
    bauten: () => [
      biomKopie('forscherlager', REGENWALD, 'forscherlager'),
      funkglocke(0, -17),
      zelt(0, -13, -9, 7),
      zelt(1, 13, -10, 7),
      zelt(2, -14, 7, 5),
      { name: 'tiere', teile: [teil(TIERE, 'animal-parrot', -8, 0, -15, 0.8), teil(TIERE, 'animal-monkey', 9, 0, -17, 1)] },
      ...([[-24, -22, 11], [23, -23, 12], [-25, -4, 9], [25, 0, 10], [-9, -26, 10], [11, -26, 9]] as const).map(([x, z, g], i) => urwaldbaum(i, x, z, g)),
    ],
    boden: '#668c4a',
    himmel: HIMMEL_WALD,
    streu: STREU_WALD(59),
  });

export const FERN_WALD = (): SpielOrt[] => [maya(), dschungeltempel(), baumdorf(), forscherlager()];
