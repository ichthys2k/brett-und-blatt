import type { BotLevel } from '@brett-und-blatt/strategie/light';

/* Alle Zahlen zum Drehen an einer Stelle. Längen in Metern, Zeiten in Sekunden. */

export const UNIT_KINDS = ['arbeiterin', 'waechterin'] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];
export const ROOM_KINDS = ['kinderstube', 'vorratskammer', 'pilzgarten', 'wachstube'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];
export const SOURCE_KINDS = ['kruemel', 'beere'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** Reihenfolge = Artnummer im Rahmen (`ActorRow.kind`). */
export const ACTOR_KINDS = [...UNIT_KINDS, 'koenigin', ...ROOM_KINDS, 'platz', 'erde', 'stein', ...SOURCE_KINDS] as const;
export type AntActorKind = (typeof ACTOR_KINDS)[number];
export const kindCode = (k: AntActorKind): number => ACTOR_KINDS.indexOf(k);

export interface UnitDef {
  name: string;
  plural: string;
  text: string;
  cost: number;
  /** Zeit im Ei. */
  hatch: number;
  speed: number;
  r: number;
  height: number;
  sight: number;
  /** Trockenheit: So viele Tautropfen-Punkte hält sie aus. */
  tough: number;
}
export const UNITS: Readonly<Record<UnitKind, UnitDef>> = {
  arbeiterin: { name: 'Arbeiterin', plural: 'Arbeiterinnen', text: 'Sammelt Krümel, gräbt Gänge und richtet Kammern ein.', cost: 20, hatch: 7, speed: 2.7, r: 0.42, height: 0.9, sight: 7, tough: 60 },
  waechterin: { name: 'Wächterin', plural: 'Wächterinnen', text: 'Hält das andere Volk mit Tautropfen von euren Krümeln fern.', cost: 25, hatch: 9, speed: 3.1, r: 0.5, height: 1.1, sight: 9, tough: 150 },
};

export interface RoomDef {
  name: string;
  text: string;
  cost: number;
  height: number;
}
export const ROOMS: Readonly<Record<RoomKind, RoomDef>> = {
  kinderstube: { name: 'Kinderstube', text: 'Platz für 6 Ameisen mehr, Eier schlüpfen schneller.', cost: 40, height: 0.9 },
  vorratskammer: { name: 'Vorratskammer', text: 'Hier geben Arbeiterinnen ab. Jede Ladung bringt 1 Krümel mehr.', cost: 50, height: 1.1 },
  pilzgarten: { name: 'Pilzgarten', text: 'Lässt von allein Krümel wachsen.', cost: 60, height: 1.2 },
  wachstube: { name: 'Wachstube', text: 'Danach können Wächterinnen schlüpfen.', cost: 50, height: 1.2 },
};

export interface SourceDef {
  name: string;
  max: number;
  r: number;
  height: number;
}
export const SOURCES: Readonly<Record<SourceKind, SourceDef>> = {
  kruemel: { name: 'Krümelhaufen', max: 100, r: 0.8, height: 0.9 },
  beere: { name: 'Beere', max: 220, r: 1.1, height: 1.8 },
};

export const START = { crumbs: 40, workers: 5, supply: 8 } as const;
export const SUPPLY_PER_NURSERY = 6;
export const SUPPLY_MAX = 38;
export const QUEUE_MAX = 5;
export const LOAD_MAX = 4;
/** Sekunden je gesammeltem Krümel. */
export const GATHER_EVERY = 1;
/** Höchstens so viele Vorratskammern heben die Ladung. */
export const LOAD_BONUS_MAX = 2;
/** Arbeit in Ameisen-Sekunden. */
export const DIG_WORK = 14;
export const BUILD_WORK = 18;
/** Ein vergrabener Samen. */
export const FIND_CRUMBS = 12;
export const GARDEN_EVERY = 3;
/** Leere Stellen füllen sich nach dieser Zeit zum Teil wieder. */
export const REGROW = { after: 40, share: 0.6 } as const;
export const DEW = { range: 3.4, every: 0.9, amount: 14, sightIdle: 7, leash: 11 } as const;
/** Trocknen beim Heimkommen und Erholung unterwegs (Anteil je Sekunde). */
export const DRY = { home: 1 / 5, nest: 0.3, outside: 0.04, wait: 3 } as const;

export const GOALS = [500, 1000] as const;
export type Goal = (typeof GOALS)[number];
export const MATCH_SECONDS: Readonly<Record<Goal, number>> = { 500: 480, 1000: 720 };

export interface BotTune {
  /** Sekunden zwischen zwei Überlegungen. */
  every: number;
  workers: number;
  guards: number;
  rooms: number;
  queue: number;
}
export const BOT_TUNE: Readonly<Record<BotLevel, BotTune>> = {
  leicht: { every: 8, workers: 7, guards: 0, rooms: 2, queue: 1 },
  mittel: { every: 4, workers: 11, guards: 2, rooms: 4, queue: 1 },
  schwer: { every: 1, workers: 22, guards: 6, rooms: 9, queue: 3 },
};
