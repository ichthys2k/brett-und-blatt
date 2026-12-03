/*
 * Aufgabenerzeuger der Enten-Rallye (#1127): aus `packages/games/duck-rally/src/rules.ts` hierher gezogen, damit andere Spiele und die
 * Lernschicht sie nutzen können. Verhalten und Zufallsfolge unverändert (dieselben Aufgaben bei demselben Seed).
 */
import type { Rng } from '../random';
import { evaluate } from './expr';
import { MathError } from './rational';
import { instantiate, type CompiledTemplate } from './template';

export type RallyTopic = 'basic' | 'addSub' | 'mulDiv' | 'algebra' | 'percentPrime' | 'fractions' | 'mix';
export type RallyDifficulty = 'easy' | 'medium' | 'hard';
export type ProblemKind = 'arith' | 'algebra' | 'percent' | 'prime' | 'fraction';

export interface MathProblem {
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
  /** Aufgabenart für den Lernstand (#1131), z. B. `brueche` oder die Kennung einer Aufgabenvorlage. */
  art?: string;
}

/** Aufgabenart einer eingebauten Aufgabe (#1131): passt zu den Vorlagen `bub:mathe:art-…` in `content/mathe/aufgabenarten.txt`. */
export const PROBLEM_ARTS: Readonly<Record<ProblemKind, string>> = {
  arith: 'grundrechenarten',
  algebra: 'gleichungen',
  percent: 'prozent',
  prime: 'primzahlen',
  fraction: 'brueche',
};

/** Rechnet einen Aufgabentext wie „3/7 + 2/7“ oder „(4 + 5) · 2 = ?“ aus (für Aufgaben aus Vorlagen, #1131); null, wenn es kein Term ist. */
function evaluatePrompt(prompt: string): [number, number] | null {
  try {
    const r = evaluate(prompt.replace(/=\s*\?\s*$/, '').trim());
    return [r.n, r.d];
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

/** Antwort als Zahl oder Bruch `value/den`; ohne `den` (oder mit `den: 1`) eine ganze Zahl. */
export interface RallyAnswer {
  value: number;
  den?: number;
}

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
  if (!m) return evaluatePrompt(problem.prompt) ?? [0, 1];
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

  // Aufgaben aus Vorlagen (#1131): ein ganzzahliger Term.
  const value = evaluatePrompt(problem.prompt);
  return value && value[1] === 1 ? value[0] : 0;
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
 * Eine Aufgabe aus einer Aufgabenvorlage (#1131) für die Enten-Rallye: ganze Lösung als Rechenaufgabe, sonst als Bruchaufgabe (Eingabe
 * vollständig gekürzt). Null, wenn die Vorlage nichts liefert oder die Zahlen zu groß werden.
 */
export function problemFromTemplate(template: CompiledTemplate, rng: Rng, id: string, art: string): MathProblem | null {
  const task = instantiate(template, rng);
  if (!task || Math.abs(task.value.n) > 999_999 || task.value.d > 99_999) return null;
  return task.value.d === 1
    ? { id, kind: 'arith', prompt: task.prompt, options: null, answer: task.value.n, art }
    : { id, kind: 'fraction', prompt: task.prompt, options: null, answer: task.value.n, answerDen: task.value.d, art };
}
