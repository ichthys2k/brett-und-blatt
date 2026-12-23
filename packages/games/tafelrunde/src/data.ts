/*
 * Alle Inhalte der Tafelrunde als Daten: Figuren, Bündnisse, Ausrüstung, Spielleiter, Ladenchancen und Geld.
 * Fünf Spielarten mal sechs Zünfte ergeben genau dreißig Figuren; jede Kombination kommt einmal vor. Jede Zunft hat
 * damit eine Figur je Kostenstufe. Alle Zahlen sind ganz, damit die Rechnung überall gleich ausgeht.
 */

export const SPECIES = ['chess', 'cards', 'dice', 'ducks', 'blocks'] as const;
export type Species = (typeof SPECIES)[number];
export const GUILDS = ['baker', 'tanner', 'weaver', 'fisher', 'orchard', 'juggler'] as const;
export type Guild = (typeof GUILDS)[number];
export type BondId = Species | Guild;
export const BOND_IDS: readonly BondId[] = [...SPECIES, ...GUILDS];

export type FigureId = `${Species}-${Guild}`;
export type NeutralId = 'snowman' | 'snowball';
/** Alles, was auf dem Wettstreitfeld stehen kann. */
export type FigureKind = FigureId | NeutralId;
export type Cost = 1 | 2 | 3 | 4 | 5;
export type Stars = 1 | 2 | 3;

/** vorn: steht dicht am Gegner und hält viel aus; mitte: zwei bis drei Felder; hinten: wirft weit, wird schnell nass. */
export type Role = 'front' | 'middle' | 'back';

export type AbilityKind =
  | 'lump' // ein dicker Brocken auf das Ziel
  | 'avalanche' // Nässe rund um das Ziel
  | 'volley' // drei nächste Gegner
  | 'snowIn' // Ziel setzt kurz aus
  | 'blackIce' // Ziel und Nachbarn werden langsamer
  | 'towel' // nasseste eigene Figur trocknet
  | 'stove' // eigene Figuren im Umkreis trocknen
  | 'wall' // Schutz für sich selbst
  | 'umbrella' // Schutz für sich und Nachbarn
  | 'cheer' // eigene Figuren im Umkreis werfen schneller
  | 'leap'; // Sprung neben den fernsten Gegner, Nässe ringsum

export interface FigureDef {
  id: FigureKind;
  name: string;
  emoji: string;
  /** null nur bei Neutralen. */
  species: Species | null;
  guild: Guild | null;
  cost: Cost;
  role: Role;
  /** Trockenheit mit einem Stern. */
  dry: number;
  /** Nässe je Wurf mit einem Stern. */
  wet: number;
  /** Wurfweite in Feldern (schräg zählt wie gerade). */
  range: number;
  /** Zehntelsekunden zwischen zwei Würfen. */
  every: number;
  ability: { kind: AbilityKind; name: string } | null;
}

/** Trockenheit, Nässe und Fähigkeit je Stern in Prozent. */
export const STAR_PERCENT: Readonly<Record<Stars, number>> = { 1: 100, 2: 180, 3: 320 };
const COST_PERCENT: Readonly<Record<Cost, number>> = { 1: 100, 2: 122, 3: 148, 4: 180, 5: 220 };
const ROLE_BASE: Readonly<Record<Role, { dry: number; wet: number; range: number; every: number }>> = {
  front: { dry: 720, wet: 46, range: 1, every: 10 },
  middle: { dry: 560, wet: 50, range: 2, every: 10 },
  back: { dry: 440, wet: 57, range: 4, every: 11 },
};

export const costOf = (species: Species, guild: Guild): Cost => (((SPECIES.indexOf(species) + GUILDS.indexOf(guild)) % 5) + 1) as Cost;

type Row = [species: Species, guild: Guild, name: string, emoji: string, role: Role, ability: AbilityKind, abilityName: string];
const ROWS: readonly Row[] = [
  ['chess', 'baker', 'Semmelbauer', '♟️', 'front', 'wall', 'Mehlsackwall'],
  ['chess', 'tanner', 'Lederturm', '🏰', 'front', 'umbrella', 'Lederdach'],
  ['chess', 'weaver', 'Tuchkönigin', '👑', 'back', 'volley', 'Drei Fäden'],
  ['chess', 'fisher', 'Uferspringer', '🐎', 'middle', 'leap', 'Satz übers Wasser'],
  ['chess', 'orchard', 'Apfelkönig', '🤴', 'middle', 'cheer', 'Erntefest'],
  ['chess', 'juggler', 'Schachkasper', '🎭', 'back', 'lump', 'Schräger Wurf'],
  ['cards', 'baker', 'Brezelbube', '🥨', 'middle', 'lump', 'Heiß aus dem Ofen'],
  ['cards', 'tanner', 'Schellenwächter', '🔔', 'front', 'wall', 'Dickes Fell'],
  ['cards', 'weaver', 'Seidendame', '👸', 'back', 'stove', 'Warme Decken'],
  ['cards', 'fisher', 'Karpfenkönig', '🐟', 'middle', 'avalanche', 'Flossenschlag'],
  ['cards', 'orchard', 'Kirschsieben', '🍒', 'back', 'volley', 'Kernspucken'],
  ['cards', 'juggler', 'Trumpfgaukler', '🃏', 'middle', 'snowIn', 'Verschwindetrick'],
  ['dice', 'baker', 'Krümelwürfel', '🍞', 'middle', 'avalanche', 'Mehlwolke'],
  ['dice', 'tanner', 'Riemenwürfel', '🎲', 'front', 'snowIn', 'Festgezurrt'],
  ['dice', 'weaver', 'Knäuelwürfel', '🧶', 'middle', 'umbrella', 'Wollnest'],
  ['dice', 'fisher', 'Schuppenwürfel', '🐠', 'back', 'blackIce', 'Nasse Planken'],
  ['dice', 'orchard', 'Pflaumenwürfel', '🍇', 'front', 'leap', 'Baumsturz'],
  ['dice', 'juggler', 'Glückssechs', '🎯', 'back', 'lump', 'Sechserwurf'],
  ['ducks', 'baker', 'Mehlente', '🦆', 'back', 'avalanche', 'Teigplatscher'],
  ['ducks', 'tanner', 'Stiefelente', '🥾', 'front', 'blackIce', 'Pfützenstampfer'],
  ['ducks', 'weaver', 'Wollente', '🧣', 'middle', 'towel', 'Flauschfedern'],
  ['ducks', 'fisher', 'Angelente', '🛶', 'back', 'snowIn', 'Am Haken'],
  ['ducks', 'orchard', 'Mostente', '🍏', 'middle', 'stove', 'Heißer Most'],
  ['ducks', 'juggler', 'Purzelente', '🎪', 'middle', 'leap', 'Dreifacher Purzelbaum'],
  ['blocks', 'baker', 'Ofenklotz', '🧱', 'front', 'stove', 'Glutwärme'],
  ['blocks', 'tanner', 'Truhenklotz', '🗃', 'front', 'wall', 'Deckel zu'],
  ['blocks', 'weaver', 'Spulenklotz', '🧵', 'back', 'towel', 'Trockentuch'],
  ['blocks', 'fisher', 'Stegklotz', '🪵', 'front', 'umbrella', 'Bootshaus'],
  ['blocks', 'orchard', 'Kistenklotz', '📦', 'back', 'lump', 'Kistenkipper'],
  ['blocks', 'juggler', 'Wackelturm', '🗼', 'front', 'avalanche', 'Großer Einsturz'],
];

const pct = (value: number, percent: number): number => Math.floor((value * percent) / 100);

const figureList: FigureDef[] = ROWS.map(([species, guild, name, emoji, role, kind, abilityName]) => {
  const cost = costOf(species, guild);
  const base = ROLE_BASE[role];
  return { id: `${species}-${guild}`, name, emoji, species, guild, cost, role, dry: pct(base.dry, COST_PERCENT[cost]), wet: pct(base.wet, COST_PERCENT[cost]), range: base.range, every: base.every, ability: { kind, name: abilityName } };
});

export const FIGURE_IDS: readonly FigureId[] = figureList.map((f) => f.id as FigureId);
export const FIGURES: Readonly<Record<FigureKind, FigureDef>> = {
  ...(Object.fromEntries(figureList.map((f) => [f.id, f])) as Record<FigureId, FigureDef>),
  snowman: { id: 'snowman', name: 'Schneemann', emoji: '⛄', species: null, guild: null, cost: 1, role: 'front', dry: 420, wet: 30, range: 1, every: 12, ability: null },
  snowball: { id: 'snowball', name: 'Schneekugel', emoji: '⚪', species: null, guild: null, cost: 1, role: 'back', dry: 240, wet: 26, range: 3, every: 13, ability: null },
};
export const isFigureId = (v: unknown): v is FigureId => typeof v === 'string' && (FIGURE_IDS as readonly string[]).includes(v);

/** Grundstärke jeder Fähigkeit (ein Stern, Kosten 1): Menge und Dauer in Zehntelsekunden je Stern. */
export const ABILITY_BASE: Readonly<Record<AbilityKind, { amount: number; ticks: readonly [number, number, number] }>> = {
  lump: { amount: 235, ticks: [0, 0, 0] },
  avalanche: { amount: 105, ticks: [0, 0, 0] },
  volley: { amount: 95, ticks: [0, 0, 0] },
  snowIn: { amount: 90, ticks: [15, 20, 30] },
  blackIce: { amount: 65, ticks: [30, 40, 50] },
  towel: { amount: 205, ticks: [0, 0, 0] },
  stove: { amount: 120, ticks: [0, 0, 0] },
  wall: { amount: 250, ticks: [0, 0, 0] },
  umbrella: { amount: 90, ticks: [0, 0, 0] },
  cheer: { amount: 0, ticks: [60, 70, 90] },
  leap: { amount: 125, ticks: [0, 0, 0] },
};
/** Umkreis von „Ofen“ und „Anfeuern“. */
export const AURA_RADIUS = 2;
/** So viel langsamer macht Glatteis, so viel schneller macht Anfeuern (Prozent). */
export const ICE_SLOW = 35;
export const CHEER_HASTE = 60;

export function abilityAmount(figure: FigureKind, stars: Stars): number {
  const def = FIGURES[figure];
  return def.ability ? pct(pct(ABILITY_BASE[def.ability.kind].amount, COST_PERCENT[def.cost]), STAR_PERCENT[stars]) : 0;
}
export function abilityTicks(figure: FigureKind, stars: Stars): number {
  const def = FIGURES[figure];
  return def.ability ? ABILITY_BASE[def.ability.kind].ticks[stars - 1]! : 0;
}

const seconds = (ticks: number): string => (ticks / 10).toString().replace('.', ',');

/** Die Fähigkeit in einem Satz mit den Zahlen dieses Sterns. */
export function abilityText(figure: FigureKind, stars: Stars): string {
  const def = FIGURES[figure];
  if (!def.ability) return 'Hat keine besondere Fähigkeit.';
  const n = abilityAmount(figure, stars);
  const s = seconds(abilityTicks(figure, stars));
  switch (def.ability.kind) {
    case 'lump':
      return `Wirft einen dicken Brocken: ${n} Nässe auf das Ziel.`;
    case 'avalanche':
      return `Macht das Ziel und alle Nachbarn mit ${n} Nässe nass.`;
    case 'volley':
      return `Wirft auf die drei nächsten Gegner: je ${n} Nässe.`;
    case 'snowIn':
      return `Schneit das Ziel ein: ${n} Nässe, und es setzt ${s} s aus.`;
    case 'blackIce':
      return `Glatteis um das Ziel: ${n} Nässe, ${s} s lang ${ICE_SLOW} % langsamer.`;
    case 'towel':
      return `Trocknet die nasseste eigene Figur um ${n}.`;
    case 'stove':
      return `Trocknet alle eigenen Figuren im Umkreis von ${AURA_RADIUS} Feldern um ${n}.`;
    case 'wall':
      return `Baut sich einen Schutz, der ${n} Nässe abhält.`;
    case 'umbrella':
      return `Schützt sich und alle Nachbarn vor je ${n} Nässe.`;
    case 'cheer':
      return `Feuert an: Eigene Figuren im Umkreis von ${AURA_RADIUS} Feldern werfen ${s} s lang ${CHEER_HASTE} % schneller.`;
    case 'leap':
      return `Springt neben den fernsten Gegner und macht ringsum mit ${n} Nässe nass.`;
  }
}

// ---------------------------------------------------------------- Bündnisse

/** Ab so vielen verschiedenen Figuren gilt Stufe 1 bzw. 2. */
export const BOND_STEPS = [2, 4] as const;
/** Wofür der Beitrag eines Bündnisses im Bericht zählt. */
export type Measure = 'wet' | 'shielded' | 'dried' | 'slowed' | 'abilities' | 'gold';

export interface BondDef {
  id: BondId;
  kind: 'species' | 'guild';
  name: string;
  emoji: string;
  /** Wert auf Stufe 1 und 2. */
  values: readonly [number, number];
  measure: Measure;
  /** Wirkung in einem Satz. */
  text(value: number): string;
}

const bond = (id: BondId, name: string, emoji: string, values: readonly [number, number], measure: Measure, text: (value: number) => string): BondDef => ({
  id,
  kind: (SPECIES as readonly string[]).includes(id) ? 'species' : 'guild',
  name,
  emoji,
  values,
  measure,
  text,
});

export const BONDS: Readonly<Record<BondId, BondDef>> = {
  chess: bond('chess', 'Schach', '♟️', [16, 31], 'shielded', (n) => `Deine Schachfiguren werden ${n} % weniger nass.`),
  cards: bond('cards', 'Karten', '🃏', [22, 45], 'wet', (n) => `Würfe deiner Kartenfiguren zählen mit ${n} % Chance doppelt.`),
  dice: bond('dice', 'Würfel', '🎲', [21, 42], 'wet', (n) => `Deine Würfelfiguren werfen ${n} % schneller.`),
  ducks: bond('ducks', 'Enten', '🦆', [7, 16], 'dried', (n) => `Deine Enten trocknen alle 2 Sekunden um ${n} %.`),
  blocks: bond('blocks', 'Bauklötze', '🧱', [8, 18], 'shielded', (n) => `Alle deine Figuren starten mit einem Schutz von ${n} % ihrer Trockenheit.`),
  baker: bond('baker', 'Bäcker', '🥨', [25, 55], 'wet', (n) => `Deine Bäcker machen mit jedem Wurf ${n} % nasser.`),
  tanner: bond('tanner', 'Gerber', '🥾', [7, 18], 'shielded', (n) => `Jeder Wurf auf deine Figuren macht ${n} weniger nass.`),
  weaver: bond('weaver', 'Weber', '🧶', [70, 170], 'dried', (n) => `Alle 2 Sekunden trocknet deine nasseste Figur um ${n}.`),
  fisher: bond('fisher', 'Fischer', '🐟', [22, 45], 'slowed', (n) => `Wen deine Fischer treffen, der wirft 2 Sekunden lang ${n} % langsamer.`),
  orchard: bond('orchard', 'Obstbauern', '🍏', [1, 3], 'gold', (n) => `Nach jedem Wettstreit bekommst du ${n} ${n === 1 ? 'Mutschel' : 'Mutscheln'} extra.`),
  juggler: bond('juggler', 'Gaukler', '🎪', [40, 80], 'abilities', (n) => `Deine Gaukler starten mit ${n} % Puste für ihre Fähigkeit.`),
};

export interface BondCount {
  bond: BondId;
  /** Verschiedene Figuren auf dem Feld. */
  count: number;
  /** 0: noch nichts, 1: ab 2 Figuren, 2: ab 4 Figuren. */
  step: 0 | 1 | 2;
}

/** Zählt die Bündnisse einer Aufstellung: Jede Figur zählt nur einmal, gleiche Figuren nicht doppelt. */
export function countBonds(figures: readonly FigureKind[]): BondCount[] {
  const counts = new Map<BondId, number>();
  for (const id of new Set(figures)) {
    const def = FIGURES[id];
    for (const b of [def.species, def.guild]) if (b) counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  return BOND_IDS.filter((b) => counts.has(b)).map((b) => {
    const count = counts.get(b)!;
    return { bond: b, count, step: count >= BOND_STEPS[1] ? 2 : count >= BOND_STEPS[0] ? 1 : 0 };
  });
}

// ---------------------------------------------------------------- Ausrüstung

export const ITEM_IDS = ['cap', 'scarf', 'gloves', 'sled', 'boots', 'thermos', 'sling', 'lantern'] as const;
export type ItemId = (typeof ITEM_IDS)[number];
export interface ItemDef {
  id: ItemId;
  name: string;
  emoji: string;
  value: number;
  text: string;
  /** Passt am besten zu dieser Rolle (Vorschlag für Bots und Oberfläche). */
  fits: Role;
}
export const ITEMS: Readonly<Record<ItemId, ItemDef>> = {
  cap: { id: 'cap', name: 'Mütze', emoji: '🧢', value: 30, text: 'Die Figur hat 30 % mehr Trockenheit.', fits: 'front' },
  scarf: { id: 'scarf', name: 'Schal', emoji: '🧣', value: 5, text: 'Die Figur trocknet alle 2 Sekunden um 5 %.', fits: 'front' },
  gloves: { id: 'gloves', name: 'Handschuhe', emoji: '🖐', value: 30, text: 'Die Figur wirft 30 % schneller.', fits: 'back' },
  sled: { id: 'sled', name: 'Schlitten', emoji: '🛷', value: 20, text: 'Die Figur bewegt sich doppelt so schnell und macht 20 % nasser.', fits: 'front' },
  boots: { id: 'boots', name: 'Gummistiefel', emoji: '👢', value: 20, text: 'Die Figur wird 20 % weniger nass.', fits: 'front' },
  thermos: { id: 'thermos', name: 'Thermoskanne', emoji: '☕', value: 60, text: 'Die Figur sammelt 60 % schneller Puste für ihre Fähigkeit.', fits: 'middle' },
  sling: { id: 'sling', name: 'Wurfschaufel', emoji: '🥄', value: 30, text: 'Die Figur macht mit jedem Wurf 30 % nasser.', fits: 'back' },
  lantern: { id: 'lantern', name: 'Laterne', emoji: '🏮', value: 1, text: 'Die Figur wirft 1 Feld weiter und 10 % schneller.', fits: 'middle' },
};

// ---------------------------------------------------------------- Spielleiter

export const COACH_IDS = ['roessel', 'bruno', 'herzeline', 'joker', 'wuerfel', 'ente'] as const;
export type CoachId = (typeof COACH_IDS)[number];
export interface CoachDef {
  id: CoachId;
  name: string;
  emoji: string;
  power: string;
  /** Die Kraft in einem Satz. */
  text: string;
}
/** Zahlen der Spielleiter-Kräfte an einer Stelle, damit Text und Regel nicht auseinanderlaufen. */
export const COACH_VALUES = { brunoDry: 24, herzelineSpares: 5, wandaFrom: 3, wandaGold: 2, ernaXp: 3, jokerSlots: 2 } as const;
export const COACHES: Readonly<Record<CoachId, CoachDef>> = {
  roessel: { id: 'roessel', name: 'Rosa Rössel', emoji: '🐴', power: 'Rösselsprung', text: 'Einmal je Runde wechselst du den Laden umsonst.' },
  bruno: { id: 'bruno', name: 'Bruno Turm', emoji: '🏰', power: 'Dickes Mauerwerk', text: `Alle deine Figuren haben ${COACH_VALUES.brunoDry} % mehr Trockenheit.` },
  herzeline: { id: 'herzeline', name: 'Dame Herzeline', emoji: '❤', power: 'Warmes Herz', text: `Jede Niederlage kostet dich ${COACH_VALUES.herzelineSpares} Mut weniger, mindestens aber 1.` },
  joker: { id: 'joker', name: 'Till Joker', emoji: '🃏', power: 'Ass im Ärmel', text: 'In jeder zweiten Runde liegen auf den ersten beiden Ladenplätzen Figuren, die du schon hast.' },
  wuerfel: { id: 'wuerfel', name: 'Wanda Würfel', emoji: '🎲', power: 'Noch mal!', text: `Zu Beginn jeder Runde würfelst du: Ab einer ${COACH_VALUES.wandaFrom} gibt es ${COACH_VALUES.wandaGold} Mutscheln extra.` },
  ente: { id: 'ente', name: 'Erna Ente', emoji: '🦆', power: 'Immer vorneweg', text: `In jeder zweiten Runde bekommst du ${COACH_VALUES.ernaXp} Erfahrung extra.` },
};

// ---------------------------------------------------------------- Laden, Stufen, Geld

export const SHOP_SIZE = 5;
export const BENCH_SIZE = 8;
export const FIELD_COLS = 7;
export const FIELD_ROWS = 4;
export const FIELD_SIZE = FIELD_COLS * FIELD_ROWS;
export const START_COURAGE = 100;
export const MAX_LEVEL = 9;
export const REROLL_COST = 2;
export const XP_COST = 4;
export const XP_STEP = 4;
export const XP_PER_ROUND = 2;
export const BASE_INCOME = 5;
export const WIN_BONUS = 1;
export const INTEREST_STEP = 10;
export const INTEREST_MAX = 5;
/** So viele Handlungen gehen je Planung; hält Zugliste und Partie endlich. */
export const MAX_ACTIONS = 80;
/** Runden gegen Schneefiguren mit Ausrüstung als Beute. */
export const NEUTRAL_ROUNDS = 3;

/** Erfahrung bis zur nächsten Stufe (Index = Stufe − 1); 0: höchste Stufe. */
export const XP_TO_NEXT: readonly number[] = [2, 4, 8, 14, 22, 34, 48, 64, 0];
/** Chance je Kostenstufe in Prozent (Zeile = Stufe − 1). Steht genau so in der Sicht. */
export const SHOP_ODDS: readonly (readonly [number, number, number, number, number])[] = [
  [100, 0, 0, 0, 0],
  [80, 20, 0, 0, 0],
  [65, 30, 5, 0, 0],
  [50, 35, 15, 0, 0],
  [36, 36, 25, 3, 0],
  [25, 33, 30, 12, 0],
  [18, 26, 33, 20, 3],
  [13, 20, 30, 28, 9],
  [9, 15, 26, 32, 18],
];
/** So oft gibt es jede Figur im gemeinsamen Vorrat (Index = Kosten − 1). */
export const POOL_COPIES: readonly number[] = [24, 20, 17, 13, 10];

/** Zusätzliche Mutscheln für eine Serie (Siege oder Niederlagen). */
export function streakBonus(streak: number): number {
  const n = Math.abs(streak);
  return n >= 7 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0;
}
export const interestOf = (gold: number, max: number = INTEREST_MAX): number => Math.min(max, Math.floor(gold / INTEREST_STEP));
/** So viele Einzelfiguren stecken in einem Stern. */
export const copiesOf = (stars: Stars): number => (stars === 3 ? 9 : stars === 2 ? 3 : 1);
export const sellValue = (figure: FigureKind, stars: Stars): number => FIGURES[figure].cost * copiesOf(stars) - (stars > 1 ? 1 : 0);
/** Mut, den eine Niederlage kostet: Grundwert der Runde plus die trocken gebliebenen Gegner. */
export const roundLoss = (round: number): number => 1 + Math.floor(round / 3);
export const survivorLoss = (figure: FigureKind, stars: Stars): number => stars + (FIGURES[figure].cost >= 4 ? 1 : 0);

/** Schneefiguren der ersten Runden; Felder wie bei einer eigenen Aufstellung (0 = vorn links). */
export const NEUTRAL_LINEUPS: readonly (readonly { figure: NeutralId; cell: number }[])[] = [
  [{ figure: 'snowball', cell: 3 }],
  [{ figure: 'snowman', cell: 3 }],
  [
    { figure: 'snowman', cell: 2 },
    { figure: 'snowball', cell: 18 },
  ],
];

/** Ab dieser Runde zählt eine beendete Partie für die Rangliste; wer sofort aufgibt, sammelt nichts. */
export const RANK_MIN_ROUND = 4;

/** Alle so viele Runden kommt vor dem Planen das Karussell (6, 12, 18 …). */
export const CAROUSEL_EVERY = 6;
export const isCarouselRound = (round: number, every: number = CAROUSEL_EVERY): boolean => round % every === 0;
/** Kostenstufe der Figuren je Karussell; ab dem letzten Eintrag bleibt es dabei. */
export const CAROUSEL_COSTS: readonly Cost[] = [2, 3, 4, 4, 5];

// ---------------------------------------------------------------- Verstärkungen

/** Vor diesen Runden wählt jeder eine von drei Verstärkungen (nie zusammen mit dem Karussell). */
export const AUGMENT_ROUNDS: readonly number[] = [4, 9, 15];
export const AUGMENT_CHOICES = 3;
export const AUGMENT_IDS = ['piggy', 'allowance', 'windfall', 'scholar', 'bargain', 'stool', 'heart', 'toolbox', 'pullover', 'training', 'fingers', 'breath', 'rampart', 'lookout'] as const;
export type AugmentId = (typeof AUGMENT_IDS)[number];
/** Alle Zahlen an einer Stelle, damit Text und Regel nicht auseinanderlaufen. */
export const AUGMENT_VALUES = { piggyMax: 7, allowance: 2, windfall: 12, scholarXp: 2, bargainCost: 1, heartCourage: 15, toolboxItems: 2, pullover: 12, training: 12, fingers: 12, breath: 40, rampart: 25 } as const;
export interface AugmentDef {
  id: AugmentId;
  name: string;
  /** Die Wirkung in einem Satz. */
  text: string;
}
const augment = (id: AugmentId, name: string, text: string): AugmentDef => ({ id, name, text });
export const AUGMENTS: Readonly<Record<AugmentId, AugmentDef>> = {
  piggy: augment('piggy', 'Größeres Sparschwein', `Zinsen gibt es bis zu ${AUGMENT_VALUES.piggyMax} statt ${INTEREST_MAX} Mutscheln.`),
  allowance: augment('allowance', 'Taschengeld', `Jede Runde ${AUGMENT_VALUES.allowance} Mutscheln extra.`),
  windfall: augment('windfall', 'Fundgrube', `Sofort ${AUGMENT_VALUES.windfall} Mutscheln.`),
  scholar: augment('scholar', 'Kluge Köpfe', `Jede Runde ${AUGMENT_VALUES.scholarXp} Erfahrung extra.`),
  bargain: augment('bargain', 'Stammkundschaft', `Ein neuer Laden kostet nur ${AUGMENT_VALUES.bargainCost} Mutschel.`),
  stool: augment('stool', 'Noch ein Stuhl', 'Eine Figur mehr darf aufs Feld, als deine Stufe erlaubt.'),
  heart: augment('heart', 'Frischer Mut', `Sofort ${AUGMENT_VALUES.heartCourage} Mut dazu.`),
  toolbox: augment('toolbox', 'Werkzeugkiste', `Sofort ${AUGMENT_VALUES.toolboxItems} Stück Ausrüstung.`),
  pullover: augment('pullover', 'Dicke Pullover', `Deine Figuren haben ${AUGMENT_VALUES.pullover} % mehr Trockenheit.`),
  training: augment('training', 'Fester Schnee', `Deine Figuren machen mit jedem Wurf ${AUGMENT_VALUES.training} % nasser.`),
  fingers: augment('fingers', 'Flinke Finger', `Deine Figuren werfen ${AUGMENT_VALUES.fingers} % schneller.`),
  breath: augment('breath', 'Tief Luft holen', `Deine Figuren starten mit ${AUGMENT_VALUES.breath} % Puste.`),
  rampart: augment('rampart', 'Schneemauer', `Deine vorderste Reihe startet mit einem Schutz von ${AUGMENT_VALUES.rampart} % ihrer Trockenheit.`),
  lookout: augment('lookout', 'Hochsitz', 'Deine hinterste Reihe wirft 1 Feld weiter.'),
};

// ---------------------------------------------------------------- Spieltempo

/** Alles, worin sich der Kurzmodus von der normalen Partie unterscheidet (außer dem Figurensatz, `shortFigureSet`). */
export interface Pace {
  startCourage: number;
  baseIncome: number;
  xpPerRound: number;
  neutralRounds: number;
  carouselEvery: number;
  augmentRounds: readonly number[];
  /** Grundverlust an Mut je Niederlage. */
  roundLoss(round: number): number;
}
export const PACES: Readonly<Record<'normal' | 'short', Pace>> = {
  normal: {
    startCourage: START_COURAGE,
    baseIncome: BASE_INCOME,
    xpPerRound: XP_PER_ROUND,
    neutralRounds: NEUTRAL_ROUNDS,
    carouselEvery: CAROUSEL_EVERY,
    augmentRounds: AUGMENT_ROUNDS,
    roundLoss,
  },
  short: {
    startCourage: 50,
    baseIncome: 7,
    xpPerRound: 4,
    neutralRounds: 2,
    carouselEvery: 4,
    augmentRounds: [3, 7, 11],
    roundLoss: (round) => 2 + Math.floor(round / 2),
  },
};
export const paceOf = (short: unknown): Pace => PACES[short ? 'short' : 'normal'];

/** Im Kurzmodus fehlt je Partie eine Spielart und die Zunft Gaukler: 20 statt 30 Figuren, je Kostenstufe 4. */
export const SHORT_GUILD: Guild = 'juggler';
export const inShortSet = (figure: FigureId, out: Species): boolean => FIGURES[figure].species !== out && FIGURES[figure].guild !== SHORT_GUILD;

// ---------------------------------------------------------------- Lernfrage

/** So viele Auswahlfragen braucht der gewählte Lernstoff mindestens. */
export const LEARN_MIN = 8;
/** Mutscheln für eine richtige Antwort; je Runde gibt es eine Frage. */
export const LEARN_REWARD = 1;
