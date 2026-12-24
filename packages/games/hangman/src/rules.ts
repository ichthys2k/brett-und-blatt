import { OWN_WORDS_OPTION_ID, ownWordsOptionSpec, parseOwnWords, Rng, decodeLearnOption, learnOptionSpec, type Actor, type GameEvent, type MoveResult, type Options, type Result, type SeatId, type TermItem } from '@brett-und-blatt/engine';
import {
  ALPHABET,
  WORD_LISTS,
  isGuessableChar,
  isWordSolved,
  maskWord,
  normalizeWord,
  type HangmanCategory,
} from './words';

export type HangmanMode = 'coop' | 'race';
export type HangmanTheme = 'snowman' | 'flower' | 'gallows';

export interface WordSummary {
  round: number;
  displayWord: string;
  won: boolean;
  mistakes: number;
}

export interface WordBoardState {
  roundIndex: number;
  maskedWord: string;
  guessedLetters: string[];
  wrongLetters: string[];
  mistakes: number;
  wordsWon: number;
  done: boolean;
  lastWord: WordSummary | null;
}

export interface HangmanState {
  seats: number;
  category: HangmanCategory;
  mode: HangmanMode;
  theme: HangmanTheme;
  maxMistakes: number;
  totalRounds: number;
  /** Nur im Modus `coop`: wer gerade am Zug ist. */
  currentTurn: SeatId;
  /** Punkte je Sitzplatz. */
  scores: number[];
  /** Geheime normalisierte Wörter (in `playerView` leer). */
  secretWords: string[];
  /** Geheime Original-Schreibweise der Wörter (in `playerView` leer). */
  displayWords: string[];
  /** Im Modus `coop` genau 1 gemeinsames Brett (`boards[0]`), im Modus `race` 1 Brett je Sitzplatz. */
  boards: WordBoardState[];
  /**
   * Eigener Lernstoff (#795): Name des Stoffs, je Runde der Hinweis (die Sicht zeigt nur die schon erreichten Runden), die Karteikarte je
   * Runde und je gelöstes oder verlorenes Wort, wer es hatte.
   */
  own?: string;
  hints?: string[];
  rows?: string[];
  /** Bilder zu den Wörtern (eigener Stoff), wie `hints` nur bis zur erreichten Runde in der Sicht. */
  images?: string[];
  learned?: { row: string; seat: SeatId; won: boolean }[];
  /** Die Wörter wurden beim Aufbau eingetippt (#2346). */
  ownList?: true;
}

/** So viele Wörter braucht eigener Stoff mindestens (eine Partie hat 3 bis 5 Runden). */
export const HANGMAN_LEARN_MIN = 3;

/** Eigene Begriffe als Wörter mit Hinweis: nur Buchstaben, Leerzeichen und Bindestrich, 3 bis 24 Zeichen, mit Erklärung oder Hinweis. */
export function hangmanWordsFromLearn(items: readonly TermItem[]): { word: string; hint: string; row: string; image?: string }[] {
  return items.flatMap((item) => {
    const word = item.term.trim();
    const hint = item.explanation ?? item.hints[0] ?? '';
    const normalized = normalizeWord(word);
    const letters = [...normalized].filter(isGuessableChar).length;
    if (!hint || letters < 3 || word.length > 24 || ![...normalized].every((ch) => isGuessableChar(ch) || ch === ' ' || ch === '-')) return [];
    return [{ word, hint, row: item.id, ...(item.image ? { image: item.image } : {}) }];
  });
}

export const learnOption = learnOptionSpec(['term'], HANGMAN_LEARN_MIN);

/** Eigene Wörter (#2346): nur Buchstaben, Leerzeichen und Bindestrich, 2 bis 24 Zeichen. */
export function ownHangmanWords(value: unknown): string[] {
  return parseOwnWords(value, 24).filter((word) => {
    const normalized = normalizeWord(word);
    return [...normalized].filter(isGuessableChar).length >= 2 && [...normalized].every((ch) => isGuessableChar(ch) || ch === ' ' || ch === '-');
  });
}

export const ownOption = ownWordsOptionSpec({ min: 3, hint: 'Ein Wort je Zeile, mindestens 3 (Buchstaben, Leerzeichen, Bindestrich).', maxLength: 24, count: (value) => ownHangmanWords(value).length });

export type HangmanMove = {
  type: 'guess';
  letter: string;
};

function createInitialBoard(firstSecretWord: string): WordBoardState {
  return {
    roundIndex: 0,
    maskedWord: maskWord(firstSecretWord, []),
    guessedLetters: [],
    wrongLetters: [],
    mistakes: 0,
    wordsWon: 0,
    done: false,
    lastWord: null,
  };
}

export function setup(seats: number, options: Options, seed: string): HangmanState {
  const category: HangmanCategory = (['alltag', 'tiere', 'knifflig', 'mathe'] as const).find(
    (c) => c === options.category,
  ) ?? 'alltag';
  const mode: HangmanMode = options.mode === 'race' ? 'race' : 'coop';
  const theme: HangmanTheme = (['snowman', 'flower', 'gallows'] as const).find(
    (t) => t === options.theme,
  ) ?? 'snowman';
  const maxMistakes = [6, 8, 10].includes(Number(options.maxMistakes))
    ? Number(options.maxMistakes)
    : 8;
  const typed = ownHangmanWords(options[OWN_WORDS_OPTION_ID]);
  const typedList = typed.length >= 3 ? typed : null;
  const wanted = [3, 4, 5].includes(Number(options.rounds)) ? Number(options.rounds) : 3;
  const totalRounds = typedList ? Math.min(wanted, typedList.length) : wanted;

  const rng = Rng.fromSeed(seed, 'hangman-words');
  const decoded = typedList ? null : decodeLearnOption(options.lern, HANGMAN_LEARN_MIN);
  const ownWords = decoded?.kind === 'term' ? hangmanWordsFromLearn(decoded.items as TermItem[]) : [];
  const own = ownWords.length >= HANGMAN_LEARN_MIN ? rng.shuffle(ownWords).slice(0, totalRounds) : null;
  const pool = WORD_LISTS[category];
  const chosenDisplay = own ? own.map((w) => w.word) : rng.shuffle([...(typedList ?? pool)]).slice(0, totalRounds);
  const secretWords = chosenDisplay.map((w) => normalizeWord(w));
  const firstWord = secretWords[0] ?? 'SCHMETTERLING';

  const boardCount = mode === 'coop' ? 1 : seats;
  const boards = Array.from({ length: boardCount }, () => createInitialBoard(firstWord));

  return {
    seats,
    category,
    mode,
    theme,
    maxMistakes,
    totalRounds,
    currentTurn: 0,
    scores: new Array<number>(seats).fill(0),
    secretWords,
    displayWords: chosenDisplay,
    boards,
    ...(typedList ? { ownList: true as const } : {}),
    ...(own && decoded ? { own: decoded.name, hints: own.map((w) => w.hint), rows: own.map((w) => w.row), learned: [] } : {}),
    ...(own?.some((w) => w.image) ? { images: own.map((w) => w.image ?? '') } : {}),
  };
}

/** Das Bild zur Runde eines Bretts (eigener Stoff). */
export function imageOf(state: HangmanState, board: WordBoardState): string | undefined {
  return state.images?.[board.roundIndex] || undefined;
}

/** Der Hinweis zur Runde eines Bretts (eigener Stoff), sonst null. */
export function hintOf(state: HangmanState, board: WordBoardState): string | null {
  return state.hints?.[board.roundIndex] ?? null;
}

/** Für den Karteikasten (#795): je Wort dieses Platzes (im Miteinander: jedes Wort), ob es gelöst wurde. */
export function learningReport(state: HangmanState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((l) => state.mode === 'coop' || l.seat === seat).map((l) => ({ row: l.row, sure: l.won }));
}

export function currentPlayers(state: HangmanState): Actor[] {
  if (result(state)) return [];
  if (state.mode === 'coop') {
    const shared = state.boards[0];
    if (!shared || shared.done) return [];
    return [state.currentTurn];
  }
  return state.boards
    .map((b, seat) => (!b.done ? seat : -1))
    .filter((seat): seat is SeatId => seat >= 0);
}

export function legalMoves(state: HangmanState, actor: Actor): HangmanMove[] {
  if (actor === 'system' || actor < 0 || actor >= state.seats || result(state)) return [];
  if (state.mode === 'coop' && actor !== state.currentTurn) return [];

  const board = state.mode === 'coop' ? state.boards[0] : state.boards[actor];
  if (!board || board.done) return [];

  const guessedSet = new Set(board.guessedLetters);
  return ALPHABET.filter((letter) => !guessedSet.has(letter)).map((letter) => ({
    type: 'guess' as const,
    letter,
  }));
}

export function applyMove(
  state: HangmanState,
  actor: Actor,
  move: HangmanMove,
): MoveResult<HangmanState> {
  if (actor === 'system' || actor < 0 || actor >= state.seats || result(state)) {
    throw new Error('Unerlaubter Zug in Galgenmännchen.');
  }
  if (state.mode === 'coop' && actor !== state.currentTurn) {
    throw new Error('Dieser Sitzplatz ist nicht am Zug.');
  }

  const letter = move.letter?.toUpperCase();
  if (!letter || !ALPHABET.includes(letter)) {
    throw new Error('Ungültiger Buchstabe.');
  }

  const boardIdx = state.mode === 'coop' ? 0 : actor;
  const board = state.boards[boardIdx];
  if (!board || board.done || board.guessedLetters.includes(letter)) {
    throw new Error('Buchstabe wurde bereits geraten.');
  }

  const secretWord = state.secretWords[board.roundIndex] ?? '';
  const displayWord = state.displayWords[board.roundIndex] ?? secretWord;

  const nextGuessed = [...board.guessedLetters, letter];
  const occurrences = [...secretWord].filter((ch) => ch === letter).length;
  const isHit = occurrences > 0;
  const nextMistakes = isHit ? board.mistakes : board.mistakes + 1;
  const nextWrong = isHit ? board.wrongLetters : [...board.wrongLetters, letter];

  const wordSolved = isWordSolved(secretWord, nextGuessed);
  const wordLost = !wordSolved && nextMistakes >= state.maxMistakes;

  const nextScores = state.scores.slice();
  const events: GameEvent[] = [];
  // Im Wettrennen raten alle dieselben Wörter auf eigenen Brettern: Das Kennzeichen lässt `eventView` die Buchstaben verbergen.
  const race = state.mode === 'race' ? { race: true } : {};

  if (isHit) {
    const pts = state.mode === 'coop' ? occurrences * 2 : occurrences;
    nextScores[actor] = (nextScores[actor] ?? 0) + pts;
    events.push({ type: 'hit', seat: actor, letter, occurrences, ...race });
  } else {
    events.push({ type: 'miss', seat: actor, letter, mistakes: nextMistakes, ...race });
  }

  let nextBoard: WordBoardState;

  if (wordSolved || wordLost) {
    const nextWordsWon = wordSolved ? board.wordsWon + 1 : board.wordsWon;
    if (wordSolved) {
      if (state.mode === 'coop') {
        // Abschluss-Bonus für den Löser + Team-Bonus für alle
        nextScores[actor] = (nextScores[actor] ?? 0) + 5;
        for (let s = 0; s < state.seats; s++) {
          nextScores[s] = (nextScores[s] ?? 0) + 4;
        }
      } else {
        const bonus = 10 + (state.maxMistakes - nextMistakes) * 2;
        nextScores[actor] = (nextScores[actor] ?? 0) + bonus;
      }
    }

    const summary: WordSummary = {
      round: board.roundIndex + 1,
      displayWord,
      won: wordSolved,
      mistakes: nextMistakes,
    };

    events.push({
      type: wordSolved ? 'wordWon' : 'wordLost',
      seat: actor,
      word: displayWord,
      round: board.roundIndex + 1,
    });

    const nextRoundIdx = board.roundIndex + 1;
    if (nextRoundIdx >= state.totalRounds) {
      nextBoard = {
        roundIndex: nextRoundIdx,
        maskedWord: displayWord.toUpperCase(),
        guessedLetters: nextGuessed,
        wrongLetters: nextWrong,
        mistakes: nextMistakes,
        wordsWon: nextWordsWon,
        done: true,
        lastWord: summary,
      };
    } else {
      const nextSecret = state.secretWords[nextRoundIdx] ?? '';
      nextBoard = {
        roundIndex: nextRoundIdx,
        maskedWord: maskWord(nextSecret, []),
        guessedLetters: [],
        wrongLetters: [],
        mistakes: 0,
        wordsWon: nextWordsWon,
        done: false,
        lastWord: summary,
      };
    }
  } else {
    nextBoard = {
      ...board,
      maskedWord: maskWord(secretWord, nextGuessed),
      guessedLetters: nextGuessed,
      wrongLetters: nextWrong,
      mistakes: nextMistakes,
    };
  }

  const nextBoards = state.boards.slice();
  nextBoards[boardIdx] = nextBoard;
  const row = (wordSolved || wordLost) && state.rows ? state.rows[board.roundIndex] : undefined;
  const learned = row && state.learned ? { learned: [...state.learned, { row, seat: actor, won: wordSolved }] } : {};

  const nextTurn = state.mode === 'coop' ? (state.currentTurn + 1) % state.seats : state.currentTurn;

  return {
    state: {
      ...state,
      ...learned,
      currentTurn: nextTurn,
      scores: nextScores,
      boards: nextBoards,
    },
    events,
  };
}

/**
 * Verbirgt `secretWords` und `displayWords`.
 * Im Wettrennen (`race`) sieht jeder sein eigenes Brett vollständig, während auf fremden Brettern
 * die bereits aufgedeckten Buchstaben als `•` erscheinen (Fortschritt sichtbar, Buchstaben geheim).
 */
export function playerView(full: HangmanState, viewer: SeatId | 'spectator'): HangmanState {
  // Hinweise nur bis zur weitesten erreichten Runde – künftige verrieten die nächsten Wörter.
  const reached = Math.max(...full.boards.map((b) => b.roundIndex));
  const state = full.hints ? { ...full, hints: full.hints.slice(0, reached + 1), ...(full.images ? { images: full.images.slice(0, reached + 1) } : {}) } : full;
  if (state.mode === 'coop') {
    return {
      ...state,
      secretWords: [],
      displayWords: [],
    };
  }

  // Alle spielen dieselbe Wortliste: Fertige Wörter fremder Bretter bleiben verborgen, solange der Betrachter
  // (Zuschauer: der langsamste Platz) diese Runde noch vor sich hat und die Partie läuft – sonst könnte er die Lösung abschreiben (SPL-1-1).
  const roundOf = (b: WordBoardState) => (b.done ? Infinity : b.roundIndex);
  const own = typeof viewer === 'number' ? state.boards[viewer] : undefined;
  const viewerRound = result(state) ? Infinity : own ? roundOf(own) : Math.min(...state.boards.map(roundOf));
  const anonymize = (masked: string) => [...masked].map((ch) => (ch === '_' || ch === ' ' || ch === '-' ? ch : '•')).join('');

  return {
    ...state,
    secretWords: [],
    displayWords: [],
    boards: state.boards.map((b, idx) => {
      if (idx === viewer) return b;
      const lastWord = b.lastWord && viewerRound >= b.lastWord.round ? b.lastWord : null;
      if (b.done) return viewerRound === Infinity ? b : { ...b, maskedWord: anonymize(b.maskedWord), lastWord };
      return {
        ...b,
        maskedWord: anonymize(b.maskedWord),
        guessedLetters: [],
        wrongLetters: [],
        lastWord,
      };
    }),
  };
}

/**
 * Das gelöste oder verlorene Wort erfährt nur, wer es geraten hat; die anderen sehen es über ihre Sicht (SPL-1-1).
 * Im Wettrennen bleiben auch die geratenen Buchstaben der anderen verborgen: Sie hören nur, dass es ein Treffer oder Fehlversuch war.
 */
export function eventView(event: GameEvent, viewer: SeatId | 'spectator'): GameEvent {
  if ((event.type === 'hit' || event.type === 'miss') && event.race === true && event.seat !== viewer) {
    const { letter: _letter, occurrences: _occurrences, ...rest } = event;
    return rest as GameEvent;
  }
  if ((event.type === 'wordWon' || event.type === 'wordLost') && event.seat !== viewer) {
    const { word: _word, ...rest } = event;
    return rest as GameEvent;
  }
  return event;
}

/** Zählt, wie viele Buchstaben im aktuellen `maskedWord` bereits aufgedeckt sind. */
export function revealedStats(maskedWord: string): { revealed: number; total: number } {
  let revealed = 0;
  let total = 0;
  for (const ch of maskedWord) {
    if (ch === ' ' || ch === '-') continue;
    total++;
    if (ch !== '_') revealed++;
  }
  return { revealed, total };
}

export function result(state: HangmanState): Result | null {
  if (state.mode === 'coop') {
    const shared = state.boards[0];
    if (!shared || !shared.done) return null;
    if (state.seats === 1) {
      return shared.wordsWon > 0
        ? { kind: 'win', winners: [0] }
        : { kind: 'loss', reason: 'Kein Wort gelöst' };
    }
    const maxScore = Math.max(...state.scores);
    if (maxScore <= 0 && shared.wordsWon === 0) {
      return { kind: 'loss', reason: 'Kein Wort gelöst' };
    }
    const winners = state.scores
      .map((s, idx) => (s === maxScore ? idx : -1))
      .filter((idx): idx is SeatId => idx >= 0);
    return { kind: 'win', winners };
  }

  // Modus 'race': Sobald der erste Spieler alle Runden abgeschlossen und mindestens 1 Wort gelöst hat
  // (oder alle Spieler ihre Runden beendet haben), steht das Rennergebnis fest.
  const someoneFinishedWell = state.boards.some((b) => b.done && b.wordsWon > 0);
  const allDone = state.boards.every((b) => b.done);
  if (!someoneFinishedWell && !allDone) return null;

  const maxScore = Math.max(...state.scores);
  if (maxScore <= 0) {
    return state.seats === 1 ? { kind: 'loss' } : { kind: 'draw' };
  }
  const winners = state.scores
    .map((s, idx) => (s === maxScore ? idx : -1))
    .filter((idx): idx is SeatId => idx >= 0);
  return { kind: 'win', winners };
}
