/*
 * Karte von „Dorf Brezelbach“ (#1836, Etappe D0) als reine Daten.
 * Koordinaten sind Blöcke der Welt: x nach Osten, z nach Süden (Norden ist −z), y nach oben.
 * Alle Kästen (`Box`) sind einschließlich beider Ecken gemeint. `gelaende.ts` malt daraus die Voxel,
 * `zoneAt` liefert den Ortsnamen für die Anzeige. Nichts hier benutzt Zufall oder three.js.
 */

import { BLOCK_BRICK, BLOCK_DUNKELHOLZ, BLOCK_HALF_TIMBER, BLOCK_MARMOR, BLOCK_ROOF } from '@brett-und-blatt/welt3d/light';

/** Kasten `[x0, z0, x1, z1]`, beide Ecken eingeschlossen. */
export type Box = readonly [x0: number, z0: number, x1: number, z1: number];

/** Seed der festen Karte; jeder Seed mit diesem Anfang gehört dem Dorf. */
export const DORF_SEED = 'dorf-1';
export const DORF_SEED_PREFIX = 'dorf';

/** Gemalter Ausschnitt der Welt (Rest ist ebene Wiese). `max` ist ausgeschlossen, alle Werte sind Chunk-Grenzen. */
export const KARTE = { minX: -96, maxX: 112, minZ: -96, maxZ: 112 } as const;

/** Oberste feste Blockhöhe der Wiese und des Pflasters; die Spielfigur steht eins darüber. */
export const GROUND_Y = 9;

/** Startpunkt (Block, nicht Mitte): südlich vom Brunnen auf dem Pflaster. */
export const SPAWN: readonly [number, number] = [8, 13];

/* ---------------------------------------------------------------------------------------------- */
/* Marktplatz                                                                                      */
/* ---------------------------------------------------------------------------------------------- */

/** 40 × 40 Blöcke, Mitte (8, 8). */
export const MARKTPLATZ: Box = [-12, -12, 27, 27];
export const MARKT_MITTE: readonly [number, number] = [8, 8];

export const BRUNNEN = {
  mitte: MARKT_MITTE,
  /** Außenradius des Beckens; Rand 1 Block hoch, Wasser bündig mit dem Pflaster. */
  radius: 3,
  /** Mittelsäule bis zu dieser Höhe (y), darauf eine Laterne. */
  saeuleBis: 13,
} as const;

/** „Figurenbühne“: Podest, 2 Blöcke hoch, Treppe an der Ostseite. */
export const PODEST = {
  box: [-8, 13, -3, 18] as Box,
  hoehe: 2,
  /** Stufen (je 1 Block hoch) an der Ostseite. */
  stufen: [-2, 13, -2, 18] as Box,
} as const;

export interface Stand {
  id: string;
  name: string;
  /** 5 × 3 Blöcke. */
  box: Box;
  /** Seite, an der die Theke steht und Kundschaft ankommt. */
  front: 'n' | 's';
  /** Wollblock-Kennungen des gestreiften Dachs. */
  farben: readonly [number, number];
}

export const STAENDE: readonly Stand[] = [
  { id: 'brezeln', name: 'Mutschelstand', box: [-9, -9, -5, -7], front: 's', farben: [20, 19] },
  { id: 'obst', name: 'Obststand', box: [-2, -9, 2, -7], front: 's', farben: [23, 19] },
  { id: 'tuch', name: 'Tuchstand', box: [15, -9, 19, -7], front: 's', farben: [21, 19] },
  { id: 'honig', name: 'Honigstand', box: [21, -9, 25, -7], front: 's', farben: [22, 19] },
  { id: 'toepfer', name: 'Töpferstand', box: [-9, 21, -5, 23], front: 'n', farben: [25, 19] },
  { id: 'kraeuter', name: 'Kräuterstand', box: [21, 21, 25, 23], front: 'n', farben: [26, 19] },
];

export interface Bank {
  at: readonly [number, number];
  laenge: number;
  achse: 'x' | 'z';
}

export const BAENKE: readonly Bank[] = [
  { at: [3, 3], laenge: 3, achse: 'x' },
  { at: [25, 12], laenge: 3, achse: 'x' },
  { at: [2, 6], laenge: 3, achse: 'z' },
  { at: [2, 10], laenge: 3, achse: 'z' },
  { at: [3, 15], laenge: 3, achse: 'x' },
  { at: [16, 25], laenge: 3, achse: 'x' },
  { at: [-2, 2], laenge: 3, achse: 'x' },
  { at: [18, 2], laenge: 3, achse: 'x' },
  { at: [-2, 22], laenge: 3, achse: 'x' },
  { at: [4, 25], laenge: 3, achse: 'x' },
];

/** Schwarzes Brett: zwei Pfosten mit Tafelblöcken (Aushänge der Gemeinde), Vorderseite nach Süden. */
export const SCHWARZES_BRETT = { box: [18, -11, 20, -11] as Box, unten: 12, oben: 13 } as const;

/** Spiegel („Garderobe“, D4 #1905): Rahmen mit Glas, Vorderseite nach Süden; öffnet nur lokal die eigene Figur. */
export const SPIEGEL = { box: [-8, -3, -6, -3] as Box, unten: 10, oben: 12 } as const;

/** Turnierbühne (D5 #1906): niedrige Bühne an der Ostseite des Marktplatzes mit Pult; hier öffnet die Klassenleitung den Turnier- und Spieleabend-Modus. */
export const TURNIERBUEHNE = { box: [20, 4, 24, 6] as Box, hoehe: 1, pult: [22, 4] as readonly [number, number] } as const;

/* ---------------------------------------------------------------------------------------------- */
/* Gebäude                                                                                         */
/* ---------------------------------------------------------------------------------------------- */

export type Seite = 'n' | 's' | 'o' | 'w';

export interface Gebaeude {
  id: string;
  name: string;
  box: Box;
  /** Wandhöhe in Blöcken über dem Boden. */
  hoehe: number;
  wand: number;
  ecke: number;
  dach: number;
  /** Tür: Seite, Mitte (x oder z je nach Seite) und Breite. */
  tuer: { seite: Seite; mitte: number; breite: number };
  /** Zusätzlicher Eingang einer Turmhalle (Rathaus). */
  turm?: { box: Box; hoehe: number; stein: number };
  /** Tische, Theken und Laternen im Inneren. */
  innen?: readonly { typ: 'tisch' | 'theke' | 'laterne'; at: readonly [number, number] }[];
}

/** Marienkirche (Wahrzeichen von Reutlingen, stark verkleinert): Kirchenschiff mit hohem Turm, westlich des Rathauses. */
export const MARIENKIRCHE: Gebaeude = {
  id: 'marienkirche',
  name: 'Marienkirche',
  box: [-16, -32, -6, -22],
  hoehe: 6,
  wand: BLOCK_MARMOR,
  ecke: BLOCK_MARMOR,
  dach: BLOCK_ROOF,
  tuer: { seite: 's', mitte: -11, breite: 3 },
  turm: { box: [-13, -35, -9, -32], hoehe: 18, stein: BLOCK_MARMOR },
};

export const RATHAUS: Gebaeude = {
  id: 'rathaus',
  name: 'Rathaus',
  box: [0, -32, 16, -18],
  hoehe: 6,
  wand: BLOCK_BRICK,
  ecke: BLOCK_MARMOR,
  dach: BLOCK_ROOF,
  tuer: { seite: 's', mitte: 8, breite: 3 },
  /** Der Turm steht vor der Fassade, Wahrzeichen, Laterne auf der Spitze bei y = 30. */
  turm: { box: [5, -21, 11, -15], hoehe: 15, stein: BLOCK_MARMOR },
  innen: [
    { typ: 'theke', at: [6, -29] },
    { typ: 'theke', at: [7, -29] },
    { typ: 'theke', at: [8, -29] },
    { typ: 'theke', at: [9, -29] },
    { typ: 'theke', at: [10, -29] },
    { typ: 'laterne', at: [2, -20] },
    { typ: 'laterne', at: [14, -20] },
  ],
};

export const TAVERNE: Gebaeude = {
  id: 'taverne',
  name: 'Taverne „Zur goldenen Mutschel“',
  box: [-30, 14, -16, 28],
  hoehe: 7,
  wand: BLOCK_HALF_TIMBER,
  ecke: BLOCK_DUNKELHOLZ,
  dach: BLOCK_ROOF,
  tuer: { seite: 'n', mitte: -23, breite: 3 },
  innen: [
    { typ: 'theke', at: [-29, 20] },
    { typ: 'theke', at: [-29, 21] },
    { typ: 'theke', at: [-29, 22] },
    { typ: 'theke', at: [-29, 23] },
    { typ: 'tisch', at: [-25, 19] },
    { typ: 'tisch', at: [-21, 19] },
    { typ: 'tisch', at: [-25, 24] },
    { typ: 'tisch', at: [-21, 24] },
    { typ: 'laterne', at: [-18, 16] },
    { typ: 'laterne', at: [-28, 26] },
  ],
};

/** Spielhäuser der Brettgasse (Deko und Treffpunkt; das Spielen selbst geschieht an den Tischen). */
export const SPIELHAEUSER: readonly Gebaeude[] = [
  { id: 'spielhaus-a', name: 'Spielhaus Würfel', box: [32, -4, 38, 2], hoehe: 5, wand: BLOCK_HALF_TIMBER, ecke: BLOCK_DUNKELHOLZ, dach: BLOCK_ROOF, tuer: { seite: 'w', mitte: -1, breite: 3 }, innen: [{ typ: 'tisch', at: [35, -1] }] },
  { id: 'spielhaus-b', name: 'Spielhaus Karten', box: [32, 6, 38, 12], hoehe: 5, wand: BLOCK_HALF_TIMBER, ecke: BLOCK_DUNKELHOLZ, dach: BLOCK_ROOF, tuer: { seite: 'w', mitte: 9, breite: 3 }, innen: [{ typ: 'tisch', at: [35, 9] }] },
  { id: 'spielhaus-c', name: 'Spielhaus Brett', box: [32, 16, 38, 22], hoehe: 5, wand: BLOCK_HALF_TIMBER, ecke: BLOCK_DUNKELHOLZ, dach: BLOCK_ROOF, tuer: { seite: 'w', mitte: 19, breite: 3 }, innen: [{ typ: 'tisch', at: [35, 19] }] },
];

/**
 * Spieltische des Dorfs (D2 #1896): zwölf Plätze (x, z) in zwei überdachten Reihen der Brettgasse. Die ersten drei
 * sind die Plätze der Engine (`VOXEL_TABLE_SITES`, Klötzchenland). Welches Spiel an welchem Platz steht, regelt
 * `tische.ts` (Rubrik je Platz, Spiel wechselt täglich); die Karte kennt nur die Plätze.
 */
export const DORF_TABLE_SITES: readonly (readonly [number, number])[] = [
  [13, 5],
  [13, 8],
  [13, 11],
  [13, 14],
  [13, 17],
  [13, 20],
  [21, 5],
  [21, 8],
  [21, 11],
  [21, 14],
  [21, 17],
  [21, 20],
];

/** Überdachte Brettgasse: zwei Lauben (West und Ost) über den Tischreihen bei x = 13 und x = 21. */
export const BRETTGASSE_LAUBEN: readonly { box: Box; dachY: number }[] = [
  { box: [11, 3, 15, 22], dachY: 14 },
  { box: [19, 3, 23, 22], dachY: 14 },
];

/* ---------------------------------------------------------------------------------------------- */
/* Abenteuerplatz                                                                                  */
/* ---------------------------------------------------------------------------------------------- */

export const ABENTEUERPLATZ: Box = [32, 30, 56, 54];

/** Portalbögen (D3 #1897: Ziele wechseln täglich, siehe `portale.ts`). Mitte in x, Reihe bei z; Pfeilerfarbe als Wollblock. */
export const PORTALE: readonly { id: string; x: number; z: number; farbe: number }[] = [
  { id: 'portal-rot', x: 38, z: 40, farbe: 20 },
  { id: 'portal-blau', x: 44, z: 40, farbe: 21 },
  { id: 'portal-gruen', x: 50, z: 40, farbe: 23 },
];

/** Standpunkt je Portal für die Nähe-Anzeige: Mitte des Bogens (2 Blöcke tief). */
export const DORF_PORTAL_SITES: readonly (readonly [number, number])[] = PORTALE.map((p) => [p.x, p.z] as const);

/* ---------------------------------------------------------------------------------------------- */
/* Orte mit Nähe-Anzeige (D4 #1905 „Marktplatz-Leben“)                                              */
/* ---------------------------------------------------------------------------------------------- */

/** Emote-Knopf eines Orts: nur feste Emotes aus `emotes.ts` (Jugendschutz: nie Text). */
export interface OrtEmote {
  id: string;
  label: string;
}

/**
 * Ein Ort, an dem die Bühne Schild und Knöpfe zeigt, sobald man nah steht (Mitte `at` wie bei Tischen, Radius in
 * Blöcken). `minY`/`maxY` begrenzen die Höhe der Füße (Podest oben bzw. unten). Was ein Knopf bewirkt, entscheidet
 * die Web-App über die Ort-Kennung; `emotes` sendet die Bühne selbst.
 */
export interface DorfOrt {
  id: string;
  name: string;
  at: readonly [number, number];
  radius: number;
  minY?: number;
  maxY?: number;
  /** Feste Zeile fürs Schild; die Web-App kann sie ersetzen. */
  text?: string;
  emotes?: readonly OrtEmote[];
}

/** Höhe der Podestoberfläche (Füße einer Figur auf dem Podest stehen darauf, y = 12). */
export const PODEST_OBEN_Y = GROUND_Y + PODEST.hoehe + 1;

/** Wohin die Marktstände verweisen: je Stand eine Kategorie der Figuren-Auslage (Laden, ohne Tausch). */
export const STAND_KATEGORIEN: Readonly<Record<string, { name: string; slot: string }>> = {
  brezeln: { name: 'Hüte', slot: 'hut' },
  obst: { name: 'Tiere', slot: 'tier' },
  tuch: { name: 'Oberteile', slot: 'oben' },
  honig: { name: 'Brillen', slot: 'brille' },
  toepfer: { name: 'Schuhe', slot: 'schuhe' },
  kraeuter: { name: 'Umhänge & Extras', slot: 'extra' },
};

export const DORF_ORTE: readonly DorfOrt[] = [
  { id: 'buehne-auf', name: 'Figurenbühne', at: [-6, 15], radius: 4.2, minY: PODEST_OBEN_Y - 0.5, text: 'Figurenbühne: Wer oben steht, wird von allen in der Nähe gesehen.', emotes: [{ id: 'verbeugen', label: 'Verbeugen' }, { id: 'winken', label: 'Winken' }] },
  { id: 'buehne', name: 'Figurenbühne', at: [-5, 15], radius: 7, maxY: PODEST_OBEN_Y - 0.5, text: 'Figurenbühne: Gib den Auftretenden Applaus.', emotes: [{ id: 'klatschen', label: 'Applaus' }, { id: 'jubeln', label: 'Jubeln' }] },
  { id: 'spiegel', name: 'Spiegel', at: [-7, -2], radius: 2.8 },
  { id: 'turnierbuehne', name: 'Turnierbühne', at: [22, 8], radius: 4 },
  { id: 'rathaus', name: 'Rathaus', at: [8, -13], radius: 5 },
  { id: 'brett', name: 'Schwarzes Brett', at: [19, -10], radius: 3.5 },
  ...STAENDE.map((s): DorfOrt => ({ id: `stand-${s.id}`, name: s.name, at: [Math.round((s.box[0] + s.box[2]) / 2), s.front === 's' ? s.box[3] + 1 : s.box[1] - 1], radius: 3 })),
];

/* ---------------------------------------------------------------------------------------------- */
/* Stadtmauer und Tore                                                                             */
/* ---------------------------------------------------------------------------------------------- */

export const MAUER = {
  /** Außenkante der Mauer. */
  box: [-44, -44, 60, 60] as Box,
  dicke: 3,
  /** Blöcke über dem Boden bis zum Wehrgang (Oberseite). */
  hoehe: 7,
  /** Brüstung außen (Blöcke über dem Wehrgang). */
  bruestung: 2,
} as const;

export interface Tor {
  id: string;
  name: string;
  seite: Seite;
  /** Mitte der Öffnung (x für Nord/Süd, z für West/Ost). */
  mitte: number;
  breite: number;
  /** Lichte Höhe in Blöcken. */
  hoehe: number;
}

/** Drei Tore: Nord, Süd und West; die Ostmauer bleibt geschlossen. */
export const TORE: readonly Tor[] = [
  { id: 'nord', name: 'Metzgertor', seite: 'n', mitte: -29, breite: 5, hoehe: 5 },
  { id: 'sued', name: 'Gartentor', seite: 's', mitte: 8, breite: 5, hoehe: 5 },
  { id: 'west', name: 'Tübinger Tor', seite: 'w', mitte: 8, breite: 5, hoehe: 5 },
];

/** Treppen auf den Wehrgang (innen an der Mauer, je Stufe 1 Block höher), Stufe 1 liegt bei `ab`. */
export const MAUERTREPPEN: readonly { an: Seite; ab: number; richtung: 1 | -1 }[] = [
  { an: 'n', ab: 30, richtung: 1 },
  { an: 's', ab: -30, richtung: 1 },
  { an: 'w', ab: -30, richtung: 1 },
  { an: 'o', ab: 30, richtung: 1 },
];

/* ---------------------------------------------------------------------------------------------- */
/* Wege                                                                                            */
/* ---------------------------------------------------------------------------------------------- */

export interface Weg {
  id: string;
  box: Box;
  /** `pflaster` im Dorf, `feldweg` (Lehm) draußen. */
  art: 'pflaster' | 'feldweg';
}

export const WEGE: readonly Weg[] = [
  { id: 'marktplatz', box: MARKTPLATZ, art: 'pflaster' },
  { id: 'west-innen', box: [-43, 6, -13, 10], art: 'pflaster' },
  { id: 'nord-innen', box: [-31, -43, -27, 5], art: 'pflaster' },
  { id: 'sued-innen', box: [6, 28, 10, 59], art: 'pflaster' },
  { id: 'rathausplatz', box: [-2, -17, 18, -13], art: 'pflaster' },
  { id: 'taverne-vorplatz', box: [-30, 11, -16, 13], art: 'pflaster' },
  { id: 'spielgasse', box: [28, -8, 30, 26], art: 'pflaster' },
  { id: 'abenteuerplatz', box: ABENTEUERPLATZ, art: 'pflaster' },
  { id: 'abenteuer-weg', box: [11, 30, 31, 33], art: 'pflaster' },
  { id: 'west-aussen', box: [-95, 6, -44, 10], art: 'feldweg' },
  { id: 'nord-aussen', box: [-31, -95, -27, -44], art: 'feldweg' },
  { id: 'sued-aussen', box: [6, 60, 10, 111], art: 'feldweg' },
];

/* ---------------------------------------------------------------------------------------------- */
/* Ländereien                                                                                      */
/* ---------------------------------------------------------------------------------------------- */

/** Fluss im Westen: Mittellinie `mitte(z)`, halbe Breite `halb`. Die Wasserfläche liegt 1 Block unter der Wiese. */
export const FLUSS = {
  mitte: (z: number): number => -73 + Math.round(3 * Math.sin(z / 14)),
  halb: 3,
  /** Wasser füllt y = 7 und 8, das Bett (Sand) liegt bei y = 5 und 6. */
  wasserBis: 8,
} as const;

/** Brücke über den Fluss auf dem Weg des Westtors (Deck bündig mit dem Weg). */
export const BRUECKE = { box: [-81, 6, -63, 10] as Box };

export interface Feld {
  id: string;
  box: Box;
  /** Reihenblock (Stroh, Moos …), dazwischen Erde. */
  frucht: number;
  /** Reihen laufen entlang `x` oder `z`. */
  reihen: 'x' | 'z';
}

export const FELDER: readonly Feld[] = [
  { id: 'weizen', box: [64, -40, 79, -24], frucht: 27, reihen: 'z' },
  { id: 'kraut', box: [64, -20, 79, -4], frucht: 31, reihen: 'z' },
  { id: 'gerste', box: [-40, 66, -24, 82], frucht: 27, reihen: 'x' },
  { id: 'ruebe', box: [-20, 66, -4, 82], frucht: 31, reihen: 'x' },
];

/** Wiesenblumen (Wollblöcke auf der Wiese) außerhalb der Mauer. */
export const WIESE = { box: [-95, -95, 111, 111] as Box, blumen: 0.012, farben: [19, 20, 22, 26] as readonly number[] };

/** Achalm (Hausberg Reutlingens, stark verkleinert): Hügel im Südosten vor der Mauer mit Burgturm auf dem Gipfel. */
export const ACHALM = { mitte: [98, 86] as readonly [number, number], radius: 15, hoehe: 14, turm: [96, 84, 99, 87] as Box, turmHoehe: 10 };

export const WALD = { box: [64, -94, 108, -50] as Box, dichte: 0.55 };

/** Baumreihen im Park innerhalb der Mauer (NO). */
export const PARK = { box: [34, -40, 56, -10] as Box, dichte: 0.5 };

export const MUEHLE = {
  /** Turm 7 × 7, Tür nach Westen. */
  box: [80, 18, 86, 24] as Box,
  hoehe: 12,
  /** Flügelkreuz an der Nordseite, Mittelpunkt (x, y), Armlänge. */
  fluegel: { x: 83, y: 19, arm: 6, z: 17 },
} as const;

/* ---------------------------------------------------------------------------------------------- */
/* Zonen (Ortsnamen), von oben nach unten geprüft                                                  */
/* ---------------------------------------------------------------------------------------------- */

export interface Zone {
  id: string;
  name: string;
  box: Box;
}

const inBox = (b: Box, x: number, z: number): boolean => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];

export const ZONEN: readonly Zone[] = [
  { id: 'brunnen', name: 'Brunnen', box: [4, 4, 12, 12] },
  { id: 'buehne', name: 'Figurenbühne', box: [-8, 13, -2, 18] },
  { id: 'brett', name: 'Schwarzes Brett', box: [16, -13, 22, -10] },
  { id: 'rathaus', name: 'Rathaus', box: [0, -32, 16, -14] },
  { id: 'marienkirche', name: 'Marienkirche', box: [-16, -35, -6, -22] },
  { id: 'taverne', name: 'Taverne', box: [-30, 11, -16, 28] },
  { id: 'brettgasse', name: 'Brettgasse', box: [11, 2, 38, 25] },
  { id: 'abenteuerplatz', name: 'Abenteuerplatz', box: ABENTEUERPLATZ },
  { id: 'marktplatz', name: 'Marktplatz', box: MARKTPLATZ },
  { id: 'park', name: 'Park', box: PARK.box },
  { id: 'dorf', name: 'Mutschelbach', box: [-41, -41, 57, 57] },
  { id: 'mauer', name: 'Stadtmauer', box: [-44, -44, 60, 60] },
  { id: 'fluss', name: 'Echaz', box: [-80, -96, -66, 111] },
  { id: 'muehle', name: 'Windmühle', box: [74, 12, 92, 30] },
  { id: 'achalm', name: 'Achalm', box: [83, 71, 113, 101] },
  { id: 'felder', name: 'Felder', box: [-42, 64, -2, 84] },
  { id: 'felder-ost', name: 'Felder', box: [62, -42, 80, -2] },
  { id: 'wald', name: 'Buchenwald', box: WALD.box },
];

/** Ortsname an einer Stelle; draußen vor der Karte und auf freier Wiese „Brezelbacher Land“. */
export function zoneAt(x: number, z: number): string {
  const px = Math.floor(x);
  const pz = Math.floor(z);
  for (const zone of ZONEN) {
    if (inBox(zone.box, px, pz)) return zone.name;
  }
  return 'Mutschelbacher Land';
}

/** Laternenpfähle (Pfosten mit Laterne) an Straßen, Platz und Abenteuerplatz; bewusst nie in den Mittelspuren der Tore. */
function laternen(): readonly (readonly [number, number])[] {
  const out: [number, number][] = [];
  for (let x = -40; x <= -14; x += 8) out.push([x, 5], [x, 11]);
  for (let z = -40; z <= 0; z += 8) out.push([-32, z], [-26, z]);
  for (let z = 30; z <= 58; z += 7) out.push([5, z], [11, z]);
  for (const [x, z] of [[-11, -11], [26, -11], [-11, 26], [26, 26], [-11, 4], [26, 4], [8, -11], [-2, -14], [18, -14], [-14, 5], [-14, 11]] as const) out.push([x, z]);
  for (const [x, z] of [[33, 31], [55, 31], [33, 53], [55, 53], [44, 46]] as const) out.push([x, z]);
  out.push([28, -6], [28, 8], [28, 24], [-8, 12], [-8, 19]);
  return out;
}

export const LATERNEN = laternen();

export { inBox };
