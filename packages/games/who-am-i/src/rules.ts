import {
  Rng,
  decodeLearnOption,
  isTextImage,
  learnOptionSpec,
  OWN_WORDS_OPTION_ID,
  ownWordsOptionSpec,
  parseOwnWords,
  type ProfileItem,
  type TermItem,
  castBallot,
  cleanEntry,
  findWord,
  isValidBallot,
  openVote,
  voteComplete,
  voteView,
  voteWinner,
  type Actor,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type SeatId,
  type TimePresets,
  type VoteBox,
} from '@brett-und-blatt/engine';
import { packById, termOf, truthOf, type WhoPack, type WhoQuestion, type WhoTerm } from './catalog';

export type WhoMode = 'catalog' | 'free';
/** `ready` und `run`: nur in der Zeitrunde. */
export type WhoPhase = 'ask' | 'answer' | 'ready' | 'run' | 'done';

export interface TimeLogEntry {
  seat: SeatId;
  term: string;
  ok: boolean;
}

/** Zeitrunde (#2346): Jeder rät einmal so viele Begriffe wie möglich, die anderen sehen sie und helfen. */
export interface TimeRound {
  seconds: number;
  /** Je Platz ein gemischter Stapel hintereinander; die Sicht enthält nur die gespielten. */
  deck: string[];
  pos: number;
  /** Nummer der Runde (0 = erste). */
  round: number;
  log: TimeLogEntry[];
  /** So oft hat ein Bot beim aktuellen Begriff gewartet. */
  waits: number;
}

/** Antworten: 0 = Ja, 1 = Nein, 2 = Vielleicht. */
export type Answer = 0 | 1 | 2;
export const YES = 0;
export const NO = 1;
export const MAYBE = 2;

export type HistoryEntry =
  /** `question` null: laut gestellte Frage (freier Modus). */
  | { kind: 'ask'; question: string | null; answer: Answer }
  /** `term` null: per Eingabe geraten und falsch – der Text wird nicht gespeichert. */
  | { kind: 'guess'; term: string | null; correct: boolean }
  | { kind: 'pass' };

export interface WhoState {
  seats: number;
  packId: string;
  mode: WhoMode;
  maxTurns: number;
  /** Begriff je Platz; der eigene ist in der Sicht null, bis er erraten ist. */
  terms: (string | null)[];
  solved: boolean[];
  scores: number[];
  turnsTaken: number[];
  turn: SeatId;
  asksThisTurn: number;
  phase: WhoPhase;
  /** Freier Modus: Die anderen beantworten gerade eine Frage. */
  pending: { question: string | null; vote: VoteBox } | null;
  history: HistoryEntry[][];
  /** Reihenfolge, in der Plätze ihren Begriff erraten haben. */
  solveOrder: SeatId[];
  /**
   * Eigener Lernstoff (#795): das Paket dieser Partie, auch in der Sicht (wie der mitgelieferte Katalog); geheim bleibt nur der eigene
   * Begriff. Die Begriffe tragen die Kennung ihrer Karteikarte als `id`.
   */
  ownPack?: WhoPack;
  time?: TimeRound;
  /** Die Begriffe wurden beim Aufbau eingetippt (#2346): In der Sicht stehen nur die, die man sehen darf. */
  ownList?: true;
}

/** So viele Begriffe braucht eigener Stoff mindestens (wie die mitgelieferten Pakete). */
export const WHO_LEARN_MIN = 10;

const fmtNumber = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ','));

/** Emoji stehen als Zeichen beim Begriff; Zeichnungen und Bilddateien zeigt die Oberfläche als Bild. */
const pictureOf = (image: string | undefined): { emoji: string; image?: string } => (!image ? { emoji: '' } : isTextImage(image) ? { emoji: image } : { emoji: '', image });

/**
 * Eigener Stoff als Paket: Bei Begriffen sind ihre Hinweise die Fragen mit der Antwort „Ja“ (wie im mitgelieferten Katalog). Bei
 * Steckbriefen entstehen Ja/Nein-Fragen aus den Werten („Gewicht: mehr als 190 kg?“ an der Mitte aller Werte) und aus der Gruppe.
 */
export function whoPackFromLearn(items: readonly (TermItem | ProfileItem)[], name: string): WhoPack | null {
  const questions: WhoQuestion[] = [];
  const idOf = new Map<string, string>();
  const ask = (text: string): string => {
    let id = idOf.get(text);
    if (!id) {
      id = `f${questions.length + 1}`;
      idOf.set(text, id);
      questions.push({ id, text });
    }
    return id;
  };
  const profiles = items.filter((i): i is ProfileItem => i.kind === 'profile');
  const cut = new Map<string, { at: number; unit: string }>();
  for (const label of new Set(profiles.flatMap((p) => p.values.map((v) => v.label)))) {
    const values = profiles.flatMap((p) => p.values.filter((v) => v.label === label)).map((v) => v.value).sort((a, b) => a - b);
    if (new Set(values).size < 2) continue;
    const at = values[Math.floor((values.length - 1) / 2)]!;
    cut.set(label, { at, unit: profiles.flatMap((p) => p.values).find((v) => v.label === label)?.unit ?? '' });
  }
  const terms: WhoTerm[] = items.flatMap((item): WhoTerm[] => {
    if (item.kind === 'term') {
      const yes = item.hints.map((h) => ask(h.endsWith('?') ? h : `${h}?`));
      return yes.length ? [{ id: item.id, name: item.term, ...pictureOf(item.image), yes, ...(item.aliases?.length ? { aliases: item.aliases } : {}) }] : [];
    }
    const yes: string[] = [];
    if (item.group) yes.push(ask(`Gehöre ich zu „${item.group}“?`));
    for (const v of item.values) {
      const c = cut.get(v.label);
      if (!c) continue;
      const id = ask(`${v.label}: mehr als ${fmtNumber(c.at)}${c.unit ? ` ${c.unit}` : ''}?`);
      if (v.value > c.at) yes.push(id);
    }
    return [{ id: item.id, name: item.name, ...pictureOf(item.image), yes }];
  });
  // Gruppenfragen auch für Steckbriefe anderer Gruppen (Antwort Nein) – stehen schon in `questions`.
  return terms.length >= WHO_LEARN_MIN && questions.length >= 3 ? { id: 'lern', name, questions, terms } : null;
}

export type WhoMove =
  | { type: 'ask'; question: string }
  | { type: 'askAloud' }
  | { type: 'guess'; term: string }
  | { type: 'guessText'; text: string }
  | { type: 'pass' }
  | { type: 'answer'; value: Answer | null }
  /** Zeitrunde: starten, erraten, nächster Begriff, Zeit um (Spielleitung), Warten (nur Bots). */
  | { type: 'start' }
  | { type: 'correct' }
  | { type: 'skip' }
  | { type: 'timeUp' }
  | { type: 'botWait' };

/** So oft wartet ein helfender Bot, bevor er zum nächsten Begriff wechselt. */
export const BOT_WAITS = 4;

/** Nach so vielen Fragen mit „Ja“ in Folge ist trotzdem der Nächste dran. */
export const MAX_ASKS_PER_TURN = 3;

export const options: OptionSpec[] = [
  {
    id: 'pack',
    label: 'Begriffe',
    default: 'tiere',
    choices: [
      { value: 'tiere', label: 'Tiere' },
      { value: 'berufe', label: 'Berufe' },
      { value: 'bibel', label: 'Personen der Bibel' },
    ],
  },
  {
    id: 'timeRound',
    label: 'Zeitrunde',
    description: 'Jeder errät reihum so viele Begriffe wie möglich gegen die Uhr, die anderen helfen. Danach ein Rückblick.',
    default: 'off',
    choices: [{ value: 'off', label: 'aus' }, ...['30', '60', '90', '120'].map((value) => ({ value, label: `${value} Sekunden` }))],
  },
  {
    id: 'mode',
    label: 'Fragen',
    when: { timeRound: ['off'] },
    default: 'catalog',
    choices: [
      { value: 'catalog', label: 'Fragenkatalog (das Spiel antwortet, Bots spielen mit)' },
      { value: 'free', label: 'Frei (laut fragen, die anderen antworten)' },
    ],
  },
  {
    id: 'turns',
    label: 'Züge je Spieler',
    when: { timeRound: ['off'] },
    default: '12',
    choices: [
      { value: '8', label: '8 (kurz)' },
      { value: '12', label: '12' },
      { value: '20', label: '20 (lang)' },
    ],
  },
  // Eigener Lernstoff (#795): Begriffe mit Hinweisen oder Steckbriefe.
  learnOptionSpec(['term', 'profile'], WHO_LEARN_MIN),
  // Schnelleingabe (#2346): eigene Begriffe, immer im freien Modus (keine Katalogfragen).
  ownWordsOptionSpec({ min: WHO_LEARN_MIN, label: 'Eigene Begriffe', hint: `Ein Begriff je Zeile, mindestens ${WHO_LEARN_MIN}. Gefragt wird dann frei.` }),
];

/** In der Zeitrunde läuft nur die Rundenuhr, keine Zugzeit. */
export const timePresetsFor = (opts: Options): TimePresets => (opts.timeRound && opts.timeRound !== 'off' ? { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } } : timePresets);

export const systemDelayMs = (state: WhoState): number => (state.time && state.phase === 'run' ? state.time.seconds * 1000 : 0);
export const systemTimerKey = (state: WhoState): string => `${state.phase}:${state.time?.round ?? 0}`;

/** Wer in der Zeitrunde den Begriff hochhält (und am gemeinsamen Gerät in der Hand hat). */
export const holderOf = (state: WhoState): SeatId => (state.turn + 1) % state.seats;

export const timePresets: TimePresets = {
  relaxed: { kind: 'none' },
  normal: { kind: 'perMove', moveMs: 45_000, bankMs: 60_000 },
  fast: { kind: 'perMove', moveMs: 20_000, bankMs: 30_000 },
};

export function packOf(state: WhoState): WhoPack {
  return state.ownPack ?? packById(state.packId);
}

export function setup(seats: number, opts: Options, seed: string): WhoState {
  const rng = Rng.fromSeed(seed, 'wer-bin-ich');
  const typed = parseOwnWords(opts[OWN_WORDS_OPTION_ID]);
  const typedPack: WhoPack | null =
    typed.length >= WHO_LEARN_MIN ? { id: 'eigene', name: 'Eigene Begriffe', questions: [], terms: typed.map((name, i) => ({ id: `w${i + 1}`, name, emoji: '', yes: [] })) } : null;
  const decoded = typedPack ? null : decodeLearnOption(opts.lern, WHO_LEARN_MIN);
  const ownPack = typedPack ?? (decoded && (decoded.kind === 'term' || decoded.kind === 'profile') ? whoPackFromLearn(decoded.items as (TermItem | ProfileItem)[], decoded.name) : null);
  const pack = ownPack && ownPack.terms.length >= seats ? ownPack : packById(opts.pack ?? 'tiere');
  const ids = pack.terms.map((t) => t.id);
  const seconds = [30, 60, 90, 120].find((n) => String(n) === opts.timeRound);
  const shuffled = rng.shuffle(ids);
  const terms: (string | null)[] = seconds ? Array.from({ length: seats }, () => null) : shuffled.slice(0, seats);
  const time: TimeRound | null = seconds ? { seconds, deck: [shuffled, ...Array.from({ length: seats - 1 }, () => rng.shuffle(ids))].flat(), pos: 0, round: 0, log: [], waits: 0 } : null;
  const maxTurns = [8, 12, 20].includes(Number(opts.turns)) ? Number(opts.turns) : 12;
  return {
    ...(pack === ownPack ? { ownPack } : {}),
    seats,
    packId: pack.id,
    mode: opts.mode === 'free' || pack === typedPack ? 'free' : 'catalog',
    maxTurns,
    terms,
    solved: Array.from({ length: seats }, () => false),
    scores: Array.from({ length: seats }, () => 0),
    turnsTaken: Array.from({ length: seats }, () => 0),
    turn: rng.int(seats),
    asksThisTurn: 0,
    phase: time ? 'ready' : 'ask',
    pending: null,
    history: Array.from({ length: seats }, () => []),
    solveOrder: [],
    ...(time ? { time } : {}),
    ...(pack === typedPack ? { ownList: true as const } : {}),
  };
}

/** Alle außer dem Ratenden, wer hochhält zuerst (am gemeinsamen Gerät bekommt die Person es). */
const helpers = (state: WhoState): SeatId[] => Array.from({ length: state.seats - 1 }, (_, i) => (holderOf(state) + i) % state.seats);

export function currentPlayers(state: WhoState): Actor[] {
  if (state.phase === 'ready') return [holderOf(state), state.turn];
  if (state.phase === 'run') return [...helpers(state), state.turn, 'system'];
  if (state.phase === 'ask') return [state.turn];
  if (state.phase === 'answer' && state.pending) return state.pending.vote.voters.filter((s) => state.pending!.vote.ballots[s] === null);
  return [];
}

/** Fragen, die dieser Platz noch nicht gestellt hat. */
export function openQuestions(state: WhoState, seat: SeatId): string[] {
  const asked = new Set(state.history[seat]!.flatMap((h) => (h.kind === 'ask' && h.question ? [h.question] : [])));
  return packOf(state).questions.map((q) => q.id).filter((q) => !asked.has(q));
}

export function isLegal(state: WhoState, actor: Actor, move: WhoMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if (actor === 'system') return state.phase === 'run' && move.type === 'timeUp';
  if (typeof actor !== 'number') return false;
  if (state.phase === 'ready') return move.type === 'start' && (actor === state.turn || actor === holderOf(state));
  if (state.phase === 'run') {
    if (move.type === 'skip') return actor >= 0 && actor < state.seats;
    if (actor === state.turn) return move.type === 'guessText' && typeof move.text === 'string' && cleanEntry(move.text) === move.text;
    return actor >= 0 && actor < state.seats && (move.type === 'correct' || move.type === 'botWait');
  }
  const pack = packOf(state);
  if (state.phase === 'ask') {
    if (actor !== state.turn) return false;
    switch (move.type) {
      case 'ask':
        return openQuestions(state, actor).includes(move.question);
      case 'askAloud':
        return state.mode === 'free';
      case 'guess':
        return state.mode === 'catalog' && pack.terms.some((t) => t.id === move.term);
      case 'guessText':
        return state.mode === 'free' && typeof move.text === 'string' && cleanEntry(move.text) === move.text;
      case 'pass':
        return true;
      default:
        return false;
    }
  }
  if (state.phase === 'answer' && state.pending && move.type === 'answer') {
    return isValidBallot(state.pending.vote, actor, [move.value]);
  }
  return false;
}

export function legalMoves(state: WhoState, actor: Actor): WhoMove[] {
  if (actor === 'system') return state.phase === 'run' ? [{ type: 'timeUp' }] : [];
  if (typeof actor !== 'number') return [];
  if (state.phase === 'ready') return actor === state.turn || actor === holderOf(state) ? [{ type: 'start' }] : [];
  if (state.phase === 'run') {
    if (actor !== state.turn) return [{ type: 'correct' }, { type: 'skip' }, { type: 'botWait' }];
    return [{ type: 'skip' }, ...examples(state, actor).map((text): WhoMove => ({ type: 'guessText', text }))];
  }
  if (state.phase === 'ask' && actor === state.turn) {
    const moves: WhoMove[] = openQuestions(state, actor).map((question) => ({ type: 'ask', question }));
    if (state.mode === 'free') {
      moves.push({ type: 'askAloud' });
      for (const text of examples(state, actor)) moves.push({ type: 'guessText', text });
    } else {
      for (const term of packOf(state).terms) moves.push({ type: 'guess', term: term.id });
    }
    moves.push({ type: 'pass' });
    return moves;
  }
  if (state.phase === 'answer' && state.pending && state.pending.vote.voters.includes(actor) && state.pending.vote.ballots[actor] === null) {
    return [YES, NO, MAYBE, null].map((value) => ({ type: 'answer', value: value as Answer | null }));
  }
  return [];
}

/**
 * Beispiele für die Eingabe. Die erlaubten Züge gehen an den Ratenden: nie der eigene Begriff der Zeitrunde, und von
 * eingetippten Begriffen nur, was er ohnehin sieht.
 */
function examples(state: WhoState, actor: SeatId): string[] {
  const pack = packOf(state);
  const own = state.terms[actor] ?? null;
  const seen = state.ownList ? new Set([...state.terms.filter((_, s) => s !== actor), ...(state.time?.deck.slice(0, state.time.pos) ?? [])]) : null;
  const usable = pack.terms.filter((t) => (seen ? seen.has(t.id) && t.id !== own : !state.time || t.id !== own));
  return [...new Set(usable.map((t) => t.name))].filter((name) => cleanEntry(name) === name).slice(0, 3);
}

/** Zeitrunde: Begriff abhaken und den nächsten zeigen; ist der Stapel der Runde leer, ist sie zu Ende. */
function nextTerm(state: WhoState, ok: boolean, events: GameEvent[]): WhoState {
  const time = state.time!;
  const seat = state.turn;
  const term = state.terms[seat]!;
  events.push(ok ? { type: 'solved', seat, term, points: 1 } : { type: 'passed', seat });
  const next: WhoState = {
    ...state,
    scores: state.scores.map((s, i) => (ok && i === seat ? s + 1 : s)),
    time: { ...time, pos: time.pos + 1, waits: 0, log: [...time.log, { seat, term, ok }] },
  };
  const length = packOf(state).terms.length;
  if (next.time!.pos >= (time.round + 1) * length) return endRound(next, events);
  return { ...next, terms: next.terms.map((t, s) => (s === seat ? next.time!.deck[next.time!.pos]! : t)) };
}

function endRound(state: WhoState, events: GameEvent[]): WhoState {
  const time = state.time!;
  const round = time.round + 1;
  const length = packOf(state).terms.length;
  const next: WhoState = { ...state, terms: state.terms.map(() => null), time: { ...time, round, pos: round * length, waits: 0 } };
  if (round >= state.seats) {
    events.push({ type: 'gameOver' });
    // Der Stapel bleibt an seiner Stelle: Im Rückblick zählt das Protokoll.
    return { ...next, time: { ...next.time!, pos: time.pos }, phase: 'done' };
  }
  const turn = (state.turn + 1) % state.seats;
  events.push({ type: 'nextTurn', seat: turn });
  return { ...next, turn, phase: 'ready' };
}

/** Nächster Platz, der noch rät und Züge übrig hat – oder null, wenn alle fertig sind. */
function nextSeat(state: WhoState, from: SeatId): SeatId | null {
  for (let i = 1; i <= state.seats; i++) {
    const seat = (from + i) % state.seats;
    if (!state.solved[seat] && state.turnsTaken[seat]! < state.maxTurns) return seat;
  }
  return null;
}

function endTurn(state: WhoState, events: GameEvent[]): WhoState {
  const turnsTaken = state.turnsTaken.map((n, s) => (s === state.turn ? n + 1 : n));
  const after: WhoState = { ...state, turnsTaken, asksThisTurn: 0, phase: 'ask', pending: null };
  const next = nextSeat(after, state.turn);
  if (next === null) {
    events.push({ type: 'gameOver' });
    return { ...after, phase: 'done' };
  }
  events.push({ type: 'nextTurn', seat: next });
  return { ...after, turn: next };
}

function record(state: WhoState, seat: SeatId, entry: HistoryEntry): HistoryEntry[][] {
  return state.history.map((h, s) => (s === seat ? [...h, entry] : h));
}

/** Nach einer Antwort: Bei „Ja“ darf weitergefragt werden (höchstens dreimal), sonst ist der Nächste dran. */
function afterAnswer(state: WhoState, answer: Answer, question: string | null, events: GameEvent[]): WhoState {
  const seat = state.turn;
  const next: WhoState = { ...state, history: record(state, seat, { kind: 'ask', question, answer }), asksThisTurn: state.asksThisTurn + 1, pending: null, phase: 'ask' };
  events.push({ type: 'answered', seat, answer });
  if (answer === YES && next.asksThisTurn < MAX_ASKS_PER_TURN) return next;
  return endTurn(next, events);
}

function solve(state: WhoState, seat: SeatId, entry: HistoryEntry, events: GameEvent[]): WhoState {
  // Je früher, desto mehr: alle übrigen Züge plus einer.
  const points = state.maxTurns - state.turnsTaken[seat]!;
  const next: WhoState = {
    ...state,
    history: record(state, seat, entry),
    solved: state.solved.map((s, i) => s || i === seat),
    scores: state.scores.map((s, i) => (i === seat ? s + points : s)),
    solveOrder: [...state.solveOrder, seat],
  };
  events.push({ type: 'solved', seat, term: state.terms[seat], points });
  return endTurn(next, events);
}

export function applyMove(state: WhoState, actor: Actor, move: WhoMove): MoveResult<WhoState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug bei Wer bin ich?');
  const seat = actor as SeatId;
  const events: GameEvent[] = [];
  const pack = packOf(state);
  const own = termOf(pack, state.terms[seat] ?? null);

  if (state.phase === 'ready') {
    const terms = state.terms.map((t, s) => (s === state.turn ? state.time!.deck[state.time!.pos]! : t));
    events.push({ type: 'roundStarted', seat: state.turn });
    return { state: { ...state, terms, phase: 'run' }, events };
  }
  if (state.phase === 'run') {
    if (move.type === 'timeUp') {
      // Der offene Begriff steht im Rückblick als nicht erraten.
      events.push({ type: 'timeUp', seat: state.turn });
      return { state: endRound({ ...state, time: { ...state.time!, log: [...state.time!.log, { seat: state.turn, term: state.terms[state.turn]!, ok: false }] } }, events), events };
    }
    if (move.type === 'botWait') {
      const waits = state.time!.waits + 1;
      if (waits >= BOT_WAITS) return { state: nextTerm(state, false, events), events };
      return { state: { ...state, time: { ...state.time!, waits } }, events };
    }
    if (move.type === 'guessText') {
      const term = termOf(pack, state.terms[state.turn] ?? null);
      if (term && matchesTerm(move.text, term)) return { state: nextTerm(state, true, events), events };
      events.push({ type: 'wrongGuess', seat });
      return { state, events };
    }
    return { state: nextTerm(state, move.type === 'correct', events), events };
  }

  switch (move.type) {
    case 'ask': {
      if (state.mode === 'catalog') {
        const answer: Answer = own && truthOf(own, move.question) ? YES : NO;
        events.push({ type: 'asked', seat, question: move.question });
        return { state: afterAnswer(state, answer, move.question, events), events };
      }
      return { state: startAnswering(state, move.question, events), events };
    }
    case 'askAloud':
      return { state: startAnswering(state, null, events), events };
    case 'guess': {
      if (move.term === state.terms[seat]) return { state: solve(state, seat, { kind: 'guess', term: move.term, correct: true }, events), events };
      events.push({ type: 'wrongGuess', seat });
      return { state: endTurn({ ...state, history: record(state, seat, { kind: 'guess', term: move.term, correct: false }) }, events), events };
    }
    case 'guessText': {
      if (own && matchesTerm(move.text, own)) return { state: solve(state, seat, { kind: 'guess', term: own.id, correct: true }, events), events };
      events.push({ type: 'wrongGuess', seat });
      return { state: endTurn({ ...state, history: record(state, seat, { kind: 'guess', term: null, correct: false }) }, events), events };
    }
    case 'pass':
      events.push({ type: 'passed', seat });
      return { state: endTurn({ ...state, history: record(state, seat, { kind: 'pass' }) }, events), events };
    case 'answer': {
      const vote = castBallot(state.pending!.vote, seat, [move.value]);
      const next: WhoState = { ...state, pending: { ...state.pending!, vote } };
      events.push({ type: 'voted', seat });
      if (!voteComplete(vote)) return { state: next, events };
      // Mehrheit entscheidet; Gleichstand oder keine Stimme heißt „Vielleicht“.
      const answer = (voteWinner(vote, 0, MAYBE) ?? MAYBE) as Answer;
      return { state: afterAnswer(next, answer, state.pending!.question, events), events };
    }
    default:
      throw new Error('Unerlaubter Zug bei Wer bin ich?');
  }
}

function startAnswering(state: WhoState, question: string | null, events: GameEvent[]): WhoState {
  const voters = Array.from({ length: state.seats }, (_, s) => s).filter((s) => s !== state.turn);
  events.push({ type: 'asked', seat: state.turn, question });
  return { ...state, phase: 'answer', pending: { question, vote: openVote(state.seats, voters, { items: 1, choices: 3, secret: true }) } };
}

/** Passt der geratene Text zum Begriff (Name oder anderer Name, Tippfehler ab fünf Buchstaben erlaubt)? */
export function matchesTerm(text: string, term: WhoTerm): boolean {
  return findWord(text, [term.name, ...(term.aliases ?? [])]) !== null;
}

export function result(state: WhoState): Result | null {
  if (state.phase !== 'done') return null;
  const best = Math.max(...state.scores);
  if (best <= 0) return { kind: 'draw', reason: 'Niemand hat seinen Begriff erraten.' };
  return { kind: 'win', winners: state.scores.flatMap((s, seat) => (s === best ? [seat] : [])) };
}

export function playerView(state: WhoState, viewer: SeatId | 'spectator'): WhoState {
  const hideOwn = typeof viewer === 'number' && state.phase !== 'done' && !state.solved[viewer];
  const view: WhoState = {
    ...state,
    // Zuschauer sehen die Begriffe erst, wenn sie erraten sind: Sonst läse man den eigenen über ein zweites Fenster mit.
    terms: hideOwn ? state.terms.map((t, s) => (s === viewer ? null : t)) : viewer === 'spectator' && state.phase !== 'done' ? state.terms.map((t, s) => (state.solved[s] ? t : null)) : state.terms,
    pending: state.pending ? { ...state.pending, vote: voteView(state.pending.vote, viewer) } : null,
    ...(state.time ? { time: { ...state.time, deck: state.time.deck.slice(0, state.time.pos) } } : {}),
  };
  if (!state.ownList || state.phase === 'done') return view;
  // Eingetippte Begriffe: Namen nur für das, was man sehen darf.
  const seen = new Set<string | null>([...view.terms, ...(view.time?.deck ?? []), ...(view.time?.log.map((e) => e.term) ?? []), ...view.history.flat().flatMap((h) => (h.kind === 'guess' ? [h.term] : []))]);
  return { ...view, ownPack: { ...view.ownPack!, terms: view.ownPack!.terms.map((t) => (seen.has(t.id) ? t : { ...t, name: '?' })) } };
}

/**
 * Begriffe, die für diesen Platz noch in Frage kommen: nicht bei anderen vergeben, nicht schon
 * falsch geraten und passend zu allen Ja-/Nein-Antworten auf Katalogfragen.
 */
export function candidates(view: WhoState, seat: SeatId): WhoTerm[] {
  const pack = packOf(view);
  const taken = new Set(view.terms.filter((t, s): t is string => s !== seat && t !== null));
  const history = view.history[seat] ?? [];
  const wrong = new Set(history.flatMap((h) => (h.kind === 'guess' && !h.correct && h.term ? [h.term] : [])));
  return pack.terms.filter(
    (term) =>
      !taken.has(term.id) &&
      !wrong.has(term.id) &&
      history.every((h) => h.kind !== 'ask' || h.question === null || h.answer === MAYBE || truthOf(term, h.question) === (h.answer === YES)),
  );
}

export function sampleHidden(view: WhoState, seat: SeatId, rng: Rng): WhoState {
  if (view.time) {
    const ids = packOf(view).terms.map((t) => t.id);
    const guessing = view.phase === 'run' && view.turn === seat;
    const current = guessing ? rng.pick(ids.filter((id) => !view.time!.deck.slice(view.time!.round * ids.length).includes(id))) : view.phase === 'run' ? view.terms[view.turn]! : ids[0]!;
    const length = view.seats * ids.length;
    const rest = Array.from({ length: Math.max(0, length - view.time.deck.length - 1) }, (_, i) => ids[i % ids.length]!);
    const terms = guessing ? view.terms.map((t, s) => (s === seat ? current : t)) : view.terms;
    return { ...view, terms, time: { ...view.time, deck: [...view.time.deck, current, ...rest] } };
  }
  if (view.terms[seat] !== null) return view;
  const options = candidates(view, seat);
  const taken = new Set(view.terms.filter((t): t is string => t !== null));
  const fallback = packOf(view).terms.filter((t) => !taken.has(t.id));
  const pick = rng.pick(options.length > 0 ? options : fallback);
  return { ...view, terms: view.terms.map((t, s) => (s === seat ? pick.id : t)) };
}

/** Für den Karteikasten (#795): der eigene Begriff am Ende – erraten zählt als Gut, sonst Schwer. */
export function learningReport(state: WhoState, seat: SeatId): { row: string; sure: boolean }[] {
  const term = state.terms[seat];
  if (!state.ownPack || state.ownList || !term || state.phase !== 'done') return [];
  return [{ row: term, sure: state.solved[seat] ?? false }];
}

export function timeoutMove(state: WhoState, _seat: SeatId): WhoMove {
  if (state.phase === 'ready') return { type: 'start' };
  if (state.phase === 'run') return { type: 'skip' };
  return state.phase === 'answer' ? { type: 'answer', value: null } : { type: 'pass' };
}
