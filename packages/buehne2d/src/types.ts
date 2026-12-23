/** Gemeinsame Begriffe der Bühne: 2D und 3D benutzen dieselben Namen. */

export const FIGURE_IDS = ['bear', 'mushroom', 'crow', 'hedgehog', 'frog', 'goat', 'badger', 'squirrel', 'owl', 'yawn-dragon', 'fox', 'hare', 'beaver', 'snail', 'goose', 'mole', 'sheep', 'peacock', 'hatchling', 'crab', 'jellyfish', 'pufferfish', 'seagull', 'octopus', 'shark', 'tide-dragon', 'tapir', 'chameleon', 'pelican'] as const;
export type FigureId = (typeof FIGURE_IDS)[number];

/**
 * `normal` – Ausgangslage (Gegenüber grummeln).
 * `won` – gewonnen für die gute Laune: Gegenüber lachen mit, der Bär strahlt.
 * `down` – müde und geknickt (Helden wie der Bär: der Mut ist aufgebraucht).
 */
export const MOODS = ['normal', 'won', 'down'] as const;
export type Mood = (typeof MOODS)[number];

export const ACTIONS = ['idle', 'act', 'hit', 'cheer'] as const;
export type Action = (typeof ACTIONS)[number];

/** Zeichenstil der Gegenüber: sanft (kindlich), kantig (frech), wild (düster). */
export const FIGURE_STYLES = ['sanft', 'kantig', 'wild'] as const;
export type FigureStyle = (typeof FIGURE_STYLES)[number];
export const STYLE_NAMES: Record<FigureStyle, string> = { sanft: 'Sanft', kantig: 'Kantig und frech', wild: 'Wild und düster' };

export const FIGURE_NAMES: Record<FigureId, string> = {
  bear: 'Bär',
  mushroom: 'Grummelpilz',
  crow: 'Nörgelkrähe',
  hedgehog: 'Brummigel',
  frog: 'Meckerfrosch',
  goat: 'Zickige Ziege',
  badger: 'Morgenmuffel-Dachs',
  squirrel: 'Knauserhörnchen',
  owl: 'Besserwisser-Uhu',
  'yawn-dragon': 'Gähndrache',
  fox: 'Fuchs',
  hare: 'Hase',
  beaver: 'Biber',
  snail: 'Schmollschnecke',
  goose: 'Zetergans',
  mole: 'Maulender Maulwurf',
  sheep: 'Jammerschaf',
  peacock: 'Angeberpfau',
  hatchling: 'Trotzküken',
  crab: 'Kneifkrabbe',
  jellyfish: 'Gereizte Qualle',
  pufferfish: 'Aufgeblasener Kugelfisch',
  seagull: 'Freche Möwe',
  octopus: 'Chaos-Krake',
  shark: 'Großmaul-Hai',
  'tide-dragon': 'Gezeitendrache',
  tapir: 'Teiler-Tapir',
  chameleon: 'Klammer-Chamäleon',
  pelican: 'Bruch-Pelikan',
};

export const MOOD_NAMES: Record<Mood, string> = {
  normal: 'wie immer',
  won: 'fröhlich',
  down: 'müde',
};
