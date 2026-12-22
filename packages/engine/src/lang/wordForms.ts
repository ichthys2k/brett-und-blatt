import { Rng } from '../random';
import { characterTool } from './characters';
import { ENGLISH } from './english';
import { FRENCH } from './french';
import { GERMAN } from './german';
import { LATIN } from './latin';
import { FORM_TABLE_MAX, FORM_TABLE_MIN, FORM_TABLE_TOOL_MAX, formTableAnswer, formTableToolCode } from './formTableTool';
import { analyzeForm, cell, plainKey, selectCells, uniq, WordFormError, type FormCell, type LanguageForms, type Paradigm } from './paradigm';

/*
 * Aus einer Notiz „Wortformen“ werden Paradigma, Fragen und Tabelle (Werkzeug „Wortform-Tabelle“, #2006). Die Lernschicht
 * (`anki/learnItems.ts`) macht aus jeder Notiz mehrere gewöhnliche Auswahlfragen; Spiele kennen Wortformen nicht.
 */

export const FORM_LANGUAGES: Readonly<Record<string, LanguageForms>> = { la: LATIN, fr: FRENCH, en: ENGLISH, de: GERMAN };

const LANGUAGE_NAMES: Readonly<Record<string, string>> = { la: 'la', latein: 'la', latin: 'la', fr: 'fr', franzoesisch: 'fr', en: 'en', englisch: 'en', de: 'de', deutsch: 'de' };

/** Arten der abgeleiteten Fragen (Feld „Fragen“). */
export const FORM_QUESTIONS = ['form', 'bestimmen', 'grundform'] as const;
export type FormQuestionKind = (typeof FORM_QUESTIONS)[number];

/** Die Felder der Notiz als Text. */
export interface WordFormSource {
  word: string;
  language: string;
  paradigm: string;
  stems: string;
  meaning?: string;
  /** Feld „Reihen“: welche Formen gefragt werden. */
  rows?: string;
  /** Feld „Feste Formen“: Zeilen `Merkmale = Form / Form` bzw. bei Paradigma „fest“ `Beschriftung = Form / Form`. */
  fixed?: string;
  /** Feld „Fragen“: `form; bestimmen; grundform`. */
  questions?: string;
}

export interface WordFormQuestion {
  /** Kennung innerhalb der Notiz. */
  key: string;
  /** `tabelle`: eine ganze Teiltabelle zum Ausfüllen (kommt mit `form`). */
  kind: FormQuestionKind | 'tabelle';
  question: string;
  correct: string;
  wrong: string[];
  /** Hinweis zur Antwortform beim Tippen. */
  form?: string;
  tool?: string;
}

export interface WordForms {
  language: string;
  paradigm: Paradigm;
  /** Die abzufragenden Zellen. */
  cells: FormCell[];
  kinds: FormQuestionKind[];
  meaning: string;
}

/** Höchstlänge einer Antwort (die Option `lern` nimmt Falschantworten bis 200 Zeichen an). */
const ANSWER_MAX = 160;
/** So viele Falschantworten bekommt eine Frage; Spiele nehmen meist die ersten drei. */
const WRONG_MAX = 5;

const splitList = (text: string): string[] => text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
/** Zeilen des Felds „Feste Formen“: Zeilenumbruch, bei nur einer Zeile auch „;“. */
const fixedLines = (text: string): string[] => splitList(text);

const parseFixed = (line: string): { left: string; forms: string[] } => {
  const at = line.indexOf('=');
  if (at < 1) throw new WordFormError(`Feste Formen „${line}“: erwartet „Merkmale = Form“`);
  const right = line.slice(at + 1).trim();
  const forms = /^[-–]?$/.test(right) ? [] : right.split(/\s+\/\s+/).map((f) => f.trim()).filter(Boolean);
  return { left: line.slice(0, at).trim(), forms };
};

function fixedParadigm(source: WordFormSource, lang: string): Paradigm {
  const lines = fixedLines(source.fixed ?? '');
  if (lines.length < 2) throw new WordFormError(`„${source.word}“: Paradigma „fest“ braucht mindestens zwei Zeilen „Beschriftung = Form“ im Feld „Feste Formen“`);
  const cells = lines.map((line, i) => {
    const { left, forms } = parseFixed(line);
    if (!forms.length) throw new WordFormError(`„${source.word}“: „${left}“ hat keine Form`);
    return cell({ key: `z${i + 1}`, label: left, group: 'Formen', row: left, col: '', traits: {}, forms });
  });
  const labels = cells.map((c) => c.label);
  if (new Set(labels).size !== labels.length) throw new WordFormError(`„${source.word}“: Beschriftung doppelt`);
  return { lemma: source.word, lang, dims: [], cells };
}

/** Paradigma samt festen Formen; wirft `WordFormError` mit einer Meldung für die Autorin. */
export function buildParadigm(source: Pick<WordFormSource, 'word' | 'language' | 'paradigm' | 'stems' | 'fixed'>): Paradigm {
  const word = source.word.trim().normalize('NFC');
  if (!word) throw new WordFormError('Das Feld „Wort“ ist leer');
  const code = LANGUAGE_NAMES[plainKey(source.language)];
  const kind = plainKey(source.paradigm);
  if (kind === 'fest') return fixedParadigm({ ...source, word }, code ?? plainKey(source.language));
  const language = code ? FORM_LANGUAGES[code] : undefined;
  if (!language) throw new WordFormError(`„${word}“: Sprache „${source.language}“ kennt der Generator nicht (la, fr, en, de); sonst Paradigma „fest“`);
  if (!(kind in language.paradigms)) throw new WordFormError(`„${word}“: Paradigma „${source.paradigm}“ gibt es in ${language.name} nicht (${Object.keys(language.paradigms).join(', ')}, fest)`);
  const stems = source.stems.normalize('NFC').split(',').map((s) => s.trim()).filter(Boolean);
  const built = language.build({ word, paradigm: kind, stems });
  const cells = [...built.cells];
  for (const line of fixedLines(source.fixed ?? '')) {
    const { left, forms } = parseFixed(line);
    for (const hit of selectCells({ ...built, cells }, left, language.aliases)) {
      const i = cells.indexOf(hit);
      const { also: _a, ...rest } = hit;
      if (forms.length) cells[i] = cell({ ...rest, forms });
      else cells.splice(i, 1);
    }
  }
  return { ...built, cells };
}

/** Liest eine Notiz vollständig; wirft `WordFormError`. */
export function readWordForms(source: WordFormSource): WordForms {
  const paradigm = buildParadigm(source);
  const language = FORM_LANGUAGES[paradigm.lang];
  const fixed = plainKey(source.paradigm) === 'fest';
  if (fixed && source.rows?.trim()) throw new WordFormError(`„${source.word}“: bei Paradigma „fest“ bleibt „Reihen“ leer`);
  const cells = selectCells(paradigm, source.rows ?? '', language?.aliases);
  const given = splitList(source.questions ?? '').flatMap((q) => q.split(',')).map(plainKey).filter(Boolean);
  const bad = given.find((q) => !(FORM_QUESTIONS as readonly string[]).includes(q));
  if (bad) throw new WordFormError(`„${source.word}“: Fragen „${bad}“ gibt es nicht (${FORM_QUESTIONS.join(', ')})`);
  const kinds = given.length ? (uniq(given) as FormQuestionKind[]) : paradigm.lang === 'la' && !fixed ? (['form', 'bestimmen'] as FormQuestionKind[]) : (['form'] as FormQuestionKind[]);
  return { language: paradigm.lang, paradigm, cells, kinds, meaning: (source.meaning ?? '').trim() };
}

/** Deutsche Meldung, warum eine Notiz nicht taugt; null, wenn sie Fragen liefert. */
export function wordFormProblem(source: WordFormSource): string | null {
  try {
    return wordFormQuestions(readWordForms(source), 'pruefen').length ? null : `„${source.word}“: ergibt keine Frage (zu wenige verschiedene Formen)`;
  } catch (e) {
    if (e instanceof WordFormError) return e.message;
    throw e;
  }
}

const shown = (c: FormCell): string => c.forms.join(' / ');
/** Verglichen wird ohne Rücksicht auf Groß- und Kleinschreibung wie in der Lernschicht. */
const same = (text: string): string => text.trim().toLowerCase().replace(/’/g, "'");

/** In wie vielen Merkmalen sich zwei Zellen unterscheiden (Nachbarzellen sind die besten Falschantworten). */
function distance(a: FormCell, b: FormCell): number {
  const names = new Set([...Object.keys(a.traits), ...Object.keys(b.traits)]);
  let d = 0;
  for (const n of names) if (a.traits[n] !== b.traits[n]) d++;
  return d;
}

/** Falschantworten zu einer Zelle: typische Fehler und Nachbarzellen im Wechsel, nie eine ebenfalls richtige Form. */
function wrongForms(target: FormCell, forms: WordForms, rng: Rng): string[] {
  const valid = new Set([...target.forms, ...(target.also ?? [])].map(same));
  const seen = new Set(valid);
  const take = (list: readonly string[]): string[] => list.filter((f) => f && f.length <= ANSWER_MAX && !seen.has(same(f)) && (seen.add(same(f)), true));
  const errors = take(target.errors ?? []);
  const rank = (c: FormCell): number => distance(target, c) + (forms.cells.includes(c) ? 0 : 2);
  const neighbours = take(
    rng
      .shuffle(forms.paradigm.cells.filter((c) => c !== target))
      .map((c, i) => ({ c, i, r: rank(c) }))
      .sort((x, y) => x.r - y.r || x.i - y.i)
      .map(({ c }) => c.forms[0]!),
  );
  const out: string[] = [];
  while (out.length < WRONG_MAX && (errors.length || neighbours.length)) {
    if (errors.length) out.push(errors.shift()!);
    if (neighbours.length) out.push(neighbours.shift()!);
    if (neighbours.length) out.push(neighbours.shift()!);
  }
  return out.slice(0, WRONG_MAX);
}

/** Antwortform beim Bestimmen: die Reihenfolge der Angaben, ohne etwas von der Lösung zu verraten. */
function analysisForm({ language, paradigm }: WordForms): string {
  const has = (name: string): boolean => paradigm.dims.some((d) => d.name === name);
  if (has('kasus')) return `${['Kasus', ...(has('numerus') ? ['Numerus'] : []), ...(has('genus') ? ['Genus'] : [])].join(', ')} in dieser Reihenfolge, ausgeschrieben`;
  if (language === 'la') return 'Person, Numerus, Tempus, Modus, Genus verbi in dieser Reihenfolge, ausgeschrieben („1. Person …“)';
  return language === 'de' ? 'Pronomen, Komma, Zeit („du, …“)' : 'wie in der Tabelle, ausgeschrieben';
}

/** Alle Fragen zu einer Notiz; `seed` (die guid) legt die Falschantworten fest. */
export function wordFormQuestions(forms: WordForms, seed: string): WordFormQuestion[] {
  const { paradigm, cells, kinds, meaning, language } = forms;
  const out: WordFormQuestion[] = [];
  const lemma = paradigm.lemma;
  const named = meaning ? `${lemma} (${meaning})` : lemma;
  const tool = characterTool(language);
  if (kinds.includes('form'))
    for (const c of cells) {
      const correct = shown(c);
      // Die Grundform selbst zu fragen ist witzlos: Sie steht in der Frage.
      if (c.forms.length === 1 && same(correct) === same(lemma)) continue;
      const wrong = wrongForms(c, forms, Rng.fromSeed(`${seed}#${c.key}`, 'wortformen'));
      if (wrong.length < 2 || correct.length > ANSWER_MAX) continue;
      const detail = [c.group, ...(c.note ? [c.note] : [])].join('; ');
      const question = c.prompt ? `${c.prompt} (${meaning ? `${lemma}: ${meaning}` : lemma}; ${c.group === 'Verbformen' ? c.label.replace(/ \(.*\)$/, '') : detail})` : `${named}: ${c.label}${c.note ? ` (${c.note})` : ''}?`;
      out.push({ key: c.key, kind: 'form', question, correct, wrong, form: c.prompt ? 'nur als Verbform, ohne das Pronomen davor' : 'in genauer Schreibweise', ...(tool ? { tool } : {}) });
    }
  const distinct = uniq(cells.flatMap((c) => [...c.forms]));
  if (kinds.includes('bestimmen')) {
    // Alle Bestimmungen je Form im ganzen Paradigma, auch außerhalb der gefragten Reihen: jede gilt.
    const labelsOf = (f: string, rare: boolean): string[] => uniq(analyzeForm(f, paradigm, rare).map((c) => c.label));
    const all = uniq(paradigm.cells.flatMap((c) => [c.forms[0]!]));
    for (const f of distinct) {
      const correct = labelsOf(f, false);
      const text = correct.join(' / ');
      if (correct.length > 4 || text.length > ANSWER_MAX) continue;
      const valid = new Set(labelsOf(f, true));
      const rng = Rng.fromSeed(`${seed}?${f}`, 'wortformen');
      const own = analyzeForm(f, paradigm, false)[0]!;
      const seen = new Set<string>();
      const wrong = rng
        .shuffle(all.filter((x) => same(x) !== same(f)))
        .map((x, i) => {
          const hit = analyzeForm(x, paradigm, false);
          return { labels: uniq(hit.map((c) => c.label)), r: Math.min(...hit.map((c) => distance(own, c) + (cells.includes(c) ? 0 : 3))) + (hit.length > 4 ? 9 : 0), i };
        })
        .filter((w) => w.labels.length && w.labels.every((l) => !valid.has(l)))
        .sort((x, y) => x.r - y.r || x.i - y.i)
        .map((w) => w.labels.slice(0, 4).join(' / '))
        .filter((w) => w.length <= ANSWER_MAX && !seen.has(w) && (seen.add(w), true))
        .slice(0, WRONG_MAX);
      if (wrong.length < 2) continue;
      out.push({ key: `b-${f.replace(/\s+/g, '_')}`, kind: 'bestimmen', question: `Bestimme die Form „${f}“ (${lemma}).`, correct: text, wrong, form: `${analysisForm(forms)}; eine gültige Bestimmung genügt` });
    }
  }
  if (kinds.includes('grundform'))
    for (const f of distinct) {
      if (same(f) === same(lemma)) continue;
      // Falschantworten kommen aus den anderen Wörtern des Stapels (`deriveItems`).
      out.push({ key: `g-${f.replace(/\s+/g, '_')}`, kind: 'grundform', question: `Zu welcher Grundform gehört „${f}“?`, correct: lemma, wrong: [], form: 'als Grundform', ...(tool ? { tool } : {}) });
    }
  if (kinds.includes('form')) out.push(...tableQuestions(forms, seed, named));
  return out;
}

/** Höchstlänge der Lösung einer Tabelle (und jeder falschen Tabelle daneben). */
const TABLE_ANSWER_MAX = 160;

/**
 * Je Teiltabelle eine Frage „Fülle die Tabelle aus“: beim Tippen mit dem Werkzeug `formen`, beim Wählen aus der richtigen und
 * Tabellen mit vertauschten bzw. falsch gebildeten Formen.
 */
function tableQuestions(forms: WordForms, seed: string, named: string): WordFormQuestion[] {
  const out: WordFormQuestion[] = [];
  for (const table of wordFormTables(forms.cells)) {
    const cells = table.rows.flatMap((r) => r.cells.filter((c): c is FormCell => c !== null));
    if (cells.length < FORM_TABLE_MIN || cells.length > FORM_TABLE_MAX) continue;
    const right = cells.map((c) => c.forms[0]!);
    const correct = formTableAnswer(right);
    const tool = formTableToolCode(forms.language, table.title, table.columns, table.rows, correct);
    if (correct.length > TABLE_ANSWER_MAX || tool.length > FORM_TABLE_TOOL_MAX) continue;
    const rng = Rng.fromSeed(`${seed}#tabelle-${table.title}`, 'wortformen');
    const seen = new Set([same(correct)]);
    const wrong: string[] = [];
    for (let tries = 0; tries < 40 && wrong.length < WRONG_MAX; tries++) {
      const changed = [...right];
      const i = rng.int(cells.length);
      const fake = wrongForms(cells[i]!, forms, rng)[tries % 2];
      if (tries % 2 === 0 && fake) changed[i] = fake;
      else {
        const j = rng.int(cells.length);
        [changed[i], changed[j]] = [changed[j]!, changed[i]!];
      }
      const text = formTableAnswer(changed);
      if (!seen.has(same(text)) && text.length <= TABLE_ANSWER_MAX) {
        seen.add(same(text));
        wrong.push(text);
      }
    }
    if (wrong.length < 3) continue;
    out.push({ key: `t-${plainKey(table.title).replace(/\s+/g, '_')}`, kind: 'tabelle', question: `Fülle die Tabelle aus: ${named}, ${table.title}.`, correct, wrong, form: 'alle Formen in die Tabelle', tool });
  }
  return out;
}

const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Die Teiltabellen der gefragten Zellen: Überschrift, Spalten, Zeilen. */
export interface FormTable {
  title: string;
  columns: string[];
  rows: { label: string; cells: (FormCell | null)[] }[];
}

export function wordFormTables(cells: readonly FormCell[]): FormTable[] {
  const groups = uniq(cells.map((c) => c.group));
  return groups.map((title) => {
    const own = cells.filter((c) => c.group === title);
    const columns = uniq(own.map((c) => c.col));
    return { title, columns, rows: uniq(own.map((c) => c.row)).map((label) => ({ label, cells: columns.map((col) => own.find((c) => c.row === label && c.col === col) ?? null) })) };
  });
}

/** Feld „Tabelle“ der Notiz: die gefragten Formen als HTML für Anki (`WORTFORMEN_SCHREIBEN=1` trägt es ein). */
export function wordFormTableHtml(forms: WordForms): string {
  return wordFormTables(forms.cells)
    .map((t) => {
      const head = t.columns.some(Boolean) ? `<tr><th></th>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>` : '';
      const body = t.rows.map((r) => `<tr><th>${esc(r.label)}</th>${r.cells.map((c) => `<td>${c ? esc(shown(c)) : '–'}</td>`).join('')}</tr>`).join('');
      return `<div><b>${esc(t.title)}</b></div><table>${head}${body}</table>`;
    })
    .join('');
}
