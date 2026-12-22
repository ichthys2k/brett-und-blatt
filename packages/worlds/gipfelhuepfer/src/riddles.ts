import { Rng, deriveItems, isSentenceAnswer, stemFromChoice, typedFieldsOf, type ChoiceItem, type LearnItem, type TypedFields } from '@brett-und-blatt/engine';

/*
 * Rätseltor-Aufgaben für „Gipfelhüpfer“ (#1618):
 * Kombiniert Lernstoff aus dem Lernen-Hub (`deriveItems` → `'choice'`) mit 16 eingebauten
 * kindgerechten Wissens- und Rechenrätseln (inkl. LaTeX für `<MathText />`).
 * Strikt frei von `three`, React, Rapier und DOM.
 */

export interface GipfelRiddle extends TypedFields {
  id: string;
  question: string;
  /** Emoji, Bilddatei oder Zeichnung (`figur:…`) zur Frage (#2216). */
  image?: string;
  options: readonly [string, string, string, string];
  correctIndex: number;
  sourceLabel?: string;
  /** Auch bei „Rätsel tippen“ wählen (Satzantwort). */
  choose?: boolean;
}

interface BuiltinRiddleSpec {
  id: string;
  question: string;
  correct: string;
  wrong: readonly [string, string, string];
  sourceLabel?: string;
}

export const BUILTIN_GIPFEL_RIDDLES: readonly BuiltinRiddleSpec[] = [
  {
    id: 'r-add-1',
    question: 'Rechne im Kopf: \\(7 \\cdot 8 =\\) ?',
    correct: '56',
    wrong: ['54', '48', '64'],
    sourceLabel: 'Kopfrechnen',
  },
  {
    id: 'r-bruch-1',
    question: 'Wie viel sind \\(\\frac{1}{2} + \\frac{1}{4}\\) ?',
    correct: '\\(\\frac{3}{4}\\)',
    wrong: ['\\(\\frac{2}{6}\\)', '\\(\\frac{1}{4}\\)', '\\(\\frac{2}{3}\\)'],
    sourceLabel: 'Brüche',
  },
  {
    id: 'r-geo-1',
    question: 'Wie viele Ecken hat ein Würfel?',
    correct: '8 Ecken',
    wrong: ['6 Ecken', '12 Ecken', '4 Ecken'],
    sourceLabel: 'Geometrie',
  },
  {
    id: 'r-zeit-1',
    question: 'Wie viele Minuten haben zweieinhalb Stunden?',
    correct: '150 Minuten',
    wrong: ['120 Minuten', '140 Minuten', '180 Minuten'],
    sourceLabel: 'Sachrechnen',
  },
  {
    id: 'r-bruch-2',
    question: 'Welcher Bruch entspricht genau \\(0{,}5\\) ?',
    correct: '\\(\\frac{1}{2}\\)',
    wrong: ['\\(\\frac{1}{5}\\)', '\\(\\frac{2}{5}\\)', '\\(\\frac{1}{4}\\)'],
    sourceLabel: 'Brüche',
  },
  {
    id: 'r-mult-2',
    question: 'Rechne geschickt: \\(125 \\cdot 8 =\\) ?',
    correct: '1000',
    wrong: ['800', '900', '1200'],
    sourceLabel: 'Kopfrechnen',
  },
  {
    id: 'r-natur-1',
    question: 'Welcher Planet liegt der Sonne am nächsten?',
    correct: 'Merkur',
    wrong: ['Venus', 'Mars', 'Jupiter'],
    sourceLabel: 'Weltwissen',
  },
  {
    id: 'r-natur-2',
    question: 'Wie viele Beine hat eine Honigbiene (wie jedes Insekt)?',
    correct: '6 Beine',
    wrong: ['4 Beine', '8 Beine', '10 Beine'],
    sourceLabel: 'Natur',
  },
  {
    id: 'r-geo-2',
    question: 'Wie groß ist die Winkelsumme in jedem Dreieck?',
    correct: '\\(180^\\circ\\)',
    wrong: ['\\(90^\\circ\\)', '\\(270^\\circ\\)', '\\(360^\\circ\\)'],
    sourceLabel: 'Geometrie',
  },
  {
    id: 'r-geo-3',
    question: 'Welchen Umfang hat ein Quadrat mit Seitenlänge \\(6\\text{ cm}\\)?',
    correct: '\\(24\\text{ cm}\\)',
    wrong: ['\\(12\\text{ cm}\\)', '\\(36\\text{ cm}\\)', '\\(18\\text{ cm}\\)'],
    sourceLabel: 'Geometrie',
  },
  {
    id: 'r-einheit-1',
    question: 'Wie viele Gramm sind \\(2{,}5\\text{ kg}\\)?',
    correct: '2500 g',
    wrong: ['250 g', '2050 g', '25 000 g'],
    sourceLabel: 'Größen',
  },
  {
    id: 'r-sprache-1',
    question: 'Welche Wortart beschreibt man als „Tunwort“?',
    correct: 'Verb',
    wrong: ['Nomen', 'Adjektiv', 'Artikel'],
    sourceLabel: 'Deutsch',
  },
  {
    id: 'r-geo-de',
    question: 'Welcher ist der höchste Berg Deutschlands?',
    correct: 'Zugspitze',
    wrong: ['Feldberg', 'Brocken', 'Watzmann'],
    sourceLabel: 'Erdkunde',
  },
  {
    id: 'r-potenz-1',
    question: 'Berechne \\(3^3\\):',
    correct: '27',
    wrong: ['9', '18', '81'],
    sourceLabel: 'Mathe',
  },
  {
    id: 'r-musik-1',
    question: 'Wie viele Saiten hat eine klassische Konzertgitarre?',
    correct: '6 Saiten',
    wrong: ['4 Saiten', '5 Saiten', '8 Saiten'],
    sourceLabel: 'Musik',
  },
  {
    id: 'r-bruch-3',
    question: 'Kürze \\(\\frac{6}{9}\\) vollständig:',
    correct: '\\(\\frac{2}{3}\\)',
    wrong: ['\\(\\frac{3}{4}\\)', '\\(\\frac{1}{3}\\)', '\\(\\frac{2}{6}\\)'],
    sourceLabel: 'Brüche',
  },
];

function shuffleWithCorrect(
  correct: string,
  wrongPool: readonly string[],
  rng: Rng,
): { options: [string, string, string, string]; correctIndex: number } | null {
  const uniqueWrong: string[] = [];
  const seen = new Set<string>([correct.trim().toLowerCase()]);
  for (const w of wrongPool) {
    const clean = w.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    uniqueWrong.push(clean);
    if (uniqueWrong.length >= 3) break;
  }
  if (uniqueWrong.length < 3) return null;

  const indexed = rng.shuffle([
    { text: correct, isCorrect: true },
    { text: uniqueWrong[0]!, isCorrect: false },
    { text: uniqueWrong[1]!, isCorrect: false },
    { text: uniqueWrong[2]!, isCorrect: false },
  ]);
  return {
    options: [indexed[0]!.text, indexed[1]!.text, indexed[2]!.text, indexed[3]!.text],
    correctIndex: indexed.findIndex((o) => o.isCorrect),
  };
}

function fromChoiceItem(item: ChoiceItem, index: number, rng: Rng): GipfelRiddle | null {
  const question = item.question.trim();
  const correct = item.correct.trim();
  if ((!question && !item.image) || !correct) return null;
  const arranged = shuffleWithCorrect(correct, item.wrong, rng);
  if (!arranged) return null;
  return {
    id: item.id || `learn-${index}`,
    question,
    ...(item.image ? { image: item.image } : {}),
    ...typedFieldsOf(stemFromChoice(item)),
    // Satzantworten werden auch bei „Rätsel tippen“ gewählt.
    ...(isSentenceAnswer(item) ? { choose: true } : {}),
    options: arranged.options,
    correctIndex: arranged.correctIndex,
    ...(item.deck ? { sourceLabel: item.deck.split('::').pop() ?? item.deck } : item.category ? { sourceLabel: item.category } : {}),
  };
}

/** Wandelt beliebige Lerneinträge aus dem Lernen-Hub in Rätseltor-Aufgaben um. */
export function riddlesFromLearnItems(items: readonly LearnItem[], seed = 'gipfel-lern'): GipfelRiddle[] {
  if (items.length === 0) return [];
  const rng = Rng.fromSeed(seed, 'derive');
  const choices = deriveItems(items, 'choice', rng, { wrongCount: 3 });
  const out: GipfelRiddle[] = [];
  for (let i = 0; i < choices.length; i += 1) {
    const r = fromChoiceItem(choices[i]!, i, rng);
    if (r) out.push(r);
  }
  return out;
}

/** Erstellt den Standard-Rätselpool (Lernen-Hub-Einträge bevorzugt, aufgefüllt mit eingebauten Aufgaben). */
export function buildRiddlePool(learnItems: readonly LearnItem[] = [], seed = 'gipfel'): GipfelRiddle[] {
  const fromHub = riddlesFromLearnItems(learnItems, seed);
  const rng = Rng.fromSeed(seed, 'builtin');
  const builtins: GipfelRiddle[] = [];
  for (const spec of BUILTIN_GIPFEL_RIDDLES) {
    const arranged = shuffleWithCorrect(spec.correct, spec.wrong, rng);
    if (!arranged) continue;
    builtins.push({
      id: spec.id,
      question: spec.question,
      options: arranged.options,
      correctIndex: arranged.correctIndex,
      ...(spec.sourceLabel ? { sourceLabel: spec.sourceLabel } : {}),
    });
  }
  return [...fromHub, ...builtins];
}

/** Wählt deterministisch eine Aufgabe für Tor + Fehlversuch aus. */
export function pickRiddle(
  pool: readonly GipfelRiddle[],
  gateId: string,
  attempt: number,
  seed = 'gipfel',
): GipfelRiddle {
  const list = pool.length > 0 ? pool : buildRiddlePool([], seed);
  const rng = Rng.fromSeed(`${seed}/${gateId}/${attempt}`, 'pick');
  const idx = rng.int(list.length);
  return list[idx]!;
}
