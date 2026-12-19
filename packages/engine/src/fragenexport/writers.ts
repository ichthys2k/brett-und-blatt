import { clozeNumbers, plain, trueFalseAsChoice, type ExportNote, type ExportQuestion } from './model';
import { findClozes, replaceClozes } from '../anki/clozeParse';

/*
 * Lernpaket ausgeben (Refs #1767): Schreiber für Formate anderer Werkzeuge. Jeder nimmt Fragen im neutralen Modell (`model.ts`) und gibt
 * Text oder Bytes zurück, dazu die Zahl der geschriebenen Fragen und Hinweise zu dem, was das Format nicht kann. Das Zippen (Kahoot-xlsx,
 * QTI-Paket) macht der Aufrufer mit `ctx.zip` (in der Web-App fflate), damit die Engine ohne Bibliothek auskommt.
 */

export type ExportFormatId = 'anki-text' | 'apkg' | 'csv' | 'quizlet' | 'kahoot' | 'blooket' | 'gift' | 'moodle-xml' | 'qti' | 'aiken';

export interface ExportFormat {
  id: ExportFormatId;
  label: string;
  /** Dateiendung ohne Punkt. */
  ext: string;
  mime: string;
  hint: string;
  /** Format der Anki-Sammlung (Notizen) statt neutraler Fragen. */
  anki?: boolean;
  /** Kennt nur Auswahlfragen. */
  choicesOnly?: boolean;
  /** Braucht `ctx.zip`. */
  zip?: boolean;
}

export const EXPORT_FORMATS: readonly ExportFormat[] = [
  { id: 'aiken', label: 'Aiken (Moodle)', ext: 'txt', mime: 'text/plain;charset=utf-8', hint: 'Nur Auswahlfragen, ein einfaches Textformat für Moodle', choicesOnly: true },
  { id: 'anki-text', label: 'Anki-Text', ext: 'txt', mime: 'text/plain;charset=utf-8', hint: 'Text mit Kopfzeilen, wie ihn der Anki-Import liest', anki: true },
  { id: 'apkg', label: 'Anki-Paket', ext: 'apkg', mime: 'application/octet-stream', hint: 'Mit Bildern und Tönen, optional mit Lernstand', anki: true, zip: true },
  { id: 'blooket', label: 'Blooket', ext: 'csv', mime: 'text/csv;charset=utf-8', hint: 'Tabelle für den Import in Blooket (nur Auswahlfragen)', choicesOnly: true },
  { id: 'csv', label: 'CSV-Tabelle', ext: 'csv', mime: 'text/csv;charset=utf-8', hint: 'Frage, Antwort, Falschantworten und Erklärung; für Excel und andere Programme' },
  { id: 'kahoot', label: 'Kahoot', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hint: 'Excel-Datei im Kahoot-Aufbau (nur Auswahlfragen)', choicesOnly: true, zip: true },
  { id: 'gift', label: 'Moodle GIFT', ext: 'gift', mime: 'text/plain;charset=utf-8', hint: 'Textformat für den Fragenimport in Moodle' },
  { id: 'moodle-xml', label: 'Moodle XML', ext: 'xml', mime: 'application/xml;charset=utf-8', hint: 'XML für den Fragenimport in Moodle' },
  { id: 'qti', label: 'QTI 2.1 (Paket)', ext: 'zip', mime: 'application/zip', hint: 'Inhaltspaket für Canvas, Brightspace, Blackboard u. a.', zip: true },
  { id: 'quizlet', label: 'Quizlet', ext: 'txt', mime: 'text/plain;charset=utf-8', hint: 'Begriff und Definition, durch Tab getrennt (Quizlet „Importieren“)' },
];

export const exportFormat = (id: ExportFormatId): ExportFormat => EXPORT_FORMATS.find((f) => f.id === id)!;

export type ZipFn = (files: Record<string, Uint8Array>) => Uint8Array;

export interface WriteContext {
  /** Name des Pakets (Titel in den Dateien). */
  name: string;
  zip?: ZipFn;
}

export interface WrittenFile {
  bytes: Uint8Array;
  /** Dateiname mit Endung. */
  fileName: string;
  mime: string;
  /** Wie viele Fragen in der Datei stehen. */
  written: number;
  /** Nicht geschrieben, mit Grund. */
  skipped: ExportNote[];
  notices: ExportNote[];
}

const enc = (text: string): Uint8Array => new TextEncoder().encode(text);
const xmlEsc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Text für ein HTML-Feld in XML: erst HTML-, dann XML-Zeichen maskieren. */
const htmlInXml = (text: string): string => xmlEsc(text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
const tab = (text: string): string => text.replace(/[\t\r\n]+/g, ' ').trim();

/** Dateiname aus dem Paketnamen. */
export const exportFileBase = (name: string): string => name.replace(/[^\p{L}\p{N}._ -]+/gu, '').trim().slice(0, 60).replace(/\s+/g, '-') || 'lernpaket';

// ---------------------------------------------------------------- Hilfen

/** Lückentext als Frage mit „___“ und den Antworten dahinter. */
function clozeFlat(text: string): { front: string; back: string } {
  const answers: string[] = [];
  const front = replaceClozes(text, (c) => {
    answers.push(plain(c.answer));
    return c.hint?.trim() ? `[${plain(c.hint)}]` : '_____';
  });
  return { front: plain(front), back: answers.join('; ') };
}

/** Lückentext mit nur einer verdeckten Lücke n (die anderen aufgedeckt) – Frage und Antwort. */
function clozeSingle(text: string, n: number): { front: string; answer: string } {
  let answer = '';
  const front = replaceClozes(text, (c) => {
    if (c.n !== n) return plain(c.answer);
    answer = plain(c.answer);
    return '_____';
  });
  return { front: plain(front), answer };
}

/** Gruppen zum Zuordnen: etwa fünf Paare, nie ein Rest unter drei, höchstens sieben je Gruppe. */
function matchGroups<T>(pairs: readonly T[]): { groups: T[][]; single: T[] } {
  if (pairs.length < 3) return { groups: [], single: [...pairs] };
  const groups: T[][] = [];
  for (let i = 0; i < pairs.length; i += 5) groups.push(pairs.slice(i, i + 5));
  if (groups.length > 1 && groups[groups.length - 1]!.length < 3) {
    const last = groups.pop()!;
    groups[groups.length - 1]!.push(...last);
  }
  return { groups, single: [] };
}

interface Split {
  choices: Extract<ExportQuestion, { kind: 'choice' }>[];
}

const finish = (ctx: WriteContext, ext: string, mime: string, bytes: Uint8Array, written: number, skipped: ExportNote[], notices: ExportNote[]): WrittenFile => ({
  bytes,
  fileName: `${exportFileBase(ctx.name)}.${ext}`,
  mime,
  written,
  skipped,
  notices,
});

const dropsWrong = (qs: readonly ExportQuestion[]): boolean => qs.some((q) => q.kind === 'choice');
const hasInfo = (qs: readonly ExportQuestion[]): boolean => qs.some((q) => 'info' in q && q.info);

/** Nur Auswahlfragen (Wahr/Falsch als Auswahl); alles andere wird gemeldet. */
function onlyChoices(qs: readonly ExportQuestion[], skipped: ExportNote[]): Split['choices'] {
  const out: Split['choices'] = [];
  let other = 0;
  for (const q of qs) {
    if (q.kind === 'choice') out.push(q);
    else if (q.kind === 'truefalse') out.push(trueFalseAsChoice(q));
    else other++;
  }
  if (other > 0) skipped.push({ title: `${other} ${other === 1 ? 'Frage' : 'Fragen'}`, reason: 'keine Auswahlfragen' });
  return out;
}

// ---------------------------------------------------------------- Textformate

function quizlet(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  const lines: string[] = [];
  for (const q of qs) {
    switch (q.kind) {
      case 'choice':
        lines.push(`${tab(q.question)}\t${tab(q.correct)}`);
        break;
      case 'truefalse':
        lines.push(`${tab(q.question)}\t${q.answer ? 'Wahr' : 'Falsch'}`);
        break;
      case 'short':
        lines.push(`${tab(q.question)}\t${tab(q.answers[0] ?? '')}`);
        break;
      case 'pair':
        lines.push(`${tab(q.a)}\t${tab(q.b)}`);
        break;
      case 'cloze': {
        const { front, back } = clozeFlat(q.text);
        lines.push(`${tab(front)}\t${tab(back)}`);
      }
    }
  }
  const notices: ExportNote[] = [];
  if (dropsWrong(qs)) notices.push({ title: 'Auswahlfragen', reason: 'Quizlet-Karten haben nur Vorder- und Rückseite: Falschantworten entfallen, die richtige Antwort steht hinten' });
  if (hasInfo(qs)) notices.push({ title: 'Erklärungen', reason: 'Zusatztexte (Erklärungen) werden in Quizlet-Karten nicht mitgegeben' });
  return finish(ctx, 'txt', 'text/plain;charset=utf-8', enc(lines.join('\n') + '\n'), lines.length, [], notices);
}

const csvCell = (text: string): string => (/[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** Kopfzeile der CSV-Tabelle; `readCsv` (Import) erkennt sie daran. */
export const CSV_HEADER = ['Frage', 'Richtige Antwort', 'Falsch 1', 'Falsch 2', 'Falsch 3', 'Erklärung'];

function csv(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  const rows: string[][] = [CSV_HEADER];
  const notices: ExportNote[] = [];
  for (const q of qs) {
    switch (q.kind) {
      case 'choice':
        rows.push([q.question, q.correct, q.wrong[0] ?? '', q.wrong[1] ?? '', q.wrong[2] ?? '', q.info ?? '']);
        break;
      case 'truefalse':
        rows.push([q.question, q.answer ? 'Wahr' : 'Falsch', q.answer ? 'Falsch' : 'Wahr', '', '', q.info ?? '']);
        break;
      case 'short':
        rows.push([q.question, q.answers[0] ?? '', '', '', '', q.info ?? '']);
        break;
      case 'pair':
        rows.push([q.a, q.b, '', '', '', '']);
        break;
      case 'cloze':
        // Lückentext: in „Frage“ mit Lücken in Anki-Schreibweise, „Richtige Antwort“ bleibt leer.
        rows.push([q.text, '', '', '', '', q.info ?? '']);
    }
  }
  if (qs.some((q) => q.kind === 'choice' && q.wrong.length > 3)) notices.push({ title: 'Auswahlfragen', reason: 'Mehr als drei Falschantworten: nur die ersten drei stehen in der Tabelle' });
  const text = '﻿' + rows.map((r) => r.map((c) => csvCell(tab(c))).join(';')).join('\r\n') + '\r\n';
  return finish(ctx, 'csv', 'text/csv;charset=utf-8', enc(text), qs.length, [], notices);
}

const giftEsc = (text: string): string => text.replace(/([\\~=#{}:])/g, '\\$1');

function gift(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  const out: string[] = [`// ${plain(ctx.name)} – aus Brett & Blatt`, ''];
  let written = 0;
  const pairs: Extract<ExportQuestion, { kind: 'pair' }>[] = [];
  const add = (block: string): void => {
    out.push(block, '');
    written++;
  };
  for (const q of qs) {
    const info = 'info' in q && q.info ? `\n####${giftEsc(q.info)}` : '';
    switch (q.kind) {
      case 'choice':
        add(`${giftEsc(q.question)} {\n=${giftEsc(q.correct)}\n${q.wrong.map((w) => `~${giftEsc(w)}`).join('\n')}${info}\n}`);
        break;
      case 'truefalse':
        add(`${giftEsc(q.question)} {${q.answer ? 'TRUE' : 'FALSE'}${info}}`);
        break;
      case 'short':
        add(`${giftEsc(q.question)} {\n${q.answers.map((a) => `=${giftEsc(a)}`).join('\n')}${info}\n}`);
        break;
      case 'cloze':
        for (const n of clozeNumbers(q.text)) {
          let given = false;
          const text = replaceClozes(q.text, (c) => {
            if (c.n !== n) return giftEsc(plain(c.answer));
            given = true;
            return `{=${giftEsc(plain(c.answer))}}`;
          });
          if (given) add(plain(text));
        }
        break;
      case 'pair':
        pairs.push(q);
    }
  }
  const { groups, single } = matchGroups(pairs);
  for (const g of groups) add(`Ordne zu. {\n${g.map((p) => `=${giftEsc(p.a)} -> ${giftEsc(p.b)}`).join('\n')}\n}`);
  for (const p of single) add(`${giftEsc(p.a)} {=${giftEsc(p.b)}}`);
  const notices: ExportNote[] = [];
  if (groups.length > 0) notices.push({ title: 'Paare', reason: 'Paare stehen als Zuordnungsfragen mit je etwa fünf Paaren' });
  return finish(ctx, 'gift', 'text/plain;charset=utf-8', enc(out.join('\n')), written, [], notices);
}

function aiken(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  const skipped: ExportNote[] = [];
  const choices = onlyChoices(qs, skipped);
  const notices: ExportNote[] = [];
  const out: string[] = [];
  for (const q of choices) {
    const answers = [q.correct, ...q.wrong].slice(0, 5);
    // Die richtige Antwort wandert reihum, damit sie nicht immer A ist.
    const at = out.length % answers.length;
    const ordered = [...answers.slice(1)];
    ordered.splice(at, 0, answers[0]!);
    out.push(tab(q.question), ...ordered.map((a, i) => `${'ABCDE'[i]}. ${tab(a)}`), `ANSWER: ${'ABCDE'[at]}`, '');
  }
  if (choices.some((q) => q.wrong.length > 4)) notices.push({ title: 'Auswahlfragen', reason: 'Aiken kennt höchstens fünf Antworten' });
  return finish(ctx, 'txt', 'text/plain;charset=utf-8', enc(out.join('\n')), choices.length, skipped, notices);
}

// ---------------------------------------------------------------- Tabellen: Kahoot und Blooket

const KAHOOT_QUESTION_MAX = 120;
const KAHOOT_ANSWER_MAX = 75;

/** Antworten (höchstens vier) mit reihum verteilter richtiger Antwort; liefert die Reihenfolge und die Nummer (1-basiert). */
function placed(q: Extract<ExportQuestion, { kind: 'choice' }>, index: number): { answers: string[]; correct: number } {
  const all = [q.correct, ...q.wrong].slice(0, 4);
  const at = index % all.length;
  const rest = all.slice(1);
  rest.splice(at, 0, all[0]!);
  return { answers: rest, correct: at + 1 };
}

function blooket(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  const skipped: ExportNote[] = [];
  const choices = onlyChoices(qs, skipped);
  const notices: ExportNote[] = [];
  const quote = (t: string): string => `"${tab(t).replace(/"/g, '""')}"`;
  const lines = [
    'Blooket,,,,,,,',
    'Import Template,,,,,,,',
    'Question #,Question Text,Answer 1,Answer 2,"Answer 3\n(Optional)","Answer 4\n(Optional)","Time Limit (sec)\n(Max: 300 seconds)","Correct Answer(s)\n(Only include Answer #)"',
  ];
  choices.forEach((q, i) => {
    const { answers, correct } = placed(q, i);
    const cells = [String(i + 1), quote(q.question), ...[0, 1, 2, 3].map((k) => (answers[k] ? quote(answers[k]!) : '')), '20', String(correct)];
    lines.push(cells.join(','));
  });
  if (choices.some((q) => q.wrong.length > 3)) notices.push({ title: 'Auswahlfragen', reason: 'Blooket kennt höchstens vier Antworten: überzählige Falschantworten entfallen' });
  if (choices.some((q) => q.question.length > 300)) notices.push({ title: 'Lange Fragen', reason: 'Manche Fragen sind sehr lang; Blooket kürzt sie ggf.' });
  return finish(ctx, 'csv', 'text/csv;charset=utf-8', enc('﻿' + lines.join('\r\n') + '\r\n'), choices.length, skipped, notices);
}

const colName = (i: number): string => String.fromCharCode(65 + i);

/** Eine einfache Tabelle als .xlsx (nur Text, ein Blatt). */
export function xlsxFile(rows: readonly (readonly string[])[], zip: ZipFn): Uint8Array {
  const sheet = rows
    .map((row, r) => `<row r="${r + 1}">${row.map((v, c) => (v === '' ? '' : `<c r="${colName(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`)).join('')}</row>`)
    .join('');
  const files: Record<string, string> = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Fragen" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet}</sheetData></worksheet>`,
  };
  return zip(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, enc(v)])));
}

function kahoot(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  if (!ctx.zip) throw new Error('Kahoot braucht eine Zip-Funktion');
  const skipped: ExportNote[] = [];
  const choices = onlyChoices(qs, skipped);
  const notices: ExportNote[] = [];
  const rows: string[][] = [
    ['Kahoot Quiz Template'],
    ...[
      'Hinweis: erzeugt von Brett & Blatt im Aufbau der Kahoot-Excel-Vorlage.',
      'Fragen: höchstens 120 Zeichen, Antworten: höchstens 75 Zeichen, höchstens vier Antworten.',
      'Zeitlimit in Sekunden: 5, 10, 20, 30, 60, 90, 120 oder 240.',
      'Richtige Antwort: die Nummer der Antwort (bei mehreren mit Komma).',
      '',
      '',
    ].map((t) => [t]),
    ['', 'Question - max 120 characters', 'Answer 1 - max 75 characters', 'Answer 2 - max 75 characters', 'Answer 3 - optional', 'Answer 4 - optional', 'Time limit (sec) – 5, 10, 20, 30, 60, 90, 120, or 240 secs', 'Correct answer(s) – choose at least one'],
  ];
  choices.forEach((q, i) => {
    const { answers, correct } = placed(q, i);
    rows.push([String(i + 1), q.question, answers[0] ?? '', answers[1] ?? '', answers[2] ?? '', answers[3] ?? '', '20', String(correct)]);
  });
  const longQ = choices.filter((q) => q.question.length > KAHOOT_QUESTION_MAX).length;
  const longA = choices.filter((q) => [q.correct, ...q.wrong].some((a) => a.length > KAHOOT_ANSWER_MAX)).length;
  if (longQ > 0) notices.push({ title: `${longQ} ${longQ === 1 ? 'Frage' : 'Fragen'}`, reason: `länger als ${KAHOOT_QUESTION_MAX} Zeichen: Kahoot lehnt solche Zeilen beim Import ab, bitte kürzen` });
  if (longA > 0) notices.push({ title: `${longA} ${longA === 1 ? 'Frage' : 'Fragen'}`, reason: `Antworten länger als ${KAHOOT_ANSWER_MAX} Zeichen: Kahoot lehnt sie beim Import ab, bitte kürzen` });
  if (choices.some((q) => q.wrong.length > 3)) notices.push({ title: 'Auswahlfragen', reason: 'Kahoot kennt höchstens vier Antworten: überzählige Falschantworten entfallen' });
  notices.push({ title: 'Kahoot-Vorlage', reason: 'Falls Kahoot die Datei nicht annimmt: Vorlage bei Kahoot laden und die Zeilen aus dieser Datei hineinkopieren' });
  return finish(ctx, 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsxFile(rows, ctx.zip), choices.length, skipped, notices);
}

// ---------------------------------------------------------------- Moodle XML

function moodleXml(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<quiz>', `<question type="category"><category><text>$course$/top/${xmlEsc(plain(ctx.name))}</text></category></question>`];
  let written = 0;
  const pairs: Extract<ExportQuestion, { kind: 'pair' }>[] = [];
  const head = (type: string, title: string, text: string, info?: string): string =>
    `<question type="${type}"><name><text>${xmlEsc(title.slice(0, 60))}</text></name><questiontext format="html"><text>${htmlInXml(text)}</text></questiontext><generalfeedback format="html"><text>${htmlInXml(info ?? '')}</text></generalfeedback><defaultgrade>1</defaultgrade><penalty>0.3333333</penalty><hidden>0</hidden>`;
  const answer = (fraction: number, text: string): string => `<answer fraction="${fraction}" format="html"><text>${htmlInXml(text)}</text></answer>`;
  const add = (xml: string): void => {
    out.push(xml + '</question>');
    written++;
  };
  for (const q of qs) {
    switch (q.kind) {
      case 'choice':
        add(head('multichoice', q.question, q.question, q.info) + `<single>true</single><shuffleanswers>true</shuffleanswers><answernumbering>abc</answernumbering>${answer(100, q.correct)}${q.wrong.map((w) => answer(0, w)).join('')}`);
        break;
      case 'truefalse':
        add(head('truefalse', q.question, q.question, q.info) + `<answer fraction="${q.answer ? 100 : 0}" format="moodle_auto_format"><text>true</text></answer><answer fraction="${q.answer ? 0 : 100}" format="moodle_auto_format"><text>false</text></answer>`);
        break;
      case 'short':
        add(head('shortanswer', q.question, q.question, q.info) + `<usecase>0</usecase>${q.answers.map((a) => answer(100, a)).join('')}`);
        break;
      case 'cloze': {
        const gaps = clozeNumbers(q.text);
        if (gaps.length === 0) break;
        const text = replaceClozes(q.text, (c) => `{1:SHORTANSWER:=${plain(c.answer).replace(/([\\}#~/"])/g, '\\$1')}}`);
        add(head('cloze', plain(q.text), text, q.info));
        break;
      }
      case 'pair':
        pairs.push(q);
    }
  }
  const { groups, single } = matchGroups(pairs);
  for (const g of groups) {
    add(head('matching', 'Ordne zu', 'Ordne zu.') + `<shuffleanswers>true</shuffleanswers>${g.map((p) => `<subquestion format="html"><text>${htmlInXml(p.a)}</text><answer><text>${xmlEsc(p.b)}</text></answer></subquestion>`).join('')}`);
  }
  for (const p of single) add(head('shortanswer', p.a, p.a) + `<usecase>0</usecase>${answer(100, p.b)}`);
  out.push('</quiz>');
  const notices: ExportNote[] = [];
  if (groups.length > 0) notices.push({ title: 'Paare', reason: 'Paare stehen als Zuordnungsfragen mit je etwa fünf Paaren' });
  return finish(ctx, 'xml', 'application/xml;charset=utf-8', enc(out.join('\n') + '\n'), written, [], notices);
}

// ---------------------------------------------------------------- QTI 2.1

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqti_v2p1';

function qtiItem(id: string, title: string, body: string, declarations: string, processing: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<assessmentItem xmlns="${QTI_NS}" identifier="${id}" title="${xmlEsc(title.slice(0, 80))}" adaptive="false" timeDependent="false">${declarations}<outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"><defaultValue><value>0</value></defaultValue></outcomeDeclaration><itemBody>${body}</itemBody>${processing}</assessmentItem>\n`;
}

const MATCH_CORRECT = '<responseProcessing template="http://www.imsglobal.org/question/qti_v2p1/rptemplates/match_correct"/>';
const MAP_RESPONSE = '<responseProcessing template="http://www.imsglobal.org/question/qti_v2p1/rptemplates/map_response"/>';

function qti(qs: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  if (!ctx.zip) throw new Error('QTI braucht eine Zip-Funktion');
  const items: { id: string; xml: string }[] = [];
  const pairs: Extract<ExportQuestion, { kind: 'pair' }>[] = [];
  const add = (title: string, body: (id: string) => string, decl: string, proc: string): void => {
    const id = `q${items.length + 1}`;
    items.push({ id, xml: qtiItem(id, title, body(id), decl, proc) });
  };
  const choiceItem = (q: Extract<ExportQuestion, { kind: 'choice' }>, index: number): void => {
    const all = [q.correct, ...q.wrong];
    const at = index % all.length;
    const rest = all.slice(1);
    rest.splice(at, 0, all[0]!);
    add(
      q.question,
      () => `<choiceInteraction responseIdentifier="RESPONSE" shuffle="true" maxChoices="1"><prompt>${xmlEsc(q.question)}</prompt>${rest.map((a, i) => `<simpleChoice identifier="C${i + 1}">${xmlEsc(a)}</simpleChoice>`).join('')}</choiceInteraction>`,
      `<responseDeclaration identifier="RESPONSE" cardinality="single" baseType="identifier"><correctResponse><value>C${at + 1}</value></correctResponse></responseDeclaration>`,
      MATCH_CORRECT,
    );
  };
  const textEntry = (answers: readonly string[], rid: string): string => `<responseDeclaration identifier="${rid}" cardinality="single" baseType="string"><correctResponse><value>${xmlEsc(answers[0] ?? '')}</value></correctResponse><mapping defaultValue="0">${answers.map((a) => `<mapEntry mapKey="${xmlEsc(a)}" mappedValue="1" caseSensitive="false"/>`).join('')}</mapping></responseDeclaration>`;
  let ci = 0;
  for (const q of qs) {
    switch (q.kind) {
      case 'choice':
        choiceItem(q, ci++);
        break;
      case 'truefalse':
        choiceItem(trueFalseAsChoice(q), ci++);
        break;
      case 'short':
        add(q.question, () => `<p>${xmlEsc(q.question)}</p><p><textEntryInteraction responseIdentifier="RESPONSE" expectedLength="20"/></p>`, textEntry(q.answers, 'RESPONSE'), MAP_RESPONSE);
        break;
      case 'cloze': {
        const gaps = findClozes(q.text).filter((c) => plain(c.answer));
        if (gaps.length === 0) break;
        let i = 0;
        const parts: string[] = [];
        let pos = 0;
        for (const c of gaps) {
          parts.push(xmlEsc(plain(q.text.slice(pos, c.start))), `<textEntryInteraction responseIdentifier="R${++i}" expectedLength="${Math.max(8, plain(c.answer).length + 3)}"/>`);
          pos = c.end;
        }
        parts.push(xmlEsc(plain(q.text.slice(pos))));
        add(plain(q.text), () => `<p>${parts.join(' ')}</p>`, gaps.map((c, k) => textEntry([plain(c.answer)], `R${k + 1}`)).join(''), MAP_RESPONSE);
        break;
      }
      case 'pair':
        pairs.push(q);
    }
  }
  const { groups, single } = matchGroups(pairs);
  for (const g of groups) {
    add(
      'Ordne zu',
      () => `<matchInteraction responseIdentifier="RESPONSE" shuffle="true" maxAssociations="${g.length}"><prompt>Ordne zu.</prompt><simpleMatchSet>${g.map((p, i) => `<simpleAssociableChoice identifier="L${i + 1}" matchMax="1">${xmlEsc(p.a)}</simpleAssociableChoice>`).join('')}</simpleMatchSet><simpleMatchSet>${g.map((p, i) => `<simpleAssociableChoice identifier="R${i + 1}" matchMax="1">${xmlEsc(p.b)}</simpleAssociableChoice>`).join('')}</simpleMatchSet></matchInteraction>`,
      `<responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="directedPair"><correctResponse>${g.map((_, i) => `<value>L${i + 1} R${i + 1}</value>`).join('')}</correctResponse></responseDeclaration>`,
      MATCH_CORRECT,
    );
  }
  for (const p of single) add(p.a, () => `<p>${xmlEsc(p.a)}</p><p><textEntryInteraction responseIdentifier="RESPONSE" expectedLength="20"/></p>`, textEntry([p.b], 'RESPONSE'), MAP_RESPONSE);
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>\n<manifest xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" identifier="MANIFEST-${exportFileBase(ctx.name)}"><metadata><schema>QTIv2.1 Package</schema><schemaversion>1.0.0</schemaversion></metadata><organizations/><resources>${items.map((it) => `<resource identifier="${it.id}" type="imsqti_item_xmlv2p1" href="items/${it.id}.xml"><file href="items/${it.id}.xml"/></resource>`).join('')}</resources></manifest>\n`;
  const files: Record<string, Uint8Array> = { 'imsmanifest.xml': enc(manifest) };
  for (const it of items) files[`items/${it.id}.xml`] = enc(it.xml);
  const notices: ExportNote[] = [];
  if (qs.some((q) => q.kind === 'short' && q.answers.length > 1)) notices.push({ title: 'Kurzantworten', reason: 'Weitere erlaubte Antworten stehen nur als Bewertungstabelle; manche Programme werten sie nicht aus' });
  if (hasInfo(qs)) notices.push({ title: 'Erklärungen', reason: 'Zusatztexte (Erklärungen) werden in QTI-Fragen nicht mitgegeben' });
  if (groups.length > 0) notices.push({ title: 'Paare', reason: 'Paare stehen als Zuordnungsfragen mit je etwa fünf Paaren' });
  return finish(ctx, 'zip', 'application/zip', ctx.zip(files), items.length, [], notices);
}

/** Schreibt Fragen im Format `id` (nicht: `anki-text`, `apkg`; die stammen aus der Sammlung). */
export function writeQuestionFile(id: Exclude<ExportFormatId, 'anki-text' | 'apkg'>, questions: readonly ExportQuestion[], ctx: WriteContext): WrittenFile {
  switch (id) {
    case 'quizlet':
      return quizlet(questions, ctx);
    case 'csv':
      return csv(questions, ctx);
    case 'kahoot':
      return kahoot(questions, ctx);
    case 'blooket':
      return blooket(questions, ctx);
    case 'gift':
      return gift(questions, ctx);
    case 'moodle-xml':
      return moodleXml(questions, ctx);
    case 'qti':
      return qti(questions, ctx);
    case 'aiken':
      return aiken(questions, ctx);
  }
}
