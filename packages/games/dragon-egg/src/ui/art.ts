/**
 * Bilder aus dem Drachenspiel (#2184): jede Karte zeigt ein dort schon gemaltes Motiv, und jeder Akt ist das Land
 * eines Wappenhauses mit dessen Tisch, Herrn und Jungdrachen. Hier wird nur zugeordnet, neue Bilder gibt es nicht.
 */
import { UPGRADE_MARK } from '@brett-und-blatt/abenteuer';
import { cardArtUrl, championImage, tableImage } from '@brett-und-blatt/game-drachenspiel/art';

/** Karte hier → Karte im Drachenspiel, deren Bild sie zeigt. */
export const CARD_PICTURES: Readonly<Record<string, string>> = {
  'paw-nudge': 'f_bear', 'thick-fur': 'wild_quest', 'deep-hum': 'bug_bee',
  'broad-back': 'wild_shield', 'bear-hug': 'wild_cub', 'paw-dance': 'farm_march',
  'somersault': 'token_youngdragon', 'belly-tickle': 'bug_ladybug', 'big-helping': 'farm_harvest',
  'sway-step': 'c33', 'cosy-nap': 's_quiet', 'round-dance': 'bug_firefly',
  'honey-bread': 'token_bee', 'cheer-up': 'f_call', 'honey-jar': 's_honey',
  'story-time': 'c27', 'warm-up': 's_tailwind', 'snug-den': 'f_dormouse',
  'bee-friends': 'bug_hive', 'ear-wiggle': 'c22', 'paw-clap': 'f_bear',
  'berry-share': 's_harvest', 'bear-joke': 'c34', 'friendly-growl': 'c48',
  'honey-scent': 'f_blossom', 'lullaby': 'n_dragonmother', 'bear-dance': 'farm_musicians',
  'campfire-song': 'farm_musicians', 'honey-drizzle': 's_summerRain', 'tickle-chain': 'c5',
  'heart-story': 'f_nymph', 'roll-over': 'c29', 'fur-wall': 'c45',
  'shared-blanket': 'farm_hay', 'deep-breath': 's_quiet', 'stretch': 'c28',
  'team-cheer': 'f_call', 'picnic': 'farm_harvest', 'humming-round': 'bug_swarm',
  'bookworm': 'f_eagleowl', 'early-bird': 'c35', 'fox-nudge': 'c53',
  'fox-dodge': 's_tracks', 'fox-riddle': 'n_mask', 'fox-punchline': 'c53',
  'fox-pun': 'n_magpie', 'fox-mimic': 'c30', 'fox-compliment': 's_clover',
  'fox-trick': 'n_kobold', 'fox-whisper': 'sea_starfish', 'fox-gossip': 'n_magpie',
  'fox-shadow': 'bug_moth', 'fox-den': 'n_mole', 'fox-sly': 'farm_wolfsheep',
  'fox-plan': 'farm_quest', 'fox-hint': 'n_pigeon', 'fox-cover': 'farm_alarm',
  'fox-grin': 'wild_hyena', 'fox-notes': 'f_quest', 'fox-finale': 'special_star',
  'fox-fable': 'farm_musicians', 'fox-chorus': 'token_hen', 'fox-maze': 'bug_fog',
  'fox-wit': 'c53', 'hare-hop': 'c21', 'hare-duck': 'c22',
  'hare-tap': 'c21', 'hare-leap': 'wild_gazelle', 'hare-double': 'c42',
  'hare-zigzag': 'bug_dragonfly', 'hare-wink': 'c22', 'hare-spin': 's_whirlwind',
  'hare-drum': 'c21', 'hare-carrot': 'farm_fieldmouse', 'hare-burrow': 'n_hamster',
  'hare-sidestep': 'n_weasel', 'hare-breath': 'wild_pool', 'hare-rally': 'farm_duck',
  'hare-guard': 'wild_meerkat', 'hare-ready': 'special_star', 'hare-rhythm': 'c44',
  'hare-wind': 's_tailwind', 'hare-storm': 's_whirlwind', 'hare-record': 'wild_cheetah',
  'hare-party': 'token_butterfly', 'hare-carrots': 's_growth', 'hare-zoom': 'wild_ostrich',
  'beaver-slap': 'c23', 'beaver-wall': 'f_dam', 'beaver-shelter': 'farm_nest',
  'beaver-wheel': 'sea_tide', 'beaver-hammer': 'f_woodpecker', 'beaver-carve': 'f_seed',
  'beaver-splash': 'sea_tide', 'beaver-gnaw': 'c23', 'beaver-build': 'f_dam',
  'beaver-dam': 'f_dam', 'beaver-roof': 'n_stork', 'beaver-stack': 'f_treefolk',
  'beaver-measure': 'n_heron', 'beaver-help': 'c23', 'beaver-rest': 's_quiet',
  'beaver-lodge': 'c32', 'beaver-forest': 'f_seed', 'beaver-craft': 'c23',
  'beaver-flood': 's_flood', 'beaver-bridge': 'farm_musicians', 'beaver-fortress': 'n_tower',
  'beaver-village': 'bug_hive', 'beaver-mill': 'sea_maelstrom',
};

/** Karten-id des Drachenspiels, deren Bild eine Karte zeigt. */
export const cardPictureId = (id: string): string | undefined => CARD_PICTURES[id.endsWith(UPGRADE_MARK) ? id.slice(0, -UPGRADE_MARK.length) : id];

export function cardPicture(id: string): string | undefined {
  const picture = cardPictureId(id);
  return picture === undefined ? undefined : cardArtUrl(picture);
}

export interface Land {
  name: string;
  house: 'forest' | 'farm' | 'sea';
  /** Wer die Gruppe im Land begrüßt. */
  lord: string;
}

/** Akt 1 führt durch den Eichenhain, Akt 2 durch Hahnfeld, Akt 3 an die Gezeitenbucht. */
export const LANDS: readonly Land[] = [
  { name: 'Eichenhain', house: 'forest', lord: 'der Wächter von Eichenhain' },
  { name: 'Hahnfeld', house: 'farm', lord: 'der Hof-Champion' },
  { name: 'Gezeitenbucht', house: 'sea', lord: 'der Hüter der Bucht' },
];

export const landOf = (act: number | undefined): Land => LANDS[(act ?? 1) - 1] ?? LANDS[0]!;

export const lordPicture = (land: Land): string | undefined => championImage(land.house);
export const dragonPicture = (land: Land): string | undefined => cardArtUrl(`dragon_${land.house}`);
export const landBackdrop = (land: Land): { tall: string; wide: string } | undefined => {
  const tall = tableImage(land.house, 'hoch');
  const wide = tableImage(land.house, 'quer');
  return tall && wide ? { tall, wide } : undefined;
};
