import { QUIZ_BOT_KNOWS, Rng, answerModeOptions, checkTyped, decodeLearnOption, isTypedText, poolTimeFactor, stemFromChoice, typedFieldsOf, typedQuestionFlags, typedSettingOf, type TextTolerance, type TypedFields, type BotLevel, learnOptionSpec, type Actor, type ChoiceItem, type GameEvent, type MoveResult, type Options, type Result, type SeatId, itemsForAnswerMode, sharedResult, sharedTargetOf } from '@brett-und-blatt/engine';

export type RallyTopic = 'basic' | 'addSub' | 'mulDiv' | 'algebra' | 'percentPrime' | 'fractions' | 'mix';
export type RallyDifficulty = 'easy' | 'medium' | 'hard';
export type ProblemKind = 'arith' | 'algebra' | 'percent' | 'prime' | 'fraction' | 'quiz';

export interface MathProblem extends TypedFields {
  id: string;
  kind: ProblemKind;
  /** Lesbare Aufgabenstellung, z. B. "14 + 27", "3 · x + 5 = 20  ⇒  x = ?" oder "25 % von 200 = ?". */
  prompt: string;
  /** Nur bei Primzahl-Aufgaben: 6 Auswahlzahlen, unter denen genau eine Primzahl ist. */
  options: number[] | null;
  /** Exakte ganzzahlige Lösung (bei Brüchen der Zähler). In `playerView` auf `null` gesetzt, aber über `solveMathProblem` berechenbar. */
  answer: number | null;
  /** Nur bei Bruch-Aufgaben: Nenner der vollständig gekürzten Lösung (in `playerView` ebenfalls `null`). */
  answerDen?: number | null;
  /** Nur bei Fragen aus eigenem Stoff (`kind: 'quiz'`, #1139): die Antworten in fester Reihenfolge; `answer` ist der Index der richtigen (in `playerView` `null`). */
  choices?: string[];
  /** Nur bei Fragen aus eigenem Stoff: Emoji, Bilddatei oder Zeichnung (`figur:…`) zur Frage (#2216). */
  image?: string;
  /** Nur bei Fragen aus eigenem Stoff: Kennung des Lerneintrags (für den Karteikasten). */
  row?: string;
  /** Nur in der Sicht beim Tippen: Hinweise für die Tastatur. */
  signs?: boolean;
  numeric?: boolean;
  words?: boolean;
}

/** Eine Frage aus eigenem Stoff, bevor ihre Antworten gemischt sind (liegt nur im Spielstand, nie in der Sicht). */
export interface LearnQuestion extends TypedFields {
  row: string;
  question: string;
  image?: string;
  correct: string;
  wrong: string[];
}

/** So viele brauchbare Auswahlfragen braucht eigener Stoff mindestens (eine Strecke hat 10 bis 25 Aufgaben, Fehlversuche bringen neue). */
export const DUCK_LEARN_MIN = 8;
export const learnOption = learnOptionSpec(['choice'], DUCK_LEARN_MIN);

/** Auswahlfragen mit einer richtigen und (außer beim Tippen) mindestens einer falschen Antwort; höchstens vier Antworten je Frage. */
export function learnQuestionsFrom(items: readonly ChoiceItem[], typed = false): LearnQuestion[] {
  return itemsForAnswerMode(items, typed, DUCK_LEARN_MIN).flatMap((item) => {
    const wrong = [...new Set(item.wrong.filter((w) => w && w !== item.correct))].slice(0, 3);
    const stem = stemFromChoice(item);
    return (stem.question || stem.image) && item.correct && (typed || wrong.length >= 1)
      ? [{ row: stem.id, question: stem.question, ...(stem.image ? { image: stem.image } : {}), correct: item.correct, wrong, ...(typed ? typedFieldsOf(stem) : {}) }]
      : [];
  });
}

/** Macht aus einer Frage eine Aufgabe: Antworten gemischt, `answer` ist der Index der richtigen. */
export function quizProblem(q: LearnQuestion, rng: Rng, id: string): MathProblem {
  const choices = rng.shuffle([q.correct, ...q.wrong]);
  return { id, kind: 'quiz', prompt: q.question, options: null, answer: choices.indexOf(q.correct), choices, row: q.row, ...(q.image ? { image: q.image } : {}), ...typedFieldsOf(q) };
}

/** Antwort als Zahl oder Bruch `value/den`; ohne `den` (oder mit `den: 1`) eine ganze Zahl. */
export interface RallyAnswer {
  value: number;
  den?: number;
}

/** Strecke je gelöster Aufgabe (Schub) in Hundertstel-Etappen; das Ziel liegt bei `target · DISTANCE_PER_TASK`. */
export const DISTANCE_PER_TASK = 100;
/** Takt der Strömung: So oft schwimmen alle Enten ein Stück von selbst weiter. */
export const DRIFT_TICK_MS = 1_000;
/** Countdown „3, 2, 1, los!“ zu Beginn; so lange ruht auch die Strömung (und die Bots warten). */
export const COUNTDOWN_MS = 3_000;
/** Strömung je Takt ohne Serie (Hundertstel-Etappen): allein gut 30 s für eine Etappe. */
const DRIFT_BASE = 3;
/** Jede richtige Antwort in Folge beschleunigt die Ente um so viel je Takt – höchstens bis zur dritten. */
const DRIFT_PER_STREAK = 2;
const DRIFT_MAX_STREAK = 3;

/** Wie weit eine Ente je Strömungstakt von selbst schwimmt: langsam, mit Serie schneller. */
export function driftOf(racer: RacerState): number {
  return DRIFT_BASE + DRIFT_PER_STREAK * Math.min(racer.streak, DRIFT_MAX_STREAK);
}

export interface RacerState {
  seat: SeatId;
  /** Zurückgelegte Strecke in Hundertstel-Etappen: Schübe für richtige Antworten plus Strömung. */
  distance: number;
  solvedCount: number;
  mistakes: number;
  stepMistakes: number;
  streak: number;
  bestStreak: number;
  lastResult: 'correct' | 'wrong' | null;
  /** Reihenfolge der Indizes (0..target-1), in3er-Blöcken je Sitzplatz verwürfelt. */
  order: number[];
  currentProblem: MathProblem | null;
}

export interface DuckRallyState {
  seats: number;
  topic: RallyTopic;
  difficulty: RallyDifficulty;
  target: number;
  /** Verborgener Basis-Aufgabenpool (in `playerView` leer, damit niemand kommende Aufgaben vorab sieht). */
  baseProblems: MathProblem[];
  /** Interner Seed-Schlüssel für deterministische Ersatz-Aufgaben bei Fehlversuchen (in `playerView` leer). */
  seedKey: string;
  racers: RacerState[];
  /** Sitzplätze in der Reihenfolge ihres Zieleinlaufs. */
  finishOrder: SeatId[];
  /** Bisherige Strömungstakte (der erste wartet zusätzlich den Countdown ab). */
  ticks: number;
  /**
   * Startschuss in den Regeln (verborgene Option `startGate`): Bis zum ersten Systemzug nach dem Countdown nimmt die Partie
   * keine Antworten an. Fehlt in Partien, die vorher begonnen wurden.
   */
  startGate?: true;
  /**
   * Zieleinlauf im selben Takt (verborgene Option `finishTie`): Wer weiter über das Ziel hinausschwimmt, ist vorn; bei
   * gleicher Strecke teilen sich die Enten den Platz. Fehlt in vorher begonnenen Partien, dort zählt die Platznummer.
   */
  byOvershoot?: true;
  /** Gruppen von Enten, die sich einen Platz teilen. */
  tiedFinish?: SeatId[][];
  /** Eigener Lernstoff (#1139): Name des Stoffs; die Aufgaben sind dann Auswahlfragen. */
  own?: string;
  /** Alle Fragen des Stoffs für Ersatz-Aufgaben nach Fehlern (in `playerView` leer). */
  learnPool?: LearnQuestion[];
  /** Fragen aus eigenem Stoff werden getippt (#2216); `pace` streckt dann den Takt der Strömung. */
  typed?: boolean;
  textLevel?: TextTolerance;
  pace?: number;
  /** Gemeinsames Klassenziel (#2346): So viel Prozent der Strecke soll die Klasse selbst schwimmen; das Rennen läuft, bis alle da sind. */
  shared?: number;
  /** Beantwortete Fragen für den Karteikasten: Eintrag, Platz, richtig (Antworten sind nach dem Zug öffentlich). */
  learned?: { row: string; seat: SeatId; ok: boolean }[];
}

export type DuckRallyMove =
  /** `den` nur bei Bruch-Aufgaben: Antwort `value/den`, vollständig gekürzt (ganze Zahlen auch ohne `den`). */
  | { type: 'answer'; value: number; den?: number }
  /** Nur bei Fragen aus eigenem Stoff (#1139): Bots kennen die Lösung nicht; die Regeln würfeln je Stufe, ob sie sie wissen (wie `quizBot` der Quiz-Hülle). */
  | { type: 'quizBot'; level: BotLevel }
  /** Getippte Antwort auf eine Frage aus eigenem Stoff (#2216). */
  | { type: 'typed'; text: string }
  /** Systemzug der Spielleitung: Alle Enten schwimmen ein Stück mit der Strömung. */
  | { type: 'drift' };

/** Länge der Strecke in Hundertstel-Etappen. */
export const finishDistance = (state: DuckRallyState): number => state.target * DISTANCE_PER_TASK;

/** Prüft deterministisch, ob `n` eine Primzahl ist. */
export function isPrimeNumber(n: number): boolean {
  if (!Number.isInteger(n) || n <= 1) return false;
  if (n <= 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

/** Kürzt `num/den` vollständig (Nenner positiv). */
export function reduceFraction(num: number, den: number): [number, number] {
  const g = gcd(num, den);
  const sign = den < 0 ? -1 : 1;
  return [(sign * num) / g, (sign * den) / g];
}

/** Bruch oder ganze Zahl lesbar: „3/4“ bzw. „2“. */
export function formatFraction(num: number, den: number): string {
  return den === 1 ? String(num) : `${num}/${den}`;
}

const FRACTION_OPERAND = String.raw`(\d+)(?:\/(\d+))?`;
const FRACTION_PROMPT = new RegExp(`^${FRACTION_OPERAND}\\s*([+−·:])\\s*${FRACTION_OPERAND}$`);

/** Rechnet eine Bruch-Aufgabe („3/4 + 1/6“, „2 · 3/5“, „4/9 : 2/3“) aus und gibt die gekürzte Lösung zurück. */
export function solveFractionProblem(problem: MathProblem): [number, number] {
  if (typeof problem.answer === 'number' && typeof problem.answerDen === 'number') {
    return [problem.answer, problem.answerDen];
  }
  const m = FRACTION_PROMPT.exec(problem.prompt);
  if (!m) return [0, 1];
  const a = Number(m[1]);
  const b = Number(m[2] ?? 1);
  const op = m[3];
  const c = Number(m[4]);
  const d = Number(m[5] ?? 1);
  if (op === '+') return reduceFraction(a * d + c * b, b * d);
  if (op === '−') return reduceFraction(a * d - c * b, b * d);
  if (op === '·') return reduceFraction(a * c, b * d);
  return reduceFraction(a * d, b * c);
}

/** Die richtige Antwort als Zug-Inhalt: bei Brüchen mit Nenner (außer das Ergebnis ist ganz). */
export function solveAnswer(problem: MathProblem): RallyAnswer {
  if (problem.kind === 'fraction') {
    const [num, den] = solveFractionProblem(problem);
    return den === 1 ? { value: num } : { value: num, den };
  }
  return { value: solveMathProblem(problem) };
}

/** Stimmt die Antwort? Brüche müssen vollständig gekürzt sein; „3/1“ zählt wie „3“. */
export function isCorrectAnswer(problem: MathProblem, answer: RallyAnswer): boolean {
  const exact = solveAnswer(problem);
  return answer.value === exact.value && (answer.den ?? 1) === (exact.den ?? 1);
}

/**
 * Berechnet die eindeutige Lösung einer Aufgabe allein aus ihren sichtbaren Feldern (`prompt` / `options`).
 * Dadurch funktioniert die Auswertung und der Bot auch auf der gefilterten `playerView`, in der `answer: null` ist.
 */
export function solveMathProblem(problem: MathProblem): number {
  if (typeof problem.answer === 'number') return problem.answer;

  if (problem.kind === 'fraction') return solveFractionProblem(problem)[0];
  // Fragen aus eigenem Stoff: ohne `answer` (Sicht) ist die Lösung nicht bekannt.
  if (problem.kind === 'quiz') return 0;

  if (problem.kind === 'prime' && problem.options) {
    const found = problem.options.find((n) => isPrimeNumber(n));
    return found ?? problem.options[0] ?? 2;
  }

  if (problem.kind === 'algebra') {
    // Format: "a · x + b = c  ⇒  x = ?" oder "a · x − b = c  ⇒  x = ?"
    const m = /^(\d+)\s*·\s*x\s*([+−])\s*(\d+)\s*=\s*(\d+)/.exec(problem.prompt);
    if (m) {
      const a = Number(m[1]);
      const op = m[2];
      const b = Number(m[3]);
      const c = Number(m[4]);
      return op === '+' ? Math.round((c - b) / a) : Math.round((c + b) / a);
    }
  }

  if (problem.kind === 'percent') {
    // 1) "p % von G = ?"
    const m1 = /^(\d+)\s*%\s*von\s*(\d+)\s*=\s*\?$/.exec(problem.prompt);
    if (m1) return Math.round((Number(m1[1]) * Number(m1[2])) / 100);
    // 2) "? % von G = W"
    const m2 = /^\?\s*%\s*von\s*(\d+)\s*=\s*(\d+)$/.exec(problem.prompt);
    if (m2) return Math.round((Number(m2[2]) * 100) / Number(m2[1]));
    // 3) "p % von ? = W"
    const m3 = /^(\d+)\s*%\s*von\s*\?\s*=\s*(\d+)$/.exec(problem.prompt);
    if (m3) return Math.round((Number(m3[2]) * 100) / Number(m3[1]));
  }

  // Standard: "a + b", "a − b", "a · b", "a : b"
  const mArith = /^(\d+)\s*([+−·:])\s*(\d+)$/.exec(problem.prompt);
  if (mArith) {
    const a = Number(mArith[1]);
    const op = mArith[2];
    const b = Number(mArith[3]);
    if (op === '+') return a + b;
    if (op === '−') return a - b;
    if (op === '·') return a * b;
    if (op === ':' && b !== 0) return Math.round(a / b);
  }

  return 0;
}

/** Erzeugt eine einzelne Mathe-Aufgabe deterministisch über `rng` (nach Vorbild von `mathUtils.js` aus Der Große Preis). */
export function generateMathProblem(
  rng: Rng,
  topic: RallyTopic,
  difficulty: RallyDifficulty,
  id: string,
): MathProblem {
  // Welche Unterart wird gezogen?
  let subKind: '+' | '-' | '*' | '/' | 'algebra' | 'percent' | 'prime' | 'fraction';
  if (topic === 'addSub') {
    subKind = rng.pick(['+', '-'] as const);
  } else if (topic === 'mulDiv') {
    subKind = rng.pick(['*', '/'] as const);
  } else if (topic === 'basic') {
    subKind = rng.pick(['+', '-', '*', '/'] as const);
  } else if (topic === 'algebra') {
    subKind = 'algebra';
  } else if (topic === 'percentPrime') {
    subKind = rng.pick(['percent', 'prime'] as const);
  } else if (topic === 'fractions') {
    subKind = 'fraction';
  } else {
    // 'mix'
    subKind = rng.pick(['+', '-', '*', '/', 'algebra', 'percent', 'prime'] as const);
  }

  if (subKind === 'fraction') return generateFractionProblem(rng, difficulty, id);

  if (subKind === 'algebra') {
    const isPlus = rng.chance(0.55);
    const a = difficulty === 'easy' ? 2 + rng.int(4) : difficulty === 'medium' ? 2 + rng.int(7) : 3 + rng.int(11);
    const x = difficulty === 'easy' ? 2 + rng.int(8) : difficulty === 'medium' ? 2 + rng.int(11) : 3 + rng.int(15);
    const b = difficulty === 'easy' ? 1 + rng.int(10) : difficulty === 'medium' ? 2 + rng.int(20) : 5 + rng.int(36);
    if (isPlus) {
      const c = a * x + b;
      return {
        id,
        kind: 'algebra',
        prompt: `${a} · x + ${b} = ${c}   ⇒   x = ?`,
        options: null,
        answer: x,
      };
    }
    const bSafe = Math.min(b, a * x - 1);
    const c = a * x - bSafe;
    return {
      id,
      kind: 'algebra',
      prompt: `${a} · x − ${bSafe} = ${c}   ⇒   x = ?`,
      options: null,
      answer: x,
    };
  }

  if (subKind === 'percent') {
    const pPool =
      difficulty === 'easy'
        ? [10, 20, 25, 50, 75]
        : difficulty === 'medium'
          ? [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80]
          : [2, 4, 5, 8, 10, 12, 15, 20, 25, 30, 40, 45, 60, 75, 80, 90, 120, 150];
    const gPool =
      difficulty === 'easy'
        ? [20, 40, 60, 80, 100, 200, 400]
        : difficulty === 'medium'
          ? [40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500]
          : [50, 60, 80, 120, 150, 200, 250, 300, 350, 400, 450, 600, 750, 800, 1000];

    const pairs: { p: number; G: number; W: number }[] = [];
    for (const p of pPool) {
      for (const G of gPool) {
        const prod = p * G;
        if (prod % 100 === 0) {
          pairs.push({ p, G, W: prod / 100 });
        }
      }
    }
    const chosen = rng.pick(pairs);
    const askType = difficulty === 'easy' ? 0 : rng.int(3);
    if (askType === 0) {
      return {
        id,
        kind: 'percent',
        prompt: `${chosen.p} % von ${chosen.G} = ?`,
        options: null,
        answer: chosen.W,
      };
    }
    if (askType === 1) {
      return {
        id,
        kind: 'percent',
        prompt: `? % von ${chosen.G} = ${chosen.W}`,
        options: null,
        answer: chosen.p,
      };
    }
    return {
      id,
      kind: 'percent',
      prompt: `${chosen.p} % von ? = ${chosen.W}`,
      options: null,
      answer: chosen.G,
    };
  }

  if (subKind === 'prime') {
    const minN = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 11 : 23;
    const maxN = difficulty === 'easy' ? 50 : difficulty === 'medium' ? 150 : 400;
    const primes: number[] = [];
    const composites: number[] = [];
    for (let n = minN; n <= maxN; n++) {
      if (isPrimeNumber(n)) primes.push(n);
      else if (n > 3 && (difficulty === 'easy' || n % 2 !== 0 || rng.chance(0.35))) composites.push(n);
    }
    const primeAnswer = rng.pick(primes);
    const distractors = rng.shuffle(composites).slice(0, 5);
    const options = rng.shuffle([primeAnswer, ...distractors]);
    return {
      id,
      kind: 'prime',
      prompt: 'Wähle die Primzahl!',
      options,
      answer: primeAnswer,
    };
  }

  if (subKind === '+') {
    const a = difficulty === 'easy' ? 2 + rng.int(18) : difficulty === 'medium' ? 12 + rng.int(78) : 45 + rng.int(350);
    const b = difficulty === 'easy' ? 2 + rng.int(18) : difficulty === 'medium' ? 12 + rng.int(78) : 45 + rng.int(350);
    return {
      id,
      kind: 'arith',
      prompt: `${a} + ${b}`,
      options: null,
      answer: a + b,
    };
  }

  if (subKind === '-') {
    const a = difficulty === 'easy' ? 8 + rng.int(20) : difficulty === 'medium' ? 25 + rng.int(85) : 90 + rng.int(380);
    const b = difficulty === 'easy' ? 2 + rng.int(a - 3) : difficulty === 'medium' ? 8 + rng.int(a - 12) : 25 + rng.int(a - 35);
    return {
      id,
      kind: 'arith',
      prompt: `${a} − ${b}`,
      options: null,
      answer: a - b,
    };
  }

  if (subKind === '*') {
    const a = difficulty === 'easy' ? 2 + rng.int(8) : difficulty === 'medium' ? 3 + rng.int(13) : 6 + rng.int(19);
    const b = difficulty === 'easy' ? 2 + rng.int(8) : difficulty === 'medium' ? 3 + rng.int(11) : 5 + rng.int(16);
    return {
      id,
      kind: 'arith',
      prompt: `${a} · ${b}`,
      options: null,
      answer: a * b,
    };
  }

  // Division '/'
  const divisor = difficulty === 'easy' ? 2 + rng.int(8) : difficulty === 'medium' ? 3 + rng.int(11) : 4 + rng.int(15);
  const quotient = difficulty === 'easy' ? 2 + rng.int(8) : difficulty === 'medium' ? 3 + rng.int(13) : 5 + rng.int(19);
  const dividend = divisor * quotient;
  return {
    id,
    kind: 'arith',
    prompt: `${dividend} : ${divisor}`,
    options: null,
    answer: quotient,
  };
}

/** Ein gekürzter Bruch `num/den` mit Nenner aus `dens`; `improper` erlaubt Zähler bis zum Doppelten des Nenners. */
function pickFraction(rng: Rng, dens: number[], improper: boolean): [number, number] {
  const den = rng.pick(dens);
  const nums: number[] = [];
  for (let n = 1; n <= (improper ? 2 * den : den - 1); n++) if (n !== den && gcd(n, den) === 1) nums.push(n);
  return [rng.pick(nums), den];
}

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/**
 * Bruchrechnen mit allen vier Grundrechenarten.
 * Leicht: Plus/Minus mit gleichem Nenner, Mal/Geteilt mit kleinen Nennern.
 * Mittel: verschiedene Nenner (Hauptnenner bis 36). Schwer: größere Nenner, unechte Brüche, ganze Zahlen.
 * Das Ergebnis ist immer positiv und wird vollständig gekürzt eingegeben.
 */
function generateFractionProblem(rng: Rng, difficulty: RallyDifficulty, id: string): MathProblem {
  const op = rng.pick(['+', '−', '·', ':'] as const);
  const dens = difficulty === 'easy' ? range(2, op === '+' || op === '−' ? 10 : 6) : difficulty === 'medium' ? range(2, 10) : range(2, 15);
  const improper = difficulty === 'hard';
  const maxLcm = difficulty === 'medium' ? 36 : 72;
  for (let attempt = 0; attempt < 60; attempt++) {
    let [a, b] = pickFraction(rng, dens, improper);
    let [c, d] = pickFraction(rng, dens, improper);
    if (op === '+' || op === '−') {
      if (difficulty === 'easy') {
        // Gleicher Nenner: Zähler frei wählen (Ergebnis darf größer als 1 sein).
        d = b;
        c = 1 + rng.int(b - 1);
        a = 1 + rng.int(b - 1);
        if (op === '−' && a <= c) continue;
        if (op === '+' && a === c) continue;
      } else {
        if (b === d || (b * d) / gcd(b, d) > maxLcm) continue;
      }
      if (op === '−' && a * d <= c * b) continue;
    } else if (difficulty === 'hard' && rng.chance(0.3)) {
      // Ab und zu eine ganze Zahl als Faktor bzw. Dividend: „3 · 2/7“, „4 : 6/5“.
      a = 2 + rng.int(4);
      b = 1;
    }
    if (op === ':' && a * d === b * c) continue;
    const prompt = `${formatFraction(a, b)} ${op} ${formatFraction(c, d)}`;
    const [num, den] = solveFractionProblem({ id, kind: 'fraction', prompt, options: null, answer: null });
    if (num <= 0 || num > 999 || den > 999) continue;
    if (difficulty === 'easy' && den === 1 && rng.chance(0.7)) continue;
    return { id, kind: 'fraction', prompt, options: null, answer: num, answerDen: den };
  }
  return { id, kind: 'fraction', prompt: '1/2 + 1/4', options: null, answer: 3, answerDen: 4 };
}

/**
 * Erzeugt für einen Sitzplatz eine Reihenfolge der Indizes `0..target-1`,
 * bei der jeweils 3 aufeinanderfolgende Aufgaben untereinander gemischt werden (ab Platz 1).
 * So lösen alle Spieler über das Rennen hinweg dieselben Aufgaben, haben aber fast nie
 * im selben Moment dieselbe Zahl vor sich.
 */
function buildSeatOrder(target: number, seat: SeatId, rng: Rng): number[] {
  const indices = Array.from({ length: target }, (_, i) => i);
  if (seat === 0) return indices;
  const resultOrder: number[] = [];
  const blockSize = 3;
  for (let start = 0; start < target; start += blockSize) {
    const chunk = indices.slice(start, Math.min(target, start + blockSize));
    resultOrder.push(...rng.shuffle(chunk));
  }
  return resultOrder;
}

function maskProblem(problem: MathProblem | null, typed: boolean): MathProblem | null {
  if (!problem) return null;
  if (typed && problem.kind === 'quiz') {
    // Beim Tippen verraten die Antworten die Lösung.
    const { choices = [], strict: _strict, typing: _typing, aliases: _aliases, ...rest } = problem;
    return { ...rest, answer: null, ...typedQuestionFlags({ options: choices, correct: problem.answer ?? 0 }) };
  }
  return problem.answerDen === undefined ? { ...problem, answer: null } : { ...problem, answer: null, answerDen: null };
}

export function setup(seats: number, options: Options, seed: string): DuckRallyState {
  const topic: RallyTopic = (
    ['basic', 'addSub', 'mulDiv', 'algebra', 'percentPrime', 'fractions', 'mix'] as const
  ).find((t) => t === options.topic) ?? 'basic';
  const difficulty: RallyDifficulty = (['easy', 'medium', 'hard'] as const).find(
    (d) => d === options.difficulty,
  ) ?? 'medium';
  const target = [10, 15, 25].includes(Number(options.target)) ? Number(options.target) : 15;

  const problemRng = Rng.fromSeed(seed, 'duck-rally-problems');
  const decoded = decodeLearnOption(options.lern, DUCK_LEARN_MIN);
  const setting = typedSettingOf(options);
  const questions = decoded?.kind === 'choice' ? learnQuestionsFrom(decoded.items as ChoiceItem[], setting.typed) : [];
  const own = decoded && questions.length >= DUCK_LEARN_MIN ? { name: decoded.name, questions } : null;
  let baseProblems: MathProblem[];
  if (own) {
    // Jede Frage höchstens einmal, solange der Stoff reicht; danach beginnt die Reihe von vorn.
    const shuffled = problemRng.shuffle(own.questions);
    baseProblems = Array.from({ length: target }, (_, i) => quizProblem(shuffled[i % shuffled.length]!, problemRng, `base-${i + 1}`));
  } else {
    baseProblems = Array.from({ length: target }, (_, i) => generateMathProblem(problemRng, topic, difficulty, `base-${i + 1}`));
  }

  const racers: RacerState[] = Array.from({ length: seats }, (_, seat) => {
    const orderRng = Rng.fromSeed(seed, `duck-rally-order-${seat}`);
    const order = buildSeatOrder(target, seat, orderRng);
    const firstIdx = order[0] ?? 0;
    return {
      seat,
      distance: 0,
      solvedCount: 0,
      mistakes: 0,
      stepMistakes: 0,
      streak: 0,
      bestStreak: 0,
      lastResult: null,
      order,
      currentProblem: baseProblems[firstIdx] ?? null,
    };
  });

  return {
    seats,
    topic,
    difficulty,
    target,
    baseProblems,
    seedKey: seed,
    racers,
    finishOrder: [],
    ticks: 0,
    ...(options.startGate !== 'off' ? { startGate: true as const } : {}),
    ...(options.finishTie !== 'seat' ? { byOvershoot: true as const } : {}),
    ...(own ? { own: own.name, learnPool: own.questions } : {}),
    // Getippt wird nur eigener Stoff; die eingebauten Aufgaben haben ihr Zahlenfeld.
    ...(own && setting.typed ? { ...setting, pace: poolTimeFactor(baseProblems.map((p) => p.tool), true) } : {}),
    learned: [],
    ...(sharedTargetOf(options) !== undefined ? { shared: sharedTargetOf(options) } : {}),
  };
}

/** Aufgabenart eingebauter Aufgaben (#1131): passt zu den Vorlagen `bub:mathe:art-…` in `content/mathe/aufgabenarten.txt`. */
const PROBLEM_ARTS: Readonly<Record<Exclude<ProblemKind, 'quiz'>, string>> = { arith: 'grundrechenarten', algebra: 'gleichungen', percent: 'prozent', prime: 'primzahlen', fraction: 'brueche' };

/** Zeile für den Karteikasten: eigene Fragen über ihre Karteikarte, eingebaute Aufgaben über ihre Aufgabenart (#1131). */
const learnRowOf = (problem: MathProblem): string | undefined => problem.row ?? (problem.kind === 'quiz' ? undefined : `guid:bub:mathe:art-${PROBLEM_ARTS[problem.kind]}`);

/**
 * Für den Karteikasten (#1139): die Antworten dieses Platzes auf Fragen eigenen Stoffs; ohne eigenen Stoff je Aufgabenart (#1131, wirkt,
 * sobald das Paket „Mathe – Aufgabenarten“ in der eigenen Sammlung ist). Je Zeile Gut, wenn alle Antworten richtig waren.
 */
export function learningReport(state: DuckRallyState, seat: SeatId): { row: string; sure: boolean }[] {
  const byRow = new Map<string, boolean>();
  for (const l of state.learned ?? []) if (l.seat === seat) byRow.set(l.row, (byRow.get(l.row) ?? true) && l.ok);
  return [...byRow].map(([row, sure]) => ({ row, sure }));
}

/** Eine neue Aufgabe nach einem Fehlversuch: bei eigenem Stoff eine andere Frage, sonst Mathe. */
function replacementProblem(state: DuckRallyState, rng: Rng, id: string, avoidRow?: string): MathProblem {
  const pool = state.learnPool;
  if (state.own !== undefined && pool && pool.length > 0) {
    const others = pool.filter((q) => q.row !== avoidRow);
    return quizProblem(rng.pick(others.length > 0 ? others : pool), rng, id);
  }
  return generateMathProblem(rng, state.topic, state.difficulty, id);
}

/** Läuft noch der Countdown? Dann ist nur die Spielleitung am Zug; ihr erster Zug gibt das Rennen frei. */
const beforeStart = (state: DuckRallyState): boolean => state.startGate === true && state.ticks === 0;

export function currentPlayers(state: DuckRallyState): Actor[] {
  if (result(state)) return [];
  if (beforeStart(state)) return ['system'];
  const seats: Actor[] = state.racers.filter((r) => !isFinished(state, r)).map((r) => r.seat);
  // Die Spielleitung lässt die Strömung im Takt wirken (`systemDelayMs`), auch wenn niemand antwortet.
  return [...seats, 'system'];
}

/** Wartezeit bis zum nächsten Strömungstakt; der erste kommt erst nach dem Countdown. */
export function systemDelayMs(state: DuckRallyState): number {
  const tick = DRIFT_TICK_MS * (state.pace ?? 1);
  if (beforeStart(state)) return COUNTDOWN_MS;
  return state.ticks === 0 ? COUNTDOWN_MS + tick : tick;
}

function isFinished(state: DuckRallyState, racer: RacerState): boolean {
  return racer.distance >= finishDistance(state) || racer.currentProblem === null;
}

/**
 * Erlaubte Beispielzüge für Bots und Vertragstests:
 * Liefert immer die exakte Lösung der aktuellen Aufgabe (sowie beim ersten Versuch
 * in kleinen Runden einen plausiblen Fehltipp, damit auch Fehlversuche automatisch getestet werden).
 */
export function legalMoves(state: DuckRallyState, actor: Actor): DuckRallyMove[] {
  if (result(state)) return [];
  if (actor === 'system') return [{ type: 'drift' }];
  if (actor < 0 || actor >= state.seats || beforeStart(state)) return [];
  const racer = state.racers[actor];
  if (!racer || isFinished(state, racer) || !racer.currentProblem) return [];

  // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLegal).
  if (state.typed && racer.currentProblem.kind === 'quiz') return [{ type: 'typed', text: '?' }];

  const exactAnswer = solveAnswer(racer.currentProblem);
  const exact = exactAnswer.value;
  const moves: DuckRallyMove[] = [{ type: 'answer', ...exactAnswer }];

  // Bei 0 Fehlern auf dieser Stufe in kleinen Runden einen Fehlversuch als zweiten Beispielzug anbieten
  if (racer.stepMistakes === 0 && state.seats <= 4) {
    if (racer.currentProblem.kind === 'prime' && racer.currentProblem.options) {
      const wrongOpt = racer.currentProblem.options.find((o) => o !== exact);
      if (wrongOpt !== undefined) moves.push({ type: 'answer', value: wrongOpt });
    } else if (racer.currentProblem.kind === 'quiz') {
      const count = racer.currentProblem.choices?.length ?? 0;
      const wrongIdx = [...Array(count).keys()].find((i) => i !== exact);
      if (wrongIdx !== undefined) moves.push({ type: 'answer', value: wrongIdx });
    } else {
      moves.push({ type: 'answer', ...exactAnswer, value: exact + 1 });
    }
  }

  return moves;
}

/** Erlaubt jede ganzzahlige Antwort eines aktiven Spielers (bei Primzahl-Aufgaben eine der 6 Optionen, einen Nenner nur bei Brüchen). */
export function isLegal(state: DuckRallyState, actor: Actor, move: DuckRallyMove): boolean {
  if (result(state) || !move) return false;
  if (actor === 'system') return move.type === 'drift';
  if (actor < 0 || actor >= state.seats || beforeStart(state)) return false;
  if (move.type === 'quizBot') {
    return ['easy', 'medium', 'hard'].includes(move.level) && state.racers[actor]?.currentProblem?.kind === 'quiz' && !isFinished(state, state.racers[actor]!);
  }
  if (move.type === 'typed') {
    const r = state.racers[actor];
    return !!state.typed && r?.currentProblem?.kind === 'quiz' && !isFinished(state, r) && isTypedText(move.text);
  }
  if (move.type !== 'answer' || typeof move.value !== 'number' || !Number.isInteger(move.value)) {
    return false;
  }
  if (move.value < -99_999 || move.value > 999_999) return false;
  const racer = state.racers[actor];
  if (!racer || isFinished(state, racer) || !racer.currentProblem) return false;
  if (move.den !== undefined) {
    if (racer.currentProblem.kind !== 'fraction') return false;
    if (typeof move.den !== 'number' || !Number.isInteger(move.den) || move.den < 1 || move.den > 99_999) return false;
  }
  if (racer.currentProblem.kind === 'prime' && racer.currentProblem.options) {
    return racer.currentProblem.options.includes(move.value);
  }
  if (racer.currentProblem.kind === 'quiz') {
    return !state.typed && move.den === undefined && move.value >= 0 && move.value < (racer.currentProblem.choices?.length ?? 0);
  }
  return true;
}

export function applyMove(
  state: DuckRallyState,
  actor: Actor,
  move: DuckRallyMove,
): MoveResult<DuckRallyState> {
  if (!isLegal(state, actor, move)) {
    throw new Error('Unerlaubter Zug in Enten-Rallye.');
  }
  if (actor === 'system' || move.type === 'drift') return drift(state);

  const racer = state.racers[actor]!;
  const problem = racer.currentProblem!;
  let isCorrect: boolean;
  if (move.type === 'quizBot') {
    // Der Bot kennt die Lösung nicht: je Stufe wird gewürfelt (deterministisch aus Seed und Stand), ob er sie weiß.
    const rng = Rng.fromSeed(state.seedKey || 'fallback', `bot-${actor}-${racer.solvedCount}-${racer.mistakes}`);
    isCorrect = rng.chance(QUIZ_BOT_KNOWS[move.level]) || (!state.typed && (problem.choices?.length ?? 1) <= 1);
  } else if (move.type === 'typed') {
    isCorrect = checkTyped(move.text, { options: problem.choices ?? [], correct: problem.answer ?? -1, strict: problem.strict, typing: problem.typing, aliases: problem.aliases }, state.textLevel).right;
  } else {
    isCorrect = isCorrectAnswer(problem, move);
  }

  const nextRacers = state.racers.slice();
  const nextFinishOrder = state.finishOrder.slice();
  const events: GameEvent[] = [];
  const row = learnRowOf(problem);
  const learned = row !== undefined && state.learned ? { learned: [...state.learned, { row, seat: actor, ok: isCorrect }] } : {};

  if (isCorrect) {
    const nextSolved = racer.solvedCount + 1;
    const nextStreak = racer.streak + 1;
    const nextBestStreak = Math.max(racer.bestStreak, nextStreak);
    const nextDistance = Math.min(finishDistance(state), racer.distance + DISTANCE_PER_TASK);
    const finished = nextDistance >= finishDistance(state);

    let nextProblem: MathProblem | null = null;
    if (!finished) {
      const poolIdx = racer.order[nextSolved] ?? nextSolved;
      nextProblem =
        state.baseProblems[poolIdx] ??
        replacementProblem(state, Rng.fromSeed(state.seedKey || 'fallback', `extra-${actor}-${nextSolved}`), `extra-${actor}-${nextSolved}`);
    } else if (!nextFinishOrder.includes(actor)) {
      nextFinishOrder.push(actor);
    }

    nextRacers[actor] = {
      ...racer,
      distance: nextDistance,
      solvedCount: nextSolved,
      stepMistakes: 0,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      lastResult: 'correct',
      currentProblem: nextProblem,
    };

    events.push({
      type: 'boost',
      seat: actor,
      solvedCount: nextSolved,
      streak: nextStreak,
    });
  } else {
    const nextMistakes = racer.mistakes + 1;
    const nextStepMistakes = racer.stepMistakes + 1;
    const retryRng = Rng.fromSeed(
      state.seedKey || 'fallback',
      `retry-${actor}-${racer.solvedCount}-${nextMistakes}`,
    );
    const replacement = replacementProblem(state, retryRng, `retry-${actor}-${racer.solvedCount}-${nextMistakes}`, problem.row);

    nextRacers[actor] = {
      ...racer,
      mistakes: nextMistakes,
      stepMistakes: nextStepMistakes,
      streak: 0,
      lastResult: 'wrong',
      currentProblem: replacement,
    };

    events.push({
      type: 'mistake',
      seat: actor,
      mistakes: nextMistakes,
    });
  }

  return {
    state: {
      ...state,
      racers: nextRacers,
      finishOrder: nextFinishOrder,
      ...learned,
    },
    events,
  };
}

/** Strömungstakt: Jede Ente im Rennen schwimmt um `driftOf` weiter; wer dabei das Ziel erreicht, ist im Ziel. */
function drift(state: DuckRallyState): MoveResult<DuckRallyState> {
  // Der erste Takt nach dem Countdown ist nur der Startschuss; die Strömung setzt mit dem nächsten ein.
  if (beforeStart(state)) return { state: { ...state, ticks: 1 }, events: [{ type: 'started' }] };
  const goal = finishDistance(state);
  const racers = state.racers.map((r) => (isFinished(state, r) ? r : { ...r, distance: Math.min(goal, r.distance + driftOf(r)) }));
  // Strecke, die eine Ente in diesem Takt über das Ziel hinaus geschwommen wäre.
  const beyond = (seat: SeatId): number => (state.byOvershoot ? state.racers[seat]!.distance + driftOf(state.racers[seat]!) - goal : 0);
  const arrivals = racers
    .filter((r) => r.distance >= goal && !state.finishOrder.includes(r.seat))
    .sort((a, b) => beyond(b.seat) - beyond(a.seat) || a.seat - b.seat)
    .map((r) => r.seat);
  const ties = state.byOvershoot
    ? [...new Set(arrivals.map(beyond))].map((value) => arrivals.filter((seat) => beyond(seat) === value)).filter((group) => group.length > 1)
    : [];
  // Im Ziel gibt es keine Aufgabe mehr.
  for (const seat of arrivals) racers[seat] = { ...racers[seat]!, currentProblem: null };
  return {
    state: {
      ...state,
      racers,
      finishOrder: [...state.finishOrder, ...arrivals],
      ticks: state.ticks + 1,
      ...(ties.length > 0 ? { tiedFinish: [...(state.tiedFinish ?? []), ...ties] } : {}),
    },
    events: arrivals.map((seat) => ({ type: 'arrived', seat })),
  };
}

/**
 * Blendet den Vorrat kommender Aufgaben (`baseProblems`), den internen Seed-Schlüssel
 * und die vorab gespeicherte Lösungszahl `answer` aus.
 */
export function playerView(state: DuckRallyState, _seat: SeatId | 'spectator'): DuckRallyState {
  return {
    ...state,
    baseProblems: [],
    seedKey: '',
    ...(state.learnPool ? { learnPool: [] } : {}),
    racers: state.racers.map((r) => ({
      ...r,
      currentProblem: maskProblem(r.currentProblem, !!state.typed),
    })),
  };
}

/** Sortiert alle Enten nach Rennstand: 1. Zieleinlauf, 2. Strecke, 3. gelöste Aufgaben, 4. wenigste Fehler, 5. beste Serie. */
export function rankRacers(state: DuckRallyState): RacerState[] {
  return [...state.racers].sort((a, b) => {
    const finA = state.finishOrder.indexOf(a.seat);
    const finB = state.finishOrder.indexOf(b.seat);
    if (finA !== -1 && finB !== -1) return finA - finB;
    if (finA !== -1) return -1;
    if (finB !== -1) return 1;
    if (b.distance !== a.distance) return b.distance - a.distance;
    if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
    if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    return a.seat - b.seat;
  });
}

/** Enten, die sich den Zielplatz mit dieser teilen (mit ihr selbst). */
export function sharedFinish(state: Pick<DuckRallyState, 'tiedFinish'>, seat: SeatId): SeatId[] {
  return state.tiedFinish?.find((group) => group.includes(seat)) ?? [seat];
}

/** Platz in der Rangfolge ab 1; wer gleichauf ins Ziel kam, hat denselben. */
export function finishPlace(state: DuckRallyState, seat: SeatId): number {
  const ranked = rankRacers(state).map((r) => r.seat);
  return Math.min(...sharedFinish(state, seat).map((s) => ranked.indexOf(s))) + 1;
}

/** Gelöste Aufgaben aller Enten und wie viele die Strecke ohne Strömung bräuchte. */
export function rallyProgress(state: Pick<DuckRallyState, 'racers' | 'target' | 'seats'>): { solved: number; max: number } {
  return { solved: state.racers.reduce((sum, r) => sum + r.solvedCount, 0), max: state.seats * state.target };
}

export function result(state: DuckRallyState): Result | null {
  if (state.shared !== undefined) {
    // Erst wenn alle im Ziel sind: Wie viel davon hat die Klasse selbst geschwommen (ohne Strömung)?
    if (state.finishOrder.length < state.seats) return null;
    const { solved, max } = rallyProgress(state);
    return sharedResult(solved, max, state.shared, state.racers.map((r) => r.seat));
  }
  if (state.finishOrder.length === 0) return null;
  return {
    kind: 'win',
    winners: [...sharedFinish(state, state.finishOrder[0]!)],
  };
}
