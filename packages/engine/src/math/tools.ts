/*
 * Antwort-Werkzeuge (#1775): Eine Aufgabenvorlage kann im Feld „Werkzeug“ ein Werkzeug nennen, mit dem die Antwort entsteht – statt des
 * Eingabefelds zeigt die Oberfläche dann z. B. das schriftliche Rechnen auf Karopapier. Das Werkzeug liefert am Ende eine Antwort als Text,
 * die wie jede getippte Antwort `checkTypedAnswer` prüft; Spiele und Prüfung ändern sich nicht.
 *
 * Schreibweise im Feld (wie beim Bild, Zahlen und Ausdrücke mit „;“ getrennt, Variablen der Vorlage erlaubt):
 *   schriftlich(plus; a; b)        zwei bis vier Summanden
 *   schriftlich(minus; a; b)       Minuend, Subtrahend (das Verfahren wählt später die Lehrkraft, es steht nicht im Feld)
 *   schriftlich(mal; a; b)
 *   schriftlich(geteilt; a; b)
 *   schriftlich(geteilt-dezimal; a; b)   Division, die bis zum Ende aufgeht (Nullen anhängen) statt mit Rest, auch bei ganzen Zahlen (7 : 4 = 1,75)
 *   Dezimalzahlen (#1780): Die Zahlen des Werkzeugs „schriftlich“ dürfen bis zu vier Nachkommastellen haben, das Komma ist der Dezimaltrenner:
 *   schriftlich(plus; 3,75; 12,4), schriftlich(mal; 3,75; 1,2), schriftlich(geteilt; 0,36; 0,4). Eine Vorlage schreibt wie immer Ausdrücke
 *   (`schriftlich(plus; a; b)`); die Aufgabe trägt dann die Zahlen mit Komma. Die Nachkommastellen entscheidet der Wert (3,5 → eine Stelle).
 *   stellenwert(legen; zahl)       Stellenwerttafel mit Plättchen (#1778): Zahl legen
 *   stellenwert(buendeln; T; H; Z; E)   vorgelegte Plättchen bündeln
 *   zahlenstrahl(einordnen; von; bis; schritt; zahl[; raster])   Marker auf den Platz der Zahl setzen
 *   zahlenstrahl(runden; von; bis; schritt; zahl)                Marker zur nächsten Marke ziehen
 *   malkreuz(a; b)                 Malkreuz zur halbschriftlichen Multiplikation (#1779): Teilprodukte, dann Summe; Antwort a · b
 *   waage(a; b; c; d)              Gleichung a·x + b = c·x + d durch Umformen lösen (Zahlen auch negativ); Antwort x
 *   waage(klammer; a; b; c)        Gleichung a(x + b) = c; erster Schritt „Klammer ausmultiplizieren“ (#1811); Antwort x
 *   waage(klammer; a; b; c; d)     Gleichung a(x + b) = c(x + d)
 *   gerade(m; b)                   zwei Punkte der Geraden y = m·x + b setzen (m, b auch negativ); Antwort m, bei falschen Punkten die gezeichnete Gleichung
 *   betrag(a; d; e) | wurzel(a; d; e)  dasselbe für y = a·|x − d| + e (Spitze) und y = a·√(x − d) + e (Anfangspunkt); Antwort a (#1902)
 *   parabel(a; d; e)               Scheitel und einen Punkt der Parabel y = a·(x − d)² + e setzen (a ganz, −3 bis 3 ohne 0; Scheitel im Gitter); Antwort a, bei falschen Punkten die gezeichnete Gleichung (#1902)
 *   gerade(z/n; b)                 dasselbe mit gebrochener Steigung (z. B. gerade(1/2; 1)); Antwort „1/2“ (#1811)
 *   kacheln(zusammenfassen; a; b; c; d; was) | kacheln(ausmultiplizieren; a; b; was) | kacheln(ausmultiplizieren; p; a; q; b; was) | kacheln(quadratisch; p; a; b; q; c; d; was) | kacheln(gleichung; a; b; c; d)   Algebra-Kacheln (#1972, `tileTools.ts`)
 *   umformen(zusammenfassen; a; b; c; d; was) | umformen(klammer; a; b; c; d; was) | umformen(gleichung; a; b; c; d)   Termumformen Zeile für Zeile (#1972, `rewriteTools.ts`)
 *   kasse(preis; bezahlt)          Wechselgeld herausgeben (#1769): beide Beträge in Cent, das Kind legt Münzen und Scheine hin; Antwort der Betrag mit Komma („1,55“, Format geld)
 *   zone(tafel)                    Bildzonen antippen (#2012): Die Zone einer Bildtafel (`zone(pflanzenzelle)`) wählen; Antwort ihre Nummer „3“. Das Werkzeug
 *                                 enthält die Lösung nicht und entsteht nur aus Bildzonen (`learnItems.ts`), nie aus einer Aufgabenvorlage; kein festes Ergebnis.
 *   satz(modus; zusatz; Wörter)    im Satz antippen, Kommas setzen, Bausteine ordnen (#2006, `sentence/tool.ts`); entsteht nur aus Satz-Notizen.
 *   gleichung(g)                   Reaktionsgleichung ausgleichen (#2006, `chem/`): Koeffizienten je Stoff einstellen; g ist die Nummer aus `EQUATIONS`,
 *                                 in Vorlagen die Variable `g: gleichung(leicht)` mit Format `chemie:gleichung`; Antwort „2 H₂ + O₂ → 2 H₂O“
 *   reihenfolge([…])              Teile in die richtige Reihenfolge legen (#2297, `order.ts`): die gemischten Teile, ohne Lösung; entsteht nur aus
 *                                 Reihenfolge-Fragen (Spiele, Lernschicht), nie aus Aufgabenvorlagen.
 *   formen([…])                    Formentabelle ausfüllen (#2216, `lang/formTableTool.ts`); entsteht nur aus Wortformen-Notizen.
 *   taste(ton)                     Klaviertaste antippen (#2006, `music/keyTool.ts`): ton wie in `music/theory.ts` (`taste(t)`, `taste(fis1)`); Antwort
 *                                 der Tonname, Format `musik:ton`. Die Oktave zählt nicht.
 * (Einzelheiten und Grenzen in `numberTools.ts`.)
 * Die fertige Aufgabe trägt den Aufruf mit eingesetzten Zahlen, z. B. `schriftlich(minus; 532; 278)` (`parseAnswerTool` liest ihn).
 * Die Lösung steht nie darin – sie bestimmt `answerToolResult` aus den Zahlen, nur auf dem Gerät.
 */
import { buildRewrite, REWRITE_ARITY, REWRITE_WORDS, rewriteResult, type RewriteMode, type RewriteTask } from './rewriteTools';
import { buildTiles, tileArity, TILE_WORDS, tileResult, type TileMode, type TileTask } from './tileTools';
import { buildCashier, cashierResult, type CashTask } from './cashierTools';
import { buildCross, crossResult, type CrossTask } from './multiplyTools';
import { buildParabola, parabolaResult, type ParabolaTask } from './parabelTools';
import { buildLine, buildScale, lineResult, SCALE_PAREN_WORD, scaleResult, type LineTask, type ScaleTask } from './algebraTools';
import {
  buildNumberLine,
  buildPlaceValue,
  numberLineResult,
  placeValueResult,
  STELLENWERT_MODES,
  stellenwertArity,
  ZAHLENSTRAHL_MODES,
  zahlenstrahlArity,
  type NumberLineTask,
  type PlaceValueTask,
  type StellenwertMode,
  type ZahlenstrahlMode,
} from './numberTools';
import { buildOrderTask, isOrderTool, ORDER_ANSWER_MAX, type OrderTask } from '../order';
import { equationOf, equationText, type ChemEquation } from '../chem/equations';
import { characterToolLanguage } from '../lang/characters';
import { MathError } from './rational';
import { buildKeyTask, keyResult, type KeyTask } from '../music/keyTool';
import { MAP_BOARDS } from '../geo/catalog';
import { ZONE_BOARDS, zoneCount } from './zoneBoards';
import { buildFormTableTask, FORM_TABLE_TOOL_MAX, isFormTableTool, type FormTableTask } from '../lang/formTableTool';
import { buildSentenceTask, SENTENCE_MODES, SENTENCE_TOOL_MAX, type SentenceTask } from '../sentence/tool';
import { MAX_DECIMALS, validateWrittenTask, writtenLayout, type WrittenOp, type WrittenTask } from './written';

/** Namen der bekannten Werkzeuge. */
export const ANSWER_TOOLS = ['schriftlich', 'stellenwert', 'zahlenstrahl', 'malkreuz', 'waage', 'gerade', 'parabel', 'betrag', 'wurzel', 'kasse', 'kacheln', 'umformen', 'zone', 'satz', 'gleichung', 'taste', 'formen', 'reihenfolge'] as const;
export type AnswerToolName = (typeof ANSWER_TOOLS)[number];

export type WrittenAnswerTool = { kind: 'schriftlich'; task: WrittenTask };
export type PlaceValueAnswerTool = { kind: 'stellenwert'; task: PlaceValueTask };
export type NumberLineAnswerTool = { kind: 'zahlenstrahl'; task: NumberLineTask };
export type CrossAnswerTool = { kind: 'malkreuz'; task: CrossTask };
export type ScaleAnswerTool = { kind: 'waage'; task: ScaleTask };
export type LineAnswerTool = { kind: 'gerade'; task: LineTask };
export type ParabolaAnswerTool = { kind: 'parabel'; task: ParabolaTask } | { kind: 'betrag'; task: ParabolaTask } | { kind: 'wurzel'; task: ParabolaTask };
export type CashierAnswerTool = { kind: 'kasse'; task: CashTask };
export type TilesAnswerTool = { kind: 'kacheln'; task: TileTask };
export type RewriteAnswerTool = { kind: 'umformen'; task: RewriteTask };
export type ZoneAnswerTool = { kind: 'zone'; task: { board: string } };
export type SentenceAnswerTool = { kind: 'satz'; task: SentenceTask };
export type EquationAnswerTool = { kind: 'gleichung'; task: ChemEquation };
export type KeyAnswerTool = { kind: 'taste'; task: KeyTask };
export type FormTableAnswerTool = { kind: 'formen'; task: FormTableTask };
export type OrderAnswerTool = { kind: 'reihenfolge'; task: OrderTask };
export type AnswerTool = OrderAnswerTool | FormTableAnswerTool | KeyAnswerTool | EquationAnswerTool | SentenceAnswerTool | ZoneAnswerTool | TilesAnswerTool | RewriteAnswerTool | WrittenAnswerTool | PlaceValueAnswerTool | NumberLineAnswerTool | CrossAnswerTool | ScaleAnswerTool | LineAnswerTool | ParabolaAnswerTool | CashierAnswerTool;

/** Werkzeuge ohne Wort vor den Zahlen: `malkreuz(a; b)`, `waage(a; b; c; d)`, `gerade(m; b)`. */
const WORDLESS: readonly AnswerToolName[] = ['malkreuz', 'waage', 'gerade', 'parabel', 'betrag', 'wurzel', 'kasse', 'gleichung', 'taste'];
/** Werkzeuge, deren Zahlen auch negativ sein dürfen. */
export const SIGNED_TOOLS: readonly AnswerToolName[] = ['waage', 'gerade', 'parabel', 'betrag', 'wurzel', 'kacheln', 'umformen'];

/** Rechenzeichen im Feld → Rechenart des schriftlichen Verfahrens. */
export const WRITTEN_OP_WORDS: Readonly<Record<string, WrittenOp>> = { plus: 'add', minus: 'sub', mal: 'mul', geteilt: 'div', 'geteilt-dezimal': 'div' };
const OP_WORD: Readonly<Record<WrittenOp, string>> = { add: 'plus', sub: 'minus', mul: 'mal', div: 'geteilt' };
const EXACT_DIVISION_WORD = 'geteilt-dezimal';
/** Eine Zahl des Werkzeugs „schriftlich“: ganz oder mit Komma und bis zu vier Nachkommastellen. */
const WRITTEN_NUMBER = new RegExp(`^\\d{1,9}(,\\d{1,${MAX_DECIMALS}})?$`);

/** Der Beispielaufruf je Werkzeug für Fehlermeldungen. */
const EXAMPLES: Readonly<Record<AnswerToolName, string>> = {
  schriftlich: 'schriftlich(minus; 532; 278)',
  stellenwert: 'stellenwert(legen; 347)',
  zahlenstrahl: 'zahlenstrahl(einordnen; 0; 100; 10; 70)',
  malkreuz: 'malkreuz(23; 14)',
  waage: 'waage(2; 3; 1; 5)',
  gerade: 'gerade(2; -1)',
  parabel: 'parabel(1; 2; -1)',
  betrag: 'betrag(-1; 1; 2)',
  wurzel: 'wurzel(2; -1; 0)',
  kasse: 'kasse(345; 500)',
  kacheln: 'kacheln(zusammenfassen; 2; 3; -1; 1; 1)',
  umformen: 'umformen(gleichung; 3; 1; 0; 7)',
  zone: 'zone(pflanzenzelle)',
  satz: 'satz(wort; -; Der|Hund|bellt.)',
  gleichung: 'gleichung(1)',
  taste: 'taste(fis1)',
  formen: 'formen([…])',
  reihenfolge: 'reihenfolge(["b","a","c"])',
};

const CALL = /^([a-zäöü]+)\s*\(([\s\S]*)\)$/i;

/** Teilt `a; b; c` an Semikolons außerhalb von Klammern (kein Import aus `template.ts`, um Kreise zu vermeiden). */
function splitArgs(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of text.replace(/<br\s*\/?>/gi, ';')) {
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    if (c === ';' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += c;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Zerlegt den Aufruf in Namen und Teile; null, wenn er nicht wie `name(…)` aussieht. */
export function splitToolCall(spec: string): { name: string; args: string[] } | null {
  const m = CALL.exec(spec.replace(/<br\s*\/?>/gi, ' ').trim());
  if (!m) return null;
  return { name: m[1]!.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'), args: splitArgs(m[2]!) };
}

/** Wörter, die das erste Teil des Aufrufs sein darf, je Werkzeug. */
const WORDS: Readonly<Record<AnswerToolName, readonly string[]>> = {
  schriftlich: Object.keys(WRITTEN_OP_WORDS),
  stellenwert: STELLENWERT_MODES,
  zahlenstrahl: ZAHLENSTRAHL_MODES,
  malkreuz: [],
  waage: [],
  gerade: [],
  parabel: [],
  betrag: [],
  wurzel: [],
  kasse: [],
  kacheln: TILE_WORDS,
  umformen: REWRITE_WORDS,
  zone: [...Object.keys(ZONE_BOARDS), ...Object.keys(MAP_BOARDS)],
  satz: SENTENCE_MODES,
  gleichung: [],
  taste: [],
  formen: [],
  reihenfolge: [],
};

/** Wie viele Zahlen nach dem Wort folgen müssen: [kleinste, größte]. */
function arity(name: AnswerToolName, word: string): [number, number] {
  if (name === 'zone' || name === 'satz' || name === 'formen' || name === 'reihenfolge') return [0, 0];
  if (name === 'gleichung' || name === 'taste') return [1, 1];
  if (name === 'malkreuz' || name === 'gerade' || name === 'kasse') return [2, 2];
  if (name === 'parabel' || name === 'betrag' || name === 'wurzel') return [3, 3];
  if (name === 'waage') return [4, 4];
  if (name === 'kacheln') return tileArity(word as TileMode);
  if (name === 'umformen') return [REWRITE_ARITY[word as RewriteMode], REWRITE_ARITY[word as RewriteMode]];
  if (name === 'stellenwert') return stellenwertArity(word as StellenwertMode);
  if (name === 'zahlenstrahl') return zahlenstrahlArity(word as ZahlenstrahlMode);
  return WRITTEN_OP_WORDS[word] === 'add' ? [2, 4] : [2, 2];
}

/** Prüft Namen, Wort (Rechenart bzw. Art) und Anzahl der Zahlen eines Aufrufs in der Vorlage (noch ohne Werte); wirft `MathError`. */
export function checkToolShape(name: string, args: readonly string[]): { name: AnswerToolName; word: string; numbers: string[] } {
  if (!(ANSWER_TOOLS as readonly string[]).includes(name)) throw new MathError(`Werkzeug „${name}“ gibt es nicht (${ANSWER_TOOLS.join(', ')})`);
  const tool = name as AnswerToolName;
  if (tool === 'zone') throw new MathError('zone entsteht nur aus Bildzonen, nicht in Vorlagen');
  if (tool === 'satz') throw new MathError('satz entsteht nur aus Satz-Notizen, nicht in Vorlagen');
  if (tool === 'formen') throw new MathError('formen entsteht nur aus Wortformen-Notizen, nicht in Vorlagen');
  if (tool === 'reihenfolge') throw new MathError('reihenfolge entsteht nur aus Reihenfolge-Fragen, nicht in Vorlagen');
  if (tool === 'waage' && args[0]?.toLowerCase() === SCALE_PAREN_WORD) {
    const numbers = args.slice(1);
    if (numbers.length < 3 || numbers.length > 4) throw new MathError(`Werkzeug waage(klammer; …): 3 oder 4 Zahlen erwartet (a(x + b) = c bzw. a(x + b) = c(x + d)), nicht ${numbers.length}`);
    return { name: tool, word: SCALE_PAREN_WORD, numbers };
  }
  if (WORDLESS.includes(tool)) {
    const [min, max] = arity(tool, '');
    if (args.length < min || args.length > max) throw new MathError(`Werkzeug ${tool}: genau ${min} Zahlen erwartet, nicht ${args.length}`);
    return { name: tool, word: '', numbers: [...args] };
  }
  const [first, ...numbers] = args;
  const word = first?.toLowerCase() ?? '';
  const words = WORDS[tool];
  if (!words.includes(word)) {
    const list = words.length > 2 ? `${words.slice(0, -1).join(', ')} oder ${words[words.length - 1]}` : words.join(' oder ');
    throw new MathError(`Werkzeug ${tool}: erwartet ${list}, nicht „${first ?? ''}“`);
  }
  const [min, max] = arity(tool, word);
  if (numbers.length < min || numbers.length > max) throw new MathError(`Werkzeug ${tool}(${word}; …): ${min === max ? `genau ${min}` : `${min} bis ${max}`} Zahlen erwartet, nicht ${numbers.length}`);
  return { name: tool, word, numbers };
}

/** Der Aufruf mit fertigen Zahlen, wie ihn die Aufgabe trägt, z. B. `schriftlich(minus; 532; 278)`. */
export function answerToolCode(name: AnswerToolName, word: string, numbers: readonly (number | string)[]): string {
  return `${name}(${[...(word ? [word] : []), ...numbers].join('; ')})`;
}

/** Wie `answerToolCode` für schriftliches Rechnen mit der Rechenart. */
export const writtenToolCode = (op: WrittenOp, numbers: readonly (number | string)[], exact = false): string => answerToolCode('schriftlich', op === 'div' && exact ? EXACT_DIVISION_WORD : OP_WORD[op], numbers);

/** Ist das ein Aufruf des Werkzeugs „satz“? Er trägt den ganzen Satz und darf deshalb länger sein als andere. */
export const isSentenceTool = (spec: string | undefined): boolean => /^satz\(/.test((spec ?? '').trim());
const toolMax = (spec: string): number => (isSentenceTool(spec) ? SENTENCE_TOOL_MAX : isFormTableTool(spec) ? FORM_TABLE_TOOL_MAX : isOrderTool(spec) ? ORDER_ANSWER_MAX * 3 : 200);

/** Baut die Aufgabe aus einem fertig eingesetzten Aufruf; eine Meldung, wenn sie nicht taugt (Zahlen nur ganz, ab 0, höchstens neun Stellen). */
function buildTool(spec: string): AnswerTool | string {
  if (typeof spec !== 'string' || !spec.trim()) return 'Werkzeug fehlt.';
  // Reihenfolge: eigener Leser (JSON).
  if (isOrderTool(spec)) {
    const task = buildOrderTask(spec);
    return typeof task === 'string' ? task : { kind: 'reihenfolge', task };
  }
  // Formentabelle: eigener Leser (JSON).
  if (isFormTableTool(spec)) {
    const task = buildFormTableTask(spec);
    return typeof task === 'string' ? task : { kind: 'formen', task };
  }
  // Satz (#2006): eigener Leser, denn im Satz dürfen Semikolon und Klammern stehen.
  if (isSentenceTool(spec)) {
    const task = buildSentenceTask(spec);
    return typeof task === 'string' ? task : { kind: 'satz', task };
  }
  const call = splitToolCall(spec);
  if (!call) return `Werkzeug „${spec}“: erwartet z. B. ${EXAMPLES.schriftlich}.`;
  // Bildzonen (#2012): `zone(<tafel>)` ohne Zahlen, die Tafel muss eingebaut sein.
  if (call.name === 'zone') {
    const board = call.args[0]?.toLowerCase();
    if (call.args.length !== 1 || !board || zoneCount(board) === 0) return `Werkzeug zone: erwartet eine Bildtafel (${[...Object.keys(ZONE_BOARDS), ...Object.keys(MAP_BOARDS)].join(', ')}), z. B. ${EXAMPLES.zone}.`;
    return { kind: 'zone', task: { board } };
  }
  let shape: ReturnType<typeof checkToolShape>;
  try {
    shape = checkToolShape(call.name, call.args);
  } catch (e) {
    if (e instanceof MathError) return e.message;
    throw e;
  }
  if (shape.name === 'taste') {
    const task = buildKeyTask(shape.numbers[0]!);
    return typeof task === 'string' ? task : { kind: 'taste', task };
  }
  const signed = SIGNED_TOOLS.includes(shape.name);
  const written = shape.name === 'schriftlich';
  if (shape.name === 'gerade' && /^-?\d{1,9}\/\d{1,9}$/.test(shape.numbers[0] ?? '')) {
    // Gebrochene Steigung: gerade(z/n; b)
    const [z, n] = shape.numbers[0]!.split('/').map(Number) as [number, number];
    if (n === 0) return 'Werkzeug gerade: Der Nenner der Steigung darf nicht 0 sein.';
    if (!/^-?\d{1,9}$/.test(shape.numbers[1] ?? '')) return 'Werkzeug gerade: Der Achsenabschnitt ist eine ganze Zahl.';
    const task = buildLine([z, Number(shape.numbers[1])], n);
    return typeof task === 'string' ? task : { kind: 'gerade', task };
  }
  if (written) {
    if (!shape.numbers.every((n) => WRITTEN_NUMBER.test(n))) return `Werkzeug schriftlich: nur Zahlen ab 0 mit höchstens neun Ziffern und höchstens ${MAX_DECIMALS} Nachkommastellen (Komma).`;
  } else if (!shape.numbers.every((n) => (signed ? /^-?\d{1,9}$/ : /^\d{1,9}$/).test(n))) return `Werkzeug ${shape.name}: nur ganze Zahlen ${signed ? '' : 'ab 0 '}mit höchstens neun Stellen.`;
  const numbers = shape.numbers.map((n) => Number(n.replace(',', '')));
  if (shape.name === 'gleichung') {
    const task = equationOf(numbers[0]!);
    return task ? { kind: 'gleichung', task } : `Werkzeug gleichung: Die Gleichung Nr. ${numbers[0]} gibt es nicht.`;
  }
  if (shape.name === 'malkreuz') {
    const task = buildCross(numbers);
    return typeof task === 'string' ? task : { kind: 'malkreuz', task };
  }
  if (shape.name === 'waage') {
    const task = buildScale(numbers, shape.word);
    return typeof task === 'string' ? task : { kind: 'waage', task };
  }
  if (shape.name === 'kacheln') {
    const task = buildTiles(shape.word, numbers);
    return typeof task === 'string' ? task : { kind: 'kacheln', task };
  }
  if (shape.name === 'umformen') {
    const task = buildRewrite(shape.word, numbers);
    return typeof task === 'string' ? task : { kind: 'umformen', task };
  }
  if (shape.name === 'kasse') {
    const task = buildCashier(numbers);
    return typeof task === 'string' ? task : { kind: 'kasse', task };
  }
  if (shape.name === 'gerade') {
    const task = buildLine(numbers);
    return typeof task === 'string' ? task : { kind: 'gerade', task };
  }
  if (shape.name === 'parabel' || shape.name === 'betrag' || shape.name === 'wurzel') {
    const task = buildParabola(numbers, shape.name);
    return typeof task === 'string' ? task : ({ kind: shape.name, task } as ParabolaAnswerTool);
  }
  if (shape.name === 'stellenwert') {
    const task = buildPlaceValue(shape.word as StellenwertMode, numbers);
    return typeof task === 'string' ? task : { kind: 'stellenwert', task };
  }
  if (shape.name === 'zahlenstrahl') {
    const task = buildNumberLine(shape.word as ZahlenstrahlMode, numbers);
    return typeof task === 'string' ? task : { kind: 'zahlenstrahl', task };
  }
  const decimals = shape.numbers.map((n) => (n.includes(',') ? n.length - n.indexOf(',') - 1 : 0));
  const task: WrittenTask = {
    op: WRITTEN_OP_WORDS[shape.word]!,
    operands: numbers,
    ...(decimals.some((d) => d > 0) ? { decimals } : {}),
    ...(shape.word === EXACT_DIVISION_WORD ? { exact: true } : {}),
  };
  return validateWrittenTask(task) ?? { kind: 'schriftlich', task };
}

/**
 * Formeleditor (#1893): `formel()` ist kein Antwort-Werkzeug mit Aufgabe (es bestimmt kein Ergebnis), sondern nur eine Eingabeform für
 * Terme und Formeln. Spiele setzen es aus der Lösung (`formulaToolFor`); `answerToolError` lässt es durch, `parseAnswerTool` kennt es nicht.
 * Ebenso `zeichen(fr)` (#2006, `lang/characters.ts`): Textfeld mit Sonderzeichen-Leiste.
 */
export const isFormulaTool = (spec: string | undefined): boolean => /^formel\(\s*\)$/i.test((spec ?? '').trim());

/** Liest einen fertig eingesetzten Aufruf; null bei Unbekanntem oder Ungültigem. */
export function parseAnswerTool(spec: string): AnswerTool | null {
  if (typeof spec !== 'string' || spec.length > toolMax(spec)) return null;
  const built = buildTool(spec);
  return typeof built === 'string' ? null : built;
}

/** Deutsche Meldung, warum ein fertiger Aufruf nicht taugt; null, wenn er gültig ist (für Inhaltsprüfungen). */
export function answerToolError(spec: string): string | null {
  if (isFormulaTool(spec) || characterToolLanguage(spec)) return null;
  if (typeof spec === 'string' && spec.length > toolMax(spec)) return 'Werkzeug: Aufruf zu lang.';
  const built = buildTool(spec);
  return typeof built === 'string' ? built : null;
}

/**
 * Die Antwort, die das Werkzeug am Ende liefert: bei „schriftlich“ das Ergebnis des Verfahrens, z. B. „254“ und bei Division mit Rest
 * „105 R 4“ (die Schreibweise des Verfahrens; Vorlagen dafür nutzen das Format `rest`); bei „stellenwert“ die dargestellte Zahl, bei
 * „zahlenstrahl“ die gesuchte Stelle (beim Runden die gerundete Zahl), bei „malkreuz“ das Produkt, bei „waage“ die Lösung x und bei „gerade“ die Steigung m und bei „kasse“ das Wechselgeld mit Komma.
 */
export function answerToolResult(tool: AnswerTool): string {
  // Bildzonen (#2012): kein festes Ergebnis, die Antwort ist die gewählte Zonennummer.
  if (tool.kind === 'zone' || tool.kind === 'satz' || tool.kind === 'formen' || tool.kind === 'reihenfolge') return '';
  if (tool.kind === 'stellenwert') return placeValueResult(tool.task);
  if (tool.kind === 'zahlenstrahl') return numberLineResult(tool.task);
  if (tool.kind === 'malkreuz') return crossResult(tool.task);
  if (tool.kind === 'waage') return scaleResult(tool.task);
  if (tool.kind === 'gerade') return lineResult(tool.task);
  if (tool.kind === 'parabel' || tool.kind === 'betrag' || tool.kind === 'wurzel') return parabolaResult(tool.task);
  if (tool.kind === 'kasse') return cashierResult(tool.task);
  if (tool.kind === 'gleichung') return equationText(tool.task);
  if (tool.kind === 'taste') return keyResult(tool.task);
  if (tool.kind === 'kacheln') return tileResult(tool.task);
  if (tool.kind === 'umformen') return rewriteResult(tool.task);
  return writtenLayout(tool.task).result;
}

/** Zeichnet das Werkzeug das Bild der Frage selbst (Bildzonen, #2012)? Dann zeigt die Frage es nicht noch einmal. */
export const toolDrawsImage = (tool: string | undefined): boolean => tool !== undefined && splitToolCall(tool)?.name === 'zone';

/** Hat die Aufgabe einen Rest (nur Division)? Dann muss die Vorlage das Format `rest` haben. */
export function answerToolHasRemainder(tool: AnswerTool): boolean {
  return tool.kind === 'schriftlich' && tool.task.op === 'div' && !tool.task.exact && !(tool.task.decimals ?? []).some((d) => d > 0) && tool.task.operands[0]! % tool.task.operands[1]! !== 0;
}
