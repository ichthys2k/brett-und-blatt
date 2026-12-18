import { guidFromSeed } from '../anki/ids';

/*
 * H5P-Import (#1788): Wandelt den Inhalt einer `.h5p`-Datei (ZIP mit `h5p.json` und `content/content.json`) in Anki-Text um, den der
 * vorhandene Text-Import liest. Reine Logik: Das Entpacken macht die Oberfläche (fflate), hier kommen die Dateien als Name → Bytes an.
 * Verstanden werden Mehrfachwahl und Wahr/Falsch (Notiztyp „Quizfrage“), Lückentext und Wörter ziehen (Lückentext), Dialogkarten und
 * Lernkarten (Einfach) sowie Fragensätze daraus. Alles andere wird mit Grund im Bericht gemeldet. Nichts aus der Datei wird ausgeführt;
 * HTML wird später beim Import bereinigt.
 */

export interface H5pSkipped {
  title: string;
  reason: string;
}
export interface H5pConversion {
  /** Anki-Text mit Kopfzeilen, bereit für `parseTextFile`. */
  text: string;
  title: string;
  /** Lizenz laut `h5p.json`, z. B. „CC BY-SA“. */
  license: string;
  notes: number;
  skipped: H5pSkipped[];
}

export class H5pError extends Error {}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const DECODER = new TextDecoder();
const json = (files: Record<string, Uint8Array>, name: string): Json | null => {
  const file = files[name];
  if (!file) return null;
  try {
    return obj(JSON.parse(DECODER.decode(file)));
  } catch {
    return null;
  }
};

/** Ein Feld für die Textzeile: Tabulator und Zeilenumbruch würden die Spalten sprengen. */
const cell = (value: string): string => value.replace(/[\t\r\n]+/g, ' ').trim();
const plain = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const QUIZ = 'Brett & Blatt: Quizfrage';
const CLOZE = 'Lückentext';
const BASIC = 'Einfach';
const QUIZ_FIELDS = 11;

interface Row {
  notetype: string;
  fields: string[];
  seed: string;
}

/** `*Antwort*`, `*Antwort/andere/:Tipp*` → `{{c1::Antwort}}`; nur die erste Antwort gilt. */
function clozeFromMarked(html: string): { text: string; gaps: number } {
  let gaps = 0;
  const text = html.replace(/\*([^*]+)\*/g, (_, inner: string) => {
    const answer = (inner.split(':')[0] ?? '').split('/')[0]?.trim() ?? '';
    if (!answer) return '';
    gaps++;
    return `{{c${gaps}::${answer}}}`;
  });
  return { text, gaps };
}

const quizRow = (question: string, right: string, wrong: string[], info: string, source: string): string[] => {
  const f = Array<string>(QUIZ_FIELDS).fill('');
  f[0] = question;
  f[1] = right;
  wrong.slice(0, 3).forEach((w, i) => (f[2 + i] = w));
  f[5] = info;
  f[6] = source;
  return f;
};

function convertOne(library: string, params: Json, source: string, out: Row[], skipped: H5pSkipped[], at: string): void {
  const name = library.replace(/\s+[\d.]+$/, '');
  const skip = (reason: string): void => void skipped.push({ title: at, reason });
  switch (name) {
    case 'H5P.MultiChoice': {
      const question = str(params.question);
      const answers = arr(params.answers).map(obj);
      const right = answers.filter((a) => a.correct === true).map((a) => str(a.text));
      const wrong = answers.filter((a) => a.correct !== true).map((a) => str(a.text));
      if (!plain(question)) return skip('Frage ohne Text');
      if (right.length !== 1) return skip(right.length === 0 ? 'keine richtige Antwort' : 'mehrere richtige Antworten (Quizfrage hat genau eine)');
      if (wrong.length === 0) return skip('keine falsche Antwort');
      const tip = answers.map((a) => str(obj(a.tipsAndFeedback).chosenFeedback)).find((t) => plain(t)) ?? '';
      out.push({ notetype: QUIZ, fields: quizRow(question, right[0]!, wrong, tip, source), seed: `${question}|${right[0]}` });
      return;
    }
    case 'H5P.TrueFalse': {
      const question = str(params.question);
      const correct = str(params.correct) === 'true';
      if (!plain(question)) return skip('Frage ohne Text');
      out.push({ notetype: QUIZ, fields: quizRow(question, correct ? 'Wahr' : 'Falsch', [correct ? 'Falsch' : 'Wahr'], '', source), seed: `${question}|${correct}` });
      return;
    }
    case 'H5P.Blanks': {
      const list = arr(params.questions).map(str);
      let used = 0;
      for (const html of list) {
        const { text, gaps } = clozeFromMarked(html);
        if (gaps === 0 || !plain(text)) continue;
        out.push({ notetype: CLOZE, fields: [text, source], seed: text });
        used++;
      }
      if (used === 0) skip('keine Lücken gefunden');
      return;
    }
    case 'H5P.DragText': {
      const { text, gaps } = clozeFromMarked(str(params.textField));
      if (gaps === 0) return skip('keine Wörter zum Ziehen gefunden');
      out.push({ notetype: CLOZE, fields: [text, source], seed: text });
      return;
    }
    case 'H5P.Dialogcards':
    case 'H5P.Flashcards': {
      const cards = arr(name === 'H5P.Dialogcards' ? params.dialogs : params.cards).map(obj);
      let used = 0;
      for (const c of cards) {
        const front = str(c.text) || str(c.question);
        const back = str(c.answer);
        if (!plain(front) || !plain(back)) continue;
        out.push({ notetype: BASIC, fields: [front, back], seed: `${front}|${back}` });
        used++;
      }
      if (used === 0) skip('keine Karten mit Vorder- und Rückseite');
      return;
    }
    case 'H5P.QuestionSet': {
      const questions = arr(params.questions).map(obj);
      if (questions.length === 0) return skip('leerer Fragensatz');
      questions.forEach((q, i) => convertOne(str(q.library), obj(q.params), source, out, skipped, `${at}, Frage ${i + 1}`));
      return;
    }
    default:
      skip(`Inhaltstyp ${name || '(unbekannt)'} wird nicht unterstützt`);
  }
}

/** `files`: entpackter Inhalt der `.h5p`-Datei. Wirft `H5pError`, wenn es keine H5P-Datei ist. */
export function convertH5p(files: Record<string, Uint8Array>, deckName?: string): H5pConversion {
  const meta = json(files, 'h5p.json');
  const content = json(files, 'content/content.json');
  if (!meta || !content) throw new H5pError('Das ist keine H5P-Datei (h5p.json oder content/content.json fehlt).');
  const title = str(meta.title) || 'H5P-Import';
  const license = str(meta.license);
  const authors = arr(meta.authors).map((a) => str(obj(a).name)).filter(Boolean);
  const source = cell([`H5P „${title}“`, authors.length ? `von ${authors.join(', ')}` : '', license ? `(${license})` : ''].filter(Boolean).join(' '));
  const rows: Row[] = [];
  const skipped: H5pSkipped[] = [];
  convertOne(str(meta.mainLibrary), content, source, rows, skipped, title);

  const seen = new Set<string>();
  const lines: string[] = [];
  for (const row of rows) {
    const guid = `bub:h5p:${guidFromSeed(`${title}|${row.seed}`)}`;
    if (seen.has(guid)) continue;
    seen.add(guid);
    lines.push([guid, row.notetype, ...row.fields.map(cell)].join('\t'));
  }
  const deck = cell(deckName?.trim() || `H5P::${title}`);
  const header = [
    '#separator:tab',
    '#html:true',
    `#deck:${deck}`,
    `#columns:guid\tNotiztyp\tFeld 1\tFeld 2\tFeld 3\tFeld 4\tFeld 5\tFeld 6\tFeld 7\tFeld 8\tFeld 9\tFeld 10\tFeld 11`,
    '#guid column:1',
    '#notetype column:2',
  ];
  return { text: [...header, ...lines].join('\n') + '\n', title, license, notes: lines.length, skipped };
}
