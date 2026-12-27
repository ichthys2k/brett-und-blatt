import type { BotLevel, PingKind, SteerBody, TeamId } from '@brett-und-blatt/strategie/light';
import type { Lane } from './arena';
import { NEW_HERO_IDS } from './helden/ids';
import type { Ball } from './ball';
import type { Bakery } from './bakery';
import type { Bells } from './bells';
import type { SnowGiant } from './snowgiant';
import type { MapEvent } from './events';
import type { MapId } from './maps';

/* Spielstand der Schneeball-Arena: einfache Objekte, die `tick` an Ort und Stelle ändert. */

export interface ArenaOptions {
  minutes: 5 | 8 | 12;
  bots: BotLevel;
  /** Karte; fehlt: Marktplatz. */
  map?: MapId;
}

/** So viele Figuren mit eigener Datei standen vor den aufgestellten Dingen in `ARENA_KINDS`. */
const HEROES_BEFORE_THINGS = 10;
/** So viele standen vor den Gelände-Dingen und Gestalten. */
const HEROES_BEFORE_TERRAIN = 15;
/** So viele standen vor dem Riesen-Mutschelmann der Winterbäckerei. */
const HEROES_BEFORE_BAKERY = 20;
/** So viele standen vor dem Schneeriesen. */
const HEROES_BEFORE_SNOWGIANT = 20;
function heroKind(id: (typeof NEW_HERO_IDS)[number]) {
  return { id, radius: 0.5, height: 1.9, bar: 'always' } as const;
}
/** Arten der Figuren; der Index ist `ActorRow.kind`. */
export const ARENA_KINDS = [
  { id: 'baeuerchen', radius: 0.4, height: 1.1, bar: 'always' },
  { id: 'schlitten', radius: 0.6, height: 1.4, bar: 'always' },
  { id: 'roessel', radius: 0.5, height: 1.9, bar: 'always' },
  { id: 'bruno', radius: 0.6, height: 2, bar: 'always' },
  { id: 'herzeline', radius: 0.5, height: 1.9, bar: 'always' },
  { id: 'joker', radius: 0.5, height: 1.9, bar: 'always' },
  { id: 'wuerfel', radius: 0.5, height: 1.7, bar: 'always' },
  { id: 'ente', radius: 0.5, height: 1.7, bar: 'always' },
  { id: 'schneemann', radius: 1.1, height: 3, bar: 'always' },
  { id: 'teamfahne', radius: 1.2, height: 4.5, bar: 'always' },
  { id: 'bude', radius: 1.3, height: 2.6, bar: 'never' },
  { id: 'lager', radius: 1, height: 1, bar: 'hurt' },
  // Verkleidung (Pokerface): So sieht das andere Team eine Figur, die sich als Schneemann ausgibt.
  { id: 'attrappe', radius: 0.6, height: 2, bar: 'never' },
  // Figuren mit eigener Datei (`helden/`): nur hinten anhängen, die Nummer geht übers Netz.
  ...NEW_HERO_IDS.slice(0, HEROES_BEFORE_THINGS).map(heroKind),
  // Aufgestellte Dinge (`things.ts`) und der gekrönte Riese (Helfer). Spätere Figuren stehen dahinter.
  { id: 'schaf', radius: 0.45, height: 0.9, bar: 'never' },
  { id: 'fass', radius: 0.5, height: 1.1, bar: 'never' },
  { id: 'stein', radius: 0.3, height: 1, bar: 'never' },
  { id: 'doppelsechs', radius: 0.45, height: 1.4, bar: 'never' },
  { id: 'riese', radius: 0.75, height: 2.6, bar: 'always' },
  ...NEW_HERO_IDS.slice(HEROES_BEFORE_THINGS, HEROES_BEFORE_TERRAIN).map(heroKind),
  // Gelände-Dinge (Etappe 3) und Figuren in anderer Gestalt (auf dem Turm, auf der Kugel).
  { id: 'huegel', radius: 0.5, height: 0.6, bar: 'never' },
  { id: 'loch', radius: 0.6, height: 0.3, bar: 'never' },
  { id: 'klotz', radius: 0.45, height: 0.7, bar: 'never' },
  { id: 'schneeburg', radius: 3.2, height: 1.2, bar: 'never' },
  { id: 'rampe', radius: 0.7, height: 0.8, bar: 'never' },
  { id: 'stab', radius: 0.3, height: 0.3, bar: 'never' },
  { id: 'schubkugel', radius: 0.5, height: 1.1, bar: 'never' },
  { id: 'bennoturm', radius: 0.6, height: 3, bar: 'always' },
  { id: 'konradoben', radius: 0.7, height: 3, bar: 'always' },
  ...NEW_HERO_IDS.slice(HEROES_BEFORE_TERRAIN, HEROES_BEFORE_BAKERY).map(heroKind),
  // Der Riesen-Mutschelmann der Winterbäckerei (Helfer).
  { id: 'mutschelmann', radius: 1, height: 3.2, bar: 'always' },
  ...NEW_HERO_IDS.slice(HEROES_BEFORE_BAKERY, HEROES_BEFORE_SNOWGIANT).map(heroKind),
  // Die Gestalt einer Figur im Riesenmantel.
  { id: 'schneeriese', radius: 1.1, height: 3.9, bar: 'always' },
  ...NEW_HERO_IDS.slice(HEROES_BEFORE_SNOWGIANT).map(heroKind),
] as const satisfies readonly { id: string; radius: number; height: number; bar: 'always' | 'hurt' | 'never' }[];
export type ArenaKindId = (typeof ARENA_KINDS)[number]['id'];
export const kindIndex = (id: ArenaKindId): number => ARENA_KINDS.findIndex((k) => k.id === id);

export const BUFF_KINDS = ['langsam', 'flott', 'schild', 'tarnung', 'wirr', 'festung', 'punsch', 'kakao', 'laune', 'schwung', 'versteckt', 'schreck', 'takt', 'fruechte', 'geblendet', 'leise', 'pose', 'fest', 'sitzt', 'turm', 'burg', 'bahn', 'obenauf', 'wackelfrei', 'paar', 'aussetzen', 'verdeckt', 'weich', 'rot', 'gelb', 'gruen', 'blau', 'riesig'] as const;
export type BuffKind = (typeof BUFF_KINDS)[number];
/** Texte der Zustände fürs HUD. */
export const BUFF_LABELS: Readonly<Record<BuffKind, string>> = {
  langsam: 'Langsamer',
  flott: 'Schneller',
  schild: 'Schirm',
  tarnung: 'Unsichtbar',
  wirr: 'Durcheinander',
  festung: 'Turmfestung',
  punsch: 'Kinderpunsch: schneller',
  kakao: 'Kakao: trocknet',
  laune: 'Gute Laune: stärkere Würfe',
  schwung: 'Schwung: nächster Wurf stärker',
  versteckt: 'Im Versteck',
  schreck: 'Erschrocken: steht',
  takt: 'Erdbeertakt: wirft schneller',
  fruechte: 'Fünf Früchte: schneller bereit',
  geblendet: 'Geblendet: wirft ungenau',
  leise: 'Leise Sohlen',
  pose: 'Pokerface: Schneemann',
  fest: 'Festgehalten: steht',
  sitzt: 'Thronpause',
  turm: 'Auf dem Klötzeturm: wirft weiter',
  burg: 'Schneeburg: wirft weiter, bleibt trockener',
  bahn: 'Eben durch Gang oder Rampe',
  obenauf: 'Oben auf der Kugel',
  wackelfrei: 'Wackelfrei: nicht zu schieben',
  paar: 'Pärchen: wird mit nass',
  aussetzen: 'Aussetzen: kurz nichts tun',
  verdeckt: 'Verdeckt: Wer ist wer?',
  weich: 'Aufgeweicht: wird nasser',
  rot: 'Rot: stärkerer Wurf',
  gelb: 'Gelb: nach dem Wurf flinker',
  gruen: 'Grün: Werfen trocknet',
  blau: 'Blau: Werfen gibt Schirm',
  riesig: 'Schneeriese: groß und standfest',
};

export interface Buff {
  k: BuffKind;
  /** Rest in Sekunden. */
  t: number;
  /** Stärke: Anteil (0,3 = 30 %), beim Schirm der Rest an Nässe, den er abhält. */
  v: number;
}

export type UnitSort = 'held' | 'helfer' | 'doppel' | 'schneemann' | 'fahne' | 'lager';

export interface Unit extends SteerBody {
  id: number;
  team: TeamId;
  sort: UnitSort;
  kind: number;
  dry: number;
  max: number;
  /** Schutz: 25 heißt, dass ein Wurf nur zu 80 % wirkt. */
  guard: number;
  /** Sekunden bis zum nächsten Wurf. */
  cd: number;
  /** Aktuelles Wurfziel (0 = keins). */
  tgt: number;
  /** Zeigt noch so lange die Wurfbewegung. */
  act: number;
  buffs: Buff[];
  /** Bit 1/2: Team Brett/Blatt sieht die Figur gerade. */
  vis: number;
  moving: boolean;
  goal: readonly [number, number] | null;
}

/** Arten aufgestellter Dinge (Namen wie in `ARENA_KINDS`). */
export const THING_KINDS = ['schaf', 'fass', 'stein', 'doppelsechs', 'huegel', 'loch', 'klotz', 'schneeburg', 'rampe', 'stab', 'schubkugel'] as const;
export type ThingKind = (typeof THING_KINDS)[number];

/** Schaf, Fass, Stein, Hügel, Loch, Klötze, Burg, Rampe, Stäbchen oder Rollkugel: kein Ziel, nur etwas von einer Figur. */
export interface Thing {
  id: number;
  kind: ThingKind;
  team: 1 | 2;
  /** Kennung der Figur, der es gehört. */
  by: number;
  x: number;
  z: number;
  yaw: number;
  /** Rest der Lebenszeit (s). */
  t: number;
  /** Was es gerade tut; die Bedeutung legt die Datei der Figur fest. */
  mode: number;
  /** Ziel bzw. Richtung. */
  tx: number;
  tz: number;
  /** Zeitgeber (Wurf, Umfallen, Warten). */
  fuse: number;
  /** Zähler, etwa die Stelle in einer Kette. */
  n: number;
  /** Bit 1/2: Team Brett/Blatt sieht es gerade. */
  vis: number;
  /** Wen es schon getroffen hat. */
  hits: number[];
}

export interface Helper extends Unit {
  sort: 'helfer' | 'doppel';
  lane: Lane;
  /** Nächster Wegpunkt in Laufrichtung (0 bis 5). */
  wp: number;
  /** Nur Doppelgänger: Rest der Zeit, Nässe beim Platzen, Held. */
  life: number;
  amt: number;
  by: number;
}

export interface Fixed extends Unit {
  sort: 'schneemann' | 'fahne' | 'lager';
  /** Platz in den Schneemännern bzw. Lagern der Karte; bei der Fahne das Team. */
  spot: number;
  /** Lager: Sekunden bis zum Wiederkommen; sonst 0. */
  back: number;
  /** Letzter Treffer (Spielzeit). */
  hurtAt: number;
  /** Lager und Schneemann: wer zuletzt geärgert hat bzw. Treffer in Folge aufs selbe Ziel. */
  mem: number;
}

export type Order =
  | { k: 'none' }
  | { k: 'move'; x: number; z: number }
  | { k: 'advance'; x: number; z: number }
  | { k: 'target'; id: number };

export interface Leap {
  fx: number;
  fz: number;
  tx: number;
  tz: number;
  /** Vergangene Zeit und Dauer. */
  t: number;
  d: number;
  slot: 0 | 1 | 2 | 3;
  rank: number;
  /** Hüpfer über eine Rampe: ohne Wirkung beim Landen. */
  hop?: boolean;
  /** Weitere Sprünge zum Ziel (Dreisprung). */
  left: number;
  gx: number;
  gz: number;
}

export interface HeroStats {
  arm: number;
  craft: number;
  every: number;
  range: number;
  speed: number;
  regen: number;
  maxPuste: number;
  pusteRegen: number;
  haste: number;
  sight: number;
  cookies: number;
}

export interface Hero extends Unit {
  sort: 'held';
  /** Nummer in `HERO_IDS`. */
  hero: number;
  slot: number;
  team: 1 | 2;
  /** Mensch am Steuer (Mitglieds-Kennung) oder leer: Bot. */
  by: string;
  bot: BotLevel;
  puste: number;
  level: number;
  xp: number;
  cookies: number;
  points: number;
  ranks: number[];
  cds: number[];
  items: number[];
  order: Order;
  stick: { dx: number; dz: number; t: number } | null;
  /** Sekunden, bis die nasse Figur wieder mitspielt (0 = dabei). */
  wet: number;
  recall: number;
  leap: Leap | null;
  /** Steht nach Wurf oder Fähigkeit kurz still. */
  pause: number;
  hurtAt: number;
  /** Zeitpunkt des letzten Treffers je gegnerischem Platz (0 bis 2). */
  hurtBy: number[];
  /** Zuletzt einen gegnerischen Helden getroffen (Schneemänner achten darauf). */
  naughty: number;
  /** Eben geworfen: so lange auch im Gebüsch zu sehen. */
  reveal: number;
  throws: number;
  /** Glatte Spur beim Galopp. */
  trail: { t: number; v: number; next: number } | null;
  autoLevel: boolean;
  autoBuy: boolean;
  /** Seit wann ein Punkt offen ist. */
  waited: number;
  homeFor: number;
  /** Eigener Beitrag: mit nass gemacht, Helfer, Schneemann-Treffer in Prozent, getrocknet. */
  made: number[];
  s: HeroStats;
  brain: Brain;
  /** Merkzettel der stillen Fähigkeit; die Bedeutung legt die Datei der Figur fest. */
  hs: [number, number, number, number];
}

/** Gedächtnis eines Bots. */
export interface Brain {
  lane: Lane;
  /** Nächstes Nachdenken (Spielzeit). */
  next: number;
  rest: boolean;
  /** Hilferuf: Ort und Ende. */
  hx: number;
  hz: number;
  hUntil: number;
}

export interface HitEffect {
  slow?: number;
  slowT?: number;
  wirr?: number;
  push?: number;
  fest?: number;
  /** So viel nasser wird man danach (Anteil, 5 s lang). */
  weich?: number;
}

export interface Shot {
  id: number;
  team: TeamId;
  by: number;
  look: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  left: number;
  r: number;
  amt: number;
  /** > 0: fliegt dieser Figur hinterher (Schneebälle). */
  home: number;
  pierce: boolean;
  hits: number[];
  /** Gemeinsame Treffer eines Fächers: Wurf-Kennung. */
  fan: number;
  splash: number;
  skill: boolean;
  eff: HitEffect;
  /** Wie oft der Ball noch abprallen darf, und ob er schon über Bande ging. */
  bounce?: number;
  banked?: boolean;
}

export const AREA_KINDS = ['platscher', 'konfetti', 'wuerfel', 'stampfer', 'mischen', 'teppich', 'herzregen', 'spur', 'rutsche', 'festung', 'laterne', 'ausruf', 'banane', 'ofentuer', 'mehlsack', 'mutschel', 'mutscheltag', 'schneewirbel', 'mehlstaub', 'erdbeben', 'sicher', 'wende', 'matsch'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

/** Angekündigte Flächen, denen man noch ausweichen kann. */
export const WARN_AREAS: readonly AreaKind[] = ['platscher', 'konfetti', 'wuerfel', 'stampfer', 'mischen', 'mehlsack', 'schneewirbel', 'erdbeben'];

export interface Area {
  id: number;
  kind: AreaKind;
  team: 1 | 2;
  by: number;
  x: number;
  z: number;
  r: number;
  /** Nur `rutsche`: Ende der Bahn (`r` ist die halbe Breite). */
  x2: number;
  z2: number;
  /** Rest in Sekunden; Ankündigungen wirken, wenn er null erreicht. */
  t: number;
  amt: number;
  v: number;
  eff: HitEffect;
  /** Taktgeber für dauernde Wirkung. */
  beat: number;
}

export interface SnowWall {
  cells: number[];
  t: number;
  team: 1 | 2;
}

export interface FxEvent {
  n: number;
  at: number;
  /** Welche Teams es sehen (Bitmaske). */
  mask: number;
  row: number[];
}

export interface TeamNote {
  n: number;
  at: number;
  team: 1 | 2;
  by: number;
  /** Zeichen auf der Karte oder fester Satz. */
  ping?: PingKind;
  phrase?: number;
  x: number;
  z: number;
}

export interface ArenaResult {
  winner: TeamId;
  /** Wodurch entschieden: Teamfahne geholt, Fahnen, Schneekraft oder gleich. */
  why: 'teamfahne' | 'fahnen' | 'schneekraft' | 'gleich';
}

export interface ArenaState {
  tick: number;
  time: number;
  /** Spieldauer in Sekunden. */
  len: number;
  rng: number;
  options: ArenaOptions;
  over: ArenaResult | null;
  nextId: number;
  serial: number;
  waves: number;
  heroes: Hero[];
  helpers: Helper[];
  snowmen: Fixed[];
  banners: Fixed[];
  camps: Fixed[];
  /** Ereignis der Karte; nur auf Karten mit Ereignis. */
  event?: MapEvent;
  /** Die große Schneekugel, solange sie da liegt. */
  ball?: Ball | null;
  /** Winterbäckerei: Zutaten am Boden, im Arm und abgeliefert. */
  bakery?: Bakery;
  /** Lawinenglocken: Glocken, Balken und rollende Lawinen. */
  bells?: Bells;
  /** Schneeriese: Feuerschalen, Mantel und wer ihn trägt. */
  snowgiant?: SnowGiant;
  /** Je Bonus: Sekunden bis er wieder dampft (0 = da). */
  boons: number[];
  shots: Shot[];
  areas: Area[];
  walls: SnowWall[];
  /** Frühere Orte je Platz ([x, z, x, z, …]), nur solange jemand „Zurücksetzen“ kann. */
  past?: number[][];
  /** Aufgestellte Dinge; fehlt, solange niemand etwas aufgestellt hat. */
  things?: Thing[];
  fx: FxEvent[];
  news: FxEvent[];
  notes: TeamNote[];
  /** Zeitpunkte der letzten Zeichen je Mitglied. */
  said: Record<string, number[]>;
  /** Letzter bekannter Stand der festen Dinge je Team: Schneemänner, Fahnen (Prozent), Lager, Boni (0/1). */
  known: [number[], number[]];
}

export type ArenaCommand =
  | { c: 'move'; x: number; z: number }
  | { c: 'advance'; x: number; z: number }
  | { c: 'stop' }
  | { c: 'target'; id: number }
  | { c: 'stick'; dx: number; dz: number }
  | { c: 'cast'; slot: 'q' | 'w' | 'e' | 'r'; x?: number; z?: number; id?: number }
  | { c: 'level'; slot: 'q' | 'w' | 'e' | 'r' }
  | { c: 'buy'; item: string }
  | { c: 'sell'; slot: number }
  | { c: 'recall' }
  | { c: 'ping'; kind: PingKind; x: number; z: number }
  | { c: 'phrase'; i: number }
  | { c: 'autoLevel'; on: boolean }
  | { c: 'autoBuy'; on: boolean };
