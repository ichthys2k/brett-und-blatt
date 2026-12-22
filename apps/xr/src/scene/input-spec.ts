/**
 * Freie Eingaben in VR (#358): Bei manchen Spielen sind die erlaubten Züge des Servers nur
 * Beispiele (Schätzmeister, Wort-Salat …), bei der Enten-Rallye und bei Fix gefunden! stünde
 * dort sogar die Lösung. Für diese Spiele baut die VR-App den Zug selbst aus einer Eingabe
 * (Zahlenfeld, Tastatur, Reihenfolge, Rechnung, Symbol) und blendet die Beispielzüge aus.
 * Der Server prüft den Zug wie jeden anderen. Ohne three.js, damit Tests es prüfen können.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import { plainMath } from './math-plain';

export type InputSpec =
  | { kind: 'number'; prompt: string; make: (value: number) => unknown }
  /**
   * `pad: 'math'`: startet mit dem Ziffernblock für Brüche, Dezimalzahlen und Prozent (Antwort tippen, #1129); „ABC“ wechselt zur
   * Buchstabentastatur. `pad: 'sign'`: nur die drei Tasten „<“, „=“ und „>“ für Vergleichsaufgaben (Format `zeichen`, #1392).
   */
  | { kind: 'text'; prompt: string; fields?: string[]; pad?: 'math' | 'sign'; make: (text: string, field: number) => unknown }
  | { kind: 'choice'; prompt: string; options: { label: string; move: unknown }[] }
  /** `scale` 10: Eingabe mit Komma, gespeichert in Zehnteln (Rechenmauer mit Dezimalzahlen). */
  | { kind: 'numbers'; prompt: string; slots: (number | null)[]; height: number; scale: number; make: (values: number[]) => unknown }
  | { kind: 'order'; prompt: string; items: string[]; make: (order: number[]) => unknown }
  | { kind: 'calc'; prompt: string; cards: number[]; make: (steps: { a: number; op: string; b: number }[], finalIndex: number) => unknown }

export interface InputPlan {
  spec: InputSpec;
  /** Zugarten, deren Beispielzüge nicht im Fenster stehen sollen. */
  hide: string[];
}

const typesOf = (game: GameMessage) => new Set(game.legalMoves.map((m) => (m as { type?: string }).type ?? ''));

/** Enten-Rallye, Bruchrechnen: „5/12“ wird zu Zähler und Nenner, „3“ zu einer ganzen Zahl. */
export function fractionMove(text: string): { type: 'answer'; value: number; den?: number } {
  const m = /^\s*(\d+)\s*(?:\/\s*(\d+))?\s*$/.exec(text);
  if (!m) return { type: 'answer', value: Number.NaN };
  return m[2] === undefined ? { type: 'answer', value: Number(m[1]) } : { type: 'answer', value: Number(m[1]), den: Number(m[2]) };
}

/** Die Eingabe „Antwort tippen“ (Option `antworten`, #1129): Ziffernblock, der Zug trägt nur den Text, die Lösung bleibt auf dem Server. */
function typedAnswer(prompt: string, type: string, signs = false): InputPlan {
  return {
    spec: { kind: 'text', prompt: signs ? plainMath(prompt) : `${plainMath(prompt)} (z. B. 3/4, 0,75 oder 75 %)`, pad: signs ? 'sign' : 'math', make: (text) => ({ type, text }) },
    hide: [type],
  };
}

export function inputPlan(game: GameMessage): InputPlan | null {
  const me = game.yourSeat;
  if (me === null || game.result) return null;
  const types = typesOf(game);
  const view = (game.view ?? {}) as Record<string, unknown>;
  // Quiz-Hülle (alle `quiz-…`-Spiele): die offene Frage des eigenen Platzes steht in `quiz.current`.
  if (types.has('quizTyped')) {
    const question = (view as { quiz?: { current?: ({ question: string; signs?: boolean } | null)[] } }).quiz?.current?.[me];
    return question ? typedAnswer(question.question, 'quizTyped', question.signs) : null;
  }
  switch (game.gameId) {
    // Lernspiele mit „Antworten: Tippen“ (#2216): Die Antworten stehen nicht in der Sicht.
    case 'button-quiz':
    case 'einer-gegen-alle': {
      if (!types.has('typed')) return null;
      const v = view as { questions: ({ text: string; signs?: boolean } | null)[]; round: number };
      const q = v.questions[v.round];
      return q ? typedAnswer(q.text, 'typed', q.signs) : null;
    }
    case 'team-relay': {
      if (!types.has('typed')) return null;
      const q = (view as { pool: ({ text: string; signs?: boolean } | null)[] }).pool.find((entry) => entry !== null);
      return q ? typedAnswer(q.text || 'Deine Gruppe liest dir die Frage vor', 'typed', q.signs) : null;
    }
    case 'bible-quiz': {
      if (!types.has('typed')) return null;
      const q = (view as { currentQuestion: { prompt?: string; signs?: boolean } }).currentQuestion;
      return typedAnswer(q.prompt ?? 'Antwort', 'typed', q.signs);
    }
    case 'tower-climb': {
      if (!types.has('typed')) return null;
      const q = (view as { climbers: ({ question: { prompt: string; signs?: boolean } | null } | null)[] }).climbers[me]?.question;
      return q ? typedAnswer(q.prompt, 'typed', q.signs) : null;
    }
    case 'treasure-ladder': {
      if (!types.has('typed')) return null;
      const q = (view as { question: { prompt: string; emojis?: string; signs?: boolean } }).question;
      return typedAnswer(q.emojis ? `${q.prompt} ${q.emojis}` : q.prompt, 'typed', q.signs);
    }
    case 'knowledge-wheel': {
      if (!types.has('typed')) return null;
      const question = (view as { question: { text: string; signs?: boolean } | null }).question;
      return question ? typedAnswer(question.text, 'typed', question.signs) : null;
    }
    case 'duck-rally': {
      if (types.has('typed')) {
        const current = (view as { racers: { currentProblem: { prompt: string; signs?: boolean } | null }[] }).racers[me]?.currentProblem;
        return current ? typedAnswer(current.prompt, 'typed', current.signs) : null;
      }
      if (!types.has('answer')) return null;
      const problem = (view as { racers: { currentProblem: { kind?: string; prompt: string; options: number[] | null } | null }[] }).racers[me]?.currentProblem;
      if (!problem) return null;
      const spec: InputSpec = problem.options
        ? { kind: 'choice', prompt: problem.prompt, options: problem.options.map((n) => ({ label: String(n), move: { type: 'answer', value: n } })) }
        : problem.kind === 'fraction'
          ? { kind: 'text', prompt: `${problem.prompt} (gekürzt, z. B. 5/12)`, make: (text) => fractionMove(text) }
          : { kind: 'number', prompt: problem.prompt, make: (value) => ({ type: 'answer', value }) };
      return { spec, hide: ['answer'] };
    }
    case 'estimate': {
      if (!types.has('answer')) return null;
      const v = view as { questions: ({ text: string; unit: string; min: number; max: number } | null)[]; round: number };
      const q = v.questions[v.round];
      if (!q) return null;
      return { spec: { kind: 'number', prompt: `${q.text} (${q.min}–${q.max} ${q.unit})`, make: (answer) => ({ type: 'answer', answer }) }, hide: ['answer'] };
    }
    case 'timeline': {
      if (!types.has('answer')) return null;
      const v = view as { questions: ({ title: string; items: string[]; band?: { name: string }[] } | null)[]; round: number };
      const q = v.questions[v.round];
      if (!q) return null;
      if (q.band) {
        // Zeitband (#1360): jede Lücke des Bands ist eine Wahl.
        const band = q.band;
        const at = (i: number) => (i === 0 ? `vor ${band[0]?.name ?? ''}` : i === band.length ? `nach ${band[i - 1]!.name}` : `zwischen ${band[i - 1]!.name} und ${band[i]!.name}`);
        const options = Array.from({ length: band.length + 1 }, (_, i) => ({ label: at(i), move: { type: 'answer', answer: [i] } }));
        return { spec: { kind: 'choice', prompt: `Wohin gehört „${q.items[0] ?? ''}“?`, options }, hide: ['answer'] };
      }
      return { spec: { kind: 'order', prompt: `${q.title}: vom frühesten zum spätesten antippen`, items: q.items, make: (answer) => ({ type: 'answer', answer }) }, hide: ['answer'] };
    }
    case 'word-salad': {
      if (!types.has('submit')) return null;
      const v = view as { currentDisplay?: string; currentStem?: string };
      return { spec: { kind: 'text', prompt: `Wörter aus „${v.currentDisplay ?? v.currentStem ?? ''}“`, make: (word) => ({ type: 'submit', word: word.toUpperCase() }) }, hide: ['submit'] };
    }
    case 'category-sprint': {
      if (!types.has('answer')) return null;
      const v = view as { categoryNames: string[]; letters: string[] };
      return {
        spec: { kind: 'text', prompt: `Buchstabe ${v.letters[v.letters.length - 1] ?? ''}`, fields: v.categoryNames, make: (text, category) => ({ type: 'answer', category, text }) },
        hide: ['answer'],
      };
    }
    case 'describe-duel': {
      const kind = types.has('block') ? 'block' : types.has('clue') ? 'clue' : types.has('guess') ? 'guess' : null;
      if (!kind) return null;
      const prompt = kind === 'block' ? 'Sperrwörter, mit Leerzeichen getrennt' : kind === 'clue' ? 'Dein Hinweis' : 'Dein Tipp';
      const make = (text: string) => (kind === 'block' ? { type: 'block', words: text.split(/[\s,]+/).filter(Boolean) } : { type: kind, text });
      return { spec: { kind: 'text', prompt, make }, hide: ['block', 'clue', 'guess'] };
    }
    case 'who-am-i': {
      if (!types.has('guessText')) return null;
      return { spec: { kind: 'text', prompt: 'Wer bist du? Begriff eingeben', make: (text) => ({ type: 'guessText', text }) }, hide: ['guessText'] };
    }
    case 'number-wall': {
      if (!types.has('submit')) return null;
      const v = view as { givens: (number | null)[]; height: number; numberMode?: string };
      return {
        spec: { kind: 'numbers', prompt: 'Rechenmauer füllen', slots: v.givens, height: v.height, scale: v.numberMode === 'decimals' ? 10 : 1, make: (values) => ({ type: 'submit', values }) },
        hide: ['submit'],
      };
    }
    case 'target-number': {
      if (!types.has('submit')) return null;
      const v = view as { cards: number[]; target: number };
      return { spec: { kind: 'calc', prompt: `Ziel: ${v.target}`, cards: v.cards, make: (steps, finalIndex) => ({ type: 'submit', steps, finalIndex }) }, hide: ['submit'] };
    }
  }
  return null;
}

/** Indizes der Beispielzüge, die wegen einer eigenen Eingabe nicht im Fenster stehen. */
export function hiddenMoveIndexes(game: GameMessage): Set<number> {
  const plan = inputPlan(game);
  const hidden = new Set<number>();
  if (!plan) return hidden;
  game.legalMoves.forEach((m, i) => {
    if (plan.hide.includes((m as { type?: string }).type ?? '')) hidden.add(i);
  });
  return hidden;
}

/** Indizes der Züge, die die 2D-Leiste als Knöpfe zeigen darf: nie Beispielzüge samt Lösung (#587). */
export function listedMoveIndexes(game: GameMessage): number[] {
  const hidden = hiddenMoveIndexes(game);
  return game.legalMoves.map((_, i) => i).filter((i) => !hidden.has(i));
}
