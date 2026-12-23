/**
 * Freie Eingaben in VR (#358): Bei manchen Spielen sind die erlaubten Züge des Servers nur
 * Beispiele (Schätzmeister, Wort-Salat …), bei der Enten-Rallye und bei Fix gefunden! stünde
 * dort sogar die Lösung. Für diese Spiele baut die VR-App den Zug selbst aus einer Eingabe
 * (Zahlenfeld, Tastatur, Reihenfolge, Rechnung, Symbol) und blendet die Beispielzüge aus.
 * Der Server prüft den Zug wie jeden anderen. Ohne three.js, damit Tests es prüfen können.
 */
import {
  characterToolLanguage, formTableSubmit, gapLabel, isQuizHullId, parseAnswerTool, sentenceSubmit, sentenceTargets, SPECIAL_CHARACTERS, zoneCount,
  type AnswerTool,
} from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { plainMath } from './math-plain';

export type InputSpec = InputKind & {
  /** „Aufgeben“ (#2216): Zug, der als falsche Antwort zählt, damit keine Lernfrage offen stehen bleibt. */
  giveUp?: unknown;
  /** Bildtafel (`zone(…)`): Ihre Zonen stehen nummeriert im Bild über dem Tisch. */
  zones?: string;
};

type InputKind =
  | { kind: 'number'; prompt: string; make: (value: number) => unknown }
  /** Stellen im Satz antippen bzw. Bausteine in Reihenfolge legen (Werkzeug `satz`). */
  | { kind: 'pick'; prompt: string; items: string[]; make: (chosen: number[]) => unknown }
  /** Eine Eingabe je Zelle nacheinander (Werkzeug `formen`). */
  | { kind: 'cells'; prompt: string; cells: string[]; extra?: string[]; make: (texts: string[]) => unknown }
  /**
   * `pad: 'math'`: startet mit dem Ziffernblock für Brüche, Dezimalzahlen und Prozent (Antwort tippen, #1129); „ABC“ wechselt zur
   * Buchstabentastatur. `pad: 'sign'`: nur die drei Tasten „<“, „=“ und „>“ für Vergleichsaufgaben (Format `zeichen`, #1392).
   */
  | { kind: 'text'; prompt: string; fields?: string[]; pad?: 'math' | 'sign'; /** Zusätzliche Tasten (Sonderzeichen der Sprache). */ extra?: string[]; make: (text: string, field: number) => unknown }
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

/** Was eine offene Frage zum Beantworten mitbringt (aus der Sicht, ohne Lösung). */
export interface AskedQuestion {
  signs?: boolean;
  tool?: string;
}

/**
 * Die Eingabe „Antwort tippen“ (Option `antworten`, #1129): Der Zug trägt nur den Text, die Lösung bleibt auf dem Server.
 * Antwort-Werkzeuge gibt es in VR nicht; `zone`, `satz` und `formen` bekommen eine eigene Bedienung, alle anderen das
 * Tastenfeld (#2216). „Aufgeben“ zählt als falsch, so bleibt nie eine Frage hängen.
 */
function typedAnswer(prompt: string, type: string, question: AskedQuestion = {}): InputPlan {
  const make = (text: string) => ({ type, text });
  const hide = [type];
  const giveUp = make('?');
  const text = plainMath(prompt);
  const tool = question.tool ? parseAnswerTool(question.tool) : null;
  const special = tool ? toolSpec(tool, text, make) : null;
  if (special) return { spec: { ...special, giveUp }, hide };
  if (question.signs) return { spec: { kind: 'text', prompt: text, pad: 'sign', make, giveUp }, hide };
  const language = characterToolLanguage(question.tool);
  if (language) return { spec: { kind: 'text', prompt: text, extra: [...(SPECIAL_CHARACTERS[language] ?? [])], make, giveUp }, hide };
  return { spec: { kind: 'text', prompt: `${text} (z. B. 3/4, 0,75 oder 75 %)`, pad: 'math', make, giveUp }, hide };
}

function toolSpec(tool: AnswerTool, prompt: string, make: (text: string) => unknown): InputSpec | null {
  if (tool.kind === 'zone') {
    const count = zoneCount(tool.task.board);
    const options = Array.from({ length: count }, (_, i) => ({ label: String(i + 1), move: make(String(i + 1)) }));
    return count > 0 ? { kind: 'choice', prompt: `${prompt} (Nummer im Bild)`, options, zones: tool.task.board } : null;
  }
  if (tool.kind === 'satz') {
    const task = tool.task;
    const { tokens, mode } = task;
    const sentence = tokens.map((t, i) => `${i > 0 && t.space ? ' ' : ''}${t.text}`).join('');
    const gaps = mode === 'komma' || mode === 'stelle';
    const targets = mode === 'ordnen' ? tokens.map((_, i) => i) : sentenceTargets(task);
    const items = targets.map((i) => (gaps ? gapLabel(tokens, i) : tokens[i]!.text));
    const how = { wort: 'Wort antippen', woerter: 'alle passenden Wörter antippen', spanne: 'erstes und letztes Wort antippen', stelle: 'Stelle antippen', komma: 'jede Kommastelle antippen', ordnen: 'in der richtigen Reihenfolge antippen' }[mode];
    return {
      kind: 'pick',
      prompt: mode === 'ordnen' ? `${prompt} – ${how}` : `${prompt} – ${how}: ${sentence}`,
      items,
      make: (chosen) => make(sentenceSubmit(task, chosen.map((c) => targets[c]!))),
    };
  }
  if (tool.kind === 'formen') {
    const task = tool.task;
    const cells = task.rows.flatMap((r) => r.cells.flatMap((c, i) => (c ? [`${r.label} · ${task.columns[i] ?? ''}`] : [])));
    return { kind: 'cells', prompt: task.title, cells, extra: [...(SPECIAL_CHARACTERS[task.language] ?? [])], make: (texts) => make(formTableSubmit(task, texts)) };
  }
  return null;
}

/**
 * „Mit Fragen“ (#2216): Man darf schon antworten, während andere ziehen. Außer der Reihe stehen keine Züge in `legalMoves`,
 * die offene Frage steht trotzdem in der Sicht.
 */
function aheadAnswer(game: GameMessage, me: number): InputPlan | null {
  if (!isQuizHullId(game.gameId)) return null;
  const quiz = (game.view as { quiz?: { own: string | null; typed?: boolean; current?: ((AskedQuestion & { question: string; options: string[]; typed?: boolean }) | null)[] } } | null)?.quiz;
  const question = quiz?.own ? quiz.current?.[me] : null;
  if (!question) return null;
  const prompt = `Schon für deinen Zug: ${question.question}`;
  if (quiz!.typed || question.typed) return typedAnswer(prompt, 'quizTyped', question);
  const options = question.options.map((o, i) => ({ label: `${String.fromCharCode(65 + i)}: ${plainMath(o)}`, move: { type: 'quizAnswer', option: i } }));
  return options.length ? { spec: { kind: 'choice', prompt: plainMath(prompt), options }, hide: [] } : null;
}

export function inputPlan(game: GameMessage): InputPlan | null {
  const me = game.yourSeat;
  if (me === null || game.result) return null;
  const types = typesOf(game);
  const view = (game.view ?? {}) as Record<string, unknown>;
  // Quiz-Hülle (alle `quiz-…`-Spiele): die offene Frage des eigenen Platzes steht in `quiz.current`.
  if (types.has('quizTyped')) {
    const question = (view as { quiz?: { current?: ((AskedQuestion & { question: string }) | null)[] } }).quiz?.current?.[me];
    return question ? typedAnswer(question.question, 'quizTyped', question) : null;
  }
  // Aufladen im Drachenei: getippte Aufgabe aus der Sicht.
  if (types.has('chargeTyped')) {
    const open = (view as { charge?: { seats: { current: (AskedQuestion & { question: string }) | null }[] } }).charge?.seats[me]?.current;
    return open ? typedAnswer(open.question, 'chargeTyped', open) : null;
  }
  // Auf dem eigenen Zug stehen die Antworten als Knöpfe am Tisch bzw. im Fenster.
  if (!types.has('quizAnswer')) {
    const ahead = aheadAnswer(game, me);
    if (ahead) return ahead;
  }
  switch (game.gameId) {
    // Lernspiele mit „Antworten: Tippen“ (#2216): Die Antworten stehen nicht in der Sicht.
    case 'button-quiz':
    case 'einer-gegen-alle': {
      if (!types.has('typed')) return null;
      const v = view as { questions: ({ text: string; signs?: boolean; tool?: string } | null)[]; round: number };
      const q = v.questions[v.round];
      return q ? typedAnswer(q.text, 'typed', q) : null;
    }
    case 'team-relay': {
      if (!types.has('typed')) return null;
      const q = (view as { pool: ({ text: string; signs?: boolean; tool?: string } | null)[] }).pool.find((entry) => entry !== null);
      return q ? typedAnswer(q.text || 'Deine Gruppe liest dir die Frage vor', 'typed', q) : null;
    }
    case 'bible-quiz': {
      if (!types.has('typed')) return null;
      const q = (view as { currentQuestion: { prompt?: string; signs?: boolean; tool?: string } }).currentQuestion;
      return typedAnswer(q.prompt ?? 'Antwort', 'typed', q);
    }
    case 'tower-climb': {
      if (!types.has('typed')) return null;
      const q = (view as { climbers: ({ question: { prompt: string; signs?: boolean; tool?: string } | null } | null)[] }).climbers[me]?.question;
      return q ? typedAnswer(q.prompt, 'typed', q) : null;
    }
    case 'treasure-ladder': {
      if (!types.has('typed')) return null;
      const q = (view as { question: { prompt: string; emojis?: string; signs?: boolean; tool?: string } }).question;
      return typedAnswer(q.emojis ? `${q.prompt} ${q.emojis}` : q.prompt, 'typed', q);
    }
    case 'knowledge-wheel': {
      if (!types.has('typed')) return null;
      const question = (view as { question: { text: string; signs?: boolean; tool?: string } | null }).question;
      return question ? typedAnswer(question.text, 'typed', question) : null;
    }
    case 'duck-rally': {
      if (types.has('typed')) {
        const current = (view as { racers: { currentProblem: { prompt: string; signs?: boolean; tool?: string } | null }[] }).racers[me]?.currentProblem;
        return current ? typedAnswer(current.prompt, 'typed', current) : null;
      }
      if (!types.has('answer')) return null;
      const problem = (view as { racers: { currentProblem: { kind?: string; prompt: string; options: number[] | null; choices?: string[] } | null }[] }).racers[me]?.currentProblem;
      if (!problem) return null;
      // Fragen aus eigenem Stoff: die Antworten zur Wahl, der Zug trägt ihren Index.
      const spec: InputSpec = problem.choices
        ? { kind: 'choice', prompt: plainMath(problem.prompt), options: problem.choices.map((label, value) => ({ label: plainMath(label), move: { type: 'answer', value } })) }
        : problem.options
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
