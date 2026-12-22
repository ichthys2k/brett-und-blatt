/** Karten von Fuchs, Hase und Biber; die des Bären stehen in `cards.ts`. */
import type { CardDef, Effect, StatusId } from './types';

export type HeroCard = Omit<CardDef, 'hero'>;

const soothe = (amount: number, times?: number): Effect => ({ kind: 'soothe', amount, ...(times ? { times } : {}), to: 'target' });
const sootheAll = (amount: number): Effect => ({ kind: 'soothe', amount, to: 'foes' });
const calm = (amount: number, to: 'self' | 'target' | 'party' = 'self'): Effect => ({ kind: 'calm', amount, to });
const status = (id: StatusId, amount: number, to: 'self' | 'target' | 'foes' | 'party' = 'target'): Effect => ({ kind: 'status', status: id, amount, to });
const draw = (count: number, to: 'self' | 'target' = 'self'): Effect => ({ kind: 'draw', count, to });
const energy = (amount: number, to: 'self' | 'target' = 'self'): Effect => ({ kind: 'energy', amount, to });
const gain = (amount: number): Effect => ({ kind: 'honey', amount });

type Extra = Partial<Omit<HeroCard, 'id' | 'name' | 'type' | 'cost' | 'target' | 'effects'>>;
const card = (type: CardDef['type']) => (id: string, name: string, cost: number, target: CardDef['target'], effects: Effect[], extra: Extra = {}): HeroCard => ({ id, name, type, cost, target, effects, ...extra });
const deed = card('deed');
const stance = card('stance');
const habit = card('habit');
const every = (on: 'roundStart' | 'roundEnd', ...effects: Effect[]) => ({ habit: { on, effects } });
const rare: Extra = { rarity: 'rare' };
const once: Extra = { exhaust: true };

/** Fuchs: bringt Gegenüber durcheinander; jede Karte, die ihnen etwas anhängt, gibt Schläue. */
export const FOX: HeroCard[] = [
  deed('fox-nudge', 'Schwanzwedeln', 1, 'opponent', [soothe(6)]),
  stance('fox-dodge', 'Haken schlagen', 1, 'none', [calm(5)]),
  deed('fox-riddle', 'Rätselfrage', 1, 'opponent', [soothe(4), status('distracted', 2)]),
  deed('fox-punchline', 'Pointe', 1, 'opponent', [{ kind: 'soothe', amount: 4, perHoney: 4, to: 'target' }], { honey: 'all' }),

  deed('fox-pun', 'Wortwitz', 1, 'opponent', [soothe(7), status('giggle', 2)]),
  deed('fox-mimic', 'Nachmachen', 1, 'opponent', [status('giggle', 5)]),
  deed('fox-compliment', 'Schmeichelei', 1, 'opponent', [status('touched', 2), draw(1)]),
  deed('fox-trick', 'Kartentrick', 1, 'opponent', [soothe(9)]),
  deed('fox-whisper', 'Geflüster', 0, 'opponent', [status('distracted', 1)], once),
  deed('fox-gossip', 'Lustige Neuigkeit', 1, 'none', [status('giggle', 3, 'foes')]),
  deed('fox-shadow', 'Schattenspiel', 1, 'none', [sootheAll(5), status('distracted', 1, 'foes')]),
  stance('fox-den', 'Fuchsbau', 2, 'none', [calm(12)]),
  stance('fox-sly', 'Unschuldsmiene', 1, 'opponent', [calm(7), status('distracted', 1)]),
  stance('fox-plan', 'Plan schmieden', 1, 'none', [draw(2), gain(1)]),
  stance('fox-hint', 'Guter Tipp', 1, 'player', [draw(2, 'target'), energy(1, 'target')], once),
  stance('fox-cover', 'Deckung zeigen', 1, 'player', [calm(7, 'target')]),
  habit('fox-grin', 'Breites Grinsen', 1, 'none', [], every('roundEnd', status('giggle', 1, 'foes'))),
  habit('fox-notes', 'Notizen', 1, 'none', [], every('roundStart', gain(1))),

  deed('fox-finale', 'Großes Finale', 2, 'none', [{ kind: 'soothe', amount: 6, perHoney: 3, to: 'foes' }], { honey: 'all', ...rare }),
  deed('fox-fable', 'Fabelstunde', 2, 'opponent', [soothe(12), status('touched', 3)], rare),
  deed('fox-chorus', 'Gelächter', 2, 'none', [status('giggle', 6, 'foes')], rare),
  stance('fox-maze', 'Verwirrspiel', 1, 'none', [status('distracted', 2, 'foes'), calm(4)], { ...once, ...rare }),
  habit('fox-wit', 'Mutterwitz', 2, 'none', [status('momentum', 3, 'self')], rare),
];

/** Hase: viele kleine Karten; jede gibt Anlauf, der am Rundenende verfällt. */
export const HARE: HeroCard[] = [
  deed('hare-hop', 'Hopser', 1, 'opponent', [soothe(6)]),
  stance('hare-duck', 'Wegducken', 1, 'none', [calm(5)]),
  deed('hare-tap', 'Pfötchentipp', 0, 'opponent', [soothe(3)]),
  deed('hare-leap', 'Luftsprung', 1, 'opponent', [{ kind: 'soothe', amount: 5, perHoney: 3, to: 'target' }], { honey: 'all' }),

  deed('hare-double', 'Doppelhopser', 1, 'opponent', [soothe(4, 2)]),
  deed('hare-zigzag', 'Zickzack', 1, 'opponent', [soothe(6), draw(1)]),
  deed('hare-wink', 'Zwinkern', 0, 'opponent', [status('giggle', 2)]),
  deed('hare-spin', 'Kreiselsprung', 1, 'none', [sootheAll(4), draw(1)]),
  deed('hare-drum', 'Trommelpfoten', 1, 'opponent', [soothe(3, 3)]),
  deed('hare-carrot', 'Möhrenwurf', 1, 'opponent', [soothe(8), status('touched', 1)]),
  stance('hare-burrow', 'Ab in den Bau', 2, 'none', [calm(12), draw(1)]),
  stance('hare-sidestep', 'Seitensprung', 0, 'none', [calm(3)]),
  stance('hare-breath', 'Verschnaufen', 1, 'none', [calm(4), draw(2)]),
  stance('hare-rally', 'Staffellauf', 1, 'player', [energy(1, 'target'), draw(1, 'target')], once),
  stance('hare-guard', 'Ohren auf', 1, 'none', [calm(4, 'party')]),
  stance('hare-ready', 'Startlinie', 0, 'none', [draw(1), energy(1)], once),
  habit('hare-rhythm', 'Laufschritt', 1, 'none', [], every('roundStart', draw(1))),
  habit('hare-wind', 'Rückenwind', 1, 'none', [], every('roundStart', gain(2))),

  deed('hare-storm', 'Wirbelwind', 2, 'none', [{ kind: 'soothe', amount: 5, perHoney: 2, to: 'foes' }], { honey: 'all', ...rare }),
  deed('hare-record', 'Rekordsprung', 1, 'opponent', [{ kind: 'soothe', amount: 8, perHoney: 4, to: 'target' }], { honey: 'all', ...rare }),
  deed('hare-party', 'Hasentanz', 2, 'none', [sootheAll(9), draw(1)], rare),
  stance('hare-carrots', 'Möhrenpause', 1, 'none', [draw(3)], { ...once, ...rare }),
  habit('hare-zoom', 'Nimmermüde', 3, 'none', [], { ...every('roundStart', energy(1)), ...rare, upgrade: { cost: 2 } }),
];

/** Biber: baut Gelassenheit für sich und die anderen; jede Haltung gibt Holz. */
export const BEAVER: HeroCard[] = [
  deed('beaver-slap', 'Kellenklatsch', 1, 'opponent', [soothe(6)]),
  stance('beaver-wall', 'Astwall', 1, 'none', [calm(4)]),
  stance('beaver-shelter', 'Unterschlupf', 1, 'player', [calm(5, 'target')]),
  deed('beaver-wheel', 'Wasserrad', 1, 'opponent', [{ kind: 'soothe', amount: 4, perHoney: 3, to: 'target' }], { honey: 'all' }),

  deed('beaver-hammer', 'Klopfkonzert', 1, 'opponent', [soothe(9)]),
  deed('beaver-carve', 'Schnitzgeschenk', 2, 'opponent', [soothe(10), status('touched', 2)]),
  deed('beaver-splash', 'Wasserspritzer', 1, 'none', [sootheAll(5)]),
  deed('beaver-gnaw', 'Nagekunst', 1, 'opponent', [soothe(6), gain(1)]),
  deed('beaver-build', 'Zeig, was du baust', 1, 'opponent', [soothe(5), calm(5)]),
  stance('beaver-dam', 'Damm', 2, 'none', [calm(11)]),
  stance('beaver-roof', 'Gemeinsames Dach', 2, 'none', [calm(5, 'party')]),
  stance('beaver-stack', 'Holz stapeln', 0, 'none', [gain(1)], once),
  stance('beaver-measure', 'Ausmessen', 1, 'none', [draw(2), calm(3)]),
  stance('beaver-help', 'Mit anpacken', 1, 'player', [energy(1, 'target'), calm(4, 'target')], once),
  stance('beaver-rest', 'Feierabend', 1, 'none', [calm(5), status('momentum', 1, 'self')], once),
  habit('beaver-lodge', 'Biberburg', 1, 'none', [], every('roundEnd', calm(2))),
  habit('beaver-forest', 'Holzvorrat', 1, 'none', [], every('roundStart', gain(1))),
  habit('beaver-craft', 'Handwerk', 1, 'none', [status('momentum', 2, 'self')]),

  deed('beaver-flood', 'Schleuse auf', 2, 'none', [{ kind: 'soothe', amount: 6, perHoney: 3, to: 'foes' }], { honey: 'all', ...rare }),
  deed('beaver-bridge', 'Brückenfest', 2, 'none', [sootheAll(8), calm(4, 'party')], rare),
  stance('beaver-fortress', 'Festung', 2, 'none', [calm(10, 'party')], { ...once, ...rare }),
  habit('beaver-village', 'Biberdorf', 2, 'none', [], { ...every('roundEnd', calm(3, 'party')), ...rare }),
  habit('beaver-mill', 'Mühlrad', 2, 'none', [], { ...every('roundEnd', sootheAll(3)), ...rare }),
];
