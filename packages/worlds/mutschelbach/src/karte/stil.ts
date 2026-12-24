/*
 * Aussehen der Karte als Daten: Farben, Relief-Schatten, Höhenlinien und Körnung. Rein, ohne DOM.
 */
export type Rgb = readonly [number, number, number];

export interface KartenStil {
  id: 'gemalt' | 'luftbild' | 'wander';
  /** Mischt die Bodenfarbe zum Papierton (0 = Spielfarben). */
  papier: Rgb;
  papierAnteil: number;
  /** Stärke der Schummerung (Licht von Nordwesten). */
  schatten: number;
  /** Abstand der Höhenlinien in Metern; 0 = keine. */
  linien: number;
  linienStaerke: number;
  wasser: Rgb;
  wasserTief: Rgb;
  weg: Rgb;
  strasse: Rgb;
  dach: Rgb;
  dachRand: Rgb;
  mauer: Rgb;
  baum: Rgb;
  baumRand: Rgb | null;
  /** Körnung des Bodens in der Nahansicht (0..1). */
  korn: number;
  schrift: string;
  schriftRand: string;
}

export const STIL_GEMALT: KartenStil = {
  id: 'gemalt',
  papier: [236, 220, 178],
  papierAnteil: 0.28,
  schatten: 0.55,
  linien: 0,
  linienStaerke: 0,
  wasser: [126, 176, 190],
  wasserTief: [78, 128, 158],
  weg: [214, 184, 130],
  strasse: [206, 190, 156],
  dach: [176, 86, 62],
  dachRand: [96, 52, 40],
  mauer: [120, 104, 84],
  baum: [96, 134, 74],
  baumRand: [62, 86, 50],
  korn: 0.7,
  schrift: '#3b2a1a',
  schriftRand: '#f4e8c8',
};

export const STIL_LUFTBILD: KartenStil = {
  id: 'luftbild',
  papier: [255, 255, 255],
  papierAnteil: 0,
  schatten: 1,
  linien: 0,
  linienStaerke: 0,
  wasser: [62, 142, 196],
  wasserTief: [30, 86, 148],
  weg: [196, 162, 108],
  strasse: [168, 164, 156],
  dach: [186, 92, 66],
  dachRand: [90, 46, 36],
  mauer: [122, 118, 112],
  baum: [52, 108, 56],
  baumRand: null,
  korn: 1,
  schrift: '#ffffff',
  schriftRand: '#1f2a33',
};

export const STIL_WANDER: KartenStil = {
  id: 'wander',
  papier: [250, 248, 238],
  papierAnteil: 0.52,
  schatten: 0.3,
  linien: 8,
  linienStaerke: 0.35,
  wasser: [150, 200, 232],
  wasserTief: [120, 176, 222],
  weg: [208, 98, 62],
  strasse: [255, 255, 255],
  dach: [150, 140, 134],
  dachRand: [88, 80, 76],
  mauer: [84, 76, 70],
  baum: [160, 196, 130],
  baumRand: [96, 140, 80],
  korn: 0.25,
  schrift: '#22262b',
  schriftRand: '#ffffff',
};
