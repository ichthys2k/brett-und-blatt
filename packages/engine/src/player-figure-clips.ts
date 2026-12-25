/*
 * Skelett, Bewegungen und Clip-Katalog der Spielfigur (#1579, #1583). Alles Daten: Jedes Spiel und jeder Zeichner
 * (SVG im Browser, später Sprite-Blatt und 3D) spielt dieselben Clips mit denselben Namen ab. Kind und Tierbegleiter
 * teilen die Gelenknamen; das Tier hat keine Unterarme und Unterschenkel und spielt bei Menschen-Bewegungen wie
 * „Karte ausspielen“ einen Ersatz (`FigureClip.pet`).
 *
 * Der Katalog (`FIGURE_CATALOG`) nennt rund 100 Bewegungen für alle Genres in fünf Stufen (Recherche:
 * https://claude.ai/artifact/3irxcbEoMr75Le55EZEhWr). Noch nicht gebaute Bewegungen haben einen Ersatz aus den
 * fertigen Clips, sodass ein Spiel jeden Katalognamen schon heute abrufen kann (`figureClipFor`).
 *
 * Kinderregeln: nichts fällt um oder tut weh. Treffer sind ein Wackeln mit Sternchen, Ausscheiden ist `heimlaufen`.
 */

// ---------------------------------------------------------------- Skelett

/**
 * Gelenke der Figur. Mensch und Tier haben dieselben Namen: Beim Tier sind `armL`/`armR` die Vorderpfoten und
 * `legL`/`legR` die Hinterpfoten. Unterarme und Unterschenkel (seit #1583) hängen an Oberarm bzw. Oberschenkel und
 * gibt es nur beim Kind; ein Clip, der sie bewegt, läuft beim Tier ohne sie.
 */
export const FIGURE_BONES = ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'tail', 'foreArmL', 'foreArmR', 'shinL', 'shinR'] as const;
export type FigureBone = (typeof FIGURE_BONES)[number];

/** Drehpunkte im Koordinatensystem der Zeichnung (Kind 0–200, Tier um x = 214). */
export const FIGURE_PIVOTS: Readonly<Record<'person' | 'pet', Readonly<Partial<Record<FigureBone, readonly [number, number]>>>>> = {
  person: {
    body: [100, 252],
    head: [100, 138],
    armL: [61, 146],
    armR: [139, 146],
    foreArmL: [61, 172],
    foreArmR: [139, 172],
    legL: [87, 200],
    legR: [113, 200],
    shinL: [87, 220],
    shinR: [113, 220],
  },
  pet: { body: [214, 252], head: [214, 216], armL: [203, 229], armR: [225, 229], legL: [204, 246], legR: [224, 246], tail: [232, 240] },
};

/** Ankerpunkte für Gegenstände und Effekte (Kind), mit dem Gelenk, an dem sie hängen. */
export const FIGURE_ANCHORS = {
  handL: { bone: 'foreArmL', at: [61, 200] },
  handR: { bone: 'foreArmR', at: [139, 200] },
  brust: { bone: 'body', at: [100, 170] },
  kopf: { bone: 'head', at: [100, 30] },
  fuesse: { bone: 'body', at: [100, 250] },
} as const satisfies Record<string, { bone: FigureBone; at: readonly [number, number] }>;
export type FigureAnchor = keyof typeof FIGURE_ANCHORS;

/** Gesichter, die ein Clip kurz zeigen kann (überdecken Augen und Mund der Figur). */
export const FIGURE_FACES = ['zu', 'weit', 'froh', 'angestrengt'] as const;
export type FigureFace = (typeof FIGURE_FACES)[number];

/** Effekte mit festem Platz: über dem Kopf, an der rechten Hand oder an den Füßen. */
export const FIGURE_FX = { sterne: 'kopf', herzen: 'kopf', idee: 'kopf', zzz: 'kopf', noten: 'kopf', funken: 'handR', glanz: 'handR', staub: 'fuesse' } as const satisfies Record<string, FigureAnchor>;
export type FigureFx = keyof typeof FIGURE_FX;

/** Gegenstände, die ein Clip in die Hand gibt (bzw. vor die Brust); feste Liste, nie freier Text. */
export const FIGURE_ITEMS = { ball: 'handR', wuerfel: 'handR', karte: 'handR', stab: 'handR', becher: 'handR', buch: 'handR', kiste: 'brust' } as const satisfies Record<string, FigureAnchor>;
export type FigureItem = keyof typeof FIGURE_ITEMS;

// ---------------------------------------------------------------- Clips

/**
 * Ein Schlüsselbild: Zeitpunkt 0–1, Drehung in Grad (positiv = im Uhrzeigersinn), Versatz und Streckung.
 * Seit Bewegungsformat v2 (#1587) zusätzlich `rx` (nach vorn kippen, positiv = zum Betrachter hin;
 * gilt für hängende Glieder, beim Rumpf und Kopf neigt positiv nach hinten) und `ry` (um die
 * Hochachse drehen, positiv = nach rechts vom Betrachter aus); beides nur in 3D, die 2D-Figur sieht von vorn und
 * nutzt allein `rot`.
 */
export interface FigureKey {
  at: number;
  rot?: number;
  rx?: number;
  ry?: number;
  x?: number;
  y?: number;
  sx?: number;
  sy?: number;
}

export interface FigureClip {
  id: string;
  /** Kurzer Name zum Vorlesen. */
  label: string;
  /** Dauer eines Durchlaufs in ms. */
  ms: number;
  /** Wie oft; `Infinity` = Schleife (Stehen, Gehen, Schlafen). */
  loops: number;
  tracks: Partial<Record<FigureBone, readonly FigureKey[]>>;
  /** Zeitpunkte für Spielregel und Klang, z. B. `los` beim Werfen; je Durchlauf. */
  events?: readonly { at: number; name: string }[];
  /** Gesicht von … bis (Anteil des Durchlaufs). */
  face?: readonly { from: number; to: number; face: FigureFace }[];
  /** Effekte ab `at` für `len` (Anteil des Durchlaufs, Vorgabe 0,3). */
  fx?: readonly { at: number; fx: FigureFx; len?: number }[];
  /** Gegenstand von … bis. */
  hold?: { item: FigureItem; from: number; to: number };
  /** Welche Teile der Clip bewegt: für das Mischen (oben winken, unten weiterlaufen). */
  layer: 'ganz' | 'oben' | 'gesicht';
  /** Weg je Durchlauf in Bildpunkten der Zeichnung, damit die Füße beim Gehen nicht rutschen. */
  root?: { x: number; y: number };
  /** Was das Tier stattdessen spielt, wenn die Bewegung für ein Tier keinen Sinn hat. */
  pet?: string;
  /**
   * Bewegungsformat v2 (#1587): Gelenke, deren Drehung `rot` in 3D ein Schwingen nach vorn und hinten ist (Gehen,
   * Laufen). Die Zahl sagt, in welche Richtung: `rx = rot × Faktor`, die Drehung zur Seite entfällt. So bleibt die
   * Vorderansicht in 2D, wie sie ist, und in 3D gehen Arm und Bein gegengleich, beim Tier im Kreuzgang.
   */
  forward?: Partial<Record<FigureBone, 1 | -1>>;
}

/** Schwingen beim Gehen und Laufen: Beine gegengleich zu den Armen, Knie und Ellbogen beugen sich richtig herum. */
const WALK: Partial<Record<FigureBone, 1 | -1>> = { legL: 1, legR: 1, armL: -1, armR: -1, shinL: -1, shinR: 1, foreArmL: -1, foreArmR: 1 };

const k = (at: number, rest: Omit<FigureKey, 'at'> = {}): FigureKey => ({ at, ...rest });
const hop = (height: number): FigureKey[] => [k(0), k(0.15, { sx: 1.06, sy: 0.92 }), k(0.5, { y: -height, sx: 0.96, sy: 1.05 }), k(0.85, { sx: 1.04, sy: 0.95 }), k(1)];
const swing = (deg: number): FigureKey[] => [k(0, { rot: deg }), k(0.5, { rot: -deg }), k(1, { rot: deg })];
/** Hält eine Pose von `from` bis `to` und kehrt danach in die Grundhaltung zurück. */
const pose = (from: number, to: number, rest: Omit<FigureKey, 'at'>, end = 1): FigureKey[] => [k(0), k(from, rest), k(to, rest), k(end), ...(end < 1 ? [k(1)] : [])];
/** Hin und her für einmalige Clips: beginnt und endet in der Grundhaltung. */
const wag = (deg: number): FigureKey[] => [k(0), k(0.25, { rot: deg }), k(0.5, { rot: -deg }), k(0.75, { rot: deg }), k(1)];
/** Dieselbe Haltung über den ganzen Durchlauf (für Schleifen wie Tragen). */
const still = (rest: Omit<FigureKey, 'at'>): FigureKey[] => [k(0, rest), k(1, rest)];

/** Arme und Knie nach vorn (Klettern, Hängen, Hecht): `rot` wird in 3D zum Schwingen nach vorn. */
const REACH_LEGS: Partial<Record<FigureBone, 1 | -1>> = { armR: -1, armL: 1, foreArmR: 1, foreArmL: -1, legL: 1, legR: 1, shinL: -1, shinR: 1 };
/** Hocke (Ducken, Landen, Rollen): Oberschenkel nach vorn, Schienbeine nach hinten, Arme leicht vor. */
const CROUCH: Partial<Record<FigureBone, 1 | -1>> = { legL: 1, legR: -1, shinL: 1, shinR: -1, armR: 1, armL: -1, foreArmR: 1, foreArmL: -1 };
/** Kriechen: Arme greifen nach vorn, Beine schieben nach. */
const CRAWL: Partial<Record<FigureBone, 1 | -1>> = { armR: -1, armL: 1, foreArmR: 1, foreArmL: -1, legL: 1, legR: 1, shinL: -1, shinR: 1 };
/** Strampeln auf dem Eis: schnelles Hin und Her, danach zurück in die Grundhaltung (`phase` 0 oder 1 versetzt die Seiten). */
const paddle = (deg: number, phase: 0 | 1): FigureKey[] => [k(0), ...[0.1, 0.25, 0.4, 0.55, 0.7].map((at, i) => k(at, { rot: (i + phase) % 2 === 0 ? deg : -deg })), k(1)];

/** Die gebauten Bewegungen; Stufe 1 (Kernsatz) vollständig. */
export const FIGURE_CLIPS: readonly FigureClip[] = [
  { id: 'stehen', label: 'stehen', ms: 3200, loops: Infinity, layer: 'ganz', tracks: { head: [k(0), k(0.5, { rot: 2.5 }), k(1)], body: [k(0), k(0.5, { sx: 1.01, sy: 0.99 }), k(1)], tail: swing(8) } },
  {
    id: 'warten',
    label: 'warten',
    ms: 2600,
    loops: Infinity,
    layer: 'ganz',
    tracks: { head: [k(0), k(0.25, { rot: -7 }), k(0.5), k(0.75, { rot: 7 }), k(1)], shinR: [k(0), k(0.1, { rot: -14 }), k(0.2), k(0.3, { rot: -14 }), k(0.4), k(1)], tail: swing(10) },
    events: [{ at: 0.1, name: 'tippen' }, { at: 0.3, name: 'tippen' }],
  },
  // Sitzen (Bank, Lagerfeuer): Oberschenkel nach vorn, Unterschenkel hängen; in 2D (nur `rot`) unverändert die Grundhaltung.
  { id: 'sitzen', label: 'sitzen', ms: 3200, loops: Infinity, layer: 'ganz', tracks: { head: [k(0), k(0.5, { rot: 3 }), k(1)], legL: still({ rx: 85 }), legR: still({ rx: 85 }), shinL: still({ rx: -85 }), shinR: still({ rx: -85 }), armL: still({ rx: 20 }), armR: still({ rx: 20 }), tail: swing(6) } },
  {
    id: 'gehen',
    label: 'gehen',
    ms: 1000,
    loops: Infinity,
    layer: 'ganz',
    root: { x: 36, y: 0 },
    forward: WALK,
    tracks: {
      body: [k(0), k(0.25, { y: -3 }), k(0.5), k(0.75, { y: -3 }), k(1)],
      armR: swing(14),
      armL: swing(-14),
      foreArmR: [k(0, { rot: 10 }), k(0.5), k(1, { rot: 10 })],
      foreArmL: [k(0), k(0.5, { rot: -10 }), k(1)],
      legL: swing(-12),
      legR: swing(12),
      shinL: [k(0, { rot: 8 }), k(0.5), k(1, { rot: 8 })],
      shinR: [k(0), k(0.5, { rot: -8 }), k(1)],
      tail: swing(12),
    },
    events: [{ at: 0, name: 'fuss' }, { at: 0.5, name: 'fuss' }],
  },
  { id: 'winken', label: 'winken', ms: 1600, loops: 1, layer: 'oben', tracks: { armR: [k(0), k(0.2, { rot: -150 }), k(0.4, { rot: -115 }), k(0.6, { rot: -150 }), k(0.8, { rot: -115 }), k(1)], foreArmR: [k(0), k(0.2, { rot: -15 }), k(0.4, { rot: 10 }), k(0.6, { rot: -15 }), k(0.8, { rot: 10 }), k(1)], head: [k(0), k(0.3, { rot: -6 }), k(0.7, { rot: -6 }), k(1)] } },
  { id: 'huepfen', label: 'hüpfen', ms: 550, loops: 2, layer: 'ganz', tracks: { body: hop(34) }, events: [{ at: 0.85, name: 'landen' }] },
  {
    id: 'springen',
    label: 'springen',
    ms: 1100,
    loops: 1,
    layer: 'ganz',
    tracks: {
      body: [k(0), k(0.2, { y: 10, sx: 1.06, sy: 0.9 }), k(0.3, { y: -10, sx: 0.95, sy: 1.08 }), k(0.5, { y: -64 }), k(0.7, { y: -30 }), k(0.82, { y: 8, sx: 1.07, sy: 0.9 }), k(0.92, { sy: 1.02 }), k(1)],
      armR: [k(0), k(0.2, { rot: 20 }), k(0.4, { rot: -150 }), k(0.7, { rot: -120 }), k(0.85, { rot: -30 }), k(1)],
      armL: [k(0), k(0.2, { rot: -20 }), k(0.4, { rot: 150 }), k(0.7, { rot: 120 }), k(0.85, { rot: 30 }), k(1)],
      legL: [k(0), k(0.2, { rot: 12 }), k(0.3), k(0.55, { rot: 8 }), k(0.82, { rot: 12 }), k(1)],
      legR: [k(0), k(0.2, { rot: -12 }), k(0.3), k(0.55, { rot: -8 }), k(0.82, { rot: -12 }), k(1)],
      shinL: [k(0), k(0.2, { rot: -20 }), k(0.3), k(0.55, { rot: -25 }), k(0.82, { rot: -20 }), k(1)],
      shinR: [k(0), k(0.2, { rot: 20 }), k(0.3), k(0.55, { rot: 25 }), k(0.82, { rot: 20 }), k(1)],
      tail: [k(0), k(0.5, { rot: -30 }), k(1)],
    },
    events: [{ at: 0.3, name: 'absprung' }, { at: 0.82, name: 'landen' }],
    face: [{ from: 0.1, to: 0.3, face: 'angestrengt' }, { from: 0.42, to: 0.78, face: 'froh' }],
    fx: [{ at: 0.28, fx: 'staub', len: 0.22 }, { at: 0.8, fx: 'staub', len: 0.2 }],
  },
  { id: 'jubeln', label: 'jubeln', ms: 1200, loops: 1, layer: 'ganz', tracks: { armR: [k(0), k(0.25, { rot: -165 }), k(0.5, { rot: -140 }), k(0.75, { rot: -165 }), k(1)], armL: [k(0), k(0.25, { rot: 165 }), k(0.5, { rot: 140 }), k(0.75, { rot: 165 }), k(1)], body: [...hop(30).map((key) => ({ ...key, at: key.at / 2 })), ...hop(30).slice(1).map((key) => ({ ...key, at: 0.5 + key.at / 2 }))], tail: wag(25) }, face: [{ from: 0.1, to: 0.9, face: 'froh' }] },
  { id: 'laufen', label: 'laufen', ms: 500, loops: 4, layer: 'ganz', root: { x: 40, y: 0 }, forward: WALK, tracks: { body: [k(0), k(0.25, { y: -6, rot: -3 }), k(0.5), k(0.75, { y: -6, rot: 3 }), k(1)], armR: swing(28), armL: swing(-28), foreArmR: [k(0, { rot: 30 }), k(0.5, { rot: 10 }), k(1, { rot: 30 })], foreArmL: [k(0, { rot: -10 }), k(0.5, { rot: -30 }), k(1, { rot: -10 })], legL: swing(-18), legR: swing(18), shinL: [k(0, { rot: 14 }), k(0.5), k(1, { rot: 14 })], shinR: [k(0), k(0.5, { rot: -14 }), k(1)], tail: swing(15) }, events: [{ at: 0, name: 'fuss' }, { at: 0.5, name: 'fuss' }] },
  { id: 'nicken', label: 'nicken', ms: 900, loops: 1, layer: 'gesicht', tracks: { head: [k(0), k(0.25, { y: 5 }), k(0.5), k(0.75, { y: 5 }), k(1)] } },
  { id: 'kopfschuetteln', label: 'Kopf schütteln', ms: 1000, loops: 1, layer: 'gesicht', tracks: { head: [k(0), k(0.15, { rot: -10 }), k(0.35, { rot: 10 }), k(0.55, { rot: -10 }), k(0.75, { rot: 8 }), k(1)], tail: wag(6) } },
  { id: 'staunen', label: 'staunen', ms: 1400, loops: 1, layer: 'ganz', tracks: { head: [k(0), k(0.2, { y: -8, rot: -4 }), k(0.5, { y: -6, rot: 3 }), k(1)], body: [k(0), k(0.15, { sx: 0.96, sy: 1.05 }), k(1)] }, face: [{ from: 0.1, to: 0.8, face: 'weit' }] },
  {
    id: 'nachdenken',
    label: 'nachdenken',
    ms: 2200,
    loops: 1,
    layer: 'oben',
    pet: 'nicken',
    tracks: { armR: pose(0.25, 0.8, { rot: 20 }), foreArmR: pose(0.25, 0.8, { rot: 140 }), head: pose(0.25, 0.8, { rot: 8 }) },
    events: [{ at: 0.6, name: 'idee' }],
    fx: [{ at: 0.55, fx: 'idee', len: 0.35 }],
  },
  { id: 'zeigen', label: 'zeigen', ms: 1400, loops: 1, layer: 'oben', pet: 'schauen', tracks: { armR: pose(0.2, 0.8, { rot: -88 }), foreArmR: pose(0.2, 0.8, { rot: -6 }), head: pose(0.2, 0.8, { rot: -5 }) }, events: [{ at: 0.25, name: 'zeigen' }] },
  { id: 'schauen', label: 'unter etwas schauen', ms: 1800, loops: 1, layer: 'ganz', tracks: { body: pose(0.3, 0.7, { rot: 14 }), head: pose(0.3, 0.7, { rot: 10 }), armR: pose(0.3, 0.7, { rot: -40 }) } },
  {
    id: 'aufheben',
    label: 'aufheben',
    ms: 1600,
    loops: 1,
    layer: 'ganz',
    pet: 'schauen',
    tracks: {
      body: [k(0), k(0.35, { y: 16, sx: 1.04, sy: 0.9 }), k(0.55, { y: 16, sx: 1.04, sy: 0.9 }), k(0.75), k(1)],
      legL: pose(0.35, 0.55, { rot: 12 }, 0.75),
      legR: pose(0.35, 0.55, { rot: -12 }, 0.75),
      shinL: pose(0.35, 0.55, { rot: -22 }, 0.75),
      shinR: pose(0.35, 0.55, { rot: 22 }, 0.75),
      armR: [k(0), k(0.35, { rot: 24 }), k(0.55, { rot: 24 }), k(0.75, { rot: -30 }), k(0.92, { rot: -30 }), k(1)],
      foreArmR: [k(0), k(0.35, { rot: 10 }), k(0.55, { rot: 10 }), k(0.75, { rot: -110 }), k(0.92, { rot: -110 }), k(1)],
    },
    events: [{ at: 0.45, name: 'greifen' }],
    hold: { item: 'ball', from: 0.45, to: 0.95 },
    face: [{ from: 0.75, to: 0.95, face: 'froh' }],
  },
  {
    id: 'tragen',
    label: 'tragen',
    ms: 1000,
    loops: Infinity,
    layer: 'ganz',
    pet: 'gehen',
    root: { x: 30, y: 0 },
    tracks: { armR: still({ rot: 30 }), armL: still({ rot: -30 }), foreArmR: still({ rot: 75 }), foreArmL: still({ rot: -75 }), body: [k(0), k(0.25, { y: -2 }), k(0.5), k(0.75, { y: -2 }), k(1)], legL: swing(-10), legR: swing(10) },
    hold: { item: 'kiste', from: 0, to: 1 },
    events: [{ at: 0, name: 'fuss' }, { at: 0.5, name: 'fuss' }],
  },
  {
    id: 'werfen',
    label: 'werfen',
    ms: 1100,
    loops: 1,
    layer: 'oben',
    pet: 'huepfen',
    tracks: { armR: [k(0), k(0.35, { rot: -160 }), k(0.5, { rot: -170 }), k(0.6, { rot: -40 }), k(0.75, { rot: -20 }), k(1)], foreArmR: [k(0), k(0.35, { rot: -40 }), k(0.5, { rot: -50 }), k(0.6), k(1)], body: [k(0), k(0.35, { rot: 4 }), k(0.6, { rot: -4 }), k(1)] },
    hold: { item: 'ball', from: 0, to: 0.58 },
    events: [{ at: 0.58, name: 'los' }],
  },
  {
    id: 'wuerfeln',
    label: 'würfeln',
    ms: 1300,
    loops: 1,
    layer: 'oben',
    pet: 'huepfen',
    tracks: { armR: [k(0), k(0.2, { rot: -20 }), k(0.6, { rot: -20 }), k(0.75, { rot: -60 }), k(0.9, { rot: -30 }), k(1)], foreArmR: [k(0), k(0.2, { rot: -110 }), k(0.3, { rot: -90 }), k(0.4, { rot: -110 }), k(0.5, { rot: -90 }), k(0.6, { rot: -110 }), k(0.75, { rot: -10 }), k(1)] },
    hold: { item: 'wuerfel', from: 0, to: 0.75 },
    events: [{ at: 0.3, name: 'schuetteln' }, { at: 0.5, name: 'schuetteln' }, { at: 0.75, name: 'wurf' }],
    face: [{ from: 0.78, to: 1, face: 'froh' }],
  },
  { id: 'karte_spielen', label: 'Karte ausspielen', ms: 1000, loops: 1, layer: 'oben', pet: 'nicken', tracks: { armR: [k(0), k(0.3, { rot: 25 }), k(0.55, { rot: -35 }), k(0.7, { rot: -35 }), k(1)], foreArmR: [k(0), k(0.3, { rot: 100 }), k(0.55, { rot: -20 }), k(0.7, { rot: -20 }), k(1)] }, hold: { item: 'karte', from: 0, to: 0.6 }, events: [{ at: 0.6, name: 'ablegen' }] },
  { id: 'daumen_hoch', label: 'Daumen hoch', ms: 1300, loops: 1, layer: 'oben', pet: 'huepfen', tracks: { armR: pose(0.25, 0.8, { rot: -30 }), foreArmR: pose(0.25, 0.8, { rot: -120 }), head: pose(0.25, 0.8, { rot: -4 }) }, face: [{ from: 0.2, to: 0.85, face: 'froh' }], fx: [{ at: 0.3, fx: 'glanz', len: 0.4 }] },
  {
    id: 'schade',
    label: 'schade',
    ms: 1500,
    loops: 1,
    layer: 'oben',
    pet: 'nicken',
    tracks: { armR: pose(0.25, 0.75, { rot: 15 }), foreArmR: pose(0.25, 0.75, { rot: -100 }), armL: pose(0.25, 0.75, { rot: -15 }), foreArmL: pose(0.25, 0.75, { rot: 100 }), head: pose(0.25, 0.75, { rot: 8 }), body: pose(0.25, 0.75, { y: -4 }) },
  },
  {
    id: 'getroffen',
    label: 'getroffen',
    ms: 800,
    loops: 1,
    layer: 'ganz',
    tracks: { body: [k(0), k(0.12, { x: -8, rot: -6 }), k(0.35, { x: -4, rot: -3 }), k(0.6, { x: 2, rot: 1 }), k(1)], head: [k(0), k(0.12, { rot: -12 }), k(0.4, { rot: 4 }), k(1)], armR: [k(0), k(0.12, { rot: -30 }), k(0.5), k(1)], armL: [k(0), k(0.12, { rot: 30 }), k(0.5), k(1)], tail: [k(0), k(0.12, { rot: 30 }), k(1)] },
    events: [{ at: 0, name: 'treffer' }],
    face: [{ from: 0.05, to: 0.45, face: 'zu' }],
    fx: [{ at: 0.1, fx: 'sterne', len: 0.6 }],
  },
  {
    id: 'schwindelig',
    label: 'schwindelig',
    ms: 2400,
    loops: 1,
    layer: 'ganz',
    tracks: { body: [k(0), k(0.25, { rot: -5 }), k(0.5, { rot: 5 }), k(0.75, { rot: -5 }), k(1)], head: [k(0), k(0.2, { rot: 10 }), k(0.4, { rot: -10 }), k(0.6, { rot: 10 }), k(0.8, { rot: -10 }), k(1)], armR: [k(0), k(0.3, { rot: -20 }), k(0.7, { rot: -10 }), k(1)], armL: [k(0), k(0.3, { rot: 20 }), k(0.7, { rot: 10 }), k(1)] },
    face: [{ from: 0.05, to: 0.95, face: 'weit' }],
    fx: [{ at: 0, fx: 'sterne', len: 1 }],
  },
  { id: 'heimlaufen', label: 'nach Hause laufen', ms: 2000, loops: 1, layer: 'ganz', tracks: { armR: [k(0), k(0.15, { rot: -150 }), k(0.3, { rot: -115 }), k(0.45), k(0.6, { rot: 28 }), k(0.8, { rot: -28 }), k(1)], body: [k(0), k(0.45), k(0.6, { y: -6 }), k(0.8), k(0.9, { y: -6 }), k(1)] }, face: [{ from: 0.1, to: 0.4, face: 'froh' }] },
  // Leerlauf (#1583): kleine Bewegungen, wenn die Figur nichts zu tun hat; `FIGURE_IDLE` wählt daraus.
  {
    id: 'umschauen',
    label: 'umschauen',
    ms: 2600,
    loops: 1,
    layer: 'gesicht',
    tracks: {
      head: [k(0), k(0.18, { x: -4, rot: -7, ry: -35 }), k(0.4, { x: -4, rot: -7, ry: -35 }), k(0.58, { x: 4, rot: 7, ry: 35 }), k(0.8, { x: 4, rot: 7, ry: 35 }), k(1)],
      tail: [k(0), k(0.4, { rot: 10 }), k(0.8, { rot: -10 }), k(1)],
    },
  },
  {
    id: 'gaehnen',
    label: 'gähnen',
    ms: 2200,
    loops: 1,
    layer: 'ganz',
    tracks: {
      head: pose(0.25, 0.65, { rot: -5, y: -4 }),
      body: pose(0.25, 0.65, { sx: 0.98, sy: 1.04 }),
      armR: pose(0.25, 0.65, { rot: -150 }),
      armL: pose(0.25, 0.65, { rot: 150 }),
      foreArmR: pose(0.25, 0.65, { rot: -20 }),
      foreArmL: pose(0.25, 0.65, { rot: 20 }),
      tail: pose(0.25, 0.65, { rot: -25 }),
    },
    face: [{ from: 0.22, to: 0.7, face: 'zu' }],
  },
  {
    id: 'strecken',
    label: 'strecken',
    ms: 1800,
    loops: 1,
    layer: 'ganz',
    tracks: {
      body: pose(0.3, 0.6, { sx: 0.97, sy: 1.06 }),
      armR: pose(0.3, 0.6, { rot: -120 }),
      armL: pose(0.3, 0.6, { rot: 120 }),
      legL: pose(0.3, 0.6, { rot: 4 }),
      legR: pose(0.3, 0.6, { rot: -4 }),
      head: pose(0.3, 0.6, { y: -3 }),
      tail: pose(0.3, 0.6, { rot: -30 }),
    },
    face: [{ from: 0.3, to: 0.6, face: 'angestrengt' }],
  },
  {
    id: 'kratzen',
    label: 'am Kopf kratzen',
    ms: 1800,
    loops: 1,
    layer: 'oben',
    pet: 'schnueffeln',
    tracks: {
      armR: pose(0.2, 0.8, { rot: -145 }),
      foreArmR: [k(0), k(0.2, { rot: -70 }), k(0.32, { rot: -50 }), k(0.44, { rot: -70 }), k(0.56, { rot: -50 }), k(0.68, { rot: -70 }), k(0.8, { rot: -70 }), k(1)],
      head: pose(0.2, 0.8, { rot: 7 }),
    },
  },
  {
    id: 'schnueffeln',
    label: 'schnüffeln',
    ms: 1600,
    loops: 1,
    layer: 'ganz',
    tracks: {
      head: [k(0), k(0.2, { y: 6, rot: 4 }), k(0.3, { y: 4, rot: 4 }), k(0.4, { y: 6, rot: 4 }), k(0.5, { y: 4, rot: -4 }), k(0.6, { y: 6, rot: -4 }), k(0.7, { y: 4, rot: -4 }), k(1)],
      body: pose(0.2, 0.75, { rot: 4 }),
      tail: wag(14),
    },
  },
  {
    id: 'wedeln',
    label: 'wedeln',
    ms: 1300,
    loops: 1,
    layer: 'ganz',
    tracks: {
      tail: [k(0), k(0.12, { rot: 30 }), k(0.25, { rot: -30 }), k(0.38, { rot: 30 }), k(0.5, { rot: -30 }), k(0.62, { rot: 30 }), k(0.75, { rot: -30 }), k(1)],
      body: [k(0), k(0.25, { rot: 3 }), k(0.5, { rot: -3 }), k(0.75, { rot: 3 }), k(1)],
      head: pose(0.15, 0.85, { rot: 6 }),
    },
    face: [{ from: 0.15, to: 0.85, face: 'froh' }],
  },
  { id: 'schlafen', label: 'schlafen', ms: 3200, loops: Infinity, layer: 'ganz', tracks: { head: [k(0, { rot: 12, y: 4 }), k(0.5, { rot: 14, y: 5 }), k(1, { rot: 12, y: 4 })], body: [k(0), k(0.5, { sx: 1.01, sy: 1.02 }), k(1)], tail: still({ rot: 20 }) }, face: [{ from: 0, to: 1, face: 'zu' }], fx: [{ at: 0, fx: 'zzz', len: 1 }] },
  // Bewegungszustände (#1819): echte Clips für Fallen, Landen, Klettern, Wand, Kante, Hecht u. a. Nichts tut weh: Wer
  // stolpert oder rutscht, wackelt, rudert und lacht danach; es gibt kein Hinfallen und keinen Schmerz.
  {
    id: 'fallen',
    label: 'fallen',
    ms: 700,
    loops: Infinity,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0), k(0.5, { y: -2 }), k(1)],
      armR: [k(0, { rot: -135 }), k(0.5, { rot: -160 }), k(1, { rot: -135 })],
      armL: [k(0, { rot: 160 }), k(0.5, { rot: 130 }), k(1, { rot: 160 })],
      foreArmR: [k(0, { rot: -20 }), k(0.5, { rot: 20 }), k(1, { rot: -20 })],
      foreArmL: [k(0, { rot: 20 }), k(0.5, { rot: -20 }), k(1, { rot: 20 })],
      legL: [k(0, { rot: 10 }), k(0.5, { rot: -10 }), k(1, { rot: 10 })],
      legR: [k(0, { rot: -10 }), k(0.5, { rot: 10 }), k(1, { rot: -10 })],
      shinL: [k(0, { rot: 10 }), k(0.5), k(1, { rot: 10 })],
      shinR: [k(0), k(0.5, { rot: -10 }), k(1)],
      head: [k(0, { rot: -3 }), k(0.5, { rot: 3 }), k(1, { rot: -3 })],
      tail: swing(18),
    },
    face: [{ from: 0, to: 1, face: 'weit' }],
  },
  {
    id: 'landen',
    label: 'landen',
    ms: 180,
    loops: 1,
    layer: 'ganz',
    forward: CROUCH,
    tracks: {
      body: [k(0), k(0.35, { y: 14, sx: 1.1, sy: 0.82 }), k(1)],
      legL: [k(0), k(0.35, { rot: 14 }), k(1)],
      legR: [k(0), k(0.35, { rot: -14 }), k(1)],
      shinL: [k(0), k(0.35, { rot: -26 }), k(1)],
      shinR: [k(0), k(0.35, { rot: 26 }), k(1)],
      armR: [k(0), k(0.35, { rot: 35 }), k(1)],
      armL: [k(0), k(0.35, { rot: -35 }), k(1)],
      head: [k(0), k(0.35, { y: 3 }), k(1)],
      tail: [k(0), k(0.35, { rot: -20 }), k(1)],
    },
    events: [{ at: 0.1, name: 'landen' }],
    fx: [{ at: 0.05, fx: 'staub', len: 0.6 }],
  },
  {
    id: 'doppelsprung',
    label: 'Doppelsprung',
    ms: 750,
    loops: 1,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0), k(0.12, { y: 8, sx: 1.06, sy: 0.92 }), k(0.3, { y: -40, sx: 0.96, sy: 1.05 }), k(0.5, { y: -62 }), k(0.7, { y: -38 }), k(0.85, { y: 6, sx: 1.06, sy: 0.92 }), k(1)],
      armR: [k(0), k(0.12, { rot: 25 }), k(0.3, { rot: -165 }), k(0.6, { rot: -130 }), k(0.85, { rot: -30 }), k(1)],
      armL: [k(0), k(0.12, { rot: -25 }), k(0.3, { rot: 165 }), k(0.6, { rot: 130 }), k(0.85, { rot: 30 }), k(1)],
      legL: [k(0), k(0.12, { rot: 12 }), k(0.4, { rot: 36 }), k(0.6, { rot: 30 }), k(0.85, { rot: 12 }), k(1)],
      legR: [k(0), k(0.12, { rot: -12 }), k(0.4, { rot: -36 }), k(0.6, { rot: -30 }), k(0.85, { rot: -12 }), k(1)],
      shinL: [k(0), k(0.12, { rot: 18 }), k(0.4, { rot: 60 }), k(0.6, { rot: 50 }), k(0.85, { rot: 18 }), k(1)],
      shinR: [k(0), k(0.12, { rot: -18 }), k(0.4, { rot: -60 }), k(0.6, { rot: -50 }), k(0.85, { rot: -18 }), k(1)],
      head: [k(0), k(0.3, { ry: 22 }), k(0.6, { ry: -22 }), k(1)],
      tail: [k(0), k(0.4, { rot: -35 }), k(1)],
    },
    events: [{ at: 0.3, name: 'doppelsprung' }, { at: 0.85, name: 'landen' }],
    face: [{ from: 0.2, to: 0.8, face: 'froh' }],
    fx: [{ at: 0.28, fx: 'glanz', len: 0.35 }, { at: 0.83, fx: 'staub', len: 0.15 }],
  },
  {
    id: 'ducken',
    label: 'ducken',
    ms: 1600,
    loops: Infinity,
    layer: 'ganz',
    forward: CROUCH,
    tracks: {
      body: [k(0, { y: 18, sx: 1.06, sy: 0.86 }), k(0.5, { y: 19, sx: 1.07, sy: 0.85 }), k(1, { y: 18, sx: 1.06, sy: 0.86 })],
      legL: still({ rot: 30 }),
      legR: still({ rot: -30 }),
      shinL: still({ rot: -55 }),
      shinR: still({ rot: 55 }),
      armR: still({ rot: 28 }),
      armL: still({ rot: -28 }),
      foreArmR: still({ rot: 20 }),
      foreArmL: still({ rot: -20 }),
      head: [k(0, { y: 3 }), k(0.5, { y: 3, rot: 3 }), k(1, { y: 3 })],
      tail: swing(6),
    },
  },
  {
    id: 'kriechen',
    label: 'kriechen',
    ms: 1100,
    loops: Infinity,
    layer: 'ganz',
    root: { x: 18, y: 0 },
    forward: CRAWL,
    tracks: {
      body: [k(0, { y: 14, sx: 1.05, sy: 0.84, rx: -55, rot: -2 }), k(0.5, { y: 16, sx: 1.05, sy: 0.84, rx: -55, rot: 2 }), k(1, { y: 14, sx: 1.05, sy: 0.84, rx: -55, rot: -2 })],
      armR: [k(0, { rot: -70 }), k(0.5, { rot: -20 }), k(1, { rot: -70 })],
      armL: [k(0, { rot: 20 }), k(0.5, { rot: 70 }), k(1, { rot: 20 })],
      foreArmR: [k(0, { rot: 30 }), k(0.5, { rot: 60 }), k(1, { rot: 30 })],
      foreArmL: [k(0, { rot: -60 }), k(0.5, { rot: -30 }), k(1, { rot: -60 })],
      legL: [k(0, { rot: 22 }), k(0.5, { rot: -4 }), k(1, { rot: 22 })],
      legR: [k(0, { rot: -4 }), k(0.5, { rot: 22 }), k(1, { rot: -4 })],
      shinL: [k(0, { rot: -40 }), k(0.5, { rot: -10 }), k(1, { rot: -40 })],
      shinR: [k(0, { rot: 10 }), k(0.5, { rot: 40 }), k(1, { rot: 10 })],
      head: [k(0, { y: -2, rx: 25 }), k(0.5, { y: -2, rx: 25, rot: 3 }), k(1, { y: -2, rx: 25 })],
      tail: swing(12),
    },
    events: [{ at: 0, name: 'fuss' }, { at: 0.5, name: 'fuss' }],
  },
  {
    id: 'klettern',
    label: 'klettern',
    ms: 900,
    loops: Infinity,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0), k(0.25, { y: -3 }), k(0.5), k(0.75, { y: -3 }), k(1)],
      armR: [k(0, { rot: -165 }), k(0.5, { rot: -105 }), k(1, { rot: -165 })],
      armL: [k(0, { rot: 105 }), k(0.5, { rot: 165 }), k(1, { rot: 105 })],
      foreArmR: [k(0, { rot: -10 }), k(0.5, { rot: 55 }), k(1, { rot: -10 })],
      foreArmL: [k(0, { rot: -55 }), k(0.5, { rot: 10 }), k(1, { rot: -55 })],
      legL: [k(0, { rot: 18 }), k(0.5, { rot: -4 }), k(1, { rot: 18 })],
      legR: [k(0, { rot: -4 }), k(0.5, { rot: 18 }), k(1, { rot: -4 })],
      shinL: [k(0, { rot: 36 }), k(0.5), k(1, { rot: 36 })],
      shinR: [k(0), k(0.5, { rot: -36 }), k(1)],
      head: [k(0, { rot: -3 }), k(0.5, { rot: 3 }), k(1, { rot: -3 })],
      tail: swing(10),
    },
    events: [{ at: 0, name: 'griff' }, { at: 0.5, name: 'griff' }],
    face: [{ from: 0, to: 1, face: 'angestrengt' }],
  },
  {
    id: 'hangeln',
    label: 'hangeln',
    ms: 1200,
    loops: Infinity,
    layer: 'ganz',
    pet: 'klettern',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0, { y: 12, x: -4, rot: -4 }), k(0.5, { y: 12, x: 4, rot: 4 }), k(1, { y: 12, x: -4, rot: -4 })],
      armR: [k(0, { rot: -172 }), k(0.5, { rot: -150 }), k(1, { rot: -172 })],
      armL: [k(0, { rot: 150 }), k(0.5, { rot: 172 }), k(1, { rot: 150 })],
      foreArmR: still({ rot: -4 }),
      foreArmL: still({ rot: 4 }),
      legL: [k(0, { rot: 8 }), k(0.5, { rot: -8 }), k(1, { rot: 8 })],
      legR: [k(0, { rot: -8 }), k(0.5, { rot: 8 }), k(1, { rot: -8 })],
      shinL: [k(0, { rot: 14 }), k(0.5, { rot: 4 }), k(1, { rot: 14 })],
      shinR: [k(0, { rot: -4 }), k(0.5, { rot: -14 }), k(1, { rot: -4 })],
      head: still({ y: -2 }),
      tail: swing(14),
    },
    events: [{ at: 0, name: 'griff' }, { at: 0.5, name: 'griff' }],
    face: [{ from: 0, to: 1, face: 'angestrengt' }],
  },
  {
    id: 'hochziehen',
    label: 'hochziehen',
    ms: 900,
    loops: 1,
    layer: 'ganz',
    pet: 'springen',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0, { y: 12 }), k(0.35, { y: 6 }), k(0.7, { y: -8, sy: 1.03 }), k(0.9, { y: 2, sx: 1.04, sy: 0.95 }), k(1)],
      armR: [k(0, { rot: -170 }), k(0.4, { rot: -125 }), k(0.7, { rot: -40 }), k(1)],
      armL: [k(0, { rot: 170 }), k(0.4, { rot: 125 }), k(0.7, { rot: 40 }), k(1)],
      foreArmR: [k(0), k(0.4, { rot: 70 }), k(0.7, { rot: 40 }), k(1)],
      foreArmL: [k(0), k(0.4, { rot: -70 }), k(0.7, { rot: -40 }), k(1)],
      legL: [k(0, { rot: 4 }), k(0.5, { rot: 30 }), k(0.8, { rot: 10 }), k(1)],
      legR: [k(0, { rot: -4 }), k(0.55, { rot: -26 }), k(0.8, { rot: -10 }), k(1)],
      shinL: [k(0), k(0.5, { rot: 45 }), k(1)],
      shinR: [k(0), k(0.55, { rot: -45 }), k(1)],
      head: [k(0), k(0.4, { rot: -4 }), k(1)],
    },
    events: [{ at: 0.75, name: 'hochgezogen' }],
    face: [{ from: 0.05, to: 0.65, face: 'angestrengt' }, { from: 0.72, to: 0.95, face: 'froh' }],
    fx: [{ at: 0.74, fx: 'staub', len: 0.2 }],
  },
  {
    id: 'wandrutschen',
    label: 'an der Wand rutschen',
    ms: 1000,
    loops: Infinity,
    layer: 'ganz',
    tracks: {
      body: [k(0, { y: 0, x: -1 }), k(0.25, { y: 2, x: 1 }), k(0.5, { y: 0, x: -1 }), k(0.75, { y: 2, x: 1 }), k(1, { y: 0, x: -1 })],
      armR: [k(0, { rot: -130 }), k(0.5, { rot: -142 }), k(1, { rot: -130 })],
      armL: [k(0, { rot: 142 }), k(0.5, { rot: 130 }), k(1, { rot: 142 })],
      foreArmR: still({ rot: -12 }),
      foreArmL: still({ rot: 12 }),
      legL: still({ rot: 14 }),
      legR: still({ rot: -14 }),
      shinL: [k(0, { rot: 6 }), k(0.5, { rot: 12 }), k(1, { rot: 6 })],
      shinR: [k(0, { rot: -12 }), k(0.5, { rot: -6 }), k(1, { rot: -12 })],
      head: [k(0, { rot: 3 }), k(0.5, { rot: -3 }), k(1, { rot: 3 })],
      tail: swing(8),
    },
    face: [{ from: 0, to: 1, face: 'weit' }],
    fx: [{ at: 0, fx: 'staub', len: 0.4 }, { at: 0.5, fx: 'staub', len: 0.4 }],
  },
  {
    id: 'rollen',
    label: 'rollen',
    ms: 700,
    loops: 1,
    layer: 'ganz',
    forward: CROUCH,
    tracks: {
      body: [k(0), k(0.2, { y: 12, sx: 1.08, sy: 0.78, rx: -35 }), k(0.5, { y: 14, sx: 1.1, sy: 0.7, rx: -100, rot: 8 }), k(0.8, { y: 8, sx: 1.06, sy: 0.84, rx: -35 }), k(1)],
      armR: [k(0), k(0.25, { rot: 30 }), k(0.5, { rot: 40 }), k(0.8, { rot: 20 }), k(1)],
      armL: [k(0), k(0.25, { rot: -30 }), k(0.5, { rot: -40 }), k(0.8, { rot: -20 }), k(1)],
      foreArmR: [k(0), k(0.25, { rot: 110 }), k(0.5, { rot: 120 }), k(0.8, { rot: 50 }), k(1)],
      foreArmL: [k(0), k(0.25, { rot: -110 }), k(0.5, { rot: -120 }), k(0.8, { rot: -50 }), k(1)],
      legL: [k(0), k(0.25, { rot: 40 }), k(0.5, { rot: 50 }), k(0.8, { rot: 20 }), k(1)],
      legR: [k(0), k(0.25, { rot: -40 }), k(0.5, { rot: -50 }), k(0.8, { rot: -20 }), k(1)],
      shinL: [k(0), k(0.25, { rot: -70 }), k(0.5, { rot: -85 }), k(0.8, { rot: -30 }), k(1)],
      shinR: [k(0), k(0.25, { rot: 70 }), k(0.5, { rot: 85 }), k(0.8, { rot: 30 }), k(1)],
      head: [k(0), k(0.3, { y: 6, rot: 6 }), k(0.5, { y: 6, rot: 8 }), k(1)],
      tail: [k(0), k(0.5, { rot: -30 }), k(1)],
    },
    events: [{ at: 0.1, name: 'absprung' }, { at: 0.82, name: 'landen' }],
    face: [{ from: 0.15, to: 0.75, face: 'zu' }],
    fx: [{ at: 0.8, fx: 'staub', len: 0.2 }],
  },
  {
    id: 'ausrutschen',
    label: 'ausrutschen',
    ms: 1100,
    loops: 1,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0), k(0.2, { rot: -8, rx: 18, y: -2 }), k(0.5, { rot: 6, rx: 24, y: -4 }), k(0.75, { rot: -2, rx: 6 }), k(1)],
      armR: [k(0), k(0.2, { rot: -125 }), k(0.45, { rot: -85 }), k(0.7, { rot: -100 }), k(0.9, { rot: -30 }), k(1)],
      armL: [k(0), k(0.2, { rot: 100 }), k(0.45, { rot: 130 }), k(0.7, { rot: 85 }), k(0.9, { rot: 30 }), k(1)],
      foreArmR: [k(0), k(0.3, { rot: -25 }), k(0.6, { rot: 25 }), k(1)],
      foreArmL: [k(0), k(0.3, { rot: 25 }), k(0.6, { rot: -25 }), k(1)],
      legL: paddle(22, 0),
      legR: paddle(22, 1),
      shinL: [k(0), k(0.15, { rot: 20 }), k(0.3), k(0.45, { rot: 20 }), k(0.6), k(0.75, { rot: 14 }), k(1)],
      shinR: [k(0), k(0.1, { rot: -20 }), k(0.25), k(0.4, { rot: -20 }), k(0.55), k(0.7, { rot: -14 }), k(1)],
      head: [k(0), k(0.25, { rot: 6 }), k(0.55, { rot: -5 }), k(1)],
      tail: [k(0), k(0.2, { rot: 35 }), k(0.5, { rot: -30 }), k(1)],
    },
    events: [{ at: 0.1, name: 'rutsch' }],
    face: [{ from: 0.08, to: 0.6, face: 'weit' }, { from: 0.7, to: 0.95, face: 'froh' }],
    fx: [{ at: 0.1, fx: 'staub', len: 0.3 }],
  },
  {
    id: 'hecht',
    label: 'Hecht',
    ms: 650,
    loops: 1,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0), k(0.15, { y: 6, sx: 1.05, sy: 0.92 }), k(0.3, { y: -14, sx: 0.95, sy: 1.1, rx: -85 }), k(0.7, { y: -6, sx: 0.96, sy: 1.08, rx: -85 }), k(0.9, { y: 4, sx: 1.04, sy: 0.95, rx: -30 }), k(1)],
      armR: [k(0), k(0.15, { rot: 20 }), k(0.3, { rot: -170 }), k(0.7, { rot: -170 }), k(0.9, { rot: -60 }), k(1)],
      armL: [k(0), k(0.15, { rot: -20 }), k(0.3, { rot: 170 }), k(0.7, { rot: 170 }), k(0.9, { rot: 60 }), k(1)],
      foreArmR: [k(0), k(0.3, { rot: -4 }), k(0.7, { rot: -4 }), k(1)],
      foreArmL: [k(0), k(0.3, { rot: 4 }), k(0.7, { rot: 4 }), k(1)],
      legL: [k(0), k(0.3, { rot: -8 }), k(0.7, { rot: -8 }), k(1)],
      legR: [k(0), k(0.3, { rot: 8 }), k(0.7, { rot: 8 }), k(1)],
      shinL: [k(0), k(0.3, { rot: 14 }), k(0.7, { rot: 14 }), k(1)],
      shinR: [k(0), k(0.3, { rot: -14 }), k(0.7, { rot: -14 }), k(1)],
      head: [k(0), k(0.3, { y: -3, rx: 20 }), k(0.7, { y: -3, rx: 20 }), k(1)],
      tail: [k(0), k(0.3, { rot: 25 }), k(0.8, { rot: 25 }), k(1)],
    },
    events: [{ at: 0.2, name: 'absprung' }, { at: 0.9, name: 'landen' }],
    face: [{ from: 0.15, to: 0.8, face: 'froh' }],
    fx: [{ at: 0.86, fx: 'staub', len: 0.14 }],
  },
  {
    id: 'stolpern',
    label: 'stolpern',
    ms: 1100,
    loops: 1,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0), k(0.12, { x: -7, rot: -8 }), k(0.3, { x: 6, rot: 7 }), k(0.5, { x: -4, rot: -6 }), k(0.7, { x: 3, rot: 4 }), k(0.85, { x: -1, rot: -2 }), k(1)],
      armR: [k(0), k(0.15, { rot: -105 }), k(0.35, { rot: -40 }), k(0.55, { rot: -95 }), k(0.75, { rot: -30 }), k(1)],
      armL: [k(0), k(0.15, { rot: 40 }), k(0.35, { rot: 105 }), k(0.55, { rot: 30 }), k(0.75, { rot: 95 }), k(1)],
      foreArmR: [k(0), k(0.25, { rot: -30 }), k(0.55, { rot: 20 }), k(1)],
      foreArmL: [k(0), k(0.25, { rot: 30 }), k(0.55, { rot: -20 }), k(1)],
      legL: [k(0), k(0.15, { rot: 16 }), k(0.35, { rot: -6 }), k(0.55, { rot: 12 }), k(0.8, { rot: -3 }), k(1)],
      legR: [k(0), k(0.15, { rot: -6 }), k(0.35, { rot: 16 }), k(0.55, { rot: -6 }), k(0.8, { rot: 8 }), k(1)],
      shinL: [k(0), k(0.15, { rot: 14 }), k(0.4), k(0.55, { rot: 10 }), k(1)],
      shinR: [k(0), k(0.35, { rot: -14 }), k(0.6), k(0.75, { rot: -8 }), k(1)],
      head: [k(0), k(0.12, { rot: -12 }), k(0.4, { rot: 8 }), k(0.7, { rot: -4 }), k(1)],
      tail: [k(0), k(0.12, { rot: 30 }), k(0.4, { rot: -25 }), k(1)],
    },
    events: [{ at: 0, name: 'treffer' }],
    face: [{ from: 0.05, to: 0.6, face: 'weit' }],
    fx: [{ at: 0.1, fx: 'sterne', len: 0.6 }],
  },
  {
    id: 'wandlauf',
    label: 'Wandlauf',
    ms: 450,
    loops: Infinity,
    layer: 'ganz',
    root: { x: 40, y: 0 },
    forward: WALK,
    tracks: {
      body: [k(0, { rot: -9 }), k(0.25, { y: -6, rot: -11 }), k(0.5, { rot: -9 }), k(0.75, { y: -6, rot: -7 }), k(1, { rot: -9 })],
      armR: swing(34),
      armL: swing(-34),
      foreArmR: [k(0, { rot: 30 }), k(0.5, { rot: 10 }), k(1, { rot: 30 })],
      foreArmL: [k(0, { rot: -10 }), k(0.5, { rot: -30 }), k(1, { rot: -10 })],
      legL: swing(-24),
      legR: swing(24),
      shinL: [k(0, { rot: 18 }), k(0.5), k(1, { rot: 18 })],
      shinR: [k(0), k(0.5, { rot: -18 }), k(1)],
      tail: swing(15),
    },
    events: [{ at: 0, name: 'fuss' }, { at: 0.5, name: 'fuss' }],
    face: [{ from: 0, to: 1, face: 'angestrengt' }],
    fx: [{ at: 0, fx: 'staub', len: 0.3 }, { at: 0.5, fx: 'staub', len: 0.3 }],
  },
  {
    id: 'kante_greifen',
    label: 'an der Kante hängen',
    ms: 1800,
    loops: Infinity,
    layer: 'ganz',
    pet: 'klettern',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0, { y: 12, x: -2 }), k(0.5, { y: 13, x: 2 }), k(1, { y: 12, x: -2 })],
      armR: still({ rot: -172 }),
      armL: still({ rot: 172 }),
      foreArmR: still({ rot: -6 }),
      foreArmL: still({ rot: 6 }),
      legL: [k(0, { rot: 6 }), k(0.5, { rot: -6 }), k(1, { rot: 6 })],
      legR: [k(0, { rot: -6 }), k(0.5, { rot: 6 }), k(1, { rot: -6 })],
      shinL: [k(0, { rot: 12 }), k(0.5, { rot: 4 }), k(1, { rot: 12 })],
      shinR: [k(0, { rot: -4 }), k(0.5, { rot: -12 }), k(1, { rot: -4 })],
      head: still({ y: -3 }),
      tail: swing(12),
    },
    face: [{ from: 0, to: 1, face: 'angestrengt' }],
  },
  {
    // Schwimmen und Tauchen, Gleiten und Fliegen (#1823): Schleifen, solange die Figur im Wasser oder in der Luft trägt.
    id: 'schwimmen',
    label: 'schwimmen',
    ms: 1400,
    loops: Infinity,
    layer: 'ganz',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0, { y: 8, rx: -62, rot: -3 }), k(0.5, { y: 5, rx: -62, rot: 3 }), k(1, { y: 8, rx: -62, rot: -3 })],
      armR: [k(0, { rot: -172 }), k(0.5, { rot: -40 }), k(1, { rot: -172 })],
      armL: [k(0, { rot: 40 }), k(0.5, { rot: 172 }), k(1, { rot: 40 })],
      foreArmR: [k(0, { rot: -6 }), k(0.5, { rot: 30 }), k(1, { rot: -6 })],
      foreArmL: [k(0, { rot: -30 }), k(0.5, { rot: 6 }), k(1, { rot: -30 })],
      legL: [k(0, { rot: 10 }), k(0.25, { rot: -6 }), k(0.5, { rot: 10 }), k(0.75, { rot: -6 }), k(1, { rot: 10 })],
      legR: [k(0, { rot: -6 }), k(0.25, { rot: 10 }), k(0.5, { rot: -6 }), k(0.75, { rot: 10 }), k(1, { rot: -6 })],
      shinL: [k(0, { rot: 10 }), k(0.5, { rot: 2 }), k(1, { rot: 10 })],
      shinR: [k(0, { rot: -2 }), k(0.5, { rot: -10 }), k(1, { rot: -2 })],
      head: [k(0, { y: -2, rx: 40, rot: -4 }), k(0.5, { y: -2, rx: 40, rot: 4 }), k(1, { y: -2, rx: 40, rot: -4 })],
      tail: swing(14),
    },
    events: [{ at: 0, name: 'zug' }, { at: 0.5, name: 'zug' }],
    face: [{ from: 0, to: 1, face: 'froh' }],
  },
  {
    id: 'tauchen',
    label: 'tauchen',
    ms: 2000,
    loops: Infinity,
    layer: 'ganz',
    pet: 'schwimmen',
    forward: REACH_LEGS,
    tracks: {
      body: [k(0, { y: 6, rx: -78, rot: -2 }), k(0.5, { y: 0, rx: -78, rot: 2 }), k(1, { y: 6, rx: -78, rot: -2 })],
      armR: [k(0, { rot: -165 }), k(0.5, { rot: -135 }), k(1, { rot: -165 })],
      armL: [k(0, { rot: 135 }), k(0.5, { rot: 165 }), k(1, { rot: 135 })],
      foreArmR: still({ rot: -4 }),
      foreArmL: still({ rot: 4 }),
      legL: [k(0, { rot: 14 }), k(0.5, { rot: -4 }), k(1, { rot: 14 })],
      legR: [k(0, { rot: -4 }), k(0.5, { rot: 14 }), k(1, { rot: -4 })],
      shinL: [k(0, { rot: 18 }), k(0.5, { rot: 4 }), k(1, { rot: 18 })],
      shinR: [k(0, { rot: -4 }), k(0.5, { rot: -18 }), k(1, { rot: -4 })],
      head: still({ y: -2, rx: 20 }),
      tail: swing(10),
    },
    face: [{ from: 0, to: 1, face: 'zu' }],
  },
  {
    id: 'gleiten',
    label: 'gleiten',
    ms: 1600,
    loops: Infinity,
    layer: 'ganz',
    pet: 'fliegen',
    tracks: {
      body: [k(0, { y: -4, rx: -28, rot: -3 }), k(0.5, { y: 0, rx: -28, rot: 3 }), k(1, { y: -4, rx: -28, rot: -3 })],
      armR: [k(0, { rot: -98 }), k(0.5, { rot: -88 }), k(1, { rot: -98 })],
      armL: [k(0, { rot: 88 }), k(0.5, { rot: 98 }), k(1, { rot: 88 })],
      foreArmR: still({ rot: -4 }),
      foreArmL: still({ rot: 4 }),
      legL: [k(0, { rot: 5 }), k(0.5, { rot: 8 }), k(1, { rot: 5 })],
      legR: [k(0, { rot: -8 }), k(0.5, { rot: -5 }), k(1, { rot: -8 })],
      shinL: still({ rot: 10 }),
      shinR: still({ rot: -10 }),
      head: [k(0, { rot: -3 }), k(0.5, { rot: 3 }), k(1, { rot: -3 })],
      tail: swing(12),
    },
    face: [{ from: 0, to: 1, face: 'froh' }],
  },
  {
    id: 'fliegen',
    label: 'fliegen',
    ms: 1000,
    loops: Infinity,
    layer: 'ganz',
    tracks: {
      body: [k(0, { y: -6, rx: -55 }), k(0.5, { y: 2, rx: -55 }), k(1, { y: -6, rx: -55 })],
      armR: [k(0, { rot: -150 }), k(0.5, { rot: -62 }), k(1, { rot: -150 })],
      armL: [k(0, { rot: 150 }), k(0.5, { rot: 62 }), k(1, { rot: 150 })],
      foreArmR: [k(0, { rot: -8 }), k(0.5, { rot: 12 }), k(1, { rot: -8 })],
      foreArmL: [k(0, { rot: 8 }), k(0.5, { rot: -12 }), k(1, { rot: 8 })],
      legL: [k(0, { rot: 6 }), k(0.5, { rot: 12 }), k(1, { rot: 6 })],
      legR: [k(0, { rot: -12 }), k(0.5, { rot: -6 }), k(1, { rot: -12 })],
      shinL: still({ rot: 12 }),
      shinR: still({ rot: -12 }),
      head: still({ y: -2, rx: 25 }),
      tail: swing(18),
    },
    events: [{ at: 0.5, name: 'schlag' }],
    face: [{ from: 0, to: 1, face: 'froh' }],
  },
];

/** Leerlauf (#1583): Was eine Figur ab und zu spielt, wenn sie nichts zu tun hat (dazwischen `stehen`). */
export const FIGURE_IDLE: Readonly<Record<'person' | 'pet', readonly string[]>> = {
  person: ['umschauen', 'gaehnen', 'strecken', 'kratzen', 'nicken', 'winken'],
  pet: ['umschauen', 'gaehnen', 'strecken', 'schnueffeln', 'wedeln', 'huepfen'],
};

/**
 * Bewegungen einzelner Welten (bisher Schneegestöber). Sie stehen bewusst nicht im Katalog: Dessen Reihenfolge steckt im
 * Pose-Paket aller Welten, und Galerie und Reaktionsrad sollen sie nicht anbieten. `figureClip` findet sie trotzdem.
 */
export const FIGURE_WORLD_CLIPS: readonly FigureClip[] = [
  {
    id: 'schneewurf',
    label: 'Schneeball werfen',
    ms: 520,
    loops: 1,
    layer: 'oben',
    pet: 'huepfen',
    tracks: {
      // Ausholen über Kopf (195° statt −165°: gleiche Haltung, der Schwung geht über oben nach vorn).
      armR: [k(0, { rx: 195, rot: -14 }), k(0.35, { rx: 70, rot: -4 }), k(0.6, { rx: 20 }), k(1)],
      foreArmR: [k(0, { rx: 55 }), k(0.35), k(1)],
      armL: [k(0, { rx: 55, rot: 6 }), k(0.5, { rx: -25 }), k(1)],
      head: [k(0, { rot: 3 }), k(0.4, { rot: -3 }), k(1)],
    },
    events: [{ at: 0, name: 'los' }],
  },
  // Beide Hände reiben vor dem Körper (auftauen, Hände am Feuer wärmen).
  {
    id: 'warmreiben',
    label: 'warm reiben',
    ms: 520,
    loops: Infinity,
    layer: 'oben',
    pet: 'stehen',
    tracks: {
      armR: [k(0, { rx: 95, rot: 10 }), k(0.5, { rx: 62, rot: 10 }), k(1, { rx: 95, rot: 10 })],
      armL: [k(0, { rx: 62, rot: -10 }), k(0.5, { rx: 95, rot: -10 }), k(1, { rx: 62, rot: -10 })],
      foreArmR: still({ rx: 15 }),
      foreArmL: still({ rx: 15 }),
      head: [k(0, { rot: 3 }), k(0.5, { rot: -3 }), k(1, { rot: 3 })],
    },
  },
];

export const figureClip = (id: string): FigureClip | undefined => FIGURE_CLIPS.find((clip) => clip.id === id) ?? FIGURE_WORLD_CLIPS.find((clip) => clip.id === id);

// ---------------------------------------------------------------- Katalog

/** Stufen: 1 Kern, 2 Bewegung, 3 Kampf und Zauber, 4 Alltag, Arbeit, Musik, 5 Tier. */
export type FigureTier = 1 | 2 | 3 | 4 | 5;

export interface FigureCatalogEntry {
  id: string;
  tier: FigureTier;
  label: string;
  /** Gebauter Clip, der läuft, solange es die Bewegung noch nicht gibt. */
  stand: string;
  /** Art der Bewegung (aus `META`); nicht jede Bewegung hat eine. */
  art?: FigureArt;
  /** Schläge je Durchlauf, nur für Tänze und rhythmische Bewegungen (siehe `player-figure-beat.ts`). */
  takt?: number;
  /** Die Bewegung braucht zwei Figuren (Begrüßung, Abklatschen). */
  partner?: boolean;
}

/** Grobe Art einer Bewegung, zum Sortieren und Filtern. */
export type FigureArt = 'tanz' | 'musik' | 'gefuehl' | 'arbeit' | 'kampf' | 'alltag' | 'geste';

/** Zusatzangaben je Katalog-Id (#1585, Stufe B); Bewegungen ohne Eintrag bleiben unverändert gültig. */
const META: Readonly<Record<string, { art?: FigureArt; takt?: number; partner?: boolean }>> = {
  tanzen_1: { art: 'tanz', takt: 4 },
  tanzen_2: { art: 'tanz', takt: 8 },
  tanzen_3: { art: 'tanz', takt: 4 },
  tanzen_4: { art: 'tanz', takt: 8 },
  trommeln: { art: 'musik', takt: 2 },
  laute_spielen: { art: 'musik', takt: 4 },
  klatschen: { art: 'musik', takt: 2 },
  high_five: { art: 'geste', partner: true },
  verbeugen: { art: 'geste', partner: true },
  winken: { art: 'geste' },
  jubeln: { art: 'gefuehl' },
  staunen: { art: 'gefuehl' },
  giessen: { art: 'arbeit' },
  ernten: { art: 'arbeit' },
  hacken: { art: 'arbeit' },
  haemmern: { art: 'arbeit' },
  schlag_1: { art: 'kampf' },
  blocken: { art: 'kampf' },
  essen: { art: 'alltag' },
  trinken: { art: 'alltag' },
};

const ROWS = `
stehen 1 stehen | warten 1 warten | gehen 1 gehen | laufen 1 laufen | huepfen 1 hüpfen | springen 1 springen | winken 1 winken
jubeln 1 jubeln | nicken 1 nicken | kopfschuetteln 1 Kopf_schütteln | staunen 1 staunen | nachdenken 1 nachdenken | zeigen 1 zeigen
schauen 1 unter_etwas_schauen | aufheben 1 aufheben | tragen 1 tragen | werfen 1 werfen | wuerfeln 1 würfeln | karte_spielen 1 Karte_ausspielen
daumen_hoch 1 Daumen_hoch | schade 1 schade | getroffen 1 getroffen | schwindelig 1 schwindelig | heimlaufen 1 nach_Hause_laufen | schlafen 1 schlafen
rennen 2 rennen>laufen | bremsen 2 bremsen>staunen | anlauf 2 Anlauf_nehmen>springen | steigen 2 steigen>springen | scheitel 2 oben_in_der_Luft>springen
fallen 2 fallen>springen | landen 2 landen>huepfen | doppelsprung 2 Doppelsprung>springen | ducken 2 ducken>aufheben | kriechen 2 kriechen>gehen
klettern 2 klettern>jubeln | hangeln 2 hangeln>jubeln | hochziehen 2 hochziehen>jubeln | wandrutschen 2 an_der_Wand_rutschen>staunen | rollen 2 rollen>huepfen
schieben 2 schieben>tragen | ziehen 2 ziehen>tragen | schwimmen 2 schwimmen>gehen | tauchen 2 tauchen>staunen | sitzen 2 sitzen>warten
bereit 3 bereit_machen>warten | schlag_1 3 Schlag_1>werfen | schlag_2 3 Schlag_2>werfen | schlag_3 3 Schlag_3>jubeln | stoss 3 stoßen>zeigen
schwung 3 ausholen>werfen | kick 3 kicken>huepfen | bogen 3 Bogen_spannen>zeigen | blocken 3 abwehren>staunen | ausweichen 3 ausweichen>huepfen
zauber_laden 3 Zauber_aufladen>nachdenken | zauber_wirken 3 zaubern>zeigen | zauber_fern 3 Zauber_werfen>werfen | heilen 3 heilen>zeigen
schild 3 Schutzschild>jubeln | beschwoeren 3 beschwören>jubeln | trank 3 Trank_trinken>nicken | sieg 3 Sieg>jubeln
giessen 4 gießen>zeigen | saeen 4 säen>werfen | ernten 4 ernten>aufheben | hacken 4 hacken>werfen | haemmern 4 hämmern>wuerfeln | angeln 4 angeln>zeigen
kneten 4 kneten>wuerfeln | essen 4 essen>nicken | trinken 4 trinken>nicken | fuettern 4 füttern>aufheben | streicheln 4 streicheln>aufheben
reiten 4 reiten>huepfen | lenken 4 lenken>warten | tanzen_1 4 Tanz_1>jubeln | tanzen_2 4 Tanz_2>huepfen | tanzen_3 4 Tanz_3>winken | tanzen_4 4 Tanz_4>laufen
klatschen 4 klatschen>jubeln | laute_spielen 4 Laute_spielen>wuerfeln | trommeln 4 trommeln>wuerfeln | verbeugen 4 verbeugen>nicken | high_five 4 abklatschen>winken
schnueffeln 5 schnüffeln>schauen | buddeln 5 buddeln>schauen | maennchen 5 Männchen_machen>staunen | wedeln 5 wedeln>jubeln | apportieren 5 apportieren>laufen
umschauen 4 umschauen | gaehnen 4 gähnen | strecken 4 strecken | kratzen 4 am_Kopf_kratzen
schulter 5 auf_der_Schulter_sitzen>stehen | folgen 5 folgen>gehen | zusammenrollen 5 zusammengerollt_schlafen>schlafen | fliegen 5 fliegen>huepfen | funken 5 Funken_pusten>staunen
ausrutschen 2 ausrutschen>stehen | hecht 2 Hecht>stehen | stolpern 2 stolpern>stehen | wandlauf 2 Wandlauf>stehen | kante_greifen 2 an_der_Kante_hängen>stehen
gleiten 2 gleiten>fallen
`;

/** Alle Bewegungen für alle Genres; Spiele rufen sie über `figureClipFor` ab. */
export const FIGURE_CATALOG: readonly FigureCatalogEntry[] = ROWS.split(/[|\n]/)
  .map((cell) => cell.trim())
  .filter(Boolean)
  .map((cell) => {
    const [id, tier, rest] = cell.split(' ') as [string, string, string];
    const [label, stand] = rest.split('>') as [string, string | undefined];
    return { id, tier: Number(tier) as FigureTier, label: label.replace(/_/g, ' '), stand: stand ?? id, ...META[id] };
  });

/** Clip zu einem Katalognamen: der gebaute oder sein Ersatz; für das Tier gegebenenfalls dessen Ersatz. */
export function figureClipFor(id: string, who: 'person' | 'pet' = 'person'): FigureClip | undefined {
  const entry = FIGURE_CATALOG.find((item) => item.id === id);
  const clip = figureClip(id) ?? (entry ? figureClip(entry.stand) : undefined);
  if (!clip || who === 'person' || !clip.pet) return clip;
  return figureClip(clip.pet) ?? clip;
}

// ---------------------------------------------------------------- Abtasten (für Zeichner ohne Web Animations)

/** Stellung eines Gelenks zu einem Zeitpunkt. */
export interface FigurePoseBone {
  rot: number;
  rx: number;
  ry: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
}

export interface FigurePose {
  /** Anteil des laufenden Durchlaufs, 0–1. */
  phase: number;
  /** Einmaliger Clip ist zu Ende (die Pose ist dann die letzte). */
  done: boolean;
  bones: Partial<Record<FigureBone, FigurePoseBone>>;
  face: FigureFace | null;
  fx: readonly FigureFx[];
  hold: FigureItem | null;
}

const ease = (t: number) => t * t * (3 - 2 * t);

function sampleTrack(keys: readonly FigureKey[], phase: number): FigurePoseBone {
  const value = (key: FigureKey): FigurePoseBone => ({ rot: key.rot ?? 0, rx: key.rx ?? 0, ry: key.ry ?? 0, x: key.x ?? 0, y: key.y ?? 0, sx: key.sx ?? 1, sy: key.sy ?? 1 });
  if (keys.length === 0) return value({ at: 0 });
  if (phase <= keys[0]!.at) return value(keys[0]!);
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!;
    if (phase <= b.at) {
      const a = keys[i - 1]!;
      const t = b.at > a.at ? ease((phase - a.at) / (b.at - a.at)) : 1;
      const va = value(a);
      const vb = value(b);
      const mix = (a: number, b: number) => a + (b - a) * t;
      return { rot: mix(va.rot, vb.rot), rx: mix(va.rx, vb.rx), ry: mix(va.ry, vb.ry), x: va.x + (vb.x - va.x) * t, y: va.y + (vb.y - va.y) * t, sx: va.sx + (vb.sx - va.sx) * t, sy: va.sy + (vb.sy - va.sy) * t };
    }
  }
  return value(keys[keys.length - 1]!);
}

/**
 * Pose eines Clips nach `ms` Millisekunden, mit derselben weichen Kurve zwischen den Schlüsselbildern wie der
 * SVG-Zeichner (`ease-in-out`). Für 3D, Sprite-Blätter und Engines, die selbst Bild für Bild zeichnen. Mit
 * `depth` (3D) werden die Gelenke aus `FigureClip.forward` nach vorn statt zur Seite geschwungen.
 */
export function sampleFigureClip(clip: FigureClip, ms: number, options: { depth?: boolean } = {}): FigurePose {
  const total = clip.ms * clip.loops;
  const done = Number.isFinite(total) && ms >= total;
  const phase = done ? 1 : (Math.max(0, ms) % clip.ms) / clip.ms;
  const bones: Partial<Record<FigureBone, FigurePoseBone>> = {};
  for (const [bone, keys] of Object.entries(clip.tracks) as [FigureBone, readonly FigureKey[] | undefined][]) {
    if (!keys) continue;
    const value = sampleTrack(keys, phase);
    const factor = options.depth ? clip.forward?.[bone] : undefined;
    bones[bone] = factor ? { ...value, rx: value.rx + value.rot * factor, rot: 0 } : value;
  }
  const face = clip.face?.find((item) => phase >= item.from && phase < item.to)?.face ?? null;
  const fx = (clip.fx ?? []).filter((item) => phase >= item.at && phase < Math.min(1, item.at + (item.len ?? 0.3))).map((item) => item.fx);
  const hold = clip.hold && phase >= clip.hold.from && phase < clip.hold.to ? clip.hold.item : null;
  return { phase, done, bones, face: done ? null : face, fx: done ? [] : fx, hold: done ? null : hold };
}

// ---------------------------------------------------------------- Mischer (#1587, Phase 4)

/** Welche Gelenke eine Schicht übernimmt: `oben` = Kopf und Arme, `gesicht` = nur der Kopf. */
export const FIGURE_LAYER_BONES: Readonly<Record<FigureClip['layer'], readonly FigureBone[]>> = {
  ganz: FIGURE_BONES,
  oben: ['head', 'armL', 'armR', 'foreArmL', 'foreArmR'],
  gesicht: ['head'],
};

const REST: FigurePoseBone = { rot: 0, rx: 0, ry: 0, x: 0, y: 0, sx: 1, sy: 1 };

/**
 * Legt eine Pose über eine andere: Die obere übernimmt die Gelenke ihrer Schicht (oben winken, unten weiterlaufen),
 * dazu Gesicht, Effekte und Gegenstand, sofern sie welche zeigt. `weight` blendet die obere Pose ein (0–1).
 */
export function mixFigurePoses(base: FigurePose, over: FigurePose, layer: FigureClip['layer'], weight = 1): FigurePose {
  const bones: Partial<Record<FigureBone, FigurePoseBone>> = { ...base.bones };
  for (const bone of FIGURE_LAYER_BONES[layer]) {
    const a = base.bones[bone] ?? REST;
    const b = over.bones[bone] ?? REST;
    bones[bone] = blendBone(a, b, weight);
  }
  const strong = weight >= 0.5;
  return {
    phase: base.phase,
    done: base.done,
    bones,
    face: strong && over.face ? over.face : base.face,
    fx: strong ? [...new Set([...base.fx, ...over.fx])] : base.fx,
    hold: strong && over.hold ? over.hold : base.hold,
  };
}

function blendBone(a: FigurePoseBone, b: FigurePoseBone, t: number): FigurePoseBone {
  const mix = (x: number, y: number) => x + (y - x) * t;
  return { rot: mix(a.rot, b.rot), rx: mix(a.rx, b.rx), ry: mix(a.ry, b.ry), x: mix(a.x, b.x), y: mix(a.y, b.y), sx: mix(a.sx, b.sx), sy: mix(a.sy, b.sy) };
}

/** Überblenden zwischen zwei ganzen Posen (beim Wechsel des Clips), `t` von 0 (= `from`) bis 1 (= `to`). */
export function blendFigurePoses(from: FigurePose, to: FigurePose, t: number): FigurePose {
  const w = Math.min(1, Math.max(0, t));
  const bones: Partial<Record<FigureBone, FigurePoseBone>> = {};
  for (const bone of FIGURE_BONES) {
    if (!from.bones[bone] && !to.bones[bone]) continue;
    bones[bone] = blendBone(from.bones[bone] ?? REST, to.bones[bone] ?? REST, w);
  }
  return { ...to, bones };
}
