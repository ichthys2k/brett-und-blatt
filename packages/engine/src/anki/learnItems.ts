import { findClozes, replaceClozes } from './clozeParse';
import { mathToPlain } from './math';
import { fractionToTex } from '../math/rational';
import { compileTemplate, instantiateMany, nearbyAnswers, speechParts, templateBudget, templateProblem, trapAnswers, type CompiledTemplate, type TaskInstance, type TemplateBudget } from '../math/template';
import { MathError, toNumber as ratToNumber } from '../math/rational';
import { figureFromFileName, isMusicFigure } from '../math/figures';
import { musicAnswerForm } from '../music/formats';
import { zoneBoard, zoneBoardOfImage, zoneCount } from '../math/zoneBoards';
import { isChemFormat, isFormulaFormat } from '../chem/formats';
import { formulaCards, formulaTasks, parseFormula } from '../math/formula';
import { Rng } from '../random';
import type { LearnKind, OptionSpec } from '../types';
import {
  BUB_ESTIMATE_NOTETYPE_ID,
  BUB_FACT_BOX_NOTETYPE_ID,
  BUB_FORMULA_NOTETYPE_ID,
  BUB_FORMULA_FIELDS,
  BUB_EVENT_NOTETYPE_ID,
  BUB_POLL_NOTETYPE_ID,
  BUB_QUARTETT_CARD_NOTETYPE_ID,
  BUB_QUIZ_NOTETYPE_ID,
  BUB_TERM_NOTETYPE_ID,
  BUB_TASK_NOTETYPE_ID,
  BUB_ZONES_NOTETYPE_ID,
  BUB_SENTENCE_NOTETYPE_ID,
  BUB_WORDFORMS_FIELDS,
  BUB_WORDFORMS_NOTETYPE_ID,
} from './gameNotetypes';
import { parseOcclusion } from './occlusion';
import { characterTool } from '../lang/characters';
import { isOrderTool, orderAnswer, orderProblem, orderToolCode, shuffleOrder, wrongOrders } from '../order';
import { answerToolError, splitToolCall } from '../math/tools';
import { isFormTableTool } from '../lang/formTableTool';
import { readWordForms, wordFormQuestions, type WordFormSource } from '../lang/wordForms';
import { WordFormError } from '../lang/paradigm';
import { sentenceProblem, sentenceQuestions, type SentenceSource } from '../sentence';
import { decodeEntities } from './text';
import { formatYear, parseEventYear } from './years';
import { isTypingRule, TYPING_FORMS, typingRuleOf, type TypingRule } from '../math/textAnswer';
import type { AnkiCollection, AnkiNote, AnkiNotetype } from './types';

/*
 * Die Lernschicht (Lernen-Hub #790, H1 #791; Konzept `docs/spiele/lernen-hub.md`, Abschnitte 3 und 6.1–6.3). Sie steht zwischen
 * einer Anki-Sammlung und den Spielen: Die Spiele kennen kein Anki, nur **Lernarten** (Paar, Auswahlfrage, Lückentext, Schätzfrage,
 * Ereignis, Begriff, Steckbrief, Umfrage). `learnItemsOf` liest die Notizen eines Stapels als Lerneinträge – eigene Notiztypen über
 * ihre Kennung, fremde über die Namen ihrer Felder (`suggestMapping`, abweichend über eine Zuordnung). `deriveItems` macht aus einer
 * Lernart eine andere (Paar → Auswahlfrage mit Falschantworten aus dem Stapel usw.), nur mit dem Seed-Rng, damit online alle dasselbe
 * sehen. Die verborgene Option `lern` trägt den Stoff in eine Partie; Browser und Server lesen sie mit demselben `decodeLearnOption`.
 * Reine Logik ohne Browser.
 */

export type { LearnKind } from '../types';

export const LEARN_KINDS: readonly LearnKind[] = ['pair', 'choice', 'cloze', 'estimate', 'event', 'term', 'profile', 'poll', 'task', 'hotspot', 'sentence'];

export const LEARN_KIND_LABELS: Readonly<Record<LearnKind, { one: string; many: string }>> = {
  pair: { one: 'Paar', many: 'Paare' },
  choice: { one: 'Auswahlfrage', many: 'Auswahlfragen' },
  cloze: { one: 'Lückentext', many: 'Lückentexte' },
  estimate: { one: 'Schätzfrage', many: 'Schätzfragen' },
  event: { one: 'Ereignis', many: 'Ereignisse' },
  term: { one: 'Begriff', many: 'Begriffe' },
  profile: { one: 'Steckbrief', many: 'Steckbriefe' },
  poll: { one: 'Umfrage', many: 'Umfragen' },
  task: { one: 'Aufgabenvorlage', many: 'Aufgabenvorlagen' },
  hotspot: { one: 'Bild mit Zonen', many: 'Bilder mit Zonen' },
  sentence: { one: 'Satz', many: 'Sätze' },
};

// ---------------------------------------------------------------- Lerneinträge

interface LearnBase {
  /** Feste Kennung: die `guid` der Notiz (bleibt über Geräte, Sammlungen und Anki gleich; dient dem Lernstand). */
  id: string;
  /** Kennung der Notiz in dieser Sammlung (fehlt bei Einträgen aus der Option `lern`). */
  noteId?: number;
  /** Name des Stapels. */
  deck?: string;
  /** Stufe 1–5 (Feld „Stufe“ oder Tag `stufe::3`). */
  level?: number;
  /** Kategorie (Feld „Kategorie“ oder Tag `kategorie::…`). */
  category?: string;
  /** Dateinamen von Bildern und Tönen der Notiz. */
  media?: string[];
  tags?: string[];
}

export interface PairItem extends LearnBase {
  kind: 'pair';
  a: string;
  b: string;
  /** Bild zur Seite A (Emoji, `figur:…` oder Bilddatei), z. B. aus einer Auswahlfrage abgeleitet. */
  image?: string;
}

export interface ChoiceItem extends LearnBase {
  kind: 'choice';
  question: string;
  correct: string;
  /** Falschantworten; eigene gehen beim Ableiten vor gefundenen. */
  wrong: string[];
  info?: string;
  source?: string;
  /** Emoji oder Dateiname eines Bildes. */
  image?: string;
  /** Schwierigkeit 1–3 (Feld „Schwierigkeit“). */
  difficulty?: number;
  /**
   * Fehlerregeln der Falschantworten (#1128), gleich lang wie `wrong`: Kennung der Regel (z. B. `nenner-addiert`) oder „-“ für keine.
   * Spiele melden damit, welcher typische Fehler gewählt wurde.
   */
  traps?: string[];
  /** Getippte Antworten müssen wie die Lösung geschrieben sein (z. B. vollständig gekürzt), sonst zählt jede gleichwertige (#1129). */
  strict?: boolean;
  /** Sprechbare Teile einer Aufgabe aus einer Vorlage (#1505): Die App spielt sie nacheinander als vorgerenderte Bausteine. */
  speech?: string[];
  /** Antwort-Werkzeug (#1775) mit eingesetzten Zahlen, z. B. `schriftlich(minus; 532; 278)`: Die Oberfläche zeigt es statt des Eingabefelds (nur beim Tippen). */
  tool?: string;
  /** Antwortform in Worten (Hinweisstufe 1), z. B. „als gekürzter Bruch“; verrät nichts von der Lösung. */
  form?: string;
  /** Hinweis der Aufgabe (Hinweisstufe 2): ein Satz zum Ansatz, ohne die Lösung. Steht auch in der Sicht. */
  hint?: string;
  /** Strenge Prüfung getippter Antworten (Schlagwort `tippen::genau` bzw. `tippen::akzente`); fehlt sie, gilt die Stufe der Partie. */
  typing?: TypingRule;
  /** Alternativen aus „Auch richtig“ des Begriffs: Beim Tippen zählen sie wie die Lösung, als Falschantwort erscheinen sie nie. */
  aliases?: string[];
  /**
   * Die Lösung ist ein Satz oder verlangt die Auswahl (`isSentenceAnswer`): Beim Tippen bleibt die Frage weg. Setzt
   * `encodeLearnOption`; ältere gespeicherte Werte haben das Feld nicht, ihre Partien bleiben nachspielbar.
   */
  long?: boolean;
}

export interface ClozeGap {
  /** Nummer der Lücke (c1 = 1). */
  n: number;
  answer: string;
  hint?: string;
}

export interface ClozeItem extends LearnBase {
  kind: 'cloze';
  /** Text mit Lücken in Anki-Schreibweise `{{c1::Antwort::Hinweis}}`, ohne HTML. */
  text: string;
  gaps: ClozeGap[];
  info?: string;
  /** Überschrift (Merkkasten #1134), z. B. „Brüche kürzen“. */
  title?: string;
  source?: string;
}

export interface EstimateItem extends LearnBase {
  kind: 'estimate';
  question: string;
  value: number;
  unit: string;
  min?: number;
  max?: number;
  info?: string;
  source?: string;
  image?: string;
}

export interface EventItem extends LearnBase {
  kind: 'event';
  event: string;
  /** Jahr; vor Christus negativ (−753), nie 0. Anzeigen über `formatYear`. */
  year?: number;
  /** Platz in einer Reihe (1 = zuerst), wenn kein Jahr bekannt ist. */
  rank?: number;
  /** Reihe, zu der das Ereignis gehört (z. B. „Altes Testament: vom Anfang an“). */
  series?: string;
  info?: string;
  source?: string;
  image?: string;
}

export interface TermItem extends LearnBase {
  kind: 'term';
  term: string;
  explanation?: string;
  taboo: string[];
  hints: string[];
  image?: string;
  /** Andere Schreibweisen, die beim Raten auch gelten. */
  aliases?: string[];
}

export interface ProfileValue {
  label: string;
  value: number;
  unit: string;
  higherWins: boolean;
}

export interface ProfileItem extends LearnBase {
  kind: 'profile';
  name: string;
  group?: string;
  image?: string;
  values: ProfileValue[];
  info?: string;
}

export interface PollItem extends LearnBase {
  kind: 'poll';
  question: string;
  answers: string[];
}

/** Aufgabenvorlage (#1127): Text mit Platzhaltern, Variablen und Lösung; daraus entstehen Aufgaben mit neuen Zahlen. */
export interface TaskItem extends LearnBase {
  kind: 'task';
  prompt: string;
  variables: string;
  solution: string;
  format?: string;
  conditions?: string;
  /** Fehlerregeln für Falschantworten (#1128). */
  errors?: string;
  /** Bild (#1190), z. B. `uhr(h; m)`; die Aufgaben tragen es als `image` = `figur:uhr(3; 45)`. */
  figure?: string;
  info?: string;
  /** Antwort-Werkzeug (#1775), z. B. `schriftlich(minus; a; b)`; die Aufgaben tragen es mit eingesetzten Zahlen als `tool`. */
  tool?: string;
  /** Hinweis (Spalte „Hinweis“): ein Satz zum Ansatz, ohne die Lösung; Hinweisstufe 2 beim Tippen. */
  hint?: string;
}

/**
 * Bild mit Zonen (#2012, „Bild-Hotspot“): eine eingebaute Bildtafel (`board`, z. B. `pflanzenzelle`) mit nummerierten Zonen und je Zone einer
 * Beschriftung. `occlusion` ist das Anki-Feld mit den Masken (Lage der Zonen für Anki; gezeichnet wird aus der Tafel). Spiele bekommen
 * daraus Auswahlfragen (`deriveItems(…, 'choice')`: „Was ist markiert?“ und „Wo ist …?“), nie die Lernart selbst.
 */
export interface HotspotItem extends LearnBase {
  kind: 'hotspot';
  board: string;
  occlusion: string;
  /** Beschriftung je Zone in der Reihenfolge c1 … ck. */
  labels: string[];
  title?: string;
  info?: string;
}

/**
 * Satz mit Auszeichnung (#2006, `docs/spiele/werkzeuge-satz.md`): Wortarten, Satzglieder, Kommas oder Wortstellung. Spiele bekommen daraus Auswahlfragen
 * (`deriveItems(…, 'choice')`), beim Tippen mit dem Werkzeug `satz(…)`, nie die Lernart selbst.
 */
export interface SentenceItem extends LearnBase, SentenceSource {
  kind: 'sentence';
}

export type LearnItem = PairItem | ChoiceItem | ClozeItem | EstimateItem | EventItem | TermItem | ProfileItem | PollItem | TaskItem | HotspotItem | SentenceItem;
export type LearnItemOf<K extends LearnKind> = Extract<LearnItem, { kind: K }>;

/** Hinweisstufe 1: in welcher Form die Antwort erwartet wird (nur Schreibweise, nie der Wert). */
export function answerForm(format: string | undefined, strict: boolean | undefined, unit: unknown): string | undefined {
  if (unit) return 'mit Einheit';
  const music = musicAnswerForm(format);
  if (music) return music;
  switch (format) {
    case 'bruch': return strict ? 'als vollständig gekürzter Bruch, z. B. 3/4' : 'als Bruch, z. B. 3/4';
    case 'gemischt': return 'als gemischte Zahl, z. B. 1 1/2';
    case 'dezimal': return 'als Dezimalzahl mit Komma';
    case 'prozent': return 'in Prozent';
    case 'geld': return 'als Geldbetrag in Euro';
    case 'wurzel': return 'als vereinfachte Wurzel';
    case 'rest': return 'mit Rest';
    default: return strict ? 'in der geforderten Schreibweise, vollständig gekürzt' : undefined;
  }
}

// ---------------------------------------------------------------- Felder lesen

/** Text eines Feldes ohne HTML: `<br>` und Blöcke werden Zeilenumbrüche, Zeichenverweise werden aufgelöst, Töne fallen weg. */
export function fieldText(html: string): string {
  return decodeEntities(
    html
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(?:div|p|li|h[1-6])\s*>/gi, '\n')
      .replace(/\[sound:[^\]]*\]/g, '')
      .replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>/gi, ''),
  ).trim();
}

/** Text als Feld (`#html:true`): nur `&`, `<` und `>` maskieren, Zeilenumbruch wird `<br>`. Gegenstück zu `fieldText`. */
export const fieldHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');

/** Eine Liste in einem Feld: eine Zeile je Eintrag; steht alles in einer Zeile, trennt `;` (bei `commas` auch `,`). */
export function fieldList(html: string, commas = false): string[] {
  const text = fieldText(html);
  if (!text) return [];
  let parts = text.split('\n');
  if (parts.length === 1) parts = text.split(commas ? /[;,]/ : /;/);
  return parts.map((p) => p.trim()).filter(Boolean);
}
/** Gegenstück zu `fieldList`. */
export const listHtml = (items: readonly string[]): string => items.map(fieldHtml).join('<br>');

/** Zahl in deutscher oder englischer Schreibweise: „8,8“, „1.000“, „1 000“, „-3.5“. */
export function parseNumber(text: string): number | null {
  const t = text.replace(/[\s  ]/g, '');
  if (!t) return null;
  let normalized: string;
  if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) normalized = t.replace(/\./g, '').replace(',', '.');
  else if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) && !/^[-+]?\d{1,3},\d{3}$/.test(t)) normalized = t.replace(/,/g, '');
  else normalized = t.replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

const MEDIA = /<\s*(?:img|audio|video|source)\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
function mediaOf(fields: readonly string[]): string[] {
  const names = new Set<string>();
  for (const f of fields) {
    for (const m of f.matchAll(MEDIA)) names.add(m[1] ?? m[2] ?? m[3] ?? '');
    for (const m of f.matchAll(/\[sound:([^\]]+)\]/g)) names.add(m[1]!);
  }
  names.delete('');
  return [...names];
}

/**
 * Bildfeld: Dateiname eines `<img>` oder der Text (Emoji). Ein erzeugtes Bild als Medium (`figur-….svg`, #1341) wird zum Code
 * `figur:…`, den die Spiele selbst zeichnen – so tragen auch feste Fragen, Begriffe und Steckbriefe Zeichnungen aus dem Katalog.
 */
function imageOf(html: string): string | undefined {
  const m = /<\s*img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(html);
  const value = m ? (m[1] ?? m[2] ?? m[3]) : fieldText(html);
  return (value && figureFromFileName(value)) || value || undefined;
}

const tagValue = (tags: readonly string[], key: string): string | undefined => {
  const prefix = `${key}::`;
  const tag = tags.find((t) => t.toLowerCase().startsWith(prefix));
  return tag ? tag.slice(prefix.length).replace(/_/g, ' ') : undefined;
};

// ---------------------------------------------------------------- Zuordnung der Felder

/** Rollen der Felder je Lernart, mit Namen, unter denen sie in fremden Notiztypen vorkommen (klein geschrieben). */
const ROLES = {
  pair: { a: ['vorderseite', 'front', 'frage', 'question', 'wort', 'word', 'begriff', 'term', 'a'], b: ['rückseite', 'back', 'antwort', 'answer', 'bedeutung', 'meaning', 'definition', 'übersetzung', 'translation', 'b'] },
  choice: {
    question: ['frage', 'question'],
    correct: ['richtig', 'richtige antwort', 'correct', 'antwort', 'answer', 'lösung'],
    wrong1: ['falsch 1', 'falsch1', 'falsch', 'wrong 1', 'wrong1', 'wrong', 'distraktor 1', 'incorrect 1'],
    wrong2: ['falsch 2', 'falsch2', 'wrong 2', 'wrong2', 'distraktor 2', 'incorrect 2'],
    wrong3: ['falsch 3', 'falsch3', 'wrong 3', 'wrong3', 'distraktor 3', 'incorrect 3'],
    info: ['erklärung', 'info', 'explanation', 'zusatzinfo', 'extra', 'hinweis'],
    source: ['quelle', 'source', 'link'],
    image: ['bild', 'emoji', 'image', 'picture'],
    level: ['stufe', 'level'],
    difficulty: ['schwierigkeit', 'difficulty'],
    category: ['kategorie', 'category'],
  },
  cloze: { text: ['text', 'lückentext', 'cloze', 'merksatz'], info: ['zusatzinfo', 'extra', 'back extra', 'erklärung', 'beispiel'], title: ['titel', 'title', 'überschrift'], source: ['quelle', 'source'] },
  estimate: {
    question: ['frage', 'question'],
    value: ['zahl', 'wert', 'number', 'value', 'antwort', 'answer'],
    unit: ['einheit', 'unit'],
    min: ['min', 'minimum'],
    max: ['max', 'maximum'],
    info: ['erklärung', 'info', 'explanation', 'extra'],
    source: ['quelle', 'source'],
    image: ['bild', 'image', 'picture'],
  },
  event: {
    event: ['ereignis', 'event'],
    year: ['jahr', 'year', 'datum', 'date'],
    rank: ['rang', 'rank', 'reihenfolge', 'order'],
    series: ['reihe', 'series'],
    info: ['erklärung', 'info', 'explanation'],
    source: ['quelle', 'source'],
    image: ['bild', 'emoji', 'image', 'picture'],
  },
  term: { term: ['begriff', 'term', 'wort', 'word'], explanation: ['erklärung', 'explanation', 'definition', 'bedeutung'], taboo: ['tabuwörter', 'tabu', 'taboo', 'sperrwörter'], hints: ['hinweise', 'hints', 'tipps'], image: ['bild', 'emoji', 'image'], aliases: ['auch richtig', 'aliases', 'synonyme'] },
  profile: { name: ['name'], group: ['gruppename', 'gruppe', 'group'], image: ['bild', 'image'], info: ['infotext', 'info'] },
  poll: { question: ['frage', 'question'], answers: ['antworten', 'answers', 'optionen', 'options'] },
  task: {
    prompt: ['vorlage', 'template'],
    variables: ['variablen', 'variables'],
    solution: ['lösung', 'solution'],
    format: ['format'],
    conditions: ['bedingungen', 'conditions'],
    errors: ['fehler', 'errors'],
    figure: ['bild', 'figur', 'figure'],
    tool: ['werkzeug', 'tool'],
    hint: ['hinweis', 'hint'],
    info: ['erklärung', 'explanation'],
    level: ['stufe', 'level'],
    category: ['thema', 'kategorie', 'category'],
  },
  hotspot: {
    occlusion: ['occlusion', 'bildmasken'],
    image: ['bild', 'image'],
    title: ['titel', 'title', 'header'],
    info: ['erklärung', 'back extra', 'explanation'],
    labels: ['beschriftungen', 'labels', 'comments'],
    level: ['stufe', 'level'],
    category: ['thema', 'kategorie', 'category'],
  },
  sentence: {
    sentence: ['satz'],
    task: ['aufgabe'],
    names: ['kennungen'],
    more: ['weitere'],
    given: ['vorgabe'],
    info: ['erklärung'],
    level: ['stufe', 'level'],
    category: ['thema', 'kategorie', 'category'],
  },
} as const satisfies Record<LearnKind, Record<string, readonly string[]>>;

/** Die Rollen einer Lernart (für den Dialog „Was ist was?“), z. B. Quizfrage: question, correct, wrong1 … */
export const learnRoles = (kind: LearnKind): string[] => Object.keys(ROLES[kind]);

/** Deutsche Namen der Rollen für die Oberfläche. */
export const LEARN_ROLE_LABELS: Readonly<Record<string, string>> = {
  a: 'Seite A (Frage)',
  b: 'Seite B (Antwort)',
  question: 'Frage',
  correct: 'Richtige Antwort',
  wrong1: 'Falsche Antwort 1',
  wrong2: 'Falsche Antwort 2',
  wrong3: 'Falsche Antwort 3',
  info: 'Erklärung',
  source: 'Quelle',
  image: 'Bild oder Emoji',
  level: 'Stufe (1–5)',
  difficulty: 'Schwierigkeit (1–3)',
  category: 'Kategorie',
  text: 'Lückentext',
  value: 'Zahl',
  unit: 'Einheit',
  min: 'Kleinster Wert',
  max: 'Größter Wert',
  event: 'Ereignis',
  year: 'Jahr',
  rank: 'Rang',
  series: 'Reihe',
  term: 'Begriff',
  explanation: 'Erklärung',
  taboo: 'Tabuwörter',
  hints: 'Hinweise',
  aliases: 'Auch richtig',
  name: 'Name',
  group: 'Gruppe',
  answers: 'Antworten',
  occlusion: 'Bildmasken',
  labels: 'Beschriftungen',
  sentence: 'Satz mit Auszeichnung',
  task: 'Aufgabe',
  names: 'Kennungen',
  more: 'Weitere',
  given: 'Vorgabe',
  title: 'Titel',
};

/** Wie die Felder eines Notiztyps zu lesen sind: Lernart und je Rolle die Nummer des Feldes. */
export interface LearnMapping {
  kind: LearnKind;
  fields: Partial<Record<string, number>>;
}
/** Zuordnung je Notiztyp (Kennung), z. B. vom Dialog „Was ist was?“ gemerkt. */
export type LearnMappings = Readonly<Record<number, LearnMapping>>;

const norm = (name: string): string => name.trim().toLowerCase().replace(/[_\s]+/g, ' ');

function rolesFor(nt: AnkiNotetype, kind: LearnKind): Partial<Record<string, number>> {
  const names = nt.flds.map((f) => norm(f.name));
  const fields: Partial<Record<string, number>> = {};
  const used = new Set<number>();
  for (const [role, aliases] of Object.entries(ROLES[kind]) as [string, readonly string[]][]) {
    for (const alias of aliases) {
      const i = names.findIndex((n, idx) => n === alias && !used.has(idx));
      if (i >= 0) {
        fields[role] = i;
        used.add(i);
        break;
      }
    }
  }
  return fields;
}

const KIND_BY_ID: Readonly<Record<number, LearnKind>> = {
  [BUB_QUIZ_NOTETYPE_ID]: 'choice',
  [BUB_ESTIMATE_NOTETYPE_ID]: 'estimate',
  [BUB_EVENT_NOTETYPE_ID]: 'event',
  [BUB_TERM_NOTETYPE_ID]: 'term',
  [BUB_POLL_NOTETYPE_ID]: 'poll',
  [BUB_TASK_NOTETYPE_ID]: 'task',
  [BUB_QUARTETT_CARD_NOTETYPE_ID]: 'profile',
  [BUB_FACT_BOX_NOTETYPE_ID]: 'cloze',
  [BUB_FORMULA_NOTETYPE_ID]: 'task',
  [BUB_ZONES_NOTETYPE_ID]: 'hotspot',
  [BUB_SENTENCE_NOTETYPE_ID]: 'sentence',
  [BUB_WORDFORMS_NOTETYPE_ID]: 'choice',
};

/**
 * Vorschlag, wie ein Notiztyp zu lesen ist: eigene Notiztypen über ihre Kennung, Lückentext über seinen Typ, sonst über die Namen der
 * Felder (Quizfrage vor Schätzfrage, Ereignis, Begriff und Umfrage); was übrig bleibt und zwei Felder hat, ist ein Paar.
 */
export function suggestMapping(nt: AnkiNotetype): LearnMapping | null {
  const known = KIND_BY_ID[nt.id];
  if (known) return { kind: known, fields: rolesFor(nt, known) };
  if (nt.type === 1) {
    const fields = rolesFor(nt, 'cloze');
    return { kind: 'cloze', fields: { ...fields, text: fields.text ?? 0, ...(fields.info !== undefined ? { info: fields.info } : nt.flds.length > 1 && !Object.values(fields).includes(1) ? { info: 1 } : {}) } };
  }
  const has = (f: Partial<Record<string, number>>, ...roles: string[]) => roles.every((r) => f[r] !== undefined);
  const choice = rolesFor(nt, 'choice');
  if (has(choice, 'question', 'correct', 'wrong1')) return { kind: 'choice', fields: choice };
  const estimate = rolesFor(nt, 'estimate');
  if (has(estimate, 'question') && nt.flds.some((f) => ['zahl', 'number', 'wert', 'value'].includes(norm(f.name)))) return { kind: 'estimate', fields: estimate };
  const event = rolesFor(nt, 'event');
  if (has(event, 'event') && (has(event, 'year') || has(event, 'rank'))) return { kind: 'event', fields: event };
  const term = rolesFor(nt, 'term');
  if (has(term, 'term') && (has(term, 'taboo') || has(term, 'hints'))) return { kind: 'term', fields: term };
  const poll = rolesFor(nt, 'poll');
  if (has(poll, 'question', 'answers')) return { kind: 'poll', fields: poll };
  if (nt.flds.length < 2) return null;
  const pair = rolesFor(nt, 'pair');
  const a = pair.a ?? 0;
  const b = pair.b ?? (a === 1 ? 0 : 1);
  return { kind: 'pair', fields: { a, b } };
}

// ---------------------------------------------------------------- Notiz → Lerneintrag

/** Vorsilbe der Schlagwörter, die einer Falschantwort der Quizfrage eine Fehlvorstellung zuordnen (#1859): `fehlvorstellung::<n>::<kennung>`. */
export const TRAP_TAG_PREFIX = 'fehlvorstellung::';

/**
 * Fehlvorstellungen der Falschantworten einer Quizfrage (#1859), gelesen aus den Schlagwörtern der Notiz: `fehlvorstellung::1::strom-verbraucht`
 * heißt, die Antwort im Feld „Falsch 1“ steht für die Fehlvorstellung „Strom wird verbraucht“ (Kennung aus dem Katalog
 * `physics/misconceptions.ts` oder einer Fehlerregel aus `ERROR_RULES`). Die Notiztypen bleiben unverändert, ältere Dateien und Sammlungen
 * ohne diese Schlagwörter gelten wie bisher. Ergebnis: je Feld „Falsch 1“ bis „Falsch 3“ eine Kennung oder „-“.
 */
export function trapTagsOf(tags: readonly string[]): [string, string, string] {
  const out: [string, string, string] = ['-', '-', '-'];
  for (const tag of tags) {
    const m = /^fehlvorstellung::([123])::([a-z0-9äöüß][a-z0-9äöüß-]*)$/i.exec(tag.trim());
    if (m) out[Number(m[1]) - 1] = m[2]!.toLowerCase();
  }
  return out;
}

/** Merkkarten (Paare) und Umstell-Aufgaben (Aufgabenvorlagen) einer Formel-Notiz (#1858); eine fehlerhafte Formel liefert nichts. */
function formulaItemsOf(note: AnkiNote, nt: AnkiNotetype, base: LearnBase): LearnItem[] {
  const get = (name: (typeof BUB_FORMULA_FIELDS)[number]): string => {
    const i = nt.flds.findIndex((f) => f.name === name);
    return i < 0 ? '' : fieldText(note.fields[i] ?? '').trim();
  };
  try {
    const formula = parseFormula({
      key: get('Kennung'),
      name: get('Name'),
      symbol: get('Formelzeichen'),
      unit: get('Einheit'),
      formula: get('Formel'),
      quantities: get('Größen'),
      validity: get('Gültigkeit'),
      grade: get('Klasse'),
      levels: get('Niveau'),
      note: get('Anmerkung'),
    });
    const cards: LearnItem[] = formulaCards(formula).map((c) => ({ ...base, id: `${base.id}#${c.key}`, kind: 'pair', a: c.a, b: c.b }));
    const tasks: LearnItem[] = [];
    for (const t of formulaTasks(formula)) {
      if (templateProblem(t.source, Rng.fromSeed(`${note.guid}#${t.target}`, 'vorlage-pruefen')) !== null) continue;
      const { info, ...source } = t.source;
      tasks.push({ ...base, id: `${base.id}#u-${t.target}`, kind: 'task', prompt: source.prompt, variables: source.variables, solution: source.solution, format: source.format, conditions: source.conditions, errors: source.errors, info });
    }
    return [...cards, ...tasks];
  } catch (e) {
    if (e instanceof MathError) return [];
    throw e;
  }
}

/** Die Felder einer Wortformen-Notiz in der Reihenfolge des Notiztyps als Text (#2006). */
export function wordFormSourceOf(fields: readonly string[]): WordFormSource {
  const get = (name: (typeof BUB_WORDFORMS_FIELDS)[number]): string => fieldText(fields[BUB_WORDFORMS_FIELDS.indexOf(name)] ?? '').trim();
  return { word: get('Wort'), language: get('Sprache'), paradigm: get('Paradigma'), stems: get('Stammformen'), meaning: get('Bedeutung'), rows: get('Reihen'), fixed: get('Feste Formen'), questions: get('Fragen') };
}

/** Fragen je Notiz: Das Bilden der Formen ist teuer, Stapel werden oft gelesen. */
const wordFormCache = new WeakMap<AnkiNote, { fields: string; items: Omit<ChoiceItem, keyof LearnBase | 'kind'>[]; keys: string[] }>();

/**
 * Notiz „Wortformen“ (#2006): eine gewöhnliche Auswahlfrage je Form (`<guid>#<form>`), damit jedes Lernspiel sie ohne Änderung nimmt. Getippt zählen
 * Akzente immer; beim Bestimmen gilt jede richtige Bestimmung, darum dort die nachsichtige Prüfung. Fehlerhafte Angaben meldet `wordFormProblem`.
 */
function wordFormItemsOf(note: AnkiNote, base: LearnBase): LearnItem[] {
  const fields = note.fields.join('\u001f');
  let found = wordFormCache.get(note);
  if (found?.fields !== fields) {
    try {
      const questions = wordFormQuestions(readWordForms(wordFormSourceOf(note.fields)), note.guid);
      found = { fields, keys: questions.map((q) => q.key), items: questions.map(({ key: _k, kind, ...q }) => ({ ...q, ...(kind === 'bestimmen' ? {} : { typing: typingRuleOf(note.tags) ?? 'akzente' }) })) };
    } catch (e) {
      if (!(e instanceof WordFormError)) throw e;
      found = { fields, keys: [], items: [] };
    }
    wordFormCache.set(note, found);
  }
  const text = (name: (typeof BUB_WORDFORMS_FIELDS)[number]): string => fieldText(note.fields[BUB_WORDFORMS_FIELDS.indexOf(name)] ?? '').trim();
  const level = parseNumber(text('Stufe') || tagValue(note.tags, 'stufe') || '');
  const category = text('Thema') || tagValue(note.tags, 'thema');
  const info = text('Erklärung');
  return found.items.map((q, i) => {
    // Beim Bestimmen darf das Schlagwort tippen::… nicht streng prüfen: mehrere Bestimmungen sind richtig.
    const tags = q.typing ? base.tags : base.tags?.filter((t) => !/^tippen::/i.test(t));
    return { ...base, ...(tags ? { tags } : {}), id: `${base.id}#${found.keys[i]!}`, ...(level !== null ? { level } : {}), ...(category ? { category } : {}), kind: 'choice', ...q, wrong: [...q.wrong], ...(info ? { info } : {}) };
  });
}

/** Die Felder einer Satz-Notiz in der Reihenfolge des Notiztyps (Satz, Aufgabe, Erklärung, Kennungen, Weitere, Vorgabe) als Text. */
export function sentenceSourceOf(fields: readonly string[]): SentenceSource {
  const [sentence = '', task = '', info = '', names = '', more = '', given = ''] = fields;
  const labels = fieldList(names);
  const lines = fieldText(more).split('\n').map((l) => l.trim()).filter(Boolean);
  return {
    text: fieldText(sentence).replace(/\s+/g, ' '),
    task: fieldText(task),
    ...(labels.length ? { names: labels } : {}),
    ...(lines.length ? { more: lines } : {}),
    ...(fieldText(given) ? { given: fieldText(given) } : {}),
    ...(fieldText(info) ? { info: fieldText(info) } : {}),
  };
}

function itemOf(note: AnkiNote, nt: AnkiNotetype, mapping: LearnMapping, deckName: string | undefined): LearnItem | null {
  const raw = (role: string): string => {
    const i = mapping.fields[role];
    return i === undefined ? '' : (note.fields[i] ?? '');
  };
  const text = (role: string): string => fieldText(raw(role));
  const opt = (role: string): string | undefined => text(role) || undefined;
  const num = (role: string): number | undefined => parseNumber(text(role)) ?? undefined;
  const levelText = text('level') || tagValue(note.tags, 'stufe') || '';
  const level = parseNumber(levelText);
  const base: LearnBase = {
    id: note.guid,
    noteId: note.id,
    ...(deckName ? { deck: deckName } : {}),
    ...(level !== null && Number.isInteger(level) && level >= 1 ? { level } : {}),
    ...((text('category') || tagValue(note.tags, 'kategorie')) ? { category: text('category') || tagValue(note.tags, 'kategorie')! } : {}),
  };
  const media = mediaOf(note.fields);
  if (media.length) base.media = media;
  if (note.tags.length) base.tags = [...note.tags];
  const extra = <T extends object>(values: T): T => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== '')) as T;

  switch (mapping.kind) {
    case 'pair': {
      const a = text('a');
      const b = text('b');
      return a && b ? { ...base, kind: 'pair', a, b } : null;
    }
    case 'choice': {
      const question = text('question');
      const image = imageOf(raw('image'));
      const correct = text('correct');
      if ((!question && !image) || !correct) return null;
      // „Reihenfolge legen“ (#2297): Im Feld „Richtig“ steht `reihenfolge(erstes; zweites; drittes)` in der richtigen Reihenfolge.
      if (isOrderTool(correct)) {
        const parts = splitToolCall(correct)?.args ?? [];
        if (orderProblem(parts) !== null) return null;
        // Gemischt wird fest je Notiz, damit alle Geräte dasselbe zeigen; die Lösung steht nicht im Aufruf.
        const rng = Rng.fromSeed(note.guid, 'reihenfolge');
        const tool = orderToolCode(shuffleOrder(parts, rng));
        return { ...base, kind: 'choice', question, correct: orderAnswer(parts), wrong: wrongOrders(parts, rng), tool, ...extra({ info: opt('info'), source: opt('source'), image, difficulty: num('difficulty') }) };
      }
      // Fehlvorstellungen (#1859) aus den Schlagwörtern; leere und doppelte Falschantworten fallen aus beiden Listen gleich weg.
      const trapIds = trapTagsOf(note.tags);
      const kept: { text: string; trap: string }[] = [];
      ['wrong1', 'wrong2', 'wrong3'].forEach((role, i) => {
        const w = text(role);
        if (w && w !== correct && !kept.some((k) => k.text === w)) kept.push({ text: w, trap: trapIds[i] ?? '-' });
      });
      const wrong = kept.map((k) => k.text);
      const traps = kept.some((k) => k.trap !== '-') ? kept.map((k) => k.trap) : undefined;
      const difficulty = num('difficulty');
      return { ...base, kind: 'choice', question, correct, wrong, ...(traps ? { traps } : {}), ...extra({ info: opt('info'), source: opt('source'), image, difficulty }) };
    }
    case 'cloze': {
      const value = text('text');
      const gaps = clozeGaps(value);
      return gaps.length ? { ...base, kind: 'cloze', text: value, gaps, ...extra({ info: opt('info'), title: opt('title'), source: opt('source') }) } : null;
    }
    case 'estimate': {
      const question = text('question');
      const value = num('value');
      if (!question || value === undefined) return null;
      return { ...base, kind: 'estimate', question, value, unit: text('unit'), ...extra({ min: num('min'), max: num('max'), info: opt('info'), source: opt('source'), image: imageOf(raw('image')) }) };
    }
    case 'event': {
      const event = text('event');
      const year = parseEventYear(text('year')) ?? undefined;
      const rank = num('rank');
      if (!event || (year === undefined && rank === undefined)) return null;
      return { ...base, kind: 'event', event, ...extra({ year, rank, series: opt('series'), info: opt('info'), source: opt('source'), image: imageOf(raw('image')) }) };
    }
    case 'term': {
      const term = text('term');
      if (!term) return null;
      const aliases = fieldList(raw('aliases'), true);
      return { ...base, kind: 'term', term, taboo: fieldList(raw('taboo'), true), hints: fieldList(raw('hints')), ...extra({ explanation: opt('explanation'), image: imageOf(raw('image')) }), ...(aliases.length ? { aliases } : {}) };
    }
    case 'profile':
      return profileOf(note, nt, base);
    case 'poll': {
      const question = text('question');
      const answers = fieldList(raw('answers'));
      return question && answers.length >= 2 ? { ...base, kind: 'poll', question, answers } : null;
    }
    case 'task': {
      const source = { prompt: text('prompt'), variables: text('variables'), solution: text('solution'), format: text('format'), conditions: text('conditions'), errors: text('errors'), figure: text('figure'), tool: text('tool') };
      // Nur Vorlagen, die Aufgaben liefern; fehlerhafte zeigt der Hub mit `templateProblem` an.
      if (templateProblem(source, Rng.fromSeed(note.guid, 'vorlage-pruefen')) !== null) return null;
      return { ...base, kind: 'task', prompt: source.prompt, variables: source.variables, solution: source.solution, ...extra({ format: opt('format'), conditions: opt('conditions'), errors: opt('errors'), figure: opt('figure'), tool: opt('tool'), hint: opt('hint'), info: opt('info') }) };
    }
    case 'hotspot': {
      const board = zoneBoardOfImage(imageOf(raw('image')));
      const labels = fieldList(raw('labels'));
      const occlusion = text('occlusion');
      // Nur Tafeln, die der Code zeichnen kann, mit mindestens vier Zonen und einer Beschriftung je Zone (Nummern 1 … k lückenlos).
      if (!board || labels.length < 4 || labels.length !== zoneCount(board)) return null;
      const numbers = parseOcclusion(occlusion).map((s) => s.n).sort((a, b) => a - b);
      if (numbers.length !== labels.length || numbers.some((n, i) => n !== i + 1)) return null;
      return { ...base, kind: 'hotspot', board, occlusion, labels, ...extra({ title: opt('title'), info: opt('info') }) };
    }
    case 'sentence': {
      const item: SentenceItem = { ...base, kind: 'sentence', ...sentenceSourceOf(['sentence', 'task', 'info', 'names', 'more', 'given'].map(raw)) };
      // Fehlerhafte Auszeichnung zeigt die Inhaltsprüfung (`sentenceProblem`); hier fällt die Notiz weg.
      return sentenceProblem(item) === null ? item : null;
    }
  }
}

/** Steckbrief aus einer Quartettkarte: Name, Gruppe, Bild und bis zu sechs Werte (`Wert1_Name`, `Wert1_Zahl` …). */
function profileOf(note: AnkiNote, nt: AnkiNotetype, base: LearnBase): ProfileItem | null {
  const at = (name: string): string => {
    const i = nt.flds.findIndex((f) => f.name === name);
    return i < 0 ? '' : (note.fields[i] ?? '');
  };
  const name = fieldText(at('Name'));
  if (!name) return null;
  const values: ProfileValue[] = [];
  for (let i = 1; i <= 6; i++) {
    const label = fieldText(at(`Wert${i}_Name`));
    const value = parseNumber(fieldText(at(`Wert${i}_Zahl`)));
    if (label && value !== null) values.push({ label, value, unit: fieldText(at(`Wert${i}_Einheit`)), higherWins: fieldText(at(`Wert${i}_HoeherGewinnt`)) !== 'false' });
  }
  const group = fieldText(at('GruppeName')) || undefined;
  const image = imageOf(at('Bild'));
  const info = fieldText(at('InfoText')) || undefined;
  return { ...base, kind: 'profile', name, values, ...(group ? { group } : {}), ...(image ? { image } : {}), ...(info ? { info } : {}) };
}

/** Titel eines Merkkastens als Vorspann einer abgeleiteten Frage („Brüche kürzen: …“), sonst leer. */
const clozeLead = (item: ClozeItem): string => (item.title ? `${item.title}: ` : '');

/** Lücken eines Lückentexts (`{{c1::Antwort::Hinweis}}`, nicht verschachtelt). */
export function clozeGaps(text: string): ClozeGap[] {
  const gaps: ClozeGap[] = [];
  for (const m of findClozes(text)) {
    const answer = m.answer.trim();
    if (answer) gaps.push({ n: m.n, answer, ...(m.hint?.trim() ? { hint: m.hint.trim() } : {}) });
  }
  return gaps;
}

/** Der Lückentext mit verdeckter Lücke `n` (als „…“ bzw. „[Hinweis]“), alle anderen Lücken aufgedeckt. */
export function clozeQuestion(text: string, n: number): string {
  return replaceClozes(text, (c) => (c.n === n ? (c.hint?.trim() ? `[${c.hint.trim()}]` : '…') : c.answer));
}

/** Je Lückennummer eine Frage: gleiche Wörter an mehreren Stellen zählen einmal, verschiedene werden mit „, “ verbunden. */
const gapGroups = (item: ClozeItem): { n: number; answer: string }[] =>
  item.gaps
    .filter((g, i, all) => all.findIndex((x) => x.n === g.n) === i)
    .map((g) => ({ n: g.n, answer: [...new Set(item.gaps.filter((x) => x.n === g.n).map((x) => x.answer))].join(', ') }));

/** Zeichen für die gefragte Lücke. */
export const CLOZE_GAP = '_____';

/** Wie `clozeQuestion`, mit deutlich sichtbarer Lücke (mit Hinweis dahinter). */
export function clozeGapQuestion(text: string, n: number): string {
  return replaceClozes(text, (c) => (c.n === n ? (c.hint?.trim() ? `${CLOZE_GAP} [${c.hint.trim()}]` : CLOZE_GAP) : c.answer));
}

/**
 * Die Notizen der Stapel (samt Unterstapeln; ohne `deckIds` alle) als Lerneinträge. Ohne Zuordnung gilt `suggestMapping`; Notizen,
 * denen etwas Nötiges fehlt, fallen weg. Die Reihenfolge ist die der Sammlung.
 */
export function learnItemsOf(col: AnkiCollection, deckIds?: readonly number[], mappings?: LearnMappings): LearnItem[] {
  const decks = new Map(col.decks.map((d) => [d.id, d]));
  const wanted = deckIds ? deckIds.map((id) => decks.get(id)).filter((d) => d !== undefined) : null;
  const inScope = (did: number): boolean => {
    if (!wanted) return true;
    const name = decks.get(did)?.name;
    return name !== undefined && wanted.some((d) => d.id === did || name.startsWith(`${d.name}::`));
  };
  const types = new Map(col.notetypes.map((nt) => [nt.id, nt]));
  const suggested = new Map<number, LearnMapping | null>();
  const items: LearnItem[] = [];
  for (const note of col.notes) {
    if (!inScope(note.did)) continue;
    const nt = types.get(note.mid);
    if (!nt) continue;
    if (nt.id === BUB_FORMULA_NOTETYPE_ID) {
      const deckName = decks.get(note.did)?.name;
      const tags = note.tags.length ? { tags: [...note.tags] } : {};
      items.push(...formulaItemsOf(note, nt, { id: note.guid, noteId: note.id, ...(deckName ? { deck: deckName } : {}), ...tags }));
      continue;
    }
    if (nt.id === BUB_WORDFORMS_NOTETYPE_ID) {
      const deckName = decks.get(note.did)?.name;
      items.push(...wordFormItemsOf(note, { id: note.guid, noteId: note.id, ...(deckName ? { deck: deckName } : {}), ...(note.tags.length ? { tags: [...note.tags] } : {}) }));
      continue;
    }
    let mapping = mappings?.[nt.id];
    if (!mapping) {
      if (!suggested.has(nt.id)) suggested.set(nt.id, suggestMapping(nt));
      mapping = suggested.get(nt.id) ?? undefined;
    }
    if (!mapping) continue;
    const item = itemOf(note, nt, mapping, decks.get(note.did)?.name);
    if (item) items.push(item);
  }
  return items;
}

// ---------------------------------------------------------------- Falschantworten

export interface DistractorCandidate {
  text: string;
  category?: string;
}

const key = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ');
const isNumeric = (text: string): boolean => parseNumber(text.replace(/[^\d.,\s+-]/g, '')) !== null && /\d/.test(text) && text.replace(/[\d\s.,+\-–·:×/]/g, '').length <= 4;

/**
 * Bis zu `n` Falschantworten zu `correct` aus `pool`, ohne Dubletten und ohne die richtige Antwort. Bevorzugt werden Antworten gleicher
 * Art: Zahl zu Zahl, gleiche Kategorie, ähnliche Länge. Bei Gleichstand entscheidet der Seed-Rng (vorher gemischt).
 */
export function distractorsFor(correct: string, pool: readonly DistractorCandidate[], rng: Rng, n = 3, category?: string): string[] {
  const correctKey = key(correct);
  const numeric = isNumeric(correct);
  const seen = new Set([correctKey]);
  const unique: DistractorCandidate[] = [];
  for (const c of pool) {
    const k = key(c.text);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(c);
  }
  const score = (c: DistractorCandidate): number => {
    let s = 0;
    if (isNumeric(c.text) !== numeric) s += 100;
    if (category && c.category !== category) s += 10;
    const ratio = Math.max(c.text.length, correct.length) / Math.max(1, Math.min(c.text.length, correct.length));
    s += Math.min(9, Math.floor((ratio - 1) * 3));
    return s;
  };
  return rng
    .shuffle(unique)
    .map((c, i) => ({ c, s: score(c), i }))
    .sort((x, y) => x.s - y.s || x.i - y.i)
    .slice(0, n)
    .map((x) => x.c.text);
}

/**
 * Falsche Jahre nahe bei `year`: gleiche Zeitrechnung (nie über das Jahr 0 hinweg), nicht in der Zukunft, und vor Christus so rund wie das
 * Jahr selbst (2600 v. Chr. → 2300, 2900 …).
 */
function nearbyYears(year: number, rng: Rng, n: number): string[] {
  const out = new Set<string>();
  const size = Math.abs(year);
  let step = Math.max(1, Math.min(Math.round(Math.abs(2026 - year) / 10), Math.round(size / 5)));
  if (year < 0) {
    let round = 1;
    while (size % (round * 10) === 0) round *= 10;
    step = Math.max(1, Math.round(size / 10 / round)) * round;
  }
  let guard = 0;
  while (out.size < n && guard++ < 40) {
    const candidate = year + (rng.int(9) - 4 || 5) * step;
    if (candidate === 0 || candidate < 0 !== year < 0 || (candidate > 2026 && year <= 2026)) continue;
    out.add(formatYear(candidate));
  }
  return [...out];
}

/** Falsche Zahlen nahe bei `value` (für Schätzfragen ohne Pool), gerundet wie der Wert. */
function nearbyNumbers(value: number, rng: Rng, n: number): string[] {
  const out = new Set<string>();
  const decimals = Number.isInteger(value) ? 0 : Math.min(3, String(value).split('.')[1]?.length ?? 0);
  const fmt = (x: number) => (decimals ? x.toFixed(decimals).replace('.', ',') : String(Math.round(x)));
  const factors = rng.shuffle([0.5, 0.75, 1.25, 1.5, 2, 3]);
  let guard = 0;
  while (out.size < n && guard++ < 40) {
    const candidate = value === 0 ? rng.int(10) + 1 : value * factors[guard % factors.length]!;
    const text = fmt(candidate);
    if (text !== fmt(value)) out.add(text);
  }
  return [...out];
}

// ---------------------------------------------------------------- Ableitungen

const fmtNumber = (value: number): string => (Number.isInteger(value) ? String(value) : String(value).replace('.', ','));
const withUnit = (value: number, unit: string): string => (unit ? `${fmtNumber(value)} ${unit}` : fmtNumber(value));
const imageField = (image: string | undefined): { image?: string } => (image ? { image } : {});
const baseOf = (item: LearnItem, suffix = ''): LearnBase => {
  const { id, noteId, deck, level, category, media, tags } = item;
  return { id: suffix ? `${id}${suffix}` : id, ...(noteId !== undefined ? { noteId } : {}), ...(deck ? { deck } : {}), ...(level !== undefined ? { level } : {}), ...(category ? { category } : {}), ...(media ? { media } : {}), ...(tags ? { tags } : {}) };
};

/** Paare aus allen Einträgen, die sich als Paar lesen lassen (Auswahlfrage → Frage ↔ Richtig, Begriff ↔ Erklärung usw.). */
function toPairs(items: readonly LearnItem[], rng?: Rng): PairItem[] {
  const out: PairItem[] = [];
  for (const item of items) {
    switch (item.kind) {
      case 'pair':
        out.push(item);
        break;
      case 'choice': {
        // Ganze Formentabellen sind nur als Frage mit Werkzeug sinnvoll, nicht als Paar oder Begriff.
        if (isFormTableTool(item.tool)) break;
        // Emoji gehören in die Vorderseite (jedes Spiel zeigt sie); Zeichnungen und Bilddateien bleiben als Bild zur Seite A.
        const { question, image } = withTextImage(item);
        const a = question || (image ? 'Was zeigt das Bild?' : '');
        if (a) out.push({ ...baseOf(item), kind: 'pair', a, b: item.correct, ...imageField(image) });
        break;
      }
      case 'term': {
        const b = item.explanation ?? item.hints[0];
        if (b) out.push({ ...baseOf(item), kind: 'pair', a: item.term, b, ...imageField(item.image) });
        break;
      }
      case 'estimate':
        out.push({ ...baseOf(item), kind: 'pair', a: item.question, b: withUnit(item.value, item.unit), ...imageField(item.image) });
        break;
      case 'event':
        if (item.year !== undefined) out.push({ ...baseOf(item), kind: 'pair', a: item.event, b: formatYear(item.year), ...imageField(item.image) });
        break;
      case 'task':
        if (rng) for (const { base, task } of taskInstances(item, rng)) out.push({ ...base, kind: 'pair', a: task.prompt, b: fractionToTex(task.answer), ...imageField(task.figure) });
        break;
      case 'cloze':
        for (const gap of item.gaps.filter((g, i, all) => all.findIndex((x) => x.n === g.n) === i)) {
          out.push({ ...baseOf(item, item.gaps.length > 1 ? `#c${gap.n}` : ''), kind: 'pair', a: clozeLead(item) + clozeQuestion(item.text, gap.n), b: item.gaps.filter((g) => g.n === gap.n).map((g) => g.answer).join(', ') });
        }
        break;
      default:
        break;
    }
  }
  return out;
}

/** Die Fehlerregel einer gewählten Falschantwort (#1128), sonst undefined. */
export function trapOfAnswer(item: Pick<ChoiceItem, 'wrong' | 'traps'>, answer: string): string | undefined {
  const i = item.wrong.indexOf(answer);
  const trap = i >= 0 ? item.traps?.[i] : undefined;
  return trap && trap !== '-' ? trap : undefined;
}

/** So viele Aufgaben entstehen beim Ableiten aus jeder Vorlage (#1127). */
export const TASKS_PER_TEMPLATE = 3;

/** Aufgaben einer Vorlage mit Kennung `vorlage#1`, `#2` … (der Lernstand hängt an der Vorlage). */
export function taskInstances(item: TaskItem, rng: Rng, count = TASKS_PER_TEMPLATE): { base: LearnBase; task: TaskInstance; compiled: CompiledTemplate }[] {
  let compiled: CompiledTemplate;
  try {
    compiled = compileTemplate(item);
  } catch (e) {
    if (e instanceof MathError) return [];
    throw e;
  }
  return instantiateMany(compiled, rng, count).map((task, i) => ({ base: baseOf(item, `#${i + 1}`), task, compiled }));
}

/** Name der Beschriftung ohne den Klammerzusatz („Zellkern (Nukleus)“ → „Zellkern“), für Fragetexte. */
const shortLabel = (label: string): string => label.replace(/\s*\([^)]*\)/g, '').trim() || label;

/**
 * Die zwei Fragen je Zone eines Bildes (#2012): „Was ist markiert?“ (Bild mit markierter Zone, Antwort die Beschriftung) und „Wo ist …?“
 * (Bild mit allen Nummern, Antwort die Nummer; beim Tippen das Werkzeug `zone`). Kennungen `<guid>#was-<n>` und `<guid>#wo-<n>`.
 */
function hotspotChoices(item: HotspotItem, rng: Rng, wrongCount: number): ChoiceItem[] {
  const k = item.labels.length;
  const lead = item.title ? `${item.title}: ` : '';
  // Tafeln mit eigenen Fragetexten, z. B. Periodensystem „Wo steht Natrium?“ (#2006)
  const ask = zoneBoard(item.board)?.ask;
  // Eine Zeile je Zone im Feld „Erklärung“ (#2006): Jede Frage zeigt nur den Satz zu ihrem Teil, sonst gilt der Text für alle.
  const lines = (item.info ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const infoOf = (n: number): string | undefined => (lines.length === k ? lines[n - 1] : item.info);
  const out: ChoiceItem[] = [];
  for (let n = 1; n <= k; n++) {
    const label = item.labels[n - 1]!;
    const info = infoOf(n);
    const otherLabels = [...new Set(item.labels.filter((l, i) => i !== n - 1 && key(l) !== key(label)))];
    const otherNumbers = Array.from({ length: k }, (_, i) => String(i + 1)).filter((v) => v !== String(n));
    out.push({
      ...baseOf(item, `#was-${n}`),
      kind: 'choice',
      question: `${lead}${ask?.what ?? 'Was ist markiert?'}`,
      correct: label,
      wrong: rng.shuffle(otherLabels).slice(0, wrongCount),
      image: `figur:${item.board}(${n})`,
      ...(info ? { info } : {}),
    });
    out.push({
      ...baseOf(item, `#wo-${n}`),
      kind: 'choice',
      question: `${lead}${ask?.where(shortLabel(label)) ?? `Wo ist der Teil ‚${shortLabel(label)}‘?`}`,
      correct: String(n),
      wrong: rng.shuffle(otherNumbers).slice(0, wrongCount),
      image: `figur:${item.board}(0)`,
      tool: `zone(${item.board})`,
      ...(info ? { info } : {}),
    });
  }
  return out;
}

/** Schlagwort für ernste Themen (NS-Zeit, Shoah, Nahost): Stoff nur für ruhige Lernformen wie den Karteikasten, nie für Wettspiele. */
export const CALM_ONLY_TAG = 'spielform::ruhig';

/** Ob ein Eintrag nur in ruhigen Lernformen vorkommen darf (Entscheidung Cornelius 22.12.2026). */
export const calmOnly = (item: Pick<LearnItem, 'tags'>): boolean => (item.tags ?? []).some((t) => t.toLowerCase() === CALM_ONLY_TAG);

const IMAGE_FILE = /\.(?:webp|png|jpe?g|gif|svg)$/i;

/** Ist das Bildfeld Text (Emoji) statt einer Zeichnung (`figur:…`) oder Bilddatei? */
/**
 * Passt der Eintrag zur Antwortart (#2216)? Die Formentabelle („Fülle die Tabelle aus“) gibt es nur beim Tippen: Zur Wahl
 * stünden vier lange Kommalisten.
 */
export const fitsAnswerMode = (item: { tool?: string }, typed: boolean | undefined): boolean => !!typed || !isFormTableTool(item.tool);

export const isTextImage = (image: string | undefined): boolean => !!image && !image.startsWith('figur:') && !IMAGE_FILE.test(image);

/**
 * Emoji aus dem Bildfeld gehören zur Frage („Was zeigen die Emojis?“): Wo das Bild nicht eigens gezeigt wird, kommen sie in den
 * Fragetext. Alle anderen Einträge bleiben, wie sie sind.
 */
export function withTextImage<T extends LearnItem>(item: T): T {
  if (item.kind !== 'choice' || !isTextImage(item.image)) return item;
  const { image, ...rest } = item as T & ChoiceItem;
  return { ...rest, question: `${rest.question} ${image}`.trim() } as unknown as T;
}

/** Was ein Spiel vom Bildfeld zeigt. */
export interface ImageDisplay {
  /** Zeichnet erzeugte Bilder (`figur:…`) und Emoji; `'files'` zeigt auch Bilddateien. */
  images?: boolean | 'files';
  /** Zeigt nur Emoji (Bibel-Quiz). */
  emojis?: boolean;
}

/**
 * Der Stoff passend zur Anzeige eines Spiels, vor dem Ableiten: Fragen, deren Bild es nicht zeigen kann, fallen weg (sonst wären sie
 * unlösbar); Emoji wandern in den Fragetext, wenn es kein Bild zeigt.
 */
export function fitToDisplay(items: readonly LearnItem[], display: ImageDisplay = {}): LearnItem[] {
  const { images = false, emojis = false } = display;
  return items.flatMap((item): LearnItem[] => {
    if (!images && (item.kind === 'hotspot' || (item.kind === 'task' && item.figure))) return [];
    // Schätzfragen und Ereignisse mit Zeichnung oder Bilddatei sind ohne Bild oft nicht zu verstehen.
    if ((item.kind === 'estimate' || item.kind === 'event') && item.image && !isTextImage(item.image)) return (item.image.startsWith('figur:') ? !!images : images === 'files') ? [item] : [];
    if (item.kind !== 'choice' || !item.image) return [item];
    if (isTextImage(item.image)) return [images || emojis ? item : withTextImage(item)];
    const shown = item.image.startsWith('figur:') ? !!images : images === 'files';
    return shown ? [item] : [];
  });
}

/** Strenge Tipp-Prüfung einer Notiz (Schlagwort `tippen::…`) als Felder der Auswahlfrage, samt Hinweis zur Schreibweise. */
function typingFields(item: LearnItem): Pick<ChoiceItem, 'typing' | 'form'> {
  const typing = item.kind === 'choice' && item.typing ? item.typing : typingRuleOf(item.tags);
  return typing ? { typing, form: (item.kind === 'choice' && item.form) || TYPING_FORMS[typing] } : {};
}

/** Alternativen eines Begriffs („Auch richtig“) für getippte Antworten, in den Grenzen der Option `lern`. */
function typedAliases(item: TermItem): Pick<ChoiceItem, 'aliases'> {
  const aliases = (item.aliases ?? []).filter((a) => a !== item.term && a.length <= LEARN_LIST_TEXT_MAX).slice(0, LEARN_LIST_MAX);
  return aliases.length ? { aliases } : {};
}

/** Die Schreibvarianten einer Lösung („a / b“); Formeln und Brüche bleiben ganz. */
function variantsOf(text: string): string[] {
  const parts = text.split(' / ');
  return parts.length > 1 && !text.includes('\\(') && parts.some((p) => /\p{L}/u.test(p)) ? parts : [text];
}

/** Auswahlfragen: vorhandene behalten ihre eigenen Falschantworten, fehlende kommen aus dem Stapel. */
function toChoices(items: readonly LearnItem[], rng: Rng, wrongCount: number): ChoiceItem[] {
  const drafts: ChoiceItem[] = [];
  /** Fragen mit fester Auswahl (Vergleichszeichen, #1387): Nicht mit Antworten anderer Fragen auffüllen. */
  const closed = new Set<ChoiceItem>();
  const profiles = items.filter((i): i is ProfileItem => i.kind === 'profile');
  /** Fehlende Wörter anderer Lücken: die besten Falschantworten für eine Lückenfrage. */
  const gapWords = items.flatMap((i) => (i.kind === 'cloze' ? gapGroups(i).map((g) => ({ note: i.id, category: i.category, text: g.answer })) : []));
  for (const item of items) {
    if (item.kind === 'choice') {
      const draft = { ...item, ...typingFields(item) };
      drafts.push(draft);
      // Reihenfolge-Fragen: Falschantworten sind nur andere Reihenfolgen derselben Teile.
      if (isOrderTool(item.tool)) closed.add(draft);
    }
    else if (item.kind === 'task') {
      // Erst typische Fehler aus den Fehlerregeln (#1128), dann Antworten aus der Nähe der Lösung im selben Format; nie aus anderen Aufgaben.
      for (const { base, task, compiled } of taskInstances(item, rng)) {
        const traps = rng.shuffle(trapAnswers(compiled, task)).slice(0, wrongCount);
        const near = nearbyAnswers(task.value, task.format, rng, wrongCount + traps.length, task.surd, task.remainder, task.unit).filter((w) => !traps.some((t) => t.text === w));
        // Brüche als Formel (#1181); getippte Antworten prüft `checkTypedAnswer` weiter gegen „3/4“.
        const wrong = [...traps.map((t) => t.text), ...near].slice(0, wrongCount).map(fractionToTex);
        // Sprechbare Teile (#1505): Sie reisen im Wert der Option mit, damit auch Server und andere Geräte sie haben.
        const speech = speechParts(compiled, task);
        const draft: ChoiceItem = { ...base, kind: 'choice', question: task.prompt, correct: fractionToTex(task.answer), wrong, ...(traps.length ? { traps: wrong.map((_, i) => traps[i]?.rule ?? '-') } : {}), ...(task.strict ? { strict: true } : {}), ...(task.figure ? { image: task.figure } : {}), ...(task.tool ? { tool: task.tool } : {}), ...(answerForm(task.format, task.strict, task.unit) ? { form: answerForm(task.format, task.strict, task.unit)! } : {}), ...(item.hint ? { hint: item.hint } : {}), ...(item.info ? { info: item.info } : {}), ...(speech && speech.length > 1 ? { speech: speech.map((p) => p.text) } : {}) };
        drafts.push(draft);
        // Formeln und Reaktionsgleichungen (#2006) prüft die Formel-Regel: Groß- und Kleinschreibung zählt (CO ist nicht Co).
        if (isFormulaFormat(task.format)) Object.assign(draft, { typing: 'formel', form: TYPING_FORMS.formel });
        if (task.format === 'zeichen' || isChemFormat(task.format)) closed.add(draft);
      }
    } else if (item.kind === 'hotspot') {
      // Zwei Fragen je Zone (#2012); beide mit fester Auswahl: Falschantworten nur aus derselben Tafel, nie aus anderen Notizen.
      for (const draft of hotspotChoices(item, rng, wrongCount)) {
        drafts.push(draft);
        closed.add(draft);
      }
    } else if (item.kind === 'sentence') {
      // Fragen zu Wortarten, Satzgliedern, Kommas und Wortstellung (#2006), alle mit fester Auswahl aus demselben Satz.
      for (const { key: part, ...q } of sentenceQuestions(item, rng, wrongCount)) {
        const draft: ChoiceItem = { ...baseOf(item, `#${part}`), kind: 'choice', ...q };
        drafts.push(draft);
        closed.add(draft);
      }
    } else if (item.kind === 'cloze') {
      // Lückenfrage: der Satz mit sichtbarer Lücke, gefragt ist das fehlende Wort – wählen oder tippen.
      for (const gap of gapGroups(item)) {
        const others = distractorsFor(gap.answer, gapWords.filter((w) => w.note === item.id && w.text !== gap.answer), rng, wrongCount);
        const more = distractorsFor(gap.answer, gapWords.filter((w) => w.note !== item.id && !others.includes(w.text)), rng, wrongCount - others.length, item.category);
        drafts.push({
          ...baseOf(item, item.gaps.length > 1 ? `#c${gap.n}` : ''),
          kind: 'choice',
          question: clozeLead(item) + clozeGapQuestion(item.text, gap.n),
          correct: gap.answer,
          wrong: [...others, ...more],
          form: /^[-+−]?[\d.,\s/]+$/.test(gap.answer) ? 'die fehlende Zahl' : 'das fehlende Wort',
          ...(item.info ? { info: item.info } : {}),
          ...typingFields(item),
        });
      }
    } else if (item.kind === 'estimate') drafts.push({ ...baseOf(item), kind: 'choice', question: item.question, correct: withUnit(item.value, item.unit), wrong: nearbyNumbers(item.value, rng, wrongCount).map((n) => (item.unit ? `${n} ${item.unit}` : n)), ...imageField(item.image), ...(item.info ? { info: item.info } : {}) });
    else if (item.kind === 'event' && item.year !== undefined) drafts.push({ ...baseOf(item), kind: 'choice', question: `Wann war das: ${item.event}?`, correct: formatYear(item.year), wrong: nearbyYears(item.year, rng, wrongCount), ...imageField(item.image), ...(item.info ? { info: item.info } : {}) });
    else if (item.kind === 'term') {
      const question = item.explanation ?? item.hints[0];
      if (question) drafts.push({ ...baseOf(item), kind: 'choice', question, correct: item.term, wrong: [], ...(item.image ? { image: item.image } : {}), ...typingFields(item), ...typedAliases(item) });
    } else if (item.kind !== 'profile' && item.kind !== 'poll') {
      // Paare mit gleichen Seiten (Bildpaare wie 🐶 ↔ 🐶) ergeben keine Frage; bei strenger Prüfung zählt auch „essen“ ↔ „Essen“ als verschieden.
      const typing = typingFields(item);
      for (const pair of toPairs([item], rng)) if (typing.typing ? pair.a !== pair.b : key(pair.a) !== key(pair.b)) drafts.push({ ...baseOf(pair), kind: 'choice', question: pair.a, correct: pair.b, wrong: [], ...imageField(pair.image), ...typing });
    }
  }
  // Steckbriefe: „Wer hat am meisten …?“ je Wert, aus Gruppen von vier Karten.
  if (profiles.length >= 2) {
    const labels = [...new Set(profiles.flatMap((p) => p.values.map((v) => v.label)))];
    for (const label of labels) {
      const withValue = rng.shuffle(profiles.filter((p) => p.values.some((v) => v.label === label)));
      for (let i = 0; i + 1 < withValue.length; i += wrongCount + 1) {
        const group = withValue.slice(i, i + wrongCount + 1);
        if (group.length < 2) break;
        const value = (p: ProfileItem) => p.values.find((v) => v.label === label)!;
        const higher = value(group[0]!).higherWins;
        const best = [...group].sort((x, y) => (higher ? value(y).value - value(x).value : value(x).value - value(y).value));
        if (best.length > 1 && value(best[0]!).value === value(best[1]!).value) continue;
        const winner = best[0]!;
        drafts.push({ ...baseOf(winner, `#${key(label)}#${i}`), kind: 'choice', question: `${label}: Wer hat ${higher ? 'am meisten' : 'am wenigsten'}?`, correct: winner.name, wrong: best.slice(1).map((p) => p.name), ...(winner.image ? { image: winner.image } : {}) });
      }
    }
  }
  // Französische Wörter mit strenger Prüfung bekommen die Sonderzeichen-Leiste (#2006).
  for (const d of drafts) if (!d.tool && d.typing && d.typing !== 'formel' && d.tags?.some((t) => /^fach::franz(?:oe|ö)sisch$/i.test(t)) && /^[\p{L}\s'’.,;:!?()/-]+$/u.test(d.correct)) Object.assign(d, { tool: characterTool('fr') });
  // „auktorial / allwissend“ sind gleichwertige Lösungen (#2006): Angezeigt wird die erste, die übrigen zählen beim Tippen; sonst verrät der Schrägstrich die richtige Auswahl.
  for (const d of drafts) {
    const [first, ...others] = variantsOf(d.correct);
    if (others.length) Object.assign(d, { correct: first, aliases: [...new Set([...(d.aliases ?? []), ...others])] });
    if (d.wrong.length) d.wrong = d.wrong.map((w) => variantsOf(w)[0]!);
  }
  const pool: (DistractorCandidate & { aliases?: string[] })[] = drafts.filter((d) => !isOrderTool(d.tool)).map((d) => ({ text: d.correct, ...(d.category ? { category: d.category } : {}), ...(d.aliases ? { aliases: d.aliases } : {}) }));
  // „Auch richtig“ gilt in beide Richtungen: Ein Begriff, der Alternative des anderen ist, wäre keine falsche Antwort.
  const synonym = (d: ChoiceItem, p: { text: string; aliases?: string[] }): boolean => !!d.aliases?.some((a) => key(a) === key(p.text)) || !!p.aliases?.some((a) => key(a) === key(d.correct));
  return drafts.map((d) => {
    if (d.wrong.length >= wrongCount || closed.has(d)) return d.wrong.length > wrongCount ? { ...d, wrong: d.wrong.slice(0, wrongCount), ...(d.traps ? { traps: d.traps.slice(0, wrongCount) } : {}) } : d;
    const extra = distractorsFor(d.correct, pool.filter((p) => !d.wrong.some((w) => key(w) === key(p.text)) && !synonym(d, p)), rng, wrongCount - d.wrong.length, d.category);
    return { ...d, wrong: [...d.wrong, ...extra], ...(d.traps ? { traps: [...d.traps, ...extra.map(() => '-')] } : {}) };
  });
}

/** Schätzfragen: vorhandene, Ereignisse mit Jahr („In welchem Jahr …?“) und Werte aus Steckbriefen. */
function toEstimates(items: readonly LearnItem[], rng?: Rng): EstimateItem[] {
  const out: EstimateItem[] = [];
  for (const item of items) {
    if (item.kind === 'estimate') out.push(item);
    else if (item.kind === 'event' && item.year !== undefined) out.push({
        ...baseOf(item),
        kind: 'estimate',
        // Vor Christus wird die Jahreszahl selbst geschätzt (753 mit Einheit „v. Chr.“), nicht −753.
        ...(item.year < 0 ? { question: `In welchem Jahr vor Christus: ${item.event}?`, value: -item.year, unit: 'v. Chr.', min: 1 } : { question: `In welchem Jahr: ${item.event}?`, value: item.year, unit: '' }),
        ...imageField(item.image),
        ...(item.info ? { info: item.info } : {}),
      });
    else if (item.kind === 'profile') for (const v of item.values) out.push({ ...baseOf(item, `#${key(v.label)}`), kind: 'estimate', question: `${v.label}: ${item.name}?`, value: v.value, unit: v.unit, ...imageField(item.image) });
    // Vorlagen mit Dezimal- oder ganzzahliger Lösung als Überschlag (Prozent und Brüche lassen sich schlecht schätzen).
    else if (item.kind === 'task' && rng)
      for (const { base, task } of taskInstances(item, rng))
        if (task.format === 'dezimal' || task.format === 'geld' || ((task.format === 'auto' || task.format === 'gegliedert') && task.value.d === 1)) out.push({ ...base, kind: 'estimate', question: `${task.prompt} = ?`, value: ratToNumber(task.value), unit: '', ...imageField(task.figure), ...(item.info ? { info: item.info } : {}) });
  }
  return out;
}

/** Begriffe: vorhandene, Paare (A ist der Begriff, B die Erklärung), Auswahlfragen (Richtig ist der Begriff, die Frage erklärt ihn) und Lücken. */
function toTerms(items: readonly LearnItem[]): TermItem[] {
  const out: TermItem[] = [];
  for (const item of items) {
    if (item.kind === 'term') out.push(item);
    else if (item.kind === 'pair') out.push({ ...baseOf(item), kind: 'term', term: item.a, explanation: item.b, taboo: [], hints: [], ...imageField(item.image) });
    else if (item.kind === 'choice' && item.question && !isFormTableTool(item.tool) && !isOrderTool(item.tool)) out.push({ ...baseOf(item), kind: 'term', term: item.correct, explanation: withTextImage(item).question, taboo: [], hints: [], ...(item.image ? { image: item.image } : {}) });
    // Lückentext: die Lücke ist der Begriff, der Satz mit der Lücke erklärt ihn (Galgenmännchen, #795).
    else if (item.kind === 'cloze') for (const gap of item.gaps) out.push({ ...baseOf(item, item.gaps.length > 1 ? `#c${gap.n}` : ''), kind: 'term', term: gap.answer, explanation: clozeLead(item) + clozeQuestion(item.text, gap.n), taboo: [], hints: [] });
  }
  return out;
}

/** Die Einträge als Lernart `kind`. `wrongCount`: so viele Falschantworten bekommt jede Auswahlfrage (Standard 3). */
export function deriveItems<K extends LearnKind>(items: readonly LearnItem[], kind: K, rng: Rng, options: { wrongCount?: number } = {}): LearnItemOf<K>[] {
  switch (kind) {
    case 'pair':
      return toPairs(items, rng) as LearnItemOf<K>[];
    case 'choice':
      return toChoices(items, rng, options.wrongCount ?? 3) as LearnItemOf<K>[];
    case 'estimate':
      return toEstimates(items, rng) as LearnItemOf<K>[];
    case 'term':
      return toTerms(items) as LearnItemOf<K>[];
    default:
      return items.filter((i): i is LearnItemOf<K> => i.kind === kind);
  }
}

/** Welche Lernarten sich aus den Einträgen gewinnen lassen, mit Anzahl (direkt und abgeleitet). */
export function derivableCounts(items: readonly LearnItem[], rng: Rng): Record<LearnKind, number> {
  return Object.fromEntries(LEARN_KINDS.map((k) => [k, deriveItems(items, k, rng).length])) as Record<LearnKind, number>;
}

export interface EventSeries {
  title: string;
  /** In der richtigen Reihenfolge. */
  events: EventItem[];
}

/**
 * Reihen für die Reihenfolge (Zeitstrahl): Ereignisse nach Reihe gruppiert (ohne Reihe: alle mit Jahr zusammen), sortiert nach Jahr bzw.
 * Rang. Längere Reihen werden auf `size` zufällige Einträge gekürzt (Reihenfolge bleibt); kürzere fallen weg.
 */
export function eventSeries(items: readonly LearnItem[], rng: Rng, size = 5): EventSeries[] {
  const groups = new Map<string, EventItem[]>();
  for (const item of items) {
    if (item.kind !== 'event') continue;
    const title = item.series ?? (item.year !== undefined ? (item.deck ?? 'Ereignisse') : undefined);
    if (title === undefined) continue;
    groups.set(title, [...(groups.get(title) ?? []), item]);
  }
  const order = (x: EventItem, y: EventItem) => (x.year !== undefined && y.year !== undefined ? x.year - y.year : (x.rank ?? 0) - (y.rank ?? 0));
  const out: EventSeries[] = [];
  for (const [title, events] of groups) {
    const sorted = [...events].sort(order);
    if (sorted.length < size) continue;
    const keep = new Set(rng.shuffle(sorted.map((_, i) => i)).slice(0, size));
    out.push({ title, events: sorted.filter((_, i) => keep.has(i)) });
  }
  return out;
}

export interface LearnWord {
  id: string;
  word: string;
  hint: string;
  /** Bild zum Hinweis (Emoji stehen bei Auswahlfragen schon im Hinweis). */
  image?: string;
}

/** Wörter mit Hinweis (Galgenmännchen): Lücken aus Lückentexten, Begriffe mit Erklärung, Paare (B mit Hinweis A). Nur einzelne Wörter. */
export function learnWords(items: readonly LearnItem[]): LearnWord[] {
  const out: LearnWord[] = [];
  const single = (w: string) => /^[\p{L}-]{2,30}$/u.test(w);
  for (const item of items) {
    if (item.kind === 'cloze') for (const g of item.gaps) single(g.answer) && out.push({ id: `${item.id}#c${g.n}`, word: g.answer, hint: clozeQuestion(item.text, g.n) });
    else if (item.kind === 'term' && single(item.term) && (item.explanation || item.hints[0])) out.push({ id: item.id, word: item.term, hint: item.explanation ?? item.hints[0]!, ...imageField(item.image) });
    else if (item.kind === 'pair' && single(item.b)) out.push({ id: item.id, word: item.b, hint: item.a, ...imageField(item.image) });
    else if (item.kind === 'choice' && single(item.correct) && item.question && !isFormTableTool(item.tool) && !isOrderTool(item.tool)) {
      const shown = withTextImage(item);
      out.push({ id: item.id, word: item.correct, hint: shown.question, ...imageField(shown.image) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- Die verborgene Option `lern`

export const LEARN_OPTION_ID = 'lern';
/** Höchstlänge der Option (so viel nimmt der Server für eine Option an). */
export const LEARN_OPTION_MAX = 14_000;
export const LEARN_ENTRIES_MAX = 200;
export const LEARN_FIELD_MAX = 600;
export const LEARN_NAME_MAX = 60;
/** Listenfelder (Falschantworten, Hinweise, „Auch richtig“ …): so viele Einträge, so lang je Eintrag. */
const LEARN_LIST_MAX = 20;
const LEARN_LIST_TEXT_MAX = 200;

/** Felder je Lernart in der Reihenfolge, in der sie in der Option stehen (nach der Kennung). */
const OPTION_FIELDS = {
  pair: ['a', 'b', 'level', 'category', 'image'],
  choice: ['question', 'correct', 'wrong', 'info', 'source', 'image', 'level', 'difficulty', 'category', 'traps', 'strict', 'speech', 'tool', 'form', 'hint', 'typing', 'aliases', 'long'],
  cloze: ['text', 'info', 'level', 'category', 'title', 'source'],
  estimate: ['question', 'value', 'unit', 'min', 'max', 'info', 'source', 'level', 'category', 'image'],
  event: ['event', 'year', 'rank', 'series', 'info', 'source', 'level', 'category', 'image'],
  term: ['term', 'explanation', 'taboo', 'hints', 'image', 'aliases', 'level', 'category'],
  profile: ['name', 'group', 'image', 'values', 'info', 'level', 'category'],
  poll: ['question', 'answers', 'level', 'category'],
  task: ['prompt', 'variables', 'solution', 'format', 'conditions', 'errors', 'figure', 'info', 'level', 'category', 'tool', 'hint'],
  hotspot: ['board', 'occlusion', 'labels', 'title', 'info', 'level', 'category'],
  sentence: ['text', 'task', 'names', 'more', 'given', 'info', 'level', 'category'],
} as const satisfies Record<LearnKind, readonly string[]>;

const NUMBER_FIELDS = new Set(['value', 'min', 'max', 'year', 'rank', 'level', 'difficulty', 'strict', 'long']);
const LIST_FIELDS = new Set(['wrong', 'taboo', 'hints', 'answers', 'aliases', 'traps', 'labels', 'names', 'more']);

export interface LearnOptionValue<K extends LearnKind = LearnKind> {
  /** Name des Stoffs (z. B. Stapelname), für die Anzeige. */
  name: string;
  kind: K;
  items: LearnItemOf<K>[];
}

/** Wörter einer Antwort ohne Klammerzusätze; Zahlen und einzelne Buchstaben zählen nicht. */
const answerWords = (text: string): number => mathToPlain(text).replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length;

/**
 * Lässt sich diese Auswahlfrage sinnvoll nur durch Wählen beantworten? Ja, wenn die Frage auf die Antworten zeigt („Welches dieser
 * Wörter …“), nach dem Warum fragt oder die Lösung (samt allen Alternativen) ein Satz bzw. eine lange Wendung ist. Aufgaben mit
 * eigenem Antwort-Werkzeug zählen nie dazu; bewusst zum Tippen gedachte Einträge (`tippen::genau`) nicht wegen ihrer Länge.
 */
export function isSentenceAnswer(item: { question?: string; correct: string; aliases?: readonly string[]; tool?: string; typing?: unknown }): boolean {
  if (item.tool) return false;
  const question = mathToPlain(item.question ?? '').trim();
  if (/welche\p{L}*\s+(\S+\s+)?(dieser|diesen|der folgenden|von diesen)(?!\p{L})|welche aussage/iu.test(question)) return true;
  const answers = [item.correct, ...(item.aliases ?? [])];
  if (/^(warum|wieso|weshalb)(?!\p{L})/iu.test(question)) return answers.every((a) => answerWords(a) >= 2);
  if (item.typing) return false;
  return answers.every((a) => answerWords(a) >= 4 || (answerWords(a) >= 3 && /[.!?]$/.test(mathToPlain(a).trim())));
}

function encodeEntry(item: LearnItem): unknown[] {
  const values = OPTION_FIELDS[item.kind].map((f) => {
    const v = (item as unknown as Record<string, unknown>)[f];
    if (f === 'values') return (v as ProfileValue[]).map((p) => [p.label, p.value, p.unit, p.higherWins ? 1 : 0]);
    if (f === 'strict') return v ? 1 : null;
    if (f === 'long') return item.kind === 'choice' && isSentenceAnswer(item) ? 1 : null;
    // Leere Texte (Schätzfrage ohne Einheit, Bildfrage ohne Text) stehen als fehlend: Als leerer Text verwürfe `decodeEntry` den ganzen Eintrag.
    return v === undefined || v === '' ? null : v;
  });
  while (values.length && values[values.length - 1] === null) values.pop();
  return [item.id, ...values];
}

/**
 * Macht aus Einträgen einer Lernart den Wert der Option `lern`: `{ n: Name, k: Lernart, e: [[Kennung, …Felder]] }`. Passen nicht alle
 * Einträge hinein (`LEARN_OPTION_MAX`, `LEARN_ENTRIES_MAX`), bleiben die vorderen – vorher mischen oder fällige Karten nach vorn legen.
 */
export function encodeLearnOption<K extends LearnKind>(value: LearnOptionValue<K>): string {
  const entries = value.items.filter((i) => i.kind === value.kind).slice(0, LEARN_ENTRIES_MAX).map(encodeEntry);
  const name = value.name.slice(0, LEARN_NAME_MAX);
  let text = JSON.stringify({ n: name, k: value.kind, e: entries });
  // Zu lang: hinten kürzen (grob halbieren, dann einzeln), bis es passt.
  let count = entries.length;
  while (text.length > LEARN_OPTION_MAX && count > 0) {
    count = text.length > LEARN_OPTION_MAX * 2 ? Math.floor(count * (LEARN_OPTION_MAX / text.length)) : count - 1;
    text = JSON.stringify({ n: name, k: value.kind, e: entries.slice(0, count) });
  }
  return text;
}

const cleanText = (value: unknown, max = LEARN_FIELD_MAX): string | null => {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = value.replace(/[\x00-\x09\x0b-\x1f\x7f]/g, '').trim();
  return t.length > 0 && t.length <= max ? t : null;
};
const cleanNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
/** Sprechteil unverändert lassen – Leerzeichen am Rand gehören zum Sprechtext („+ _ <“), nur Steuerzeichen fallen weg. */
const cleanSpeech = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = value.replace(/[\x00-\x09\x0b-\x1f\x7f]/g, '');
  return t.trim().length > 0 && t.length <= 200 ? t : null;
};
const ENTRY_ID = /^[^\s]{1,80}$/;

function decodeEntry(kind: LearnKind, entry: unknown, budget: TemplateBudget): LearnItem | null {
  if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !ENTRY_ID.test(entry[0])) return null;
  const out: Record<string, unknown> = { kind, id: entry[0] };
  const fields = OPTION_FIELDS[kind];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]!;
    const v = entry[i + 1];
    if (v === null || v === undefined) continue;
    if (f === 'speech') {
      // Sprechteile sind Beiwerk (#1505): Unbrauchbare fallen weg, statt die ganze Frage zu verwerfen.
      if (Array.isArray(v) && v.length <= 32) {
        const list = v.map(cleanSpeech);
        if (list.every((x) => x !== null) && list.length > 1) out.speech = list;
      }
    } else if (f === 'values') {
      if (!Array.isArray(v)) return null;
      const values: ProfileValue[] = [];
      for (const p of v.slice(0, 6)) {
        if (!Array.isArray(p)) return null;
        const label = cleanText(p[0], 60);
        const n = cleanNumber(p[1]);
        if (!label || n === null) return null;
        values.push({ label, value: n, unit: cleanText(p[2], 20) ?? '', higherWins: p[3] !== 0 });
      }
      out.values = values;
    } else if (LIST_FIELDS.has(f)) {
      if (!Array.isArray(v) || v.length > LEARN_LIST_MAX) return null;
      const list = v.map((x) => cleanText(x, LEARN_LIST_TEXT_MAX));
      if (list.some((x) => x === null)) return null;
      out[f] = list;
    } else if (NUMBER_FIELDS.has(f)) {
      const n = cleanNumber(v);
      if (n === null) return null;
      out[f] = n;
    } else {
      const t = cleanText(v);
      if (t === null) return null;
      out[f] = t;
    }
  }
  const required: Record<LearnKind, string[]> = {
    pair: ['a', 'b'],
    choice: ['correct'],
    cloze: ['text'],
    estimate: ['question', 'value'],
    event: ['event'],
    term: ['term'],
    profile: ['name'],
    poll: ['question'],
    task: ['prompt', 'variables', 'solution'],
    hotspot: ['board', 'labels'],
    sentence: ['text', 'task'],
  };
  if (required[kind].some((f) => out[f] === undefined)) return null;
  // Listen und Pflichtfelder auffüllen, die nicht leer sein dürfen bzw. als leer fehlen dürfen.
  if (kind === 'choice') {
    if (out.question === undefined && out.image === undefined) return null;
    out.question ??= '';
    out.wrong ??= [];
    if (out.strict !== undefined) out.strict = out.strict === 1;
    if (out.strict === false) delete out.strict;
    if (out.long !== undefined) out.long = out.long === 1;
    if (out.long === false) delete out.long;
    if (out.typing !== undefined && !isTypingRule(out.typing)) delete out.typing;
    // Das Werkzeug ist Beiwerk (#1775): Unbrauchbares fällt weg, die Frage bleibt (mit Eingabefeld).
    if (out.tool !== undefined && answerToolError(out.tool as string) !== null) delete out.tool;
    // Fehlerregeln nur, wenn sie zu den Falschantworten passen (#1128).
    if (out.traps !== undefined && (!Array.isArray(out.traps) || out.traps.length !== (out.wrong as string[]).length || (out.traps as string[]).some((t) => !/^(-|[a-z0-9äöüß][a-z0-9äöüß-]{0,40})$/.test(t)))) delete out.traps;
  }
  if (kind === 'cloze') {
    out.gaps = clozeGaps(out.text as string);
    if ((out.gaps as ClozeGap[]).length === 0) return null;
  }
  if (kind === 'estimate') out.unit ??= '';
  if (kind === 'event' && out.year === 0) delete out.year;
  if (kind === 'event' && out.year === undefined && out.rank === undefined) return null;
  if (kind === 'term') {
    out.taboo ??= [];
    out.hints ??= [];
  }
  if (kind === 'profile') out.values ??= [];
  if (kind === 'poll' && (!Array.isArray(out.answers) || out.answers.length < 2)) return null;
  // Bildzonen (#2012): Der Server kennt nur eingebaute Tafeln; die Beschriftungen müssen zur Zahl der Zonen passen.
  if (kind === 'hotspot' && (zoneCount(out.board as string) === 0 || (out.labels as string[]).length !== zoneCount(out.board as string))) return null;
  // Sätze (#2006): nur mit gültiger Auszeichnung.
  if (kind === 'sentence' && sentenceProblem(out as unknown as SentenceItem) !== null) return null;
  // Vorlagen prüft der Server mit demselben Leser wie der Browser: fehlerhafte fallen weg.
  if (kind === 'task' && templateProblem(out as unknown as TaskItem, Rng.fromSeed(String(out.id), 'vorlage-pruefen'), budget) !== null) return null;
  return out as unknown as LearnItem;
}

/**
 * Liest den Wert der Option `lern`; null, wenn er nicht brauchbar ist (der Server vertraut keinem Browser). Unbrauchbare Einträge fallen
 * weg; doppelte Kennungen ebenso. `minItems`: so viele brauchbare Einträge muss der Wert mindestens haben (Standard 1).
 */
export function decodeLearnOption(text: unknown, minItems = 1): LearnOptionValue | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > LEARN_OPTION_MAX) return null;
  // Kleiner Zwischenspeicher: Raum-Infos dekodieren dieselbe Option immer wieder, samt Prüfung aller Vorlagen (PKG-4).
  const cacheKey = `${minItems}|${text}`;
  const cached = decodeCache.get(cacheKey);
  if (cached !== undefined) {
    decodeCache.delete(cacheKey);
    decodeCache.set(cacheKey, cached);
    return cached === null ? null : structuredClone(cached);
  }
  const decoded = decodeLearnOptionUncached(text, minItems);
  decodeCache.set(cacheKey, decoded === null ? null : structuredClone(decoded));
  if (decodeCache.size > DECODE_CACHE_MAX) decodeCache.delete(decodeCache.keys().next().value as string);
  return decoded;
}

const DECODE_CACHE_MAX = 8;
const decodeCache = new Map<string, LearnOptionValue | null>();

function decodeLearnOptionUncached(text: string, minItems: number): LearnOptionValue | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { n, k, e } = value as { n?: unknown; k?: unknown; e?: unknown };
  const name = cleanText(n, LEARN_NAME_MAX);
  if (!name || typeof k !== 'string' || !(LEARN_KINDS as readonly string[]).includes(k) || !Array.isArray(e)) return null;
  const kind = k as LearnKind;
  const seen = new Set<string>();
  const items: LearnItem[] = [];
  // Ein Rechenbudget für alle Vorlagen des Werts zusammen: Die Prüfung bleibt auch bei 200 Vorlagen ohne Lösung kurz.
  const budget = templateBudget();
  for (const entry of e.slice(0, LEARN_ENTRIES_MAX)) {
    const item = decodeEntry(kind, entry, budget);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  return items.length >= Math.max(1, minItems) ? { name, kind, items } as LearnOptionValue : null;
}

/** Kurzform der Option für die Clients (online): Name, Lernart und Anzahl, ohne Inhalt (`OptionSpec.redact`). */
export function redactLearnOption(value: string): string {
  const decoded = decodeLearnOption(value);
  return decoded ? JSON.stringify({ n: decoded.name, k: decoded.kind, c: decoded.items.length }) : '';
}

/** Name, Lernart und Anzahl aus dem vollen Wert oder seiner Kurzform; null ohne Lernstoff. */
export function learnOptionSummary(value: unknown): { name: string; kind: LearnKind; count: number } | null {
  if (typeof value !== 'string' || !value) return null;
  const decoded = decodeLearnOption(value);
  if (decoded) return { name: decoded.name, kind: decoded.kind, count: decoded.items.length };
  try {
    const v = JSON.parse(value) as { n?: unknown; k?: unknown; c?: unknown };
    if (typeof v.n === 'string' && typeof v.k === 'string' && (LEARN_KINDS as readonly string[]).includes(v.k) && typeof v.c === 'number') return { name: v.n, kind: v.k as LearnKind, count: v.c };
  } catch {
    // keine Kurzform
  }
  return null;
}

/**
 * Die verborgene Option `lern` für den Steckbrief eines Spiels (`GameModule.options`). Die Oberfläche füllt sie (`GameUi.prepareOptions`),
 * `validate` lässt nur Werte durch, die `decodeLearnOption` mit mindestens `min` Einträgen der Lernart `kinds` liest – im Browser wie
 * auf dem Server. Der Wert trägt den ganzen Text und verrät nicht prüfbar, ob er aus einem mitgelieferten Paket stammt; vom Browser
 * nimmt ihn der Server deshalb nur an privaten Tischen (`privateOnly`, `docs/jugendschutz.md`). Mitgelieferter Stoff geht auch
 * öffentlich: Der Browser schickt dann nur einen Verweis (`learnRef.ts`), den Text setzt der Server ein (`officialLearn`).
 */
export function learnOptionSpec(kinds: readonly LearnKind[], min = 1): OptionSpec {
  return {
    id: LEARN_OPTION_ID,
    label: 'Eigener Lernstoff',
    hidden: true,
    privateOnly: true,
    officialLearn: true,
    pattern: '[\\s\\S]*',
    maxLength: LEARN_OPTION_MAX,
    validate: (value) => {
      if (value === '') return true;
      const decoded = decodeLearnOption(value, min);
      return decoded !== null && kinds.includes(decoded.kind);
    },
    redact: redactLearnOption,
    choices: [{ value: '', label: 'keiner' }],
    default: '',
  };
}
