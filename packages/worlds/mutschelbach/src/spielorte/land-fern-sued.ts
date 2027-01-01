/* Ferne Länder im Süden und Osten: Karawanserei, versunkene Stadt, Groß-Simbabwe, Ausguck am Wasserloch. */
import { SAVANNE } from '../biome/savanne';
import { WUESTE } from '../biome/wueste';
import { landOrt } from './land';
import { BURG, LAGERKIT, TIERE, biomKopie, bunt, dach, natur, platte, quader, saeule, type Farbe } from './land-fern-teile';
import { TOWN, teil, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

const SAND: Farbe = [222, 188, 122];
const LEHM: Farbe = [190, 140, 92];
const GRANIT: Farbe = [150, 138, 122];
const DUNKEL: Farbe = [112, 100, 88];
const ROT: Farbe = [170, 60, 50];
const TUERKIS: Farbe = [60, 150, 150];
const SAFRAN: Farbe = [226, 160, 50];
const STROH: Farbe = [206, 170, 90];
const LAUB: Farbe = [120, 160, 70];

/** Schmuck in eigenen Farben: gehört zum Bauwerk `schmuck`, wird also in der Miniaturwelt mitvergrößert. */
const schmuckBunt = (tx: number, tz: number, teile: OrtTeil[]): Bauwerk => ({ name: 'schmuck', teile: teile.map((t) => ({ ...t, pos: [t.pos[0] + tx, t.pos[1], t.pos[2] + tz] })) });

const karawanserei = (): SpielOrt =>
  landOrt({
    id: 'karawanserei',
    name: 'Teppichtisch Karawanserei',
    text: 'Zwischen Teppichen und Laternen wird gewürfelt und geblufft.',
    tisch: [0, 25],
    spiele: [
      { id: 'maexle', knopf: 'Mäxle spielen' },
      { id: 'poker', knopf: 'Poker spielen' },
    ],
    schmuck: [
      [TOWN, 'lantern', -3.6, -2.4, 2.4, 0, true],
      [TOWN, 'lantern', 3.6, -2.4, 2.4, 0, true],
      [TOWN, 'lantern', -5, 2, 2.4, 0, true],
      [TOWN, 'lantern', 5, 2, 2.4, 0, true],
      ['nature-kit', 'pot_large', -4.6, -0.6, 2.4, 0, true],
      ['nature-kit', 'pot_large', 4.8, -0.4, 1.8, 0, true],
      [LAGERKIT, 'box', -5.2, -3.4, 3.4, 0, true],
      [LAGERKIT, 'barrel', 5.2, -3.4, 3, 0, true],
    ],
    bauten: () => [
      // Das Haus steht in der Welt schon; in der Miniaturwelt als Kopie.
      biomKopie('karawanserei', WUESTE, 'karawanserei'),
      schmuckBunt(0, 25, [platte(ROT, -5.2, 0, 0.2, 2.6, 4), platte(SAFRAN, -5.2, 0.16, 0.2, 1.8, 3, 0.03), platte(TUERKIS, 5.4, 0, 0.2, 2.6, 4), platte(SAFRAN, 5.4, 0.16, 0.2, 1.8, 3, 0.03), platte(ROT, 0, 0, -4.8, 5, 2.4)]),
    ],
    boden: '#e2c58c',
    himmel: { oben: '#5a8fd0', horizont: '#f4d9a8' },
    streu: [{ modelle: ['nature-kit/rock_smallA', 'nature-kit/cactus_short', 'nature-kit/tree_palmShort'], anzahl: 45, groesse: [2.5, 4], saat: 31, ring: [42, 62] }],
  });

/* Versunkene Stadt: Der Boden fällt nach Westen ab, darum steht jede Säule für sich auf einem tief reichenden Sockel. */
const sockel = (x: number, z: number, b: number, t = b): OrtTeil => quader(LEHM, x, -3, z, b, 3.4, t, true);

function sauleStadt(i: number, x: number, z: number, h: number, kapitell: boolean): Bauwerk {
  const teile = [sockel(x, z, 2.2), saeule(SAND, x, 0.4, z, 1.1, h, true)];
  if (kapitell) teile.push(quader(SAND, x, 0.4 + h, z, 2.4, 0.7, 1.4), quader(LEHM, x - 1, 1.1 + h, z, 0.7, 0.8, 0.9), quader(LEHM, x + 1, 1.1 + h, z, 0.7, 0.8, 0.9));
  else teile.push(bunt(LEHM, 'nature-kit', 'rock_smallA', x, 0.3 + h, z, 4));
  return { name: `saeule-${i}`, teile };
}

/** Geflügelter Torwächter neben dem Durchgang. */
function waechter(name: string, x: number, z: number, seite: -1 | 1): Bauwerk {
  return {
    name,
    teile: [
      sockel(x, z, 4, 5),
      quader(SAND, x, 0.4, z, 2.6, 3.4, 4, true),
      quader(LEHM, x, 3.8, z + 1.3, 1.8, 2, 1.6),
      quader(SAND, x, 5.8, z + 1.3, 2.2, 0.8, 1.8),
      quader(LEHM, x + seite * 1.6, 2.4, z - 0.4, 0.6, 2.8, 3),
      quader(SAND, x + seite * 2, 3.8, z - 1, 0.5, 2.6, 2),
    ],
  };
}

const versunkeneStadt = (): SpielOrt => {
  const tx = -4;
  const tz = -14;
  return landOrt({
    id: 'versunkene-stadt',
    name: 'Säulentisch der versunkenen Stadt',
    text: 'Zwischen alten Säulen im Dunst führt der Weg zum Drachenei.',
    tisch: [tx, tz],
    spiele: [{ id: 'dragon-egg', knopf: 'Der Weg zum Drachenei spielen', flach: true }],
    schmuck: [
      ['nature-kit', 'log', 4.4, -2.4, 2.4, 90, true],
      ['nature-kit', 'campfire_stones', 4.4, -1.2, 4],
      [LAGERKIT, 'chest', -4.6, 2, 3, 0, true],
      [TOWN, 'lantern', -3.6, -3.4, 2.4, 0, true],
      [TOWN, 'lantern', 3.6, 3, 2.4, 0, true],
      [LAGERKIT, 'signpost', -5, -1, 3, 0, true],
    ],
    bauten: () => {
      // Das Drachenei in seinem Nest aus Steinen.
      const nest = Array.from({ length: 9 }, (_, i) => bunt(LEHM, 'nature-kit', 'rock_smallC', -4.4 + Math.cos(i * 0.7) * 1.1, 0, -1.6 + Math.sin(i * 0.7) * 1.1, 1.8, i * 90));
      const ei = [bunt(TUERKIS, 'nature-kit', 'rock_smallA', -4.4, 0.1, -1.6, [2.4, 7, 2.4]), bunt(SAFRAN, 'nature-kit', 'rock_smallA', -4.4, 0.95, -1.6, [1.2, 3, 1.2])];
      const hoehen = [9, 6, 10, 4, 8, 10, 7, 3, 9, 5, 8, 10];
      const saeulen = [-14, -8, 8, 14].flatMap((x, i) => [-34, -29].map((z, j) => sauleStadt(i * 2 + j, x, z, hoehen[i * 2 + j]!, hoehen[i * 2 + j]! > 6)));
      const seiten = ([[-23, -22, 8], [-23, -13, 4], [19, -22, 6], [19, -13, 9], [25, -29, 7], [-27, -29, 5], [21, -3, 3]] as const).map(([x, z, h], i) => sauleStadt(20 + i, x, z, h, h > 6));
      const terrasse: Bauwerk = { name: 'treppe', teile: [sockel(0, -32, 9, 4), quader(SAND, 0, 0.4, -32, 8, 1, 3.6, true), quader(LEHM, 0, 0.4, -29.8, 6, 0.6, 1), quader(LEHM, 0, 0.4, -28.9, 5, 0.3, 0.9)] };
      // Umgestürzte Trommeln.
      const truemmer = ([[9, -21], [12, -19], [-18, -6], [-16, -4], [16, 2], [-20, -32], [6, -25]] as const).map(([x, z], i): Bauwerk => ({ name: `truemmer-${i}`, teile: [quader(SAND, x, -0.5, z, 2.2, 1.6, 1.4), bunt(LEHM, 'nature-kit', 'rock_largeA', x + 1, -0.3, z + 1.4, 3, i * 90)] }));
      return [schmuckBunt(tx, tz, [...nest, ...ei]), waechter('waechter-west', -5, -24, -1), waechter('waechter-ost', 3, -24, 1), terrasse, ...saeulen, ...seiten, ...truemmer];
    },
    boden: '#d6b57c',
    himmel: { oben: '#a9a6a0', horizont: '#e6cfa2' },
    streu: [{ modelle: ['nature-kit/rock_tallA', 'nature-kit/statue_obelisk', 'nature-kit/rock_smallA'], anzahl: 40, groesse: [3, 6], saat: 17, ring: [40, 62] }],
  });
};

/* Groß-Simbabwe: ein rundes Gehege aus Trockenmauern mit dem kegelförmigen Turm. */
function ringmauer(name: string, cx: number, cz: number, r: number, h: number, von: number, bis: number): Bauwerk {
  const n = Math.ceil((((bis - von) / 180) * Math.PI * r) / 2);
  const teile = Array.from({ length: n + 1 }, (_, i) => {
    const a = ((von + ((bis - von) * i) / n) * Math.PI) / 180;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    return [quader(i % 2 ? GRANIT : DUNKEL, x, 0, z, 2.2, h + (i % 3) * 0.15, 2.2, true), quader(i % 2 ? DUNKEL : GRANIT, x, h + (i % 3) * 0.15, z, 1.2, 0.4, 1.2)];
  }).flat();
  return { name, teile };
}

/** Kegelturm aus übereinandergestapelten sechseckigen Steinringen. */
function kegelturm(x: number, z: number): Bauwerk {
  const teile = Array.from({ length: 9 }, (_, i) => bunt(i % 2 ? GRANIT : DUNKEL, BURG, 'tower-hexagon-base', x, i * 1.2, z, [6 - i * 0.45, 1.2 / 1.31, 6 - i * 0.45], 0, i < 2));
  return { name: 'kegelturm', teile };
}

const huette = (i: number, x: number, z: number): Bauwerk => ({ name: `huette-${i}`, teile: [bunt(LEHM, BURG, 'tower-hexagon-base', x, 0, z, [3.2, 1.6, 3.2], 0, true), dach(STROH, x, 2.05, z, 4, 2.4)] });

const grossSimbabwe = (): SpielOrt =>
  landOrt({
    id: 'gross-simbabwe',
    name: 'Steintisch Groß-Simbabwe',
    text: 'Vor den runden Mauern wird Stein um Stein gezogen.',
    tisch: [0, 14],
    spiele: [{ id: 'checkers', knopf: 'Dame spielen' }],
    schmuck: [
      ['nature-kit', 'pot_large', -4, -2, 2.4, 0, true],
      ['nature-kit', 'pot_large', -5, -0.8, 1.8, 0, true],
      ['nature-kit', 'stone_largeA', 4.6, -2, 2, 0, true],
      ['nature-kit', 'stone_smallA', 5, -0.4, 3],
      ['nature-kit', 'stone_smallFlatA', 4.4, 0.6, 3],
      ['nature-kit', 'log', -4.6, 2.4, 2.4, 0, true],
      ['nature-kit', 'campfire_stones', -4.4, 4.4, 4],
      ['nature-kit', 'plant_bushLarge', 5.2, 3, 2.4],
    ],
    bauten: () => [
      ringmauer('mauer-nord', 0, -14, 14, 5, 180, 360),
      ringmauer('mauer-ost', 0, -14, 14, 4.2, 8, 55),
      ringmauer('mauer-west', 0, -14, 14, 4.2, 125, 172),
      ringmauer('mauer-innen', 2, -15, 8, 3, 200, 320),
      kegelturm(-5, -19),
      huette(0, 5, -15),
      huette(1, -6, -10),
      huette(2, 23, -6),
      ringmauer('kraal', 23, -6, 6, 1.8, 20, 160),
      ...([[-26, -10], [-24, -24], [25, -26]] as const).map(([x, z], i): Bauwerk => ({ name: `fels-${i}`, teile: [natur('rock_largeA', x, z, 8, 0, GRANIT, 0, true), natur('rock_largeA', x + 0.6, z - 0.4, 5.5, 90, DUNKEL, 1.6)] })),
      ...([[-27, 6], [27, 10], [-20, -31], [14, -31], [28, -18]] as const).map(([x, z], i): Bauwerk => ({ name: `akazie-${i}`, teile: [natur('tree_plateau', x, z, [9, 6, 9], i * 90, LAUB, 0, true)] })),
    ],
    boden: '#b9a469',
    himmel: { oben: '#6aaee4', horizont: '#f1ddb0' },
    streu: [{ modelle: ['nature-kit/tree_plateau', 'nature-kit/rock_largeA', 'nature-kit/grass_leafsLarge'], anzahl: 45, groesse: [3.5, 6], saat: 41, ring: [40, 62] }],
  });

const wasserloch = (): SpielOrt =>
  landOrt({
    id: 'wasserloch-ausguck',
    name: 'Zähltisch am Wasserloch',
    text: 'Vom Ausguck zählt man die Tiere und schätzt, wie viele kommen.',
    tisch: [2, 11],
    spiele: [{ id: 'estimate', knopf: 'Schätzmeister spielen' }],
    schmuck: [
      [LAGERKIT, 'box', -4.4, -2, 3.4, 0, true],
      [LAGERKIT, 'barrel', -5, 0, 3, 0, true],
      [LAGERKIT, 'bucket', -4, 1.4, 3],
      [LAGERKIT, 'signpost', 4.6, -2.4, 3, 0, true],
      [TOWN, 'lantern', 4, 3, 2.4, 0, true],
      ['nature-kit', 'stone_largeA', 5, 0.6, 1.8, 0, true],
      ['nature-kit', 'grass_leafsLarge', -5.2, 3.4, 5],
    ],
    bauten: () => {
      // Wasser mit Ufer und Tieren: In der Welt liegt das echte Wasserloch weiter östlich.
      const tiere = ([['animal-elephant', 6, -7, 2.4, 270], ['animal-elephant', 9.5, -10, 1.6, 270], ['animal-giraffe', 14, -4, 3, 270], ['animal-deer', 10, 2, 1.1, 270], ['animal-lion', 14.5, -13, 1.1, 0], ['animal-monkey', 4, -13, 0.7, 0], ['animal-parrot', 3.5, -3, 0.5, 90]] as const).map(([m, x, z, g, r]) => teil(TIERE, m, x, 0, z, g, r));
      const wasser: Bauwerk = {
        name: 'wasser',
        nurMiniatur: true,
        teile: [
          platte([84, 160, 200], 10, 0, -7, 11, 8, 0.14),
          platte([84, 160, 200], 10, 0.005, -7, 7, 11, 0.14),
          ...Array.from({ length: 14 }, (_, i) => natur(i % 3 ? 'rock_smallA' : 'grass_large', 10 + Math.cos(i * 0.45) * 6.4, -7 + Math.sin(i * 0.45) * 6.4, i % 3 ? 2.6 : 3, i * 90)),
          ...tiere,
        ],
      };
      const baeume = ([[-13, -13, 9], [-6, -14.5, 7], [13, 11, 8], [-13, 12, 7], [6, -15, 6]] as const).map(([x, z, g], i): Bauwerk => ({ name: `akazie-${i}`, teile: [natur('tree_plateau', x, z, [g, g * 0.8, g], i * 90, LAUB, 0, true), natur('grass_leafsLarge', x + 1.8, z + 1, 5, 0, STROH)] }));
      return [biomKopie('wasserloch-ausguck', SAVANNE, 'ausguck'), wasser, ...baeume];
    },
    boden: '#c2a866',
    himmel: { oben: '#6aaee4', horizont: '#f3dcae' },
    streu: [{ modelle: ['nature-kit/tree_plateau', 'nature-kit/rock_largeA', 'nature-kit/grass_leafsLarge'], anzahl: 40, groesse: [3.5, 6], saat: 43, ring: [38, 60] }],
  });

export const FERN_SUED = (): SpielOrt[] => [karawanserei(), versunkeneStadt(), grossSimbabwe(), wasserloch()];
