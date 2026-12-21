import { BUB_ESTIMATE_FIELDS, BUB_EVENT_FIELDS, BUB_QUIZ_FIELDS, BUB_TERM_FIELDS } from './gameNotetypes';
import { clozeGaps } from './learnItems';
import { yearText } from './years';

/*
 * KI-Erstellung von Lernkarten (#1053, Vorhaben #1051): reine Logik ohne Netz. Je Lernart ein festes Antwortschema
 * (strukturierte Ausgabe), eine Anweisung auf Deutsch und das Einlesen der Antwort in die Felder des Notiztyps.
 * Die Lehrkraft prüft jede Karte, bevor sie gespeichert wird.
 */

export const AI_LEARN_KINDS = ['choice', 'cloze', 'pair', 'term', 'estimate', 'event'] as const;
export type AiLearnKind = (typeof AI_LEARN_KINDS)[number];

/** Höchstzahl Karten je Anfrage (Kosten und Prüfaufwand begrenzen). */
export const AI_MAX_CARDS = 40;
export const AI_TOPIC_MAX = 400;

interface KeySpec {
  /** Schlüssel im Antwortschema (ASCII). */
  key: string;
  /** Feld im Notiztyp; `null` bei „Einfach“ (Feld nach Stelle). */
  field: string | null;
  /** Beschreibung für die KI. */
  hint: string;
  /** Liste statt Text (wird mit `<br>` verbunden). */
  list?: boolean;
  /** Muss eine ganze Zahl sein (z. B. Jahr). */
  integer?: boolean;
  /** Darf leer sein. */
  optional?: boolean;
}

interface KindSpec {
  label: string;
  /** Notiztyp, in den die Karten kommen (wie `NOTETYPE_OF` im Lernen-Hub). */
  notetype: string;
  /** Feldreihenfolge des Notiztyps; leer bei „Einfach“ (Vorderseite, Rückseite). */
  fields: readonly string[];
  keys: KeySpec[];
  /** Zusatz zur Anweisung. */
  rules: string;
}

const SOURCE: KeySpec = { key: 'quelle', field: 'Quelle', hint: 'Quelle als Link, nur wenn du sicher bist, sonst leer', optional: true };

export const AI_KIND_SPECS: Record<AiLearnKind, KindSpec> = {
  choice: {
    label: 'Quizfragen',
    notetype: 'Brett & Blatt: Quizfrage',
    fields: BUB_QUIZ_FIELDS,
    keys: [
      { key: 'frage', field: 'Frage', hint: 'die Frage' },
      { key: 'richtig', field: 'Richtig', hint: 'die richtige Antwort, kurz' },
      { key: 'falsch1', field: 'Falsch 1', hint: 'glaubwürdige falsche Antwort von gleicher Art' },
      { key: 'falsch2', field: 'Falsch 2', hint: 'zweite falsche Antwort' },
      { key: 'falsch3', field: 'Falsch 3', hint: 'dritte falsche Antwort' },
      { key: 'erklaerung', field: 'Erklärung', hint: 'kurze Erklärung in einem Satz', optional: true },
      SOURCE,
      { key: 'stufe', field: 'Stufe', hint: 'Schwierigkeit 1 (sehr leicht) bis 5 (sehr schwer)', integer: true },
    ],
    rules: 'Die falschen Antworten sind eindeutig falsch, aber plausibel; keine „alle oben genannten“. Die Schwierigkeit (Stufe) verteilt sich über 1 bis 5.',
  },
  estimate: {
    label: 'Schätzfragen',
    notetype: 'Brett & Blatt: Schätzfrage',
    fields: BUB_ESTIMATE_FIELDS,
    keys: [
      { key: 'frage', field: 'Frage', hint: 'die Frage nach einer Zahl' },
      { key: 'zahl', field: 'Zahl', hint: 'die genau bekannte Antwort als ganze Zahl ohne Tausenderpunkt', integer: true },
      { key: 'einheit', field: 'Einheit', hint: 'Einheit, z. B. km oder Jahre', optional: true },
      { key: 'min', field: 'Min', hint: 'kleinster sinnvoller Schätzwert als ganze Zahl', integer: true },
      { key: 'max', field: 'Max', hint: 'größter sinnvoller Schätzwert als ganze Zahl', integer: true },
      { key: 'erklaerung', field: 'Erklärung', hint: 'kurze Erklärung', optional: true },
      SOURCE,
    ],
    rules: 'Nur Fragen mit gesicherter, eindeutiger Zahl.',
  },
  event: {
    label: 'Ereignisse mit Jahr',
    notetype: 'Brett & Blatt: Ereignis',
    fields: BUB_EVENT_FIELDS,
    keys: [
      { key: 'ereignis', field: 'Ereignis', hint: 'das Ereignis, kurz' },
      { key: 'jahr', field: 'Jahr', hint: 'gesichertes Jahr als ganze Zahl, vor Christus negativ', integer: true },
      { key: 'reihe', field: 'Reihe', hint: 'Oberthema, z. B. Antike', optional: true },
      { key: 'erklaerung', field: 'Erklärung', hint: 'kurze Erklärung', optional: true },
      SOURCE,
    ],
    rules: 'Nur Ereignisse mit gesichertem Jahr; keine zwei Ereignisse im selben Jahr.',
  },
  term: {
    label: 'Begriffe',
    notetype: 'Brett & Blatt: Begriff',
    fields: BUB_TERM_FIELDS,
    keys: [
      { key: 'begriff', field: 'Begriff', hint: 'der Fachbegriff' },
      { key: 'erklaerung', field: 'Erklärung', hint: 'Erklärung in einem Satz, ohne den Begriff selbst' },
      { key: 'tabuwoerter', field: 'Tabuwörter', hint: 'fünf naheliegende Wörter, die beim Erklären verboten sind', list: true },
      { key: 'hinweise', field: 'Hinweise', hint: 'zwei Umschreibungen ohne den Begriff', list: true },
      { key: 'auch_richtig', field: 'Auch richtig', hint: 'andere Schreibweisen, sonst leer', optional: true },
    ],
    rules: 'Die Erklärung und die Hinweise verraten den Begriff nicht wörtlich.',
  },
  cloze: {
    label: 'Lückentexte',
    notetype: 'Lückentext',
    fields: ['Text', 'Zusatzinfo'],
    keys: [
      { key: 'text', field: 'Text', hint: 'ein ganzer Satz mit ein bis zwei Lücken in der Form {{c1::Antwort}} oder {{c2::Antwort::Hinweis}}' },
      { key: 'zusatz', field: 'Zusatzinfo', hint: 'kurze Erklärung zur Lösung', optional: true },
    ],
    rules: 'Jeder Satz enthält mindestens eine Lücke {{c1::…}}; verdeckt wird der wichtige Begriff, nie ein Füllwort. Die Antwort ist aus dem Satz eindeutig.',
  },
  pair: {
    label: 'Paare',
    notetype: 'Einfach',
    fields: [],
    keys: [
      { key: 'vorderseite', field: null, hint: 'Vorderseite der Karteikarte' },
      { key: 'rueckseite', field: null, hint: 'Rückseite der Karteikarte' },
    ],
    rules: 'Kurze Vorder- und Rückseiten, eine Sache je Karte.',
  },
};

/** Liste der Karten einer Lernart als JSON-Schema. */
function cardListSchema(kind: AiLearnKind): Record<string, unknown> {
  const spec = AI_KIND_SPECS[kind];
  const properties: Record<string, unknown> = {};
  for (const k of spec.keys) properties[k.key] = k.list ? { type: 'array', items: { type: 'string' }, description: k.hint } : { type: 'string', description: k.hint };
  return { type: 'array', items: { type: 'object', properties, required: spec.keys.map((k) => k.key), additionalProperties: false } };
}

const objectSchema = (properties: Record<string, unknown>): Record<string, unknown> => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

/** JSON-Schema der Antwort (`{ cards: [...] }`), passend für die strukturierte Ausgabe aller drei Anbieter. */
export function learnSchema(kind: AiLearnKind): Record<string, unknown> {
  return objectSchema({ cards: cardListSchema(kind) });
}

/*
 * Gemischte Pakete (#1143): Eine Anfrage liefert mehrere Formate auf einmal, je Format eine eigene Liste im Schema.
 */

/** Anteil je Lernart in Prozent (die Summe muss nicht 100 sein). */
export type AiMix = Partial<Record<AiLearnKind, number>>;
export const AI_DEFAULT_MIX: Readonly<Record<AiLearnKind, number>> = { choice: 40, cloze: 20, pair: 20, term: 10, estimate: 5, event: 5 };
/** Was erzeugt wird: eine Lernart oder die Mischung. */
export type AiMode = AiLearnKind | 'mix';

export const isAiMode = (value: unknown): value is AiMode => value === 'mix' || (AI_LEARN_KINDS as readonly unknown[]).includes(value);

/** Mischung aus fremden Daten: nur bekannte Lernarten, 0–100; ist nichts übrig, gilt die Voreinstellung. */
export function sanitizeMix(value: unknown): AiMix {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const mix: AiMix = {};
  for (const kind of AI_LEARN_KINDS) {
    const n = raw[kind];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) mix[kind] = Math.min(100, Math.round(n));
  }
  return Object.keys(mix).length ? mix : { ...AI_DEFAULT_MIX };
}

/** Verteilt `count` Karten nach den Anteilen (größte Reste), die Summe stimmt genau. */
export function mixCounts(count: number, mix: AiMix): AiMix {
  const total = Math.max(1, Math.min(AI_MAX_CARDS, Math.round(count)));
  const weights = sanitizeMix(mix);
  const kinds = AI_LEARN_KINDS.filter((k) => weights[k]);
  const sum = kinds.reduce((s, k) => s + weights[k]!, 0);
  const shares = kinds.map((kind) => ({ kind, exact: (total * weights[kind]!) / sum }));
  const counts: AiMix = {};
  for (const s of shares) counts[s.kind] = Math.floor(s.exact);
  let left = total - shares.reduce((s, x) => s + Math.floor(x.exact), 0);
  for (const s of [...shares].sort((a, b) => (b.exact % 1) - (a.exact % 1) || b.exact - a.exact)) {
    if (left <= 0) break;
    counts[s.kind]!++;
    left--;
  }
  for (const kind of kinds) if (!counts[kind]) delete counts[kind];
  return counts;
}

export interface LearnRequest {
  kind: AiLearnKind;
  topic: string;
  /** Klassenstufe oder Zielgruppe, frei, z. B. „Klasse 7“. */
  level: string;
  count: number;
  /** Ein Foto liegt bei (#1054); das Thema darf dann leer sein. */
  image?: boolean;
}

const SYSTEM = [
  'Du erstellst Lernkarten für den Unterricht an einer deutschen Schule.',
  'Schreibe sachlich richtig, in einfachem, korrektem Deutsch und altersgerecht.',
  'Erfinde nichts: Wenn du dir bei einer Angabe nicht sicher bist, lass die Karte weg.',
  'Rechne Zahlenaufgaben vor der Antwort sorgfältig nach.',
  'Keine personenbezogenen Daten, keine Gewalt- oder Erwachseneninhalte.',
  'Antworte nur mit dem verlangten JSON.',
].join(' ');

const fieldList = (kind: AiLearnKind): string => AI_KIND_SPECS[kind].keys.map((k) => `- ${k.key}: ${k.hint}${k.list ? ' (Liste)' : ''}${k.optional ? ' (darf leer sein)' : ''}`).join('\n');

/** „ zum Thema …“ samt Stufe und Hinweis zum Foto. */
function aboutText(req: Omit<LearnRequest, 'kind'>): { about: string; level: string; fromImage: string } {
  const topic = req.topic.trim().slice(0, AI_TOPIC_MAX);
  return {
    about: req.image ? (topic ? ` zum Inhalt des beigefügten Bildes (Thema: „${topic}“)` : ' zum Inhalt des beigefügten Bildes') : ` zum Thema „${topic}“`,
    level: req.level.trim() ? ` für ${req.level.trim().slice(0, 60)}` : '',
    fromImage: req.image
      ? '\nDas Bild zeigt ein Tafelbild, Arbeitsblatt oder eine Buchseite. Nutze nur, was darauf steht oder sicher dazugehört; unleserliche Stellen lässt du weg. Namen von Personen auf dem Bild übernimmst du nicht.'
      : '',
  };
}

/** Anweisung (System) und Auftrag (Nutzer) für die KI. */
export function learnPrompt(req: LearnRequest): { system: string; user: string } {
  const spec = AI_KIND_SPECS[req.kind];
  const count = Math.max(1, Math.min(AI_MAX_CARDS, Math.round(req.count)));
  const { about, level, fromImage } = aboutText(req);
  const user = `Erstelle ${count} ${spec.label}${about}${level}.${fromImage}
${spec.rules}
Felder je Karte:
${fieldList(req.kind)}`;
  return { system: SYSTEM, user };
}

export interface LearnJobRequest extends Omit<LearnRequest, 'kind'> {
  mode: AiMode;
  /** Nur bei `mix`. */
  mix?: AiMix;
}

/** Der ganze Auftrag (Anweisung und Schema) für eine Lernart oder die Mischung – im Browser und auf dem Server derselbe. */
export function learnJob(req: LearnJobRequest): { system: string; user: string; schema: Record<string, unknown> } {
  if (req.mode !== 'mix') return { ...learnPrompt({ ...req, kind: req.mode }), schema: learnSchema(req.mode) };
  const counts = mixCounts(req.count, req.mix ?? AI_DEFAULT_MIX);
  const kinds = AI_LEARN_KINDS.filter((k) => counts[k]);
  const total = kinds.reduce((s, k) => s + counts[k]!, 0);
  const { about, level, fromImage } = aboutText(req);
  const parts = kinds.map((k) => `Liste „${k}“: ${counts[k]} ${AI_KIND_SPECS[k].label}\n${AI_KIND_SPECS[k].rules}\nFelder:\n${fieldList(k)}`);
  const user = `Erstelle ein abwechslungsreiches Lernpaket mit ${total} Karten${about}${level}.${fromImage}
Die Karten decken den Stoff breit ab; keine zwei Karten fragen dasselbe ab, auch nicht in verschiedenen Formaten. Gibt ein Format für das Thema nichts Gesichertes her (etwa keine Jahreszahlen), lass seine Liste leer.

${parts.join('\n\n')}`;
  return { system: SYSTEM, user, schema: objectSchema(Object.fromEntries(kinds.map((k) => [k, cardListSchema(k)]))) };
}

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');

export interface ParsedCards {
  /** Felder je Karte in der Reihenfolge des Notiztyps (bei „Einfach“: Vorderseite, Rückseite), HTML-sicher. */
  cards: string[][];
  /** Karten, die verworfen wurden (Pflichtfeld leer, Zahl ungültig, doppelt). */
  skipped: number;
}

const unescapeHtml = (text: string): string => text.replace(/<br>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Worum eine Karte geht, auf Buchstaben und Ziffern reduziert; gleiche Gegenstände gelten als doppelt, auch über Formate hinweg. */
function subjectKey(kind: AiLearnKind, first: string): string {
  const text = kind === 'cloze' ? first.replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '$1') : first;
  const plain = unescapeHtml(text).toLowerCase();
  // Rechenaufgaben unterscheiden sich nur in Zeichen; die bleiben deshalb erhalten.
  return plain.replace(/[^\p{L}\p{N}+\-−*·×/:÷=<>%]+/gu, '');
}

/** Eine Karte prüfen und in die Felder des Notiztyps bringen; `null`, wenn sie nicht taugt. */
function readCard(kind: AiLearnKind, raw: unknown, seen: Set<string>): string[] | null {
  const spec = AI_KIND_SPECS[kind];
  const item = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const values = new Map<string, string>();
  for (const k of spec.keys) {
    const value = item[k.key];
    let text = k.list ? (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => escapeHtml(v.trim())).join('<br>') : '') : typeof value === 'string' || typeof value === 'number' ? escapeHtml(String(value).trim()) : '';
    if (k.integer && text) {
      const n = Number(text.replace(/[.\s]/g, ''));
      if (!Number.isSafeInteger(n)) return null;
      text = String(n);
    }
    if (!text && !k.optional) return null;
    values.set(k.key, text);
  }
  const first = values.get(spec.keys[0]!.key)!;
  if (kind === 'cloze' && clozeGaps(first).length === 0) return null;
  if (kind === 'choice') {
    // Falsche Antworten müssen sich von der richtigen und voneinander unterscheiden.
    const options = ['richtig', 'falsch1', 'falsch2', 'falsch3'].map((k) => values.get(k)!.toLowerCase());
    if (new Set(options).size !== options.length) return null;
  }
  const subject = subjectKey(kind, first);
  if (!subject || seen.has(subject)) return null;
  seen.add(subject);
  if (spec.fields.length === 0) return spec.keys.map((k) => values.get(k.key)!);
  return spec.fields.map((field) => values.get(spec.keys.find((k) => k.field === field)?.key ?? '') ?? '');
}

function readJson(json: string): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Die KI hat keine lesbare Antwort geschickt. Bitte noch einmal versuchen.');
  }
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
}

const WRONG_FORMAT = 'Die Antwort der KI hatte nicht das erwartete Format. Bitte noch einmal versuchen.';

/** Eine geprüfte Karte mit ihrer Lernart. */
export interface AiCard {
  kind: AiLearnKind;
  fields: string[];
}

export interface ParsedPack {
  cards: AiCard[];
  skipped: number;
}

/** Liest die Antwort zu `learnJob`. Wirft einen Fehler mit deutschem Text, wenn sie gar nicht passt. */
export function parseLearnAnswer(mode: AiMode, json: string): ParsedPack {
  const data = readJson(json);
  const kinds: readonly AiLearnKind[] = mode === 'mix' ? AI_LEARN_KINDS : [mode];
  const lists = kinds.map((kind) => ({ kind, list: data[mode === 'mix' ? kind : 'cards'] })).filter((x): x is { kind: AiLearnKind; list: unknown[] } => Array.isArray(x.list));
  if (lists.length === 0) throw new Error(WRONG_FORMAT);
  const cards: AiCard[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const { kind, list } of lists) {
    for (const raw of list) {
      if (cards.length >= AI_MAX_CARDS) {
        skipped++;
        continue;
      }
      const fields = readCard(kind, raw, seen);
      if (fields) cards.push({ kind, fields });
      else skipped++;
    }
  }
  return { cards, skipped };
}

/** Liest die Antwort zu einer einzelnen Lernart. */
export function parseLearnCards(kind: AiLearnKind, json: string): ParsedCards {
  const parsed = parseLearnAnswer(kind, json);
  return { cards: parsed.cards.map((c) => c.fields), skipped: parsed.skipped };
}

/** Kurzer Text einer Karte für die Prüfliste (ohne HTML). */
export function cardSummary(kind: AiLearnKind, fields: readonly string[]): { title: string; detail: string } {
  const plain = (s: string | undefined) => (s ?? '').replace(/<br>/g, ' · ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const spec = AI_KIND_SPECS[kind];
  const at = (field: string) => plain(fields[spec.fields.indexOf(field)]);
  switch (kind) {
    case 'choice':
      return { title: at('Frage'), detail: `✓ ${at('Richtig')} · ✗ ${at('Falsch 1')} · ✗ ${at('Falsch 2')} · ✗ ${at('Falsch 3')}` };
    case 'cloze': {
      const text = fields[0] ?? '';
      return { title: plain(text.replace(/\{\{c\d+::[\s\S]*?(?:::[\s\S]*?)?\}\}/g, '…')), detail: `Lücke: ${clozeGaps(text).map((g) => plain(g.answer)).join(', ')}` };
    }
    case 'estimate':
      return { title: at('Frage'), detail: `${at('Zahl')} ${at('Einheit')} (zwischen ${at('Min')} und ${at('Max')})`.trim() };
    case 'event':
      return { title: at('Ereignis'), detail: yearText(at('Jahr')) };
    case 'term':
      return { title: at('Begriff'), detail: at('Erklärung') };
    case 'pair':
      return { title: plain(fields[0]), detail: plain(fields[1]) };
  }
}
