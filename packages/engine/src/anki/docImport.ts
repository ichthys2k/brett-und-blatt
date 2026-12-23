import { findClozes } from './clozeParse';
import { clozeGaps, type LearnItem } from './learnItems';
import {
  applyWorksheetCommand,
  EXERCISE_DEFAULT_PROMPTS,
  EXERCISE_DEFAULT_SPACE,
  WORKSHEET_LIMITS,
  type ExerciseForm,
  type Worksheet,
  type WorksheetBlock,
} from './worksheet';

/*
 * Dokumente (Word, Markdown, Text, PDF) als Entwurf für Arbeitsblätter (Lehrerwerkstatt Etappe 3, #2247). Drei Schritte, alle reine
 * Logik: Die Datei wird zu schlichten Elementen (`markdownElements`, `htmlElements` für die Ausgabe von mammoth, `pdfElements` für die
 * Textstücke von pdf.js), `draftDocument` zerlegt sie in prüfbare Bausteine, `applyDraft` legt die gewählten über
 * `applyWorksheetCommand` aufs Blatt. Fremde Dateien sind Daten: Aus HTML wird nur Text gelesen, nichts wird eingesetzt oder ausgeführt.
 * Lösungen werden nie erfunden: Nur was im Dokument steht (angekreuztes Kästchen, Zeile „Lösung: …“, Lücke `{{c1::…}}`, Tabellenpaar).
 */

export const DOC_LIMITS = { elements: 3000, chars: 200_000, line: 600, parts: 60, entries: 120, options: 6 } as const;

// ---------------------------------------------------------------- Elemente

export type DocElement =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  /** Listeneintrag; `ordered`: nummeriert, `level` ab 0. */
  | { type: 'item'; text: string; ordered: boolean; level: number }
  | { type: 'table'; rows: string[][]; header?: boolean }
  /** Bild im Dokument: Es kommt nicht aufs Blatt, der Entwurf zählt es. */
  | { type: 'image' };

// Als Zeichennummern: Kästchen, Kreise und Haken aus Word, PDF und Symbolschriften (\uf0…).
const BOXES = /[\u2610\u25a1\u274f-\u2752\u25fb\u25fd\u25a2\u25cb\u25ef\u2b1c\uf0a8\uf06f\uf071\uf072]/;
const CHECKED = /[\u2612\u2611\u2705\u2714\u2713\u25a0\uf0fd\uf0fe\uf0fc]/;

/** Steuerzeichen raus, Leerraum zusammengefasst (Tabulatoren bleiben als Spaltentrenner), auf Zeilenlänge gekürzt. */
export const cleanLine = (text: string, max: number = DOC_LIMITS.line): string =>
  text
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[^\S\t\n]+/g, ' ')
    .replace(/ ?\t[\t ]*/g, '\t')
    .trim()
    .slice(0, max);

const inline = (text: string): string =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '$1')
    .replace(/(?<![_\w])__(?![_\s])([^\n_]*?[^\s_])__(?![_\w])/g, '$1')
    .replace(/(?<![\w*\\])\*(?=\S)([^*\n]*?[^\s\\])\*(?![\w*])/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\\([\\`*_[\]#+.!()-])/g, (all, c: string) => (c === '(' || c === ')' || c === '[' || c === ']' || c === '\\' ? all : c));

const ROW = /^\s*\|(.*)\|\s*$/;
const RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** Markdown und reiner Text, zeilenweise: Überschriften, Listen, Tabellen, sonst Absätze (je Zeile einer). */
export function markdownElements(source: string): DocElement[] {
  const lines = source.slice(0, DOC_LIMITS.chars).split(/\r\n?|\n/);
  const out: DocElement[] = [];
  let blank = true;
  for (let i = 0; i < lines.length && out.length < DOC_LIMITS.elements; i++) {
    const raw = lines[i]!;
    if (!raw.trim()) {
      // Leerzeile trennt Absätze.
      if (!blank) out.push({ type: 'paragraph', text: '' });
      blank = true;
      continue;
    }
    blank = false;
    for (const _ of raw.matchAll(/!\[[^\]]*\]\([^)]*\)/g)) out.push({ type: 'image' });
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(raw);
    if (heading) {
      out.push({ type: 'heading', text: cleanLine(inline(heading[1]!)) });
      continue;
    }
    if (ROW.test(raw)) {
      const rows: string[][] = [];
      let header = false;
      for (; i < lines.length && ROW.test(lines[i]!); i++) {
        if (RULE.test(lines[i]!)) header = rows.length === 1;
        else rows.push(ROW.exec(lines[i]!)![1]!.split(/(?<!\\)\|/).map((c) => cleanLine(inline(c.replace(/\\\|/g, '|')))));
      }
      i--;
      if (rows.length) out.push({ type: 'table', rows, ...(header ? { header } : {}) });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw) && !/_{5,}/.test(raw)) continue;
    const item = /^(\s*)([-*+]|\d{1,3}[.)]|[a-z]\))\s+(.*)$/.exec(raw);
    if (item) {
      const ordered = !/^[-*+]$/.test(item[2]!);
      const text = cleanLine(inline(item[3]!));
      // Nummer bzw. Buchstabe bleiben erkennbar: Die Zerlegung liest sie aus dem Text.
      const level = Math.min(3, Math.floor(item[1]!.replace(/\t/g, '  ').length / 2));
      if (text) out.push(ordered ? { type: 'item', text: `${item[2]} ${text}`, ordered, level } : { type: 'item', text, ordered, level });
      continue;
    }
    const text = cleanLine(inline(raw.replace(/^\s{0,3}>\s?/, '')));
    if (text) out.push({ type: 'paragraph', text });
  }
  return out;
}

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unescapeHtml = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
    const n = code[1] === 'x' || code[1] === 'X' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : all;
  });

/**
 * Liest die Ausgabe von mammoth (schlichtes HTML ohne Stile) als Elemente. Kein HTML wird weitergereicht: Es wird in Marken und Text
 * zerlegt, übrig bleibt nur der Text.
 */
export function htmlElements(html: string): DocElement[] {
  const out: DocElement[] = [];
  const lists: boolean[] = [];
  let text = '';
  let table: { rows: string[][]; header: boolean; depth: number } | null = null;
  let heading = false;
  const flush = () => {
    const value = cleanLine(text.replace(/\n/g, ' '));
    text = '';
    if (!value || out.length >= DOC_LIMITS.elements) return;
    if (heading) out.push({ type: 'heading', text: value });
    else if (lists.length) out.push({ type: 'item', text: value, ordered: lists[lists.length - 1]!, level: lists.length - 1 });
    else out.push({ type: 'paragraph', text: value });
  };
  for (const [token] of html.slice(0, DOC_LIMITS.chars * 4).matchAll(/<[^>]*>|[^<]+|</g)) {
    if (token[0] !== '<' || token.length === 1) {
      text += unescapeHtml(token);
      continue;
    }
    const tag = /^<(\/?)([a-zA-Z0-9]+)/.exec(token);
    if (!tag) continue;
    const close = tag[1] === '/';
    const name = tag[2]!.toLowerCase();
    if (name === 'img') out.push({ type: 'image' });
    else if (name === 'input' && /type="checkbox"/.test(token)) text += /\schecked\b/.test(token) ? '☒ ' : '☐ ';
    else if (name === 'br') {
      if (table) text += ' ';
      else flush();
    } else if (name === 'table') {
      if (!close) {
        if (table) table.depth++;
        else {
          flush();
          table = { rows: [], header: false, depth: 0 };
        }
      } else if (table) {
        if (table.depth > 0) table.depth--;
        else {
          if (table.rows.length && out.length < DOC_LIMITS.elements) out.push({ type: 'table', rows: table.rows, ...(table.header ? { header: true } : {}) });
          table = null;
          text = '';
        }
      }
    } else if (table) {
      // In Tabellen zählt nur der Text je Zelle; verschachtelte Tabellen laufen in ihre Zelle.
      if (name === 'tr' && !close && table.depth === 0) table.rows.push([]);
      else if ((name === 'td' || name === 'th') && table.depth === 0) {
        if (close) table.rows[table.rows.length - 1]?.push(cleanLine(text));
        else if (name === 'th') table.header = true;
        if (close) text = '';
      } else if (close && (name === 'p' || name === 'li')) text += ' ';
    } else if (/^h[1-6]$/.test(name)) {
      flush();
      heading = !close;
    } else if (name === 'ul' || name === 'ol') {
      flush();
      if (close) lists.pop();
      else lists.push(name === 'ol');
    } else if (name === 'p' || name === 'li') flush();
  }
  flush();
  return out;
}

/** Ein Textstück von pdf.js: Text, linke untere Ecke (y wächst nach oben), Breite und Schrifthöhe. */
export interface PdfPiece {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfLine {
  text: string;
  y: number;
  height: number;
  x: number;
  page: number;
}

function pdfLines(pieces: readonly PdfPiece[], page: number): PdfLine[] {
  const sorted = pieces.filter((p) => p.str.length > 0).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfPiece[][] = [];
  for (const piece of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0]!.y - piece.y) <= Math.max(2, (row[0]!.height || piece.height) * 0.45)) row.push(piece);
    else rows.push([piece]);
  }
  return rows.flatMap((row) => {
    row.sort((a, b) => a.x - b.x);
    let text = '';
    let end = row[0]!.x;
    const height = Math.max(...row.map((p) => p.height)) || 10;
    for (const piece of row) {
      const gap = piece.x - end;
      // Weite Lücken sind Spalten (Tabulator), kleine ein Leerzeichen.
      if (text && piece.str.trim()) text += gap > height * 2.5 ? '\t' : gap > height * 0.18 && !text.endsWith(' ') ? ' ' : '';
      text += piece.str;
      if (piece.str.trim()) end = piece.x + piece.width;
    }
    const clean = cleanLine(text);
    return clean ? [{ text: clean, y: row[0]!.y, height, x: row[0]!.x, page }] : [];
  });
}

const PAGE_NUMBER = /^(seite\s*)?[-–]?\s*\d{1,3}\s*[-–]?(\s*(von|\/)\s*\d{1,3})?$/i;
const MARKER = /^(\d{1,3}\s*[.)]|\(\d{1,3}\)|[a-z]\)|[-–•▪●*]\s|aufgabe\b|\[[ x]?\])/i;

/**
 * Seiten eines PDF als Elemente: Zeilen aus den Textstücken, umbrochene Zeilen zu Absätzen, größere Schrift als Überschrift.
 * Spalten, Kopf- und Fußzeilen lassen sich nicht sicher erkennen – der Entwurf ist zum Prüfen da.
 */
export function pdfElements(pages: readonly (readonly PdfPiece[])[]): DocElement[] {
  const lines = pages.flatMap((pieces, i) => pdfLines(pieces, i)).filter((l) => !PAGE_NUMBER.test(l.text)).slice(0, DOC_LIMITS.elements);
  // Übliche Schrifthöhe: die, in der am meisten Zeichen stehen.
  const weight = new Map<number, number>();
  for (const l of lines) weight.set(Math.round(l.height), (weight.get(Math.round(l.height)) ?? 0) + l.text.length);
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  const widest = Math.max(1, ...lines.map((l) => l.text.length));
  const out: DocElement[] = [];
  let last: PdfLine | null = null;
  for (const line of lines) {
    const heading = line.height > body * 1.18 && line.text.length <= 120;
    const previous = out[out.length - 1];
    const wraps =
      !!last &&
      !heading &&
      previous?.type === 'paragraph' &&
      last.page === line.page &&
      last.y - line.y < line.height * 1.7 &&
      last.text.length > widest * 0.7 &&
      !/[.!?:]$/.test(last.text) &&
      !MARKER.test(line.text) &&
      !BOXES.test(line.text[0]!) &&
      !CHECKED.test(line.text[0]!) &&
      !line.text.includes('\t') &&
      previous.text.length + line.text.length < DOC_LIMITS.line;
    if (wraps && previous?.type === 'paragraph') {
      previous.text = /[a-zäöüß]-$/.test(previous.text) && /^[a-zäöüß]/.test(line.text) ? previous.text.slice(0, -1) + line.text : `${previous.text} ${line.text}`;
    } else if (heading) out.push({ type: 'heading', text: line.text });
    else out.push({ type: 'paragraph', text: line.text });
    last = line;
  }
  return out;
}

// ---------------------------------------------------------------- Entwurf

export type DraftKind = 'heading' | 'text' | 'tasks' | 'blanks' | 'choice' | 'pairs';

export const DRAFT_KIND_LABELS: Readonly<Record<DraftKind, string>> = {
  heading: 'Überschrift',
  text: 'Text',
  tasks: 'Aufgaben',
  blanks: 'Lücken',
  choice: 'Ankreuzen',
  pairs: 'Zuordnen',
};

export const DRAFT_PROMPTS: Readonly<Record<'tasks' | 'blanks' | 'choice' | 'pairs', string>> = {
  tasks: 'Bearbeite die Aufgaben.',
  blanks: EXERCISE_DEFAULT_PROMPTS.cloze,
  choice: EXERCISE_DEFAULT_PROMPTS.choice,
  pairs: EXERCISE_DEFAULT_PROMPTS.match,
};

export interface DraftOption {
  text: string;
  /** Im Dokument angekreuzt bzw. als richtig gekennzeichnet. */
  marked: boolean;
}

export interface DraftEntry {
  text: string;
  /** Lösung, wie sie im Dokument steht. */
  solution?: string;
  options?: DraftOption[];
  /** Rechte Seite eines Paars. */
  right?: string;
  off?: boolean;
}

export interface DraftPart {
  key: string;
  kind: DraftKind;
  /** Arbeitsauftrag aus dem Dokument (nur Aufgabenarten); leer = Vorgabe. */
  prompt: string;
  entries: DraftEntry[];
  off?: boolean;
}

export interface Draft {
  parts: DraftPart[];
  /** Bilder im Dokument, die nicht mitkommen. */
  images: number;
  /** Etwas wurde wegen der Grenzen abgeschnitten. */
  truncated: boolean;
}

const BLANK = /_{3,}|…{2,}|\.{5,}|_( _){2,}/g;
export const PAPER_BLANK = '__________';
const hasBlank = (text: string): boolean => new RegExp(BLANK.source).test(text) || findClozes(text).length > 0;

const NUMBER = /^(?:\(?(\d{1,3})\s*[.)](?!\d)|\((\d{1,3})\))\s*(.*)$/s;
const LETTER = /^\(?([a-h])\)\s*(.*)$/s;
const TASK_HEAD = /^(?:aufgabe|übung|nr\.)\s*\d{1,3}\s*[.:)–-]?\s*(.*)$/i;
const INSTRUCTION =
  /^(berechne|rechne|kreuze|ergänze|fülle|setze|ordne|verbinde|beantworte|schreibe|nenne|erkläre|beschreibe|löse|markiere|lies|bestimme|zeichne|übersetze|bilde|unterstreiche|begründe|vergleiche|wandle|runde|schätze|trage|finde|wähle|entscheide)\b/i;
const SOLUTION = /^(?:lösung|antwort|ergebnis)\s*:\s*(.+)$/i;
const NAME_LINE = /^(name|vorname|datum|klasse|punkte|note)\s*[:/].*(_{3,}|\.{4,}|…)|^(name|datum)\s*:?\s*$/i;

/** Kästchenzeile („☐ x“, „[x] x“) bzw. null. „(richtig)“ und ein Haken am Ende zählen als Ankreuzung. */
function boxLine(text: string): DraftOption[] | null {
  const starts = new RegExp(`^(?:\\[[ xX✓✔]?\\]|\\( ?[xX]? ?\\)(?=\\s)|${BOXES.source}|${CHECKED.source})`);
  if (!starts.test(text)) return null;
  const split = new RegExp(`(\\[[ xX✓✔]?\\]|${BOXES.source}|${CHECKED.source}|^\\( ?[xX]? ?\\))`);
  const parts = text.split(split);
  const out: DraftOption[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const box = parts[i]!;
    let label = (parts[i + 1] ?? '').trim();
    // Ein Haken hinter der Antwort („☐ Paris ✓“) kennzeichnet sie.
    if (!label && /[✓✔]/.test(box) && out.length) out[out.length - 1]!.marked = true;
    let marked = CHECKED.test(box) || /^[[(] ?[xX✓✔]/.test(box);
    const right = /\s*(\(richtig\)|[✓✔])$/i.exec(label);
    if (right) {
      marked = true;
      label = label.slice(0, right.index);
    }
    if (label) out.push({ text: label.replace(/\t/g, ' '), marked });
  }
  return out;
}

const spaced = (text: string) => text.replace(/\t/g, '   ');

/**
 * Zerlegt die Elemente in Bausteine. Nummerierte Zeilen werden Aufgaben (mit Teilaufgaben a), b) …), Kästchen darunter machen eine
 * Ankreuzfrage daraus, Lücken einen Lückentext, zweispaltige Tabellen Paare, alles andere Text.
 */
export function draftDocument(elements: readonly DocElement[]): Draft {
  const parts: DraftPart[] = [];
  let images = 0;
  let truncated = false;
  /** Zuletzt begonnene Nummer: Kästchen und Lösungen gehören dazu. */
  let open: { part: DraftPart; entry: DraftEntry; numbered: boolean } | null = null;
  /** Aufgabenkopf („Aufgabe 2: Berechne.“), dessen Aufgaben noch folgen. */
  let pending: string | null = null;
  /** Die letzten Aufgaben sind Teilaufgaben einer Nummer: Die nächste Nummer beginnt neu. */
  let numberedStem = false;
  /** Darf der nächste Eintrag an den letzten Baustein? */
  let joinable = false;

  const push = (kind: DraftKind, entry: DraftEntry, prompt = ''): DraftPart => {
    let part = parts[parts.length - 1];
    const same = joinable && part && part.kind === kind && !prompt && part.entries.length < DOC_LIMITS.entries && (kind !== 'heading');
    if (!same) {
      part = { key: `t${parts.length + 1}`, kind, prompt, entries: [] };
      if (parts.length >= DOC_LIMITS.parts) truncated = true;
      else parts.push(part);
    }
    part!.entries.push(entry);
    joinable = true;
    return part!;
  };
  const takePrompt = () => {
    const prompt = pending ?? '';
    pending = null;
    return prompt;
  };
  const exercise = (text: string) => {
    const kind: DraftKind = hasBlank(text) ? 'blanks' : 'tasks';
    const entry: DraftEntry = { text };
    return { part: push(kind, entry, takePrompt()), entry };
  };
  /** Nimmt einen Eintrag wieder heraus; ein leer gewordener Baustein fällt weg. */
  const detach = (part: DraftPart, entry: DraftEntry) => {
    part.entries.splice(part.entries.indexOf(entry), 1);
    if (!part.entries.length && parts.includes(part)) parts.splice(parts.indexOf(part), 1);
  };
  /** Ein Aufgabenkopf ohne folgende Teilaufgaben ist selbst die Aufgabe bzw. bleibt Text. */
  const settle = () => {
    if (pending === null) return;
    const text = pending;
    pending = null;
    open = { ...exercise(text), numbered: true };
  };
  const addOptions = (options: DraftOption[]) => {
    if (!options.length) return;
    if (!open || open.part.kind !== 'choice') {
      if (open) {
        // Die Frage davor wird zur Ankreuzfrage.
        const { part, entry } = open;
        detach(part, entry);
        const prompt = part.entries.length ? '' : part.prompt;
        joinable = parts[parts.length - 1]?.kind === 'choice';
        entry.options = [];
        open = { part: push('choice', entry, prompt), entry, numbered: open.numbered };
      } else {
        const question = takePrompt();
        const entry: DraftEntry = { text: question, options: [] };
        open = { part: push('choice', entry), entry, numbered: false };
      }
    }
    const list = (open.entry.options ??= []);
    for (const option of options) {
      if (list.length < DOC_LIMITS.options) list.push(option);
      else truncated = true;
    }
  };

  const startsBoxes = (at: number) => {
    const e = elements[at];
    return !!e && 'text' in e && !!boxLine(e.text);
  };

  for (const [index, element] of elements.slice(0, DOC_LIMITS.elements).entries()) {
    if (element.type === 'image') {
      images++;
      continue;
    }
    if (element.type === 'heading') {
      const head = TASK_HEAD.exec(element.text);
      settle();
      open = null;
      joinable = false;
      if (head) pending = head[1]!.trim() || null;
      if (!head) push('heading', { text: element.text });
      continue;
    }
    if (element.type === 'table') {
      const prompt = takePrompt();
      open = null;
      const rows = element.rows.map((r) => r.map((c) => c.trim()));
      const body = element.header ? rows.slice(1) : rows;
      const pairs = body.filter((r) => r.length === 2 && r[0] && r[1]);
      if (rows.every((r) => r.length === 2) && pairs.length >= 2 && pairs.length === body.filter((r) => r.some(Boolean)).length) {
        joinable = false;
        for (const [i, [a, b]] of (pairs as [string, string][]).entries()) push('pairs', { text: a, right: b }, i ? '' : prompt);
      } else {
        joinable = false;
        if (prompt) push('text', { text: prompt });
        for (const row of rows) if (row.some(Boolean)) push('text', { text: cleanLine(row.join(' | ')) });
      }
      joinable = false;
      continue;
    }
    const text = element.text;
    if (!text) {
      // Leerzeile: neuer Textblock, Aufgabenblöcke laufen weiter.
      if (parts[parts.length - 1]?.kind === 'text') joinable = false;
      continue;
    }
    if (NAME_LINE.test(text)) continue;
    const solution = SOLUTION.exec(text);
    if (solution && open) {
      open.entry.solution = spaced(solution[1]!);
      continue;
    }
    const boxes = boxLine(text);
    if (boxes) {
      addOptions(boxes);
      continue;
    }
    const head = TASK_HEAD.exec(text);
    if (head) {
      settle();
      open = null;
      joinable = false;
      pending = head[1]!.trim() || null;
      continue;
    }
    const number = NUMBER.exec(text);
    const letter = number ? null : LETTER.exec(text);
    const listed = element.type === 'item' && element.ordered;
    if (letter || (listed && element.level > 0 && !number)) {
      const value = spaced(letter ? letter[2]! : text);
      if (!value) continue;
      // Teilaufgabe: Die übergeordnete Aufgabe wird zum Arbeitsauftrag.
      if (open && open.numbered && !open.entry.options && (INSTRUCTION.test(open.entry.text) || /:$/.test(open.entry.text))) {
        const { part, entry } = open;
        detach(part, entry);
        pending = entry.text;
        joinable = false;
        numberedStem = true;
      }
      open = { ...exercise(value), numbered: false };
      continue;
    }
    if (number || listed) {
      const value = spaced(number ? number[3]! : text);
      if (!value) continue;
      const next = elements[index + 1];
      const hasSubs = !!next && (next.type === 'item' || next.type === 'paragraph') && (LETTER.test(next.text) || (next.type === 'item' && next.ordered && next.level > (element.type === 'item' ? element.level : 0)));
      const stem = INSTRUCTION.test(value) || /:$/.test(value);
      // Ein offener Arbeitsauftrag gilt für die Nummern danach, außer die Nummer bringt selbst einen mit.
      if (pending !== null && ((hasSubs && stem) || !(INSTRUCTION.test(pending) || /:$/.test(pending)))) settle();
      if (numberedStem) {
        joinable = false;
        numberedStem = false;
      }
      if (hasSubs && stem) {
        pending = value;
        joinable = false;
        open = null;
        numberedStem = true;
      } else if (/:$/.test(value) && INSTRUCTION.test(value) && !!next && (next.type === 'item' || (next.type === 'paragraph' && NUMBER.test(next.text)))) {
        // „1. Berechne:“ in einer flachen Liste: Der Auftrag gilt für die folgenden Nummern.
        pending = value;
        joinable = false;
        open = null;
      } else open = { ...exercise(value), numbered: true };
      continue;
    }
    // Arbeitsauftrag direkt vor Aufgaben, Lücken oder Kästchen.
    const after = elements[index + 1];
    if (after && after.type !== 'table' && after.type !== 'image' && after.type !== 'heading' && (INSTRUCTION.test(text) || /:$/.test(text)) && (NUMBER.test(after.text) || LETTER.test(after.text) || (after.type === 'item' && after.ordered) || hasBlank(after.text) || startsBoxes(index + 2))) {
      settle();
      pending = text;
      open = null;
      joinable = false;
      continue;
    }
    if (hasBlank(text)) {
      // Lücken im Fließtext: ein Eintrag je Zeile.
      open = null;
      push('blanks', { text: spaced(text) }, takePrompt());
      continue;
    }
    if (startsBoxes(index + 1)) {
      // Die Frage steht vor ihren Kästchen.
      const entry: DraftEntry = { text: spaced(text), options: [] };
      open = { part: push('choice', entry, takePrompt()), entry, numbered: false };
      continue;
    }
    settle();
    open = null;
    push('text', { text: element.type === 'item' ? `• ${spaced(text)}` : spaced(text) });
  }
  settle();
  return { parts: parts.filter((p) => p.entries.length > 0), images, truncated };
}

// ---------------------------------------------------------------- Art ändern

const PAIR_SPLIT = /\t+|\s+[–—=]\s+|\s+-\s+|\s{3,}/;
const splitPair = (text: string): [string, string] | null => {
  const m = PAIR_SPLIT.exec(text);
  if (!m) return null;
  const a = text.slice(0, m.index).trim();
  const b = text.slice(m.index + m[0].length).trim();
  return a && b ? [a, b] : null;
};

/** Die Einträge als schlichte Zeilen, ohne etwas zu verlieren. */
const asLine = (e: DraftEntry): DraftEntry => {
  const options = e.options?.map((o) => `${o.marked ? '☒' : '☐'} ${o.text}`);
  const text = [e.right !== undefined ? `${e.text} – ${e.right}` : e.text, ...(options ?? [])].filter(Boolean).join('\n');
  return { text, ...(e.solution ? { solution: e.solution } : {}), ...(e.off ? { off: true } : {}) };
};

/** Der Baustein in einer anderen Art, oder `null`, wenn das Dokument dafür nicht genug hergibt. */
export function draftAs(part: DraftPart, kind: DraftKind): DraftPart | null {
  if (kind === part.kind) return part;
  const lines = part.entries.map(asLine);
  const make = (entries: DraftEntry[], prompt = part.prompt): DraftPart => ({ ...part, kind, prompt, entries });
  switch (kind) {
    case 'heading':
      return part.entries.length === 1 && lines[0]!.text.length <= WORKSHEET_LIMITS.title && !lines[0]!.text.includes('\n') ? make([{ text: lines[0]!.text }], '') : null;
    case 'text':
      // Ein Arbeitsauftrag bleibt als erste Zeile erhalten.
      return make([...(part.prompt ? [{ text: part.prompt }] : []), ...part.entries.map((e) => ({ ...asLine(e), ...(e.solution ? { text: `${asLine(e).text}\nLösung: ${e.solution}`, solution: undefined } : {}) }))], '');
    case 'tasks':
      return make(lines);
    case 'blanks':
      return lines.some((e) => hasBlank(e.text)) ? make(lines) : null;
    case 'pairs': {
      const pairs = lines.map((e) => ({ e, split: splitPair(e.text) }));
      return pairs.length >= 2 && pairs.every((p) => p.split) ? make(pairs.map(({ e, split }) => ({ text: split![0], right: split![1], ...(e.off ? { off: true } : {}) }))) : null;
    }
    case 'choice': {
      // Eine Frage aus dem Arbeitsauftrag (oder der ersten Zeile), der Rest sind die Möglichkeiten.
      const [question, rest] = part.prompt ? [part.prompt, lines] : [lines[0]?.text ?? '', lines.slice(1)];
      if (rest.length < 2 || rest.length > DOC_LIMITS.options || !question || rest.some((e) => e.text.includes('\n'))) return null;
      return make([{ text: question, options: rest.map((e) => ({ text: e.text, marked: false })) }], '');
    }
  }
}

export const draftKinds = (part: DraftPart): DraftKind[] => (Object.keys(DRAFT_KIND_LABELS) as DraftKind[]).filter((k) => draftAs(part, k) !== null);

// ---------------------------------------------------------------- Aufs Blatt

/** Höchstens so viele Zeichen je Textbaustein bzw. Feld (`sanitizeWorksheet`). */
const FIELD = DOC_LIMITS.line;

export interface ExercisePlan {
  form: ExerciseForm;
  items: LearnItem[];
  space: number;
  prompt: string;
}

const normalizeBlanks = (text: string) => text.replace(BLANK, PAPER_BLANK);
const chunk = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Die Aufgaben-Bausteine, die aus einem Entwurfsbaustein werden (Lücken mit und ohne Lösung getrennt). */
function exercisePlans(part: DraftPart, id: (n: number) => string): ExercisePlan[] {
  const entries = part.entries.filter((e) => !e.off);
  const prompt = (fallback: string) => part.prompt.slice(0, 500) || fallback;
  const open = (list: readonly DraftEntry[], space: number, fallback: string): ExercisePlan => ({
    form: 'term',
    space,
    prompt: prompt(fallback),
    items: list.map((e, i) => ({
      id: id(i),
      kind: 'term',
      term: normalizeBlanks(e.text).slice(0, FIELD),
      ...(e.solution ? { explanation: e.solution.slice(0, FIELD) } : {}),
      hints: [],
      taboo: [],
    })),
  });
  if (!entries.length) return [];
  switch (part.kind) {
    case 'tasks':
      return [open(entries, EXERCISE_DEFAULT_SPACE.term, DRAFT_PROMPTS.tasks)];
    case 'blanks': {
      const known = entries.filter((e) => clozeGaps(e.text).length > 0 && e.text.length <= WORKSHEET_LIMITS.text);
      const rest = entries.filter((e) => !known.includes(e));
      return [
        ...(known.length ? [{ form: 'cloze' as const, space: 0, prompt: prompt(DRAFT_PROMPTS.blanks), items: known.map((e, i) => ({ id: id(i), kind: 'cloze' as const, text: e.text, gaps: clozeGaps(e.text) })) }] : []),
        ...(rest.length ? [open(rest, 0, DRAFT_PROMPTS.blanks)] : []),
      ];
    }
    case 'choice': {
      const items: LearnItem[] = [];
      const rest: DraftEntry[] = [];
      entries.forEach((e, i) => {
        const options = e.options ?? [];
        const marked = options.filter((o) => o.marked);
        if (options.length < 2 || !e.text) return void rest.push(asLine(e));
        // Ein Blatt kennt eine richtige Antwort. Bei keiner oder mehreren bleibt die Lösung offen.
        const correct = marked.length === 1 ? marked[0]! : null;
        items.push({
          id: id(i),
          kind: 'choice',
          question: e.text.slice(0, FIELD),
          correct: correct ? correct.text.slice(0, FIELD) : '',
          wrong: options.filter((o) => o !== correct).map((o) => o.text.slice(0, FIELD)),
        });
      });
      return [...(items.length ? [{ form: 'choice' as const, space: 0, prompt: prompt(DRAFT_PROMPTS.choice), items }] : []), ...(rest.length ? [open(rest, 0, DRAFT_PROMPTS.tasks)] : [])];
    }
    case 'pairs': {
      const pairs = entries.filter((e) => e.right);
      if (pairs.length < 2) return [open(entries.map(asLine), EXERCISE_DEFAULT_SPACE.term, DRAFT_PROMPTS.tasks)];
      return [{ form: 'match', space: 0, prompt: prompt(DRAFT_PROMPTS.pairs), items: pairs.map((e, i) => ({ id: id(i), kind: 'pair', a: e.text.slice(0, FIELD), b: e.right!.slice(0, FIELD) })) }];
    }
    default:
      return [];
  }
}

/** Die Blatt-Bausteine eines Entwurfsbausteins. `makeId` liefert eindeutige Kennungen. */
export function draftBlocks(part: DraftPart, makeId: () => string): WorksheetBlock[] {
  if (part.off) return [];
  const entries = part.entries.filter((e) => !e.off);
  if (!entries.length) return [];
  if (part.kind === 'heading') return [{ id: makeId(), type: 'heading', text: entries[0]!.text.slice(0, WORKSHEET_LIMITS.title) }];
  if (part.kind === 'text') {
    const texts: string[] = [];
    for (const e of entries) {
      const line = e.text.slice(0, WORKSHEET_LIMITS.text);
      const last = texts.length - 1;
      if (last >= 0 && texts[last]!.length + line.length + 1 <= WORKSHEET_LIMITS.text) texts[last] += `\n${line}`;
      else texts.push(line);
    }
    return texts.map((text) => ({ id: makeId(), type: 'text', text }));
  }
  const base = makeId();
  let count = 0;
  return exercisePlans(part, (n) => `dok:${base}:${count}:${n}`).flatMap((plan) =>
    chunk(plan.items, WORKSHEET_LIMITS.items).map((items) => {
      count++;
      return {
        id: makeId(),
        type: 'exercise' as const,
        form: plan.form,
        prompt: plan.prompt,
        // Kennungen je Block eindeutig.
        items: items.map((item, i) => ({ ...item, id: `dok:${base}:${count}:${i}` })),
        perItem: 1,
        points: 0,
        space: plan.space,
        columns: 1 as const,
      };
    }),
  );
}

/**
 * Legt die gewählten Bausteine des Entwurfs ans Ende des Blatts, jeden als Befehl. Was nicht mehr passt (Anzahl oder Größe des
 * Blatts), wird gezählt statt stillschweigend gekürzt.
 */
export function applyDraft(sheet: Worksheet, parts: readonly DraftPart[], makeId: () => string, now: number): { sheet: Worksheet; added: number; rejected: number } {
  let next = sheet;
  let added = 0;
  let rejected = 0;
  for (const block of parts.flatMap((p) => draftBlocks(p, makeId))) {
    // Nach dem ersten, der nicht passt, nichts mehr: Die Reihenfolge des Dokuments bleibt ohne Löcher.
    const result = rejected ? next : applyWorksheetCommand(next, { type: 'addBlock', block }, now);
    if (result === next) rejected++;
    else {
      next = result;
      added++;
    }
  }
  return { sheet: next, added, rejected };
}
