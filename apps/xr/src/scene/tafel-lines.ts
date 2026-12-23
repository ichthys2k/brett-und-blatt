/**
 * Spieltafel (#358): Für Spiele ohne eigenen 3D-Tisch steht eine Tafel auf dem Tisch, die den
 * Stand in kurzen Zeilen zeigt. Die Züge stehen als Knöpfe im Fenster darüber (mit Zugtexten).
 * Je Spiel liest ein kleiner Übersetzer nur aus der Sicht; ohne eigenen Übersetzer zeigt die
 * Tafel, was sich allgemein finden lässt (Runde, Punkte). Ohne three.js, damit Tests es prüfen.
 */
import {
  cardDef, EVENTS, foeName, intentText, NODE_NAMES, nodeById, type RunView,
  HEROES, isTower, TOWER_FLOORS, TOWER_FOES, towerCard, towerNumber, type TowerView,
} from '@brett-und-blatt/abenteuer';
import { baseGameId, isQuizHullId, mathToPlain, signImageLines } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import bibelText from '../../../../content/quartett/bibel.txt';
import dinosaurierText from '../../../../content/quartett/dinosaurier.txt';
import geometrieText from '../../../../content/quartett/geometrie.txt';
import tiereText from '../../../../content/quartett/tiere.txt';
import weltraumText from '../../../../content/quartett/weltraum.txt';
import { quartettSetFromText } from '@brett-und-blatt/engine';

const bibel = quartettSetFromText(bibelText, 'quartett/bibel');
const dinosaurier = quartettSetFromText(dinosaurierText, 'quartett/dinosaurier');
const geometrie = quartettSetFromText(geometrieText, 'quartett/geometrie');
const tiere = quartettSetFromText(tiereText, 'quartett/tiere');
const weltraum = quartettSetFromText(weltraumText, 'quartett/weltraum');

interface QuartettSet {
  properties: { id: string; label: string; unit: string }[];
  cards: { id: string; name: string; emoji: string; values: Record<string, number> }[];
}
const QUARTETT_SETS: Record<string, QuartettSet> = { bibel, dinosaurier, geometrie, tiere, weltraum } as unknown as Record<string, QuartettSet>;

const name = (game: GameMessage, seat: number) => (seat === game.yourSeat ? 'Du' : (game.seats[seat]?.name ?? `Platz ${seat + 1}`));
const number = (n: number) => n.toLocaleString('de-DE');

/** Punkte je Platz, wenn die Sicht ein Feld `scores` mit Zahlen hat. */
function scoreLine(game: GameMessage, view: Record<string, unknown>): string[] {
  const scores = view.scores;
  if (!Array.isArray(scores) || !scores.every((s) => typeof s === 'number')) return [];
  return [`Punkte: ${scores.map((s, i) => `${name(game, i)} ${s}`).join(' · ')}`];
}

/** Zeilen der Tafel; Formeln aus Lernstoff stehen als lesbarer Text (`3/4`, #1181), die Tafel setzt kein LaTeX. */
export function tafelLines(game: GameMessage): string[] {
  return rawTafelLines(game).map(mathToPlain);
}

/** Der Weg zum Drachenei: Begegnung bzw. Station; die Züge stehen als Knöpfe im Fenster darüber. */
/** Turm der Eule: Grummelzahlen je Person, Mut und die eigene Hand. */
function towerLines(game: GameMessage, view: TowerView): string[] {
  const { phase } = view;
  const me = game.yourSeat;
  if (phase.kind === 'grade') return ['Turm der Eule', 'In welcher Klasse bist du?'];
  if (phase.kind === 'reward') return [`Stockwerk ${view.floor + 1} von ${TOWER_FLOORS.length} geschafft`, 'Eine neue Karte?'];
  if (phase.kind === 'over') return [view.outcome === 'won' ? 'Die Eule lacht mit!' : 'Der Mut ist aufgebraucht.'];
  const { fight } = phase;
  const hand = me === null ? [] : (fight.fighters[me]?.hand ?? []);
  return [
    `Stockwerk ${view.floor + 1} von ${TOWER_FLOORS.length} · Runde ${fight.round}`,
    ...fight.foes.map((foe) => `${TOWER_FOES[foe.id].name}: ${foe.numbers.map((n, i) => `${name(game, i)} ${towerNumber(n)}`).join(', ')} · Lärm ${foe.noise}`),
    ...view.players.map((p, i) => `${name(game, i)}: Mut ${p.courage}/${p.maxCourage} · Tatendrang ${fight.fighters[i]!.energy}`),
    hand.length > 0 ? `Deine Hand: ${hand.map((c) => towerCard(c.card).text).join(', ')}` : '',
  ].filter(Boolean);
}

function dragonEggLines(game: GameMessage, view: RunView): string[] {
  const me = game.yourSeat;
  const { phase } = view;
  const row = view.position === null ? 0 : nodeById(view.map, view.position).row + 1;
  const act = (view.acts ?? 1) > 1 ? `Akt ${view.act} · ` : '';
  if (phase.kind === 'encounter') {
    const { encounter } = phase;
    const hand = me === null ? [] : (encounter.players[me]?.hand ?? []);
    return [
      `${act}Reihe ${row} von ${view.map.length} · Runde ${encounter.round}`,
      ...encounter.foes.map((foe, i) =>
        foe.grummel <= 0 ? `${foeName(encounter.foes, i)} lacht mit` : `${foeName(encounter.foes, i)}: Grummel ${foe.grummel} · ${intentText(foe)}`,
      ),
      ...encounter.players.map(
        (p, i) => `${name(game, i)}: Mut ${p.courage}/${p.maxCourage} · Tatendrang ${p.energy} · ${HEROES[p.hero].reserve.unit} ${p.honey}${p.out ? ' · setzt aus' : p.ready ? ' · fertig' : ''}`,
      ),
      hand.length > 0 ? `Deine Hand: ${hand.map((c) => `${cardDef(c.card).name} (${cardDef(c.card).cost})`).join(', ')}` : '',
    ].filter(Boolean);
  }
  const party = view.players.map((p, i) =>
    phase.kind === 'heroes' && !phase.done[i] ? `${name(game, i)}: wählt noch` : `${name(game, i)}: ${HEROES[p.hero].name} · Mut ${p.courage}/${p.maxCourage} · ${p.coins} Knappen`,
  );
  const title =
    phase.kind === 'over'
      ? view.outcome === 'won' ? 'Das Drachenei ist erreicht!' : 'Der Mut ist aufgebraucht.'
      : phase.kind === 'event'
        ? EVENTS[phase.event]!.text
        : { heroes: 'Wer geht mit? Jede Person wählt einen Helden.', map: 'Wohin? Die Mehrheit entscheidet.', reward: 'Eine neue Karte?', treasure: 'Ein Schatz', campfire: 'Lagerfeuer', merchant: 'Die Händlerin' }[phase.kind];
  const here = view.position === null ? `${act}Am Anfang des Weges` : `${act}Reihe ${row} von ${view.map.length}: ${NODE_NAMES[nodeById(view.map, view.position).type]}`;
  return [here, title, ...party];
}

function rawTafelLines(game: GameMessage): string[] {
  const view = (game.view ?? {}) as Record<string, unknown>;
  const me = game.yourSeat;
  // „Mit Fragen“ (#2216): die eigene offene Frage, darunter die Tafel des Grundspiels.
  if (isQuizHullId(game.gameId)) {
    const { inner, quiz } = view as unknown as { inner: unknown; quiz?: { typed?: boolean; current?: ({ question: string; image?: string; options: string[] } | null)[] } };
    const q = me === null ? null : quiz?.current?.[me];
    const asked = q ? [q.question, ...signImageLines(q.image), ...q.options.map((o, i) => `${String.fromCharCode(65 + i)}: ${o}`)] : [];
    return [...asked, ...rawTafelLines({ ...game, gameId: baseGameId(game.gameId), view: inner, legalMoves: [] })];
  }
  switch (game.gameId) {
    case 'button-quiz':
    case 'knowledge-wheel':
    case 'team-relay': {
      const v = view as { questions?: ({ text: string; image?: string; options: string[] } | null)[]; round?: number; question?: { text: string; image?: string; options: string[] } | null; pool?: ({ text: string; image?: string; options: string[] } | null)[] };
      const q = v.question ?? v.questions?.[v.round ?? 0] ?? v.pool?.find((entry) => entry !== null);
      return [q?.text ?? '', ...signImageLines(q?.image), ...(q?.options.map((o, i) => `${String.fromCharCode(65 + i)}: ${o}`) ?? []), ...scoreLine(game, view)].filter(Boolean);
    }
    case 'dragon-egg': {
      if (isTower(view)) return towerLines(game, view as unknown as TowerView);
      // Aufladen: die offene Aufgabe zuerst, die Antworten wie bei den Knöpfen nummeriert.
      const open = (view as { charge?: { seats: { current: { question: string; options: string[] } | null }[] } }).charge?.seats[game.yourSeat ?? -1]?.current;
      const asked = open ? [`Aufgabe: ${mathToPlain(open.question)}`, ...open.options.map((o, i) => `${i + 1}: ${mathToPlain(o)}`)] : [];
      return [...asked, ...dragonEggLines(game, view as unknown as RunView)];
    }
    case 'tafelrunde': {
      const v = view as { phase: string; round: number; ranking: number[]; players: { courage: number; level: number; place: number | null }[]; own: { gold: number; level: number; fieldCount: number; fieldMax: number; question: { question: string; options: string[] } | null } | null; carousel: { order: number[]; turn: number } | null };
      const phase = v.phase === 'pick' ? 'Spielleiter wählen' : v.phase === 'plan' ? `Runde ${v.round}: Planen` : v.phase === 'fight' ? `Runde ${v.round}: Wettstreit` : v.phase === 'augment' ? `Verstärkung vor Runde ${v.round + 1}` : v.phase === 'carousel' ? `Karussell vor Runde ${v.round + 1}` : 'Entschieden';
      return [
        phase,
        ...(v.phase === 'carousel' && v.carousel ? [`${name(game, v.carousel.order[v.carousel.turn]!)} wählt`] : []),
        ...(v.own ? [`Mutscheln ${v.own.gold} · Stufe ${v.own.level} · Feld ${v.own.fieldCount}/${v.own.fieldMax}`] : []),
        ...(v.own?.question ? [`Lernfrage: ${mathToPlain(v.own.question.question)}`, ...v.own.question.options.map((o, i) => `${'ABCD'[i]}: ${mathToPlain(o)}`)] : []),
        ...v.ranking.map((seat, i) => {
          const p = v.players[seat]!;
          return `${i + 1}. ${name(game, seat)}: ${p.place === null ? `Mut ${p.courage}` : `Platz ${p.place}`}`;
        }),
      ];
    }
    case 'quartett': {
      const v = view as { set: string; mode: string; stacks: { card: string | null }[][]; hands: (string | null)[][]; middle: string[] };
      const set = QUARTETT_SETS[v.set];
      if (v.mode === 'trump') {
        const top = me === null ? null : (v.stacks[me]?.[0]?.card ?? null);
        const card = set?.cards.find((c) => c.id === top);
        const lines = [`Deine Karten: ${me === null ? 0 : (v.stacks[me]?.length ?? 0)}${v.middle.length ? ` · Mitte: ${v.middle.length}` : ''}`];
        if (card && set) {
          lines.push(`${card.emoji} ${card.name} (${card.id})`);
          for (const p of set.properties) lines.push(`${p.label}: ${number(card.values[p.id] ?? 0)} ${p.unit}`);
        }
        return lines;
      }
      const hand = me === null ? [] : (v.hands[me] ?? []).filter((c): c is string => c !== null);
      return [`Deine Karten (${hand.length}):`, ...chunk(hand.map((id) => set?.cards.find((c) => c.id === id)?.name ?? id), 3).map((row) => row.join(', '))];
    }
    case 'turnip-patch': {
      // Felder 1 … 26, 27 ist die Rübe, -1 ein Hase im Loch (Drehrübe).
      const v = view as { hares: number[][]; card: number | null; turn: number; variant?: string; turned?: number };
      return [
        ...v.hares.map((h, s) => `${name(game, s)}: Hasen auf ${h.map((f) => (f === 0 ? 'Start' : f < 0 ? 'im Loch' : f >= 27 ? 'Rübe' : f)).join(', ')}`),
        v.card ? `Gezogen: ${v.card}` : '',
      ].filter(Boolean);
    }
    case 'whisper-wood': {
      // Nur aus der Sicht: Was man selbst gesehen hat, steht in `trees` (sonst null). Gezeigt wird es nur
      // mit Merkzettel – sonst ist es ein Merkspiel.
      const v = view as { wishes: string[]; cards: string[][]; trees: (string | null)[]; found: boolean[]; memo: boolean; dice: number[] | null; left: number[] };
      const items: Record<string, string> = { crown: 'Krone', key: 'Schlüssel', lute: 'Laute', wand: 'Zauberstab', spoon: 'Kochlöffel', glasses: 'Brille', bell: 'Glocke', spyglass: 'Fernrohr', quill: 'Schreibfeder', lantern: 'Laterne', ring: 'Ring', musicbox: 'Spieluhr', honey: 'Honigtopf' };
      const seen = v.trees.flatMap((item, t) => (v.memo && item && !v.found[t] ? [`${t + 1}: ${items[item] ?? item}`] : []));
      return [
        `Gesucht: ${items[v.wishes[0] ?? ''] ?? '–'} · noch ${v.wishes.length} Wunschkarten`,
        ...v.cards.map((c, s) => `${name(game, s)}: ${c.length} Karten`),
        v.dice ? `Würfel: ${v.dice.join(' und ')}${v.left.length ? ` · offen: ${v.left.join(', ')}` : ''}` : '',
        seen.length ? `Gesehen: ${seen.join(', ')}` : '',
      ].filter(Boolean);
    }
    case 'mole-tunnels': {
      const v = view as { harvested: number[]; options: { goal: number }; phase: 'push' | 'walk'; turn: number };
      return [
        ...v.harvested.map((n, s) => `${name(game, s)}: ${n} von ${v.options.goal} Rüben`),
        `${name(game, v.turn)}: ${v.phase === 'push' ? 'Teil einschieben' : 'laufen'}`,
      ];
    }
    case 'market-stalls': {
      const v = view as { day: number; days: number; stands: number[][]; hands: number[][]; pantries: number[][] };
      return [
        `Tag ${v.day} von ${v.days}`,
        ...v.stands.map((s, i) => `Stand ${i + 1}: ${s.join(', ') || '–'}`),
        `Deine Hand: ${me === null ? '' : (v.hands[me] ?? []).filter((c) => c > 0).join(', ')}`,
        ...v.pantries.map((p, s) => `${name(game, s)}: ${p.length} Karten in der Vorratskammer`),
      ];
    }
    case 'ligretto': {
      const v = view as { center: { id: number; suit: string; cards: { value: number }[] }[]; players: { ligrettoCount: number; row: { suit: string; value: number }[]; talonTop: { suit: string; value: number } | null }[] };
      const mine = me === null ? undefined : v.players[me];
      return [
        `Mitte: ${v.center.map((p) => `${p.id + 1}: ${SUITS[p.suit] ?? p.suit} ${p.cards[p.cards.length - 1]?.value ?? ''}`).join(' · ') || 'noch leer'}`,
        mine ? `Deine Reihe: ${mine.row.map((c) => `${SUITS[c.suit] ?? c.suit} ${c.value}`).join(', ')}` : '',
        mine ? `Talon: ${mine.talonTop ? `${SUITS[mine.talonTop.suit] ?? ''} ${mine.talonTop.value}` : '–'} · Kartenblitz-Stapel: ${mine.ligrettoCount}` : '',
        ...v.players.map((p, s) => (s === me ? '' : `${name(game, s)}: noch ${p.ligrettoCount}`)),
      ].filter(Boolean);
    }
    case 'marketplace': {
      const v = view as { round: number; rounds: number; players: { pos: number; cash: number; gone: boolean }[] };
      return [`Runde ${v.round + 1} von ${v.rounds}`, ...v.players.map((p, s) => `${name(game, s)}: ${p.cash} Taler, Feld ${p.pos + 1}${p.gone ? ' (ausgeschieden)' : ''}`)];
    }
    case 'drachenspiel': {
      const v = view as { players: { health: number; armor: number; mana: number; maxMana: number; handCount: number; board: unknown[]; deckCount: number }[] };
      return v.players.map((p, s) => `${name(game, s)}: ❤ ${p.health}${p.armor ? ` 🛡 ${p.armor}` : ''} · Mana ${p.mana}/${p.maxMana} · Hand ${p.handCount} · Feld ${p.board.length} · Stapel ${p.deckCount}`);
    }
    case 'wolves-sheep': {
      const v = view as { phase: string; day: number; roles: (string | null)[]; alive: boolean[] };
      const role = me === null ? null : v.roles[me];
      return [`${v.phase === 'night' ? 'Nacht' : 'Tag'} ${v.day}`, role ? `Deine Rolle: ${ROLES[role] ?? role}` : '', `Noch im Spiel: ${v.alive.map((a, s) => (a ? name(game, s) : '')).filter(Boolean).join(', ')}`].filter(Boolean);
    }
    case 'bible-quiz': {
      const v = view as { currentRound: number; totalRounds: number; currentQuestion: { category: string; emojis: string; prompt?: string; image?: string; shuffledOptions: string[] } | null; scores: number[] };
      const q = v.currentQuestion;
      return [`Frage ${v.currentRound} von ${v.totalRounds}${q ? ` · ${q.category}` : ''}`, q ? q.emojis : '', q?.prompt ?? '', ...signImageLines(q?.image), ...(q?.shuffledOptions.map((o, i) => `${String.fromCharCode(65 + i)}: ${o}`) ?? []), ...scoreLine(game, view)].filter(Boolean);
    }
    case 'who-has': {
      const v = view as { current: string | null; chain: unknown[]; total: number; hand: { answer: string }[] };
      return [`Karte ${Math.min(v.chain.length + 1, v.total)} von ${v.total}`, v.current ? `Wer hat ${v.current}?` : 'Geschafft!', ...v.hand.map((c) => `Ich habe ${c.answer}`)];
    }
    case 'tower-climb': {
      const v = view as {
        flood: { stones: number; perFloor: number; water: number } | null;
        climb: { summit: number } | null;
        climbers: { seat: number; plays: boolean; height: number; camp: number; question: { prompt: string; choices: string[] } | null }[];
      };
      const mine = me === null ? undefined : v.climbers[me];
      const head = v.flood
        ? `Turm: ${Math.floor(v.flood.stones / v.flood.perFloor)} Stockwerke · Wasser ${(v.flood.water / 1000).toFixed(1).replace('.', ',')}`
        : `Gipfel ${v.climb?.summit ?? ''}${mine ? ` · deine Höhe ${mine.height}, Lager ${mine.camp}` : ''}`;
      const q = mine?.question;
      return [head, q ? q.prompt : '', ...(q?.choices.map((o, i) => `${String.fromCharCode(65 + i)}: ${o}`) ?? [])].filter(Boolean);
    }
    case 'treasure-ladder': {
      const v = view as {
        stage: number;
        phase: string;
        question: { prompt: string; options: string[] };
        removed?: number[];
        mode?: string;
        lanes?: { outcome: string | null; locked: boolean; winnings: number; seats: number[] }[];
        shared?: { removed: number[] } | null;
        viewer?: number | null;
      };
      const lane = v.lanes?.find((l) => me !== null && l.seats.includes(me));
      const removed = v.shared?.removed ?? (lane as { help?: { removed: number[] } } | undefined)?.help?.removed ?? v.removed ?? [];
      const dabei = v.lanes?.filter((l) => l.outcome === null).length;
      return [
        `Stufe ${v.stage} von 15${dabei === undefined ? '' : ` · ${dabei} von ${v.lanes!.length} noch dabei`}`,
        v.question.prompt,
        ...v.question.options.flatMap((o, i) => (removed.includes(i) ? [] : [`${String.fromCharCode(65 + i)}: ${o}`])),
        ...(lane && lane.outcome !== null ? [`Ausgestiegen oder gefallen: ${lane.winnings} Taler gesichert`] : []),
      ].filter(Boolean);
    }
    case 'hangman': {
      const v = view as { boards: { maskedWord: string; wrongLetters: string[]; mistakes: number }[]; maxMistakes: number };
      return v.boards.flatMap((b) => [b.maskedWord.split('').join(' '), `Fehler: ${b.mistakes} von ${v.maxMistakes}${b.wrongLetters.length ? ` (${b.wrongLetters.join(', ')})` : ''}`]);
    }
    case 'bingo': {
      const v = view as { size: number; cards: (number | string | null)[][]; marks: boolean[][]; lastCall: number | string | null; drawn: number };
      const card = me === null ? [] : (v.cards[me] ?? []);
      const marks = me === null ? [] : (v.marks[me] ?? []);
      const rows = Array.from({ length: v.size }, (_, r) => card.slice(r * v.size, r * v.size + v.size).map((c, k) => (marks[r * v.size + k] ? `[${c ?? '★'}]` : String(c ?? '★'))).join('  '));
      return [`Gerufen: ${v.lastCall ?? '–'} (${v.drawn} gezogen)`, ...rows];
    }
    case 'word-salad': {
      const v = view as { currentDisplay: string; currentHint: string; players: { foundWords: string[]; score: number }[] };
      const mine = me === null ? undefined : v.players[me];
      return [`${v.currentDisplay} – ${v.currentHint}`, mine ? `Gefunden: ${mine.foundWords.join(', ') || '–'}` : '', ...v.players.map((p, s) => `${name(game, s)}: ${p.score} Punkte`)].filter(Boolean);
    }
    case 'majority':
    case 'estimate':
    case 'timeline': {
      const v = view as { questions: ({ text?: string; title?: string; options?: string[] } | null)[]; round: number; phase: string };
      const q = v.questions[v.round];
      return [`Runde ${v.round + 1} von ${v.questions.length}`, q?.text ?? q?.title ?? '', ...(game.gameId === 'majority' ? (q?.options ?? []) : []), ...scoreLine(game, view)].filter(Boolean);
    }
  }
  const lines: string[] = [];
  if (typeof view.round === 'number' && typeof view.totalRounds === 'number') lines.push(`Runde ${view.round + 1} von ${view.totalRounds}`);
  return [...lines, ...scoreLine(game, view)];
}

const SUITS: Record<string, string> = { red: 'Rot', yellow: 'Gelb', green: 'Grün', blue: 'Blau' };
const ROLES: Record<string, string> = { wolf: 'Wolf', sheep: 'Schaf', examiner: 'Prüfer', shepherd: 'Hirte', hound: 'Hütehund', binder: 'Bandstifter', lamb: 'Lamm', stray: 'Zugelaufenes Schaf', leader: 'Leithammel' };

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
