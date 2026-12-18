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
 * Die fertige Aufgabe trägt den Aufruf mit eingesetzten Zahlen, z. B. `schriftlich(minus; 532; 278)` (`parseAnswerTool` liest ihn).
 * Die Lösung steht nie darin – sie bestimmt `answerToolResult` aus den Zahlen, nur auf dem Gerät.
 */
import { MathError } from './rational';
import { validateWrittenTask, writtenLayout, type WrittenOp, type WrittenTask } from './written';

/** Namen der bekannten Werkzeuge. */
export const ANSWER_TOOLS = ['schriftlich'] as const;
export type AnswerToolName = (typeof ANSWER_TOOLS)[number];

export type AnswerTool = { kind: 'schriftlich'; task: WrittenTask };

/** Rechenzeichen im Feld → Rechenart des schriftlichen Verfahrens. */
export const WRITTEN_OP_WORDS: Readonly<Record<string, WrittenOp>> = { plus: 'add', minus: 'sub', mal: 'mul', geteilt: 'div' };
const OP_WORD: Readonly<Record<WrittenOp, string>> = { add: 'plus', sub: 'minus', mul: 'mal', div: 'geteilt' };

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

/** Prüft Namen, Rechenzeichen und Anzahl der Zahlen eines Aufrufs in der Vorlage (noch ohne Werte); wirft `MathError`. */
export function checkToolShape(name: string, args: readonly string[]): { name: AnswerToolName; op: WrittenOp; numbers: string[] } {
  if (!(ANSWER_TOOLS as readonly string[]).includes(name)) throw new MathError(`Werkzeug „${name}“ gibt es nicht (${ANSWER_TOOLS.join(', ')})`);
  const [word, ...numbers] = args;
  const op = word ? WRITTEN_OP_WORDS[word.toLowerCase()] : undefined;
  if (!op) throw new MathError(`Werkzeug schriftlich: erwartet plus, minus, mal oder geteilt, nicht „${word ?? ''}“`);
  const [min, max] = op === 'add' ? [2, 4] : [2, 2];
  if (numbers.length < min || numbers.length > max) throw new MathError(`Werkzeug schriftlich(${word}; …): ${min === max ? `genau ${min}` : `${min} bis ${max}`} Zahlen erwartet, nicht ${numbers.length}`);
  return { name: 'schriftlich', op, numbers };
}

/** Der Aufruf mit fertigen Zahlen, wie ihn die Aufgabe trägt, z. B. `schriftlich(minus; 532; 278)`. */
export function answerToolCode(name: AnswerToolName, op: WrittenOp, numbers: readonly number[]): string {
  return `${name}(${[OP_WORD[op], ...numbers].join('; ')})`;
}

/** Liest einen fertig eingesetzten Aufruf; null bei Unbekanntem oder Ungültigem (Zahlen nur ganz, ab 0, gerechnet werden muss es können). */
export function parseAnswerTool(spec: string): AnswerTool | null {
  if (typeof spec !== 'string' || spec.length > 200) return null;
  const call = splitToolCall(spec);
  if (!call) return null;
  let shape: ReturnType<typeof checkToolShape>;
  try {
    shape = checkToolShape(call.name, call.args);
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
  if (!shape.numbers.every((n) => /^\d{1,9}$/.test(n))) return null;
  const task: WrittenTask = { op: shape.op, operands: shape.numbers.map(Number) };
  return validateWrittenTask(task) === null ? { kind: 'schriftlich', task } : null;
}

/** Deutsche Meldung, warum ein fertiger Aufruf nicht taugt; null, wenn er gültig ist (für Inhaltsprüfungen). */
export function answerToolError(spec: string): string | null {
  if (typeof spec !== 'string' || !spec.trim()) return 'Werkzeug fehlt.';
  const call = splitToolCall(spec);
  if (!call) return `Werkzeug „${spec}“: erwartet z. B. schriftlich(minus; 532; 278).`;
  try {
    const shape = checkToolShape(call.name, call.args);
    if (!shape.numbers.every((n) => /^\d{1,9}$/.test(n))) return 'Werkzeug schriftlich: nur ganze Zahlen ab 0 mit höchstens neun Stellen.';
    return validateWrittenTask({ op: shape.op, operands: shape.numbers.map(Number) });
  } catch (e) {
    if (e instanceof MathError) return e.message;
    throw e;
  }
}

/**
 * Die Antwort, die das Werkzeug am Ende liefert: bei „schriftlich“ das Ergebnis des Verfahrens, z. B. „254“ und bei Division mit Rest
 * „105 R 4“ (die Schreibweise des Verfahrens; die Vorlagen haben dafür noch kein eigenes Antwortformat).
 */
export function answerToolResult(tool: AnswerTool): string {
  return writtenLayout(tool.task).result;
}

/** Hat die Aufgabe einen Rest (nur Division)? Dann passt `answerToolResult` nicht zu einer Vorlagen-Lösung als einzelne Zahl. */
export function answerToolHasRemainder(tool: AnswerTool): boolean {
  return tool.task.op === 'div' && tool.task.operands[0]! % tool.task.operands[1]! !== 0;
}
