import { AI_KIND_SPECS, type AiCard, type AiLearnKind } from './aiLearnGen';
import { addDeck, addNote } from './collection';
import { clozeGaps } from './learnItems';
import type { AnkiCollection } from './types';
import { yearText } from './years';

/*
 * Werkzeuge der Prüfansicht für KI-Karten (#1143): Rechenaufgaben nachrechnen, das Format einer Karte wechseln und die
 * behaltenen Karten als Stapel in eine Anki-Sammlung legen.
 */

const plain = (s: string | undefined): string => (s ?? '').replace(/<br>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

/** Wert eines reinen Rechenausdrucks (`+ - · × * : / ÷`, Klammern, deutsches Komma); `null`, wenn es keiner ist. */
export function evaluateArithmetic(source: string): number | null {
  const text = source
    .replace(/(\d)\.(?=\d{3}(\D|$))/g, '$1')
    .replace(/,/g, '.')
    .replace(/[−–]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/[:÷]/g, '/')
    .replace(/\s+/g, '');
  if (!text || !/^[\d.+\-*/()]+$/.test(text)) return null;
  let at = 0;
  const fail = Number.NaN;
  const factor = (depth: number): number => {
    if (depth > 40) return fail;
    if (text[at] === '-') {
      at++;
      return -factor(depth + 1);
    }
    if (text[at] === '(') {
      at++;
      const value = sum(depth + 1);
      if (text[at] !== ')') return fail;
      at++;
      return value;
    }
    const m = /^\d+(\.\d+)?/.exec(text.slice(at));
    if (!m) return fail;
    at += m[0].length;
    return Number(m[0]);
  };
  const product = (depth: number): number => {
    let value = factor(depth);
    while (text[at] === '*' || text[at] === '/') {
      const op = text[at++];
      const next = factor(depth);
      value = op === '*' ? value * next : value / next;
    }
    return value;
  };
  const sum = (depth: number): number => {
    let value = product(depth);
    while (text[at] === '+' || text[at] === '-') {
      const op = text[at++];
      const next = product(depth);
      value = op === '+' ? value + next : value - next;
    }
    return value;
  };
  const value = sum(0);
  return at === text.length && Number.isFinite(value) ? value : null;
}

/** Die Rechnung in einer Frage, nur wenn die Frage sonst nichts enthält („Was ist 3 · 4?“, „Berechne: 12 : 4 = ?“). */
function questionValue(question: string): number | null {
  const body = plain(question)
    .replace(/^(berechne|rechne( aus)?|löse|was ist|was ergibt|wie ?viel (ist|ergibt|sind))\s*:?\s*/i, '')
    .replace(/\s*(=\s*(\?|…|_+)?|\?)\s*$/, '');
  // Ohne Rechenzeichen zwischen zwei Zahlen ist es keine Rechnung.
  if (!/[\d)]\s*[+\-−·×*:/÷]\s*[\d(-]/.test(body)) return null;
  return evaluateArithmetic(body);
}

const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
const show = (n: number): string => String(Math.round(n * 1e6) / 1e6).replace('.', ',');

/**
 * Warnung, wenn eine Rechenfrage nicht zur Antwort passt (nur wo sich sicher nachrechnen lässt); sonst `null`.
 */
export function arithmeticWarning(card: AiCard): string | null {
  const spec = AI_KIND_SPECS[card.kind];
  const at = (field: string) => card.fields[spec.fields.indexOf(field)] ?? '';
  const [question, answer] = card.kind === 'choice' ? [at('Frage'), at('Richtig')] : card.kind === 'estimate' ? [at('Frage'), at('Zahl')] : card.kind === 'pair' ? [card.fields[0] ?? '', card.fields[1] ?? ''] : [null, null];
  if (question === null || answer === null) return null;
  const expected = questionValue(question);
  if (expected === null) return null;
  const given = evaluateArithmetic(plain(answer));
  if (given === null) return null;
  if (!same(expected, given)) return `Nachgerechnet: ${show(expected)}, auf der Karte steht ${plain(answer)}.`;
  if (card.kind === 'choice') {
    const alsoRight = ['Falsch 1', 'Falsch 2', 'Falsch 3'].map((f) => plain(at(f))).find((t) => {
      const v = evaluateArithmetic(t);
      return v !== null && same(v, expected);
    });
    if (alsoRight) return `Eine „falsche“ Antwort (${alsoRight}) ist auch richtig.`;
  }
  return null;
}

/** In welche Formate sich eine Karte ohne erfundene Inhalte überführen lässt. */
export const AI_CONVERSIONS: Readonly<Record<AiLearnKind, readonly AiLearnKind[]>> = {
  choice: ['pair', 'cloze'],
  cloze: ['pair'],
  pair: ['cloze', 'term'],
  term: ['pair'],
  estimate: ['pair'],
  event: ['pair'],
};

const build = (kind: AiLearnKind, values: Record<string, string>): AiCard => ({ kind, fields: AI_KIND_SPECS[kind].fields.map((f) => values[f] ?? '') });

/** Die Karte in einem anderen Format; `null`, wenn das nicht geht. Zusätze (etwa falsche Antworten) fallen dabei weg. */
export function convertAiCard(card: AiCard, to: AiLearnKind): AiCard | null {
  if (to === card.kind) return card;
  if (!AI_CONVERSIONS[card.kind].includes(to)) return null;
  const spec = AI_KIND_SPECS[card.kind];
  const at = (field: string) => card.fields[spec.fields.indexOf(field)] ?? '';
  let front: string;
  let back: string;
  switch (card.kind) {
    case 'choice':
      [front, back] = [at('Frage'), at('Richtig')];
      break;
    case 'cloze': {
      const text = card.fields[0] ?? '';
      front = text.replace(/\{\{c\d+::[\s\S]*?(?:::[\s\S]*?)?\}\}/g, '…');
      back = clozeGaps(text).map((g) => g.answer).join(', ');
      break;
    }
    case 'pair':
      [front, back] = [card.fields[0] ?? '', card.fields[1] ?? ''];
      break;
    case 'term':
      [front, back] = [at('Begriff'), at('Erklärung')];
      break;
    case 'estimate':
      [front, back] = [at('Frage'), `${at('Zahl')} ${at('Einheit')}`.trim()];
      break;
    case 'event':
      [front, back] = [`Wann? ${at('Ereignis')}`, yearText(at('Jahr'))];
      break;
  }
  if (!front || !back) return null;
  if (to === 'pair') return { kind: 'pair', fields: [front, back] };
  if (to === 'term') return build('term', { Begriff: front, Erklärung: back });
  // Zwei schließende Klammern in der Antwort würden die Lücke zerreißen.
  if (back.includes('}}') || back.includes('::')) return null;
  return build('cloze', { Text: `${front} {{c1::${back}}}` });
}

/**
 * Legt die Karten als neuen Stapel in die Sammlung; jede Lernart bekommt ihren Notiztyp. `null`, wenn ein Notiztyp fehlt.
 */
export function addAiCards(base: AnkiCollection, deckName: string, cards: readonly AiCard[], now = Date.now()): { col: AnkiCollection; deck: string } | null {
  const added = addDeck(base, deckName, now);
  let col = added.col;
  for (const card of cards) {
    const spec = AI_KIND_SPECS[card.kind];
    const nt = col.notetypes.find((x) => x.name === spec.notetype);
    if (!nt) return null;
    const fields = nt.flds.map((f, i) => card.fields[spec.fields.length === 0 ? i : spec.fields.indexOf(f.name)] ?? '');
    col = addNote(col, { notetypeId: nt.id, deckId: added.deck.id, fields, tags: ['ki'] }, now).col;
  }
  return { col, deck: added.deck.name };
}
