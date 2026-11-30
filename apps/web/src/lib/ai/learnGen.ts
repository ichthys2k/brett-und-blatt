import { BUB_ESTIMATE_FIELDS, BUB_EVENT_FIELDS, BUB_QUIZ_FIELDS, BUB_TERM_FIELDS } from '@brett-und-blatt/engine';

/*
 * KI-Erstellung von Lernkarten (#1053, Vorhaben #1051): reine Logik ohne Netz. Je Lernart ein festes Antwortschema
 * (strukturierte Ausgabe), eine Anweisung auf Deutsch und das Einlesen der Antwort in die Felder des Notiztyps.
 * Die Lehrkraft prüft jede Karte, bevor sie gespeichert wird.
 */

export const AI_LEARN_KINDS = ['choice', 'estimate', 'event', 'term', 'pair'] as const;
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
    rules: 'Die falschen Antworten sind eindeutig falsch, aber plausibel; keine „alle oben genannten“.',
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

/** JSON-Schema der Antwort (`{ cards: [...] }`), passend für die strukturierte Ausgabe aller drei Anbieter. */
export function learnSchema(kind: AiLearnKind): Record<string, unknown> {
  const spec = AI_KIND_SPECS[kind];
  const properties: Record<string, unknown> = {};
  for (const k of spec.keys) properties[k.key] = k.list ? { type: 'array', items: { type: 'string' }, description: k.hint } : { type: 'string', description: k.hint };
  return {
    type: 'object',
    properties: {
      cards: {
        type: 'array',
        items: { type: 'object', properties, required: spec.keys.map((k) => k.key), additionalProperties: false },
      },
    },
    required: ['cards'],
    additionalProperties: false,
  };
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

/** Anweisung (System) und Auftrag (Nutzer) für die KI. */
export function learnPrompt(req: LearnRequest): { system: string; user: string } {
  const spec = AI_KIND_SPECS[req.kind];
  const count = Math.max(1, Math.min(AI_MAX_CARDS, Math.round(req.count)));
  const system = [
    'Du erstellst Lernkarten für den Unterricht an einer deutschen Schule.',
    'Schreibe sachlich richtig, in einfachem, korrektem Deutsch und altersgerecht.',
    'Erfinde nichts: Wenn du dir bei einer Angabe nicht sicher bist, lass die Karte weg.',
    'Keine personenbezogenen Daten, keine Gewalt- oder Erwachseneninhalte.',
    'Antworte nur mit dem verlangten JSON.',
  ].join(' ');
  const fields = spec.keys.map((k) => `- ${k.key}: ${k.hint}${k.list ? ' (Liste)' : ''}${k.optional ? ' (darf leer sein)' : ''}`).join('\n');
  const topic = req.topic.trim().slice(0, AI_TOPIC_MAX);
  const about = req.image ? (topic ? ` zum Inhalt des beigefügten Bildes (Thema: „${topic}“)` : ' zum Inhalt des beigefügten Bildes') : ` zum Thema „${topic}“`;
  const fromImage = req.image
    ? '\nDas Bild zeigt ein Tafelbild, Arbeitsblatt oder eine Buchseite. Nutze nur, was darauf steht oder sicher dazugehört; unleserliche Stellen lässt du weg. Namen von Personen auf dem Bild übernimmst du nicht.'
    : '';
  const user = `Erstelle ${count} ${spec.label}${about}${req.level.trim() ? ` für ${req.level.trim().slice(0, 60)}` : ''}.${fromImage}
${spec.rules}
Felder je Karte:
${fields}`;
  return { system, user };
}

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');

export interface ParsedCards {
  /** Felder je Karte in der Reihenfolge des Notiztyps (bei „Einfach“: Vorderseite, Rückseite), HTML-sicher. */
  cards: string[][];
  /** Karten, die verworfen wurden (Pflichtfeld leer, Zahl ungültig, doppelt). */
  skipped: number;
}

/** Liest die Antwort der KI. Wirft einen Fehler mit deutschem Text, wenn sie gar nicht passt. */
export function parseLearnCards(kind: AiLearnKind, json: string): ParsedCards {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Die KI hat keine lesbare Antwort geschickt. Bitte noch einmal versuchen.');
  }
  const list = data && typeof data === 'object' && Array.isArray((data as { cards?: unknown }).cards) ? ((data as { cards: unknown[] }).cards) : null;
  if (!list) throw new Error('Die Antwort der KI hatte nicht das erwartete Format. Bitte noch einmal versuchen.');
  const spec = AI_KIND_SPECS[kind];
  const cards: string[][] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const raw of list.slice(0, AI_MAX_CARDS)) {
    const item = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const values = new Map<string, string>();
    let ok = true;
    for (const k of spec.keys) {
      const value = item[k.key];
      let text = k.list ? (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => escapeHtml(v.trim())).join('<br>') : '') : typeof value === 'string' || typeof value === 'number' ? escapeHtml(String(value).trim()) : '';
      if (k.integer && text) {
        const n = Number(text.replace(/[.\s]/g, ''));
        if (!Number.isSafeInteger(n)) ok = false;
        else text = String(n);
      }
      if (!text && !k.optional) ok = false;
      values.set(k.key, text);
    }
    const first = values.get(spec.keys[0]!.key)!.toLowerCase();
    if (!ok || seen.has(first)) {
      skipped++;
      continue;
    }
    seen.add(first);
    if (spec.fields.length === 0) cards.push(spec.keys.map((k) => values.get(k.key)!));
    else cards.push(spec.fields.map((field) => values.get(spec.keys.find((k) => k.field === field)?.key ?? '') ?? ''));
  }
  skipped += Math.max(0, list.length - AI_MAX_CARDS);
  return { cards, skipped };
}

/** Kurzer Text einer Karte für die Prüfliste (ohne HTML). */
export function cardSummary(kind: AiLearnKind, fields: readonly string[]): { title: string; detail: string } {
  const plain = (s: string | undefined) => (s ?? '').replace(/<br>/g, ' · ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const spec = AI_KIND_SPECS[kind];
  const at = (field: string) => plain(fields[spec.fields.indexOf(field)]);
  switch (kind) {
    case 'choice':
      return { title: at('Frage'), detail: `✓ ${at('Richtig')} · ✗ ${at('Falsch 1')} · ✗ ${at('Falsch 2')} · ✗ ${at('Falsch 3')}` };
    case 'estimate':
      return { title: at('Frage'), detail: `${at('Zahl')} ${at('Einheit')} (zwischen ${at('Min')} und ${at('Max')})`.trim() };
    case 'event':
      return { title: at('Ereignis'), detail: at('Jahr') };
    case 'term':
      return { title: at('Begriff'), detail: at('Erklärung') };
    case 'pair':
      return { title: plain(fields[0]), detail: plain(fields[1]) };
  }
}
