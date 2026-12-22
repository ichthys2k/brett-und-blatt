import {
  BUB_ESTIMATE_FIELDS,
  BUB_EVENT_FIELDS,
  BUB_QUARTETT_CARD_FIELDS,
  BUB_QUIZ_FIELDS,
  BUB_TERM_FIELDS,
  ALL_BUB_NOTETYPES,
  BUB_TASK_NOTETYPE_NAME,
  BUB_WORDFORMS_NOTETYPE_NAME,
  BUB_TASK_OPTIONAL_TAIL,
} from './gameNotetypes';
import { idFromSeed } from './ids';
import { fieldHtml, fieldList, fieldText, listHtml } from './learnItems';
import { defaultDeck, stockNotetypes } from './stock';
import { DELIMITER_CHAR, parseTextFile } from './textfile';
import type { AnkiCollection, AnkiDeck, AnkiNote, AnkiNotetype } from './types';

/*
 * Die mitgelieferten Inhalte als Anki-Text (Lernen-Hub #790, H2 #792; entschieden von Cornelius am 24.11.2026: Anki-Text ist die
 * Quelle). Jede frühere JSON-Datei unter `content/` ist jetzt eine Textdatei gleichen Namens im Format von Anki:
 *
 *   #separator:tab
 *   #html:true
 *   #notetype:Brett & Blatt: Quizfrage
 *   #deck:Brett & Blatt::Wissensrad
 *   #columns:guid	Stapel	Frage	Richtig	…	Tags
 *   #guid column:1
 *   #deck column:2
 *   #tags column:14
 *   #bub katalog:{"status":"freigegeben"}
 *   bub:wissensrad:1	Brett & Blatt::Wissensrad	Welcher Fluss …	Rhein	…
 *
 * Jede Notiz hat eine feste `guid` (`bub:<katalog>:<kennung>`); daraus entsteht auch die Notiz-id (`idFromSeed`). Ein erneuter Import
 * aktualisiert deshalb die Fragen, statt sie zu verdoppeln, und der Lernstand bleibt erhalten. Zeilen mit `#bub <schlüssel>:<JSON>`
 * tragen, was Anki nicht kennt (Name und Lizenz eines Pakets, Eigenschaften eines Quartetts); Anki überliest sie wie Kommentare.
 *
 * Die Spiele bekommen ihre Kataloge weiter in der bisherigen Form: Die Leser unten (`…FromText`) bauen sie aus den Notizen, die
 * Schreiber (`…ToText`) machen daraus wieder genau dieselbe Datei. `tests/inhalte-anki.test.ts` prüft beides für jede Datei.
 */

export class ContentPackError extends Error {}

/** Eine gelesene Inhaltsdatei. */
export interface ContentPack {
  meta: Record<string, unknown>;
  notetype: AnkiNotetype;
  /** Stapel aus `#deck:` (Wurzel); weitere Stapel kommen aus der Stapel-Spalte. */
  deck: string;
  notes: AnkiNote[];
  decks: AnkiDeck[];
}

/** Eine Zeile beim Schreiben: Felder als Text (nicht HTML) in der Reihenfolge des Notiztyps. */
export interface ContentRow {
  guid: string;
  /** Stapel, wenn er vom Wurzelstapel abweicht. */
  deck?: string;
  fields: readonly string[];
  tags?: readonly string[];
}

const NOTETYPES = [...stockNotetypes(), ...ALL_BUB_NOTETYPES];
const META_LINE = /^#bub ([a-z]+):(.*)$/;
const MOD = 1_764_000_000; // fester Zeitstempel (Sekunden), damit dieselbe Datei dieselbe Sammlung ergibt

/** Wie viele Felder am Ende eines Notiztyps in Inhaltsdateien fehlen dürfen (#1775): „Werkzeug“ der Aufgabenvorlage, „Tabelle“ der Wortformen (#2006). */
const optionalTail = (nt: AnkiNotetype): number => (nt.name === BUB_TASK_NOTETYPE_NAME ? BUB_TASK_OPTIONAL_TAIL : nt.name === BUB_WORDFORMS_NOTETYPE_NAME ? 1 : 0);

export const notetypeByName = (name: string): AnkiNotetype | undefined => NOTETYPES.find((nt) => nt.name === name);

const deckId = (name: string): number => idFromSeed(`deck:${name}`);

/** Liest eine Inhaltsdatei. Wirft `ContentPackError` mit einer klaren Meldung, statt später im Spiel zu straucheln. */
export function readContentPack(text: string, where = 'Inhaltsdatei'): ContentPack {
  const meta: Record<string, unknown> = {};
  for (const line of text.split('\n')) {
    if (!line.startsWith('#')) break;
    const m = META_LINE.exec(line.replace(/\r$/, ''));
    if (!m) continue;
    try {
      meta[m[1]!] = JSON.parse(m[2]!);
    } catch {
      throw new ContentPackError(`${where}: Zeile „#bub ${m[1]}“ ist kein gültiges JSON`);
    }
  }
  const file = parseTextFile(text);
  const h = file.headers;
  if (h.separator !== 'tab' || h.html !== true) throw new ContentPackError(`${where}: erwartet #separator:tab und #html:true`);
  const notetype = h.notetype ? notetypeByName(h.notetype) : undefined;
  if (!notetype) throw new ContentPackError(`${where}: unbekannter Notiztyp „${h.notetype ?? ''}“`);
  if (!h.deck) throw new ContentPackError(`${where}: #deck fehlt`);
  if (!h.guidColumn) throw new ContentPackError(`${where}: #guid column fehlt`);
  const special = new Set([h.guidColumn, h.deckColumn, h.tagsColumn].filter((n): n is number => !!n));
  const fieldColumns: number[] = [];
  for (let c = 1; c <= file.columnCount; c++) if (!special.has(c)) fieldColumns.push(c);
  if (fieldColumns.length > notetype.flds.length || fieldColumns.length < notetype.flds.length - optionalTail(notetype)) {
    throw new ContentPackError(`${where}: ${fieldColumns.length} Feldspalten, der Notiztyp „${notetype.name}“ hat ${notetype.flds.length} Felder`);
  }
  if (h.columns) {
    const names = fieldColumns.map((c) => h.columns![c - 1]);
    if (names.some((n, i) => n !== notetype.flds[i]!.name)) throw new ContentPackError(`${where}: #columns passt nicht zu den Feldern von „${notetype.name}“`);
  }
  const decks = new Map<string, AnkiDeck>();
  const deckFor = (name: string): AnkiDeck => {
    let deck = decks.get(name);
    if (!deck) {
      deck = { id: deckId(name), name, mod: MOD };
      decks.set(name, deck);
    }
    return deck;
  };
  deckFor(h.deck);
  const seen = new Set<string>();
  const notes: AnkiNote[] = file.rows.map((row, i) => {
    const guid = row[h.guidColumn! - 1]!.trim();
    if (!guid) throw new ContentPackError(`${where}, Zeile ${i + 1}: guid fehlt`);
    if (seen.has(guid)) throw new ContentPackError(`${where}: guid „${guid}“ doppelt`);
    seen.add(guid);
    const deckName = h.deckColumn ? row[h.deckColumn - 1]!.trim() || h.deck! : h.deck!;
    const tags = h.tagsColumn ? row[h.tagsColumn - 1]!.split(/\s+/).filter(Boolean) : [];
    return { id: idFromSeed(guid), guid, mid: notetype.id, did: deckFor(deckName).id, mod: MOD, tags, fields: notetype.flds.map((_, i) => (fieldColumns[i] === undefined ? '' : (row[fieldColumns[i]! - 1] ?? ''))) };
  });
  return { meta, notetype, deck: h.deck, notes, decks: [...decks.values()] };
}

/** Die Datei als Anki-Sammlung (mit allen eingebauten und eigenen Notiztypen), z. B. für `learnItemsOf`, `.apkg` oder die eigene Sammlung. */
export function contentPackCollection(pack: ContentPack): AnkiCollection {
  return { v: 2, notetypes: [...NOTETYPES], decks: [defaultDeck(), ...pack.decks], notes: pack.notes.map((n) => ({ ...n, tags: [...n.tags], fields: [...n.fields] })), graves: [] };
}

export interface AdoptLog {
  new: number;
  updated: number;
  unchanged: number;
}

/**
 * „In meine Sammlung übernehmen“: legt Notiztyp und Stapel an, falls sie fehlen, und übernimmt die Notizen über ihre `guid`. Eine schon
 * vorhandene Notiz bleibt dieselbe (gleiche id, also gleiche Karten und gleicher Lernstand) und bekommt nur neue Felder und Tags; ihren
 * Stapel behält sie, falls sie verschoben wurde. Ein zweiter Import derselben Datei ändert nichts.
 */
export function adoptContentPack(col: AnkiCollection, pack: ContentPack, now = Date.now()): { col: AnkiCollection; log: AdoptLog } {
  const log: AdoptLog = { new: 0, updated: 0, unchanged: 0 };
  const notetypes = col.notetypes.some((nt) => nt.id === pack.notetype.id) ? col.notetypes : [...col.notetypes, pack.notetype];
  const decks = [...col.decks];
  const deckMap = new Map<number, number>();
  for (const d of pack.decks) {
    const existing = decks.find((x) => x.name === d.name);
    if (existing) deckMap.set(d.id, existing.id);
    else {
      let id = d.id;
      while (decks.some((x) => x.id === id)) id++;
      decks.push({ ...defaultDeck(), id, name: d.name, mod: Math.floor(now / 1000) });
      deckMap.set(d.id, id);
    }
  }
  const notes = [...col.notes];
  const byGuid = new Map(notes.map((n, i) => [n.guid, i]));
  const ids = new Set(notes.map((n) => n.id));
  const mod = Math.floor(now / 1000);
  for (const note of pack.notes) {
    const at = byGuid.get(note.guid);
    if (at !== undefined) {
      const old = notes[at]!;
      const tags = [...new Set([...old.tags, ...note.tags])];
      const same = old.mid === note.mid && old.fields.length === note.fields.length && old.fields.every((f, i) => f === note.fields[i]) && tags.length === old.tags.length;
      if (same) log.unchanged++;
      else {
        notes[at] = { ...old, mid: note.mid, fields: [...note.fields], tags, mod };
        log.updated++;
      }
      continue;
    }
    let id = note.id;
    while (ids.has(id)) id++;
    ids.add(id);
    notes.push({ ...note, id, did: deckMap.get(note.did) ?? note.did, mod, tags: [...note.tags], fields: [...note.fields] });
    byGuid.set(note.guid, notes.length - 1);
    log.new++;
  }
  return { col: { ...col, notetypes, decks, notes }, log };
}

const quote = (value: string): string => (value.includes('\t') || /["\r\n]/.test(value) || value.startsWith('#') ? `"${value.replace(/"/g, '""')}"` : value);

/**
 * Schreibt eine Inhaltsdatei. Felder kommen als Text und werden als HTML abgelegt (`fieldHtml`); Listen trennt `<br>`. Die Stapel-Spalte
 * erscheint nur, wenn eine Zeile einen anderen Stapel hat; die Tags-Spalte nur, wenn eine Zeile Tags trägt.
 */
export function writeContentPack(options: { notetype: string; deck: string; meta?: Record<string, unknown>; rows: readonly ContentRow[]; html?: readonly boolean[] }): string {
  const nt = notetypeByName(options.notetype);
  if (!nt) throw new ContentPackError(`unbekannter Notiztyp „${options.notetype}“`);
  // Kopfzeilen vertragen weder Zeilenumbruch noch Tabulator, und der Leser kürzt Leerraum an den Rändern (ANK-8).
  const headerValues = [options.deck];
  if (headerValues.some((v) => /[\r\n\t]/.test(v) || v !== v.trim())) throw new ContentPackError('Stapelname mit Zeilenumbruch, Tabulator oder Leerraum am Rand lässt sich nicht schreiben');
  const withDeck = options.rows.some((r) => r.deck && r.deck !== options.deck);
  const withTags = options.rows.some((r) => r.tags?.length);
  // Leere optionale Endfelder (#1775) bleiben weg, damit ältere Dateien dieselben bleiben.
  let written = nt.flds.length;
  for (let i = optionalTail(nt); i > 0 && written > 0 && options.rows.every((r) => !(r.fields[written - 1] ?? '')); i--) written--;
  const columns = ['guid', ...(withDeck ? ['Stapel'] : []), ...nt.flds.slice(0, written).map((f) => f.name), ...(withTags ? ['Tags'] : [])];
  const lines = ['#separator:tab', '#html:true', `#notetype:${nt.name}`, `#deck:${options.deck}`, `#columns:${columns.join('\t')}`, '#guid column:1'];
  if (withDeck) lines.push('#deck column:2');
  if (withTags) lines.push(`#tags column:${columns.length}`);
  for (const [key, value] of Object.entries(options.meta ?? {})) if (value !== undefined) lines.push(`#bub ${key}:${JSON.stringify(value)}`);
  for (const row of options.rows) {
    if (row.fields.length !== nt.flds.length) throw new ContentPackError(`${row.guid}: ${row.fields.length} Felder statt ${nt.flds.length}`);
    const cells = [row.guid, ...(withDeck ? [row.deck ?? options.deck] : []), ...row.fields.slice(0, written).map((f, i) => (options.html?.[i] ? f : fieldHtml(f))), ...(withTags ? [(row.tags ?? []).join(' ')] : [])];
    lines.push(cells.map(quote).join(DELIMITER_CHAR.tab));
  }
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------- Hilfen

type Get = (name: string) => string;
function getter(pack: ContentPack, note: AnkiNote): Get {
  const index = new Map(pack.notetype.flds.map((f, i) => [f.name, i]));
  return (name) => {
    const i = index.get(name);
    if (i === undefined) throw new ContentPackError(`Feld „${name}“ fehlt im Notiztyp ${pack.notetype.name}`);
    return note.fields[i] ?? '';
  };
}
const text = (get: Get, name: string): string => fieldText(get(name));
const int = (get: Get, name: string, where: string): number => {
  const t = text(get, name);
  const n = Number(t);
  if (t === '' || !Number.isFinite(n)) throw new ContentPackError(`${where}: Feld „${name}“ ist keine Zahl („${t}“)`);
  return n;
};
const optInt = (get: Get, name: string, where: string): number | undefined => (text(get, name) === '' ? undefined : int(get, name, where));
/** Kennung aus der guid `bub:<katalog>:<…>:<kennung>` (letzter Teil). */
const idOfGuid = (guid: string): string => guid.slice(guid.lastIndexOf(':') + 1);
const fieldsOf = (names: readonly string[], values: Record<string, string | number | undefined>): string[] => names.map((n) => (values[n] === undefined ? '' : String(values[n])));
const requireNotetype = (pack: ContentPack, name: string, where: string) => {
  if (pack.notetype.name !== name) throw new ContentPackError(`${where}: erwartet Notiztyp „${name}“, nicht „${pack.notetype.name}“`);
};
const deckName = (pack: ContentPack, note: AnkiNote): string => pack.decks.find((d) => d.id === note.did)!.name;
const withMeta = <T extends object>(base: T, meta: unknown): T => (meta && typeof meta === 'object' ? { ...(meta as object), ...base } : base);

interface PackMeta {
  id: string;
  name: string;
}
/** Pakete einer Datei mit Stapel-Spalte: `#bub pakete:[{id, name, …}]`, Stapel `<Wurzel>::<Name>`. */
function packsOf<T>(pack: ContentPack, where: string, build: (meta: PackMeta & Record<string, unknown>, notes: AnkiNote[]) => T): T[] {
  const metas = pack.meta.pakete;
  if (!Array.isArray(metas)) throw new ContentPackError(`${where}: #bub pakete fehlt`);
  const used = new Set<AnkiNote>();
  const out = (metas as (PackMeta & Record<string, unknown>)[]).map((meta) => {
    const name = `${pack.deck}::${meta.name}`;
    const notes = pack.notes.filter((n) => deckName(pack, n) === name);
    for (const n of notes) used.add(n);
    return build(meta, notes);
  });
  const stray = pack.notes.find((n) => !used.has(n));
  if (stray) throw new ContentPackError(`${where}: ${stray.guid} liegt in keinem Paket (${deckName(pack, stray)})`);
  return out;
}

// ---------------------------------------------------------------- Paare (Paare finden, Bingo, Schwarzer Peter)

export interface PairsPackData {
  id: string;
  name: string;
  license: string;
  pairs: { a: string; b: string }[];
}

export function pairsPackFromText(source: string, where = 'Paare'): PairsPackData {
  const pack = readContentPack(source, where);
  requireNotetype(pack, 'Einfach', where);
  const meta = pack.meta.paket as Partial<PairsPackData> | undefined;
  if (!meta?.id || !meta.name) throw new ContentPackError(`${where}: #bub paket fehlt`);
  return withMeta({ id: meta.id, name: meta.name, license: meta.license ?? '', pairs: pack.notes.map((n) => ({ a: fieldText(n.fields[0]!), b: fieldText(n.fields[1]!) })) }, meta);
}

export function pairsPackToText(data: PairsPackData): string {
  const { pairs, ...meta } = data;
  return writeContentPack({ notetype: 'Einfach', deck: `Brett & Blatt::Paare::${data.name}`, meta: { paket: meta }, rows: pairs.map((p, i) => ({ guid: `bub:paare:${data.id}:${i + 1}`, fields: [p.a, p.b] })) });
}

// ---------------------------------------------------------------- Quartett

export interface QuartettSetData {
  id: string;
  name: string;
  properties: { id: string; label: string; unit: string; higherWins: boolean; [key: string]: unknown }[];
  groups: { id: string; name: string }[];
  cards: { id: string; name: string; emoji?: string; image?: string; values: Record<string, number>; source?: string; [key: string]: unknown }[];
  [key: string]: unknown;
}

const IMG = /^<img src="([^"]+)">$/;

export function quartettSetFromText(source: string, where = 'Quartett'): QuartettSetData {
  const pack = readContentPack(source, where);
  requireNotetype(pack, 'Brett & Blatt: Quartettkarte', where);
  const set = pack.meta.set as { id: string; properties: QuartettSetData['properties']; [key: string]: unknown } | undefined;
  if (!set?.id || !Array.isArray(set.properties)) throw new ContentPackError(`${where}: #bub set fehlt`);
  const cards = pack.notes.map((note) => {
    const get = getter(pack, note);
    const at = `${where} ${note.guid}`;
    const kennung = text(get, 'Kennung');
    const id = kennung.slice(kennung.indexOf(':') + 1);
    const bild = get('Bild');
    const img = IMG.exec(bild);
    let extra: Record<string, unknown> = {};
    const json = text(get, 'EffektDatenJSON');
    if (json) {
      try {
        extra = JSON.parse(json) as Record<string, unknown>;
      } catch {
        throw new ContentPackError(`${at}: EffektDatenJSON ist kein gültiges JSON`);
      }
    }
    const { cardEmoji, ...rest } = extra;
    const values: Record<string, number> = {};
    set.properties.forEach((prop, i) => {
      if (fieldText(get(`Wert${i + 1}_Name`)) !== prop.label) throw new ContentPackError(`${at}: Wert${i + 1}_Name ist nicht „${prop.label}“`);
      const v = optInt(get, `Wert${i + 1}_Zahl`, at);
      if (v !== undefined) values[prop.id] = v;
    });
    const info = text(get, 'InfoText');
    const emoji = img ? (cardEmoji as string | undefined) : fieldText(bild) || undefined;
    return {
      ...rest,
      id,
      name: text(get, 'Name'),
      ...(emoji !== undefined ? { emoji } : {}),
      ...(img ? { image: img[1]! } : {}),
      values,
      ...(info ? { source: info.replace(/^Quelle: /, '') } : {}),
    };
  });
  return { ...set, cards } as QuartettSetData;
}

export function quartettSetToText(data: QuartettSetData): string {
  const { cards, ...set } = data;
  if (data.properties.length > 6) throw new ContentPackError(`${data.id}: höchstens sechs Eigenschaften`);
  const groups = new Map(data.groups.map((g) => [g.id, g.name]));
  const rows = cards.map((card) => {
    const { id, name, emoji, image, values, source, ...rest } = card;
    const group = id.slice(0, 1);
    const extra = { ...(image && emoji !== undefined ? { cardEmoji: emoji } : {}), ...rest };
    const wert: Record<string, string> = {};
    for (let i = 0; i < 6; i++) {
      const prop = data.properties[i];
      wert[`Wert${i + 1}_Name`] = prop?.label ?? '';
      wert[`Wert${i + 1}_Zahl`] = prop && values[prop.id] !== undefined ? String(values[prop.id]) : '';
      wert[`Wert${i + 1}_Einheit`] = prop?.unit ?? '';
      wert[`Wert${i + 1}_HoeherGewinnt`] = prop ? String(prop.higherWins) : '';
    }
    const fields = BUB_QUARTETT_CARD_FIELDS.map((f) => {
      switch (f) {
        case 'Kennung':
          return fieldHtml(`${data.id}:${id}`);
        case 'SetName':
          return fieldHtml(data.name);
        case 'GruppeCode':
          return fieldHtml(group);
        case 'GruppeName':
          return fieldHtml(groups.get(group) ?? group);
        case 'Name':
          return fieldHtml(name);
        case 'Bild':
          return image ? `<img src="${image}">` : fieldHtml(emoji ?? '');
        case 'InfoText':
          return source ? fieldHtml(`Quelle: ${source}`) : '';
        case 'Rahmen':
          return '';
        case 'EffektDatenJSON':
          return Object.keys(extra).length ? fieldHtml(JSON.stringify(extra)) : '';
        default:
          return fieldHtml(wert[f] ?? '');
      }
    });
    return { guid: `bub:quartett:${data.id}:${id}`, fields, tags: ['quartett', data.id] };
  });
  return writeContentPack({ notetype: 'Brett & Blatt: Quartettkarte', deck: `Brett & Blatt::Quartett::${data.name}`, meta: { set }, rows, html: BUB_QUARTETT_CARD_FIELDS.map(() => true) });
}

// ---------------------------------------------------------------- Quizfragen (Bibel-Quiz und Schatzleiter, Wissensrad)

export interface BibleQuestionData {
  id: number;
  category: string;
  difficulty: number;
  level: number;
  emojis: string;
  options: string[];
  info: string;
  bibleLink?: string;
}

/** Die Frage der Bibel-Quiz-Karten in Anki (das Spiel stellt sie selbst und liest das Feld nicht). */
export const BIBLE_QUIZ_PROMPT = 'Was zeigen die Emojis?';

const quizOptions = (get: Get): string[] => [text(get, 'Richtig'), text(get, 'Falsch 1'), text(get, 'Falsch 2'), text(get, 'Falsch 3')];

export function bibleQuizFromText(source: string, where = 'Bibel-Quiz'): BibleQuestionData[] {
  const pack = readContentPack(source, where);
  requireNotetype(pack, 'Brett & Blatt: Quizfrage', where);
  return pack.notes.map((note) => {
    const get = getter(pack, note);
    const at = `${where} ${note.guid}`;
    const link = text(get, 'Quelle');
    return {
      id: Number(idOfGuid(note.guid)),
      category: text(get, 'Kategorie'),
      difficulty: int(get, 'Schwierigkeit', at),
      level: int(get, 'Stufe', at),
      emojis: text(get, 'Bild'),
      options: quizOptions(get),
      info: text(get, 'Erklärung'),
      ...(link ? { bibleLink: link } : {}),
    };
  });
}

export function bibleQuizToText(questions: readonly BibleQuestionData[]): string {
  return writeContentPack({
    notetype: 'Brett & Blatt: Quizfrage',
    deck: 'Brett & Blatt::Bibel-Quiz',
    rows: questions.map((q) => ({
      guid: `bub:bibelquiz:${q.id}`,
      fields: fieldsOf(BUB_QUIZ_FIELDS, { Frage: BIBLE_QUIZ_PROMPT, Richtig: q.options[0], 'Falsch 1': q.options[1], 'Falsch 2': q.options[2], 'Falsch 3': q.options[3], Erklärung: q.info, Quelle: q.bibleLink, Bild: q.emojis, Stufe: q.level, Schwierigkeit: q.difficulty, Kategorie: q.category }),
    })),
  });
}

export const COMPENDIUM_CATEGORIES = [
  { id: 'orte', name: 'Länder & Orte' },
  { id: 'geschichte', name: 'Geschichte' },
  { id: 'natur', name: 'Natur & Technik' },
  { id: 'kunst', name: 'Kunst & Sprache' },
  { id: 'sport', name: 'Sport & Spiel' },
  { id: 'alltag', name: 'Alltag & Unterhaltung' },
] as const;

/** Sonderkategorien im Kompendium: eigene Themenpakete für Schatzleiter und Lernen-Hub (nicht im Allgemeinwissen-Pool). */
export const COMPENDIUM_SPECIAL_CATEGORIES = [
  { id: 'star-trek', name: 'Star Trek' },
  { id: 'star-wars', name: 'Star Wars' },
] as const;

export interface CompendiumQuestionData {
  id: number;
  guid: string;
  category: string;
  level: number;
  difficulty: number;
  /** Klassenstufe (3–7) aus dem Tag `klasse::N`, falls vorhanden. */
  grade?: number;
  question: string;
  options: string[];
  info: string;
  source?: string;
  image?: string;
  tags: string[];
}

export interface CompendiumPackData {
  deck: string;
  questions: CompendiumQuestionData[];
}

/** Ableitung der Schwierigkeit (1–3) aus der Stufe (1–5): 1–2 → 1, 3 → 2, 4–5 → 3. */
export const compendiumDifficultyOf = (level: number): 1 | 2 | 3 => (level <= 2 ? 1 : level === 3 ? 2 : 3);

/** Liest die Klassenstufe (z. B. 3–7) aus einem Tag `klasse::N`. */
export function compendiumGradeOf(tags: readonly string[]): number | undefined {
  for (const tag of tags) {
    const m = /^klasse::(\d+)$/.exec(tag);
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isInteger(n) && n >= 1) return n;
  }
  return undefined;
}

function legacyWheelId(guid: string): number | undefined {
  const m = /^bub:wissensrad:(\d+)$/.exec(guid);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 1 ? n : undefined;
}

export function compendiumFromText(source: string, where = 'Kompendium'): CompendiumPackData {
  const pack = readContentPack(source, where);
  requireNotetype(pack, 'Brett & Blatt: Quizfrage', where);
  const questions: CompendiumQuestionData[] = pack.notes.map((note, index) => {
    const get = getter(pack, note);
    const at = `${where} ${note.guid}`;
    const link = text(get, 'Quelle');
    const image = text(get, 'Bild');
    const grade = compendiumGradeOf(note.tags);
    return {
      id: legacyWheelId(note.guid) ?? index + 1,
      guid: note.guid,
      category: text(get, 'Kategorie'),
      level: int(get, 'Stufe', at),
      difficulty: int(get, 'Schwierigkeit', at),
      ...(grade !== undefined ? { grade } : {}),
      question: text(get, 'Frage'),
      options: quizOptions(get),
      info: text(get, 'Erklärung'),
      ...(link ? { source: link } : {}),
      ...(image ? { image } : {}),
      tags: [...note.tags],
    };
  });
  return { deck: pack.deck, questions };
}

export function compendiumToText(data: CompendiumPackData): string {
  return writeContentPack({
    notetype: 'Brett & Blatt: Quizfrage',
    deck: data.deck,
    rows: data.questions.map((q) => ({
      guid: q.guid,
      fields: fieldsOf(BUB_QUIZ_FIELDS, {
        Frage: q.question,
        Richtig: q.options[0],
        'Falsch 1': q.options[1],
        'Falsch 2': q.options[2],
        'Falsch 3': q.options[3],
        Erklärung: q.info,
        Quelle: q.source,
        Bild: q.image,
        Stufe: q.level,
        Schwierigkeit: q.difficulty,
        Kategorie: q.category,
      }),
      tags: q.tags,
    })),
  });
}

/** Fasst mehrere Kompendium-Dateien zu einem gemeinsamen Katalog mit eindeutigen numerischen Kennungen zusammen. */
export function compendiumCatalogFromTexts(sources: readonly { path: string; text: string }[]): CompendiumQuestionData[] {
  const raw = sources.flatMap((s) => compendiumFromText(s.text, s.path).questions);
  const used = new Set<number>();
  for (const q of raw) {
    const legacy = legacyWheelId(q.guid);
    if (legacy !== undefined && !used.has(legacy)) used.add(legacy);
  }
  let nextId = 1;
  return raw.map((q) => {
    const legacy = legacyWheelId(q.guid);
    if (legacy !== undefined) return { ...q, id: legacy };
    while (used.has(nextId)) nextId++;
    const id = nextId++;
    used.add(id);
    return { ...q, id };
  });
}

export interface WheelQuestionData {
  id: number;
  category: string;
  difficulty: number;
  question: string;
  options: string[];
  info: string;
  source?: string;
}

export function knowledgeWheelFromText(source: string, where = 'Wissensrad'): WheelQuestionData[] {
  const pack = readContentPack(source, where);
  requireNotetype(pack, 'Brett & Blatt: Quizfrage', where);
  return pack.notes.map((note) => {
    const get = getter(pack, note);
    const link = text(get, 'Quelle');
    return {
      id: Number(idOfGuid(note.guid)),
      category: text(get, 'Kategorie'),
      difficulty: int(get, 'Schwierigkeit', `${where} ${note.guid}`),
      question: text(get, 'Frage'),
      options: quizOptions(get),
      info: text(get, 'Erklärung'),
      ...(link ? { source: link } : {}),
    };
  });
}

export function knowledgeWheelToText(questions: readonly WheelQuestionData[]): string {
  return writeContentPack({
    notetype: 'Brett & Blatt: Quizfrage',
    deck: 'Brett & Blatt::Wissensrad',
    rows: questions.map((q) => ({
      guid: `bub:wissensrad:${q.id}`,
      fields: fieldsOf(BUB_QUIZ_FIELDS, { Frage: q.question, Richtig: q.options[0], 'Falsch 1': q.options[1], 'Falsch 2': q.options[2], 'Falsch 3': q.options[3], Erklärung: q.info, Quelle: q.source, Schwierigkeit: q.difficulty, Kategorie: q.category }),
    })),
  });
}

// ---------------------------------------------------------------- Kataloge mit Paketen (Klassen- und Wortspiele)

/** Gemeinsamer Kopf der Kataloge mit Paketen (`status`, `hinweis` …). */
type CatalogHead = Record<string, unknown>;
interface Catalog<P> {
  packs: P[];
  [key: string]: unknown;
}

function catalogFromText<P>(source: string, where: string, notetype: string, build: (meta: PackMeta & Record<string, unknown>, notes: AnkiNote[], pack: ContentPack) => P): Catalog<P> {
  const pack = readContentPack(source, where);
  requireNotetype(pack, notetype, where);
  const head = (pack.meta.katalog ?? {}) as CatalogHead;
  return { ...head, packs: packsOf(pack, where, (meta, notes) => build(meta, notes, pack)) };
}

/** Schreibt einen Katalog mit Paketen; mit `html` kommen die Felder schon als HTML (Listen mit `<br>`). */
function catalogToText<P extends { id: string; name: string }>(
  catalog: Catalog<P>,
  notetype: string,
  deck: string,
  rowsOf: (pack: P, deck: string) => ContentRow[],
  options: { html?: boolean; packMeta?: (pack: P) => Record<string, unknown> } = {},
): string {
  const { packs, ...head } = catalog;
  const packMeta = options.packMeta ?? (({ id, name }: P) => ({ id, name }));
  const fieldCount = notetypeByName(notetype)?.flds.length ?? 0;
  return writeContentPack({
    notetype,
    deck,
    meta: { katalog: Object.keys(head).length ? head : undefined, pakete: packs.map(packMeta) },
    rows: packs.flatMap((p) => rowsOf(p, `${deck}::${p.name}`)),
    ...(options.html ? { html: Array.from({ length: fieldCount }, () => true) } : {}),
  });
}

// Schätzmeister

export interface EstimateQuestionData {
  id: string;
  text: string;
  answer: number;
  unit: string;
  min: number;
  max: number;
}
export type EstimateCatalogData = Catalog<{ id: string; name: string; questions: EstimateQuestionData[] }>;

export function estimateCatalogFromText(source: string, where = 'Schätzmeister'): EstimateCatalogData {
  return catalogFromText(source, where, 'Brett & Blatt: Schätzfrage', (meta, notes, pack) => ({
    ...meta,
    questions: notes.map((note) => {
      const get = getter(pack, note);
      const at = `${where} ${note.guid}`;
      return { id: idOfGuid(note.guid), text: text(get, 'Frage'), answer: int(get, 'Zahl', at), unit: text(get, 'Einheit'), min: int(get, 'Min', at), max: int(get, 'Max', at) };
    }),
  }));
}

export function estimateCatalogToText(catalog: EstimateCatalogData): string {
  return catalogToText(catalog, 'Brett & Blatt: Schätzfrage', 'Brett & Blatt::Schätzmeister', (p, deck) =>
    p.questions.map((q) => ({ guid: `bub:schaetzen:${q.id}`, deck, fields: fieldsOf(BUB_ESTIMATE_FIELDS, { Frage: q.text, Zahl: q.answer, Einheit: q.unit, Min: q.min, Max: q.max }) })),
  );
}

// Mehrheitsfrage

export interface MajorityQuestionData {
  id: string;
  text: string;
  options: string[];
}
export type MajorityCatalogData = Catalog<{ id: string; name: string; questions: MajorityQuestionData[] }>;

export function majorityCatalogFromText(source: string, where = 'Mehrheitsfrage'): MajorityCatalogData {
  return catalogFromText(source, where, 'Brett & Blatt: Umfrage', (meta, notes, pack) => ({
    ...meta,
    questions: notes.map((note) => {
      const get = getter(pack, note);
      return { id: idOfGuid(note.guid), text: text(get, 'Frage'), options: fieldList(get('Antworten')) };
    }),
  }));
}

export function majorityCatalogToText(catalog: MajorityCatalogData): string {
  return catalogToText(catalog, 'Brett & Blatt: Umfrage', 'Brett & Blatt::Mehrheitsfrage', (p, deck) =>
    p.questions.map((q) => ({ guid: `bub:mehrheit:${q.id}`, deck, fields: [fieldHtml(q.text), listHtml(q.options)] })),
    { html: true },
  );
}

// Zeitstrahl

export interface TimelineSetData {
  id: string;
  title: string;
  items: string[];
}
export type TimelineCatalogData = Catalog<{ id: string; name: string; sets: TimelineSetData[] }>;

export function timelineCatalogFromText(source: string, where = 'Zeitstrahl'): TimelineCatalogData {
  return catalogFromText(source, where, 'Brett & Blatt: Ereignis', (meta, notes, pack) => {
    const sets: TimelineSetData[] = [];
    for (const note of notes) {
      const get = getter(pack, note);
      const parts = note.guid.split(':');
      const setId = parts[parts.length - 2]!;
      const rank = int(get, 'Rang', `${where} ${note.guid}`);
      let set = sets.find((s) => s.id === setId);
      if (!set) sets.push((set = { id: setId, title: text(get, 'Reihe'), items: [] }));
      if (rank !== set.items.length + 1) throw new ContentPackError(`${where} ${note.guid}: Rang ${rank} außer der Reihe`);
      set.items.push(text(get, 'Ereignis'));
    }
    return { ...meta, sets };
  });
}

export function timelineCatalogToText(catalog: TimelineCatalogData): string {
  return catalogToText(catalog, 'Brett & Blatt: Ereignis', 'Brett & Blatt::Zeitstrahl', (p, deck) =>
    p.sets.flatMap((s) => s.items.map((item, i) => ({ guid: `bub:zeitstrahl:${s.id}:${i + 1}`, deck, fields: fieldsOf(BUB_EVENT_FIELDS, { Ereignis: item, Rang: i + 1, Reihe: s.title }) }))),
  );
}

// Verboten! (Begriffe mit Sperrwörtern und Umschreibungen)

export interface DuelTermData {
  name: string;
  hints: string[];
  clues: string[];
  aliases?: string[];
}
export type DuelCatalogData = Catalog<{ id: string; name: string; terms: DuelTermData[] }>;

const termRow = (values: { term: string; explanation?: string; taboo?: readonly string[]; hints?: readonly string[]; image?: string; aliases?: readonly string[] }): string[] =>
  BUB_TERM_FIELDS.map((f) => {
    switch (f) {
      case 'Begriff':
        return fieldHtml(values.term);
      case 'Erklärung':
        return fieldHtml(values.explanation ?? '');
      case 'Tabuwörter':
        return listHtml(values.taboo ?? []);
      case 'Hinweise':
        return listHtml(values.hints ?? []);
      case 'Bild':
        return fieldHtml(values.image ?? '');
      case 'Auch richtig':
        return listHtml(values.aliases ?? []);
      default:
        return '';
    }
  });
const lines = (html: string): string[] => (fieldText(html) ? fieldText(html).split('\n') : []);

export function duelCatalogFromText(source: string, where = 'Verboten!'): DuelCatalogData {
  return catalogFromText(source, where, 'Brett & Blatt: Begriff', (meta, notes, pack) => ({
    ...meta,
    terms: notes.map((note) => {
      const get = getter(pack, note);
      const aliases = lines(get('Auch richtig'));
      return { name: text(get, 'Begriff'), hints: lines(get('Tabuwörter')), clues: lines(get('Hinweise')), ...(aliases.length ? { aliases } : {}) };
    }),
  }));
}

export function duelCatalogToText(catalog: DuelCatalogData): string {
  return catalogToText(
    catalog,
    'Brett & Blatt: Begriff',
    'Brett & Blatt::Verboten!',
    (p, deck) => p.terms.map((t, i) => ({ guid: `bub:begriffe:${p.id}:${i + 1}`, deck, fields: termRow({ term: t.name, taboo: t.hints, hints: t.clues, ...(t.aliases ? { aliases: t.aliases } : {}) }) })),
    { html: true },
  );
}

// Klostergarten (#1015): Steckbriefe der Pflanzen als Begriffe mit Erklärung und Hinweisen

export interface GardenPlantData {
  id: string;
  name: string;
  emoji: string;
  explanation: string;
  hints: string[];
}
export type GardenCatalogData = Catalog<{ id: string; name: string; plants: GardenPlantData[] }>;

export function gardenCatalogFromText(source: string, where = 'Klostergarten'): GardenCatalogData {
  return catalogFromText(source, where, 'Brett & Blatt: Begriff', (meta, notes, pack) => ({
    ...meta,
    plants: notes.map((note) => {
      const get = getter(pack, note);
      return { id: note.guid.slice(note.guid.lastIndexOf(':') + 1), name: text(get, 'Begriff'), emoji: fieldText(get('Bild')), explanation: text(get, 'Erklärung'), hints: lines(get('Hinweise')) };
    }),
  }));
}

export function gardenCatalogToText(catalog: GardenCatalogData): string {
  return catalogToText(
    catalog,
    'Brett & Blatt: Begriff',
    'Brett & Blatt::Klostergarten',
    (p, deck) => p.plants.map((t) => ({ guid: `bub:klostergarten:${t.id}`, deck, fields: termRow({ term: t.name, explanation: t.explanation, hints: t.hints, image: t.emoji }) })),
    { html: true },
  );
}

// Wer bin ich? (Begriffe mit Ja-Fragen)

export interface WhoTermData {
  id: string;
  name: string;
  emoji: string;
  yes: string[];
  aliases?: string[];
}
export type WhoCatalogData = Catalog<{ id: string; name: string; questions: { id: string; text: string }[]; terms: WhoTermData[] }>;

export function whoCatalogFromText(source: string, where = 'Wer bin ich?'): WhoCatalogData {
  return catalogFromText(source, where, 'Brett & Blatt: Begriff', (meta, notes, pack) => {
    const questions = (meta.questions ?? []) as { id: string; text: string }[];
    const byText = new Map(questions.map((q) => [q.text, q.id]));
    return {
      ...meta,
      questions,
      terms: notes.map((note) => {
        const get = getter(pack, note);
        const aliases = lines(get('Auch richtig'));
        const yes = lines(get('Hinweise')).map((t) => {
          const id = byText.get(t);
          if (!id) throw new ContentPackError(`${where} ${note.guid}: unbekannte Frage „${t}“`);
          return id;
        });
        return { id: idOfGuid(note.guid), name: text(get, 'Begriff'), emoji: text(get, 'Bild'), yes, ...(aliases.length ? { aliases } : {}) };
      }),
    };
  });
}

export function whoCatalogToText(catalog: WhoCatalogData): string {
  return catalogToText(
    catalog,
    'Brett & Blatt: Begriff',
    'Brett & Blatt::Wer bin ich?',
    (p, deck) => {
      const texts = new Map(p.questions.map((q) => [q.id, q.text]));
      return p.terms.map((t) => ({ guid: `bub:werbinich:${p.id}:${t.id}`, deck, fields: termRow({ term: t.name, image: t.emoji, hints: t.yes.map((id) => texts.get(id) ?? id), ...(t.aliases ? { aliases: t.aliases } : {}) }) }));
    },
    { html: true, packMeta: ({ id, name, questions }) => ({ id, name, questions }) },
  );
}

// Kategorien-Sprint (Kategorien mit Wortlisten)

export interface SprintCategoryData {
  id: string;
  name: string;
  pack: string;
  words: string[];
}
export interface SprintCatalogData {
  packs: { id: string; name: string }[];
  categories: SprintCategoryData[];
  [key: string]: unknown;
}

export function sprintCatalogFromText(source: string, where = 'Kategorien-Sprint'): SprintCatalogData {
  const pack = readContentPack(source, where);
  requireNotetype(pack, 'Einfach', where);
  const head = (pack.meta.katalog ?? {}) as CatalogHead;
  const categories: SprintCategoryData[] = [];
  const packs = packsOf(pack, where, (meta, notes) => {
    for (const note of notes) categories.push({ id: idOfGuid(note.guid), name: fieldText(note.fields[0]!), pack: meta.id, words: lines(note.fields[1]!) });
    return meta;
  });
  return { ...head, packs, categories };
}

export function sprintCatalogToText(catalog: SprintCatalogData): string {
  const { packs, categories, ...head } = catalog;
  const deck = 'Brett & Blatt::Kategorien-Sprint';
  const names = new Map(packs.map((p) => [p.id, p.name]));
  const rows: ContentRow[] = packs.flatMap((p) => categories.filter((c) => c.pack === p.id).map((c) => ({ guid: `bub:kategorien:${c.id}`, deck: `${deck}::${names.get(c.pack)}`, fields: [fieldHtml(c.name), listHtml(c.words)] })));
  if (rows.length !== categories.length) throw new ContentPackError('Kategorien-Sprint: Kategorie ohne bekanntes Paket');
  return writeContentPack({ notetype: 'Einfach', deck, meta: { katalog: Object.keys(head).length ? head : undefined, pakete: packs }, rows, html: [true, true] });
}

// Mathe (#1131, #1132): Lernstoff ohne eigenes Spielformat – Aufgabenvorlagen, Merkkästen, Quizfragen, Begriffe, Paare –, je Datei ein
// Notiztyp, Unterstapel je Thema über die Stapel-Spalte. Gelesen wird über die Lernschicht; hier nur Lesen und Schreiben der Datei.

export interface LearnPackData {
  notetype: string;
  deck: string;
  meta: Record<string, unknown>;
  /** Felder als HTML, wie sie in der Datei stehen. */
  rows: ContentRow[];
}

export function learnPackFromText(source: string, where = 'Lernstoff'): LearnPackData {
  const pack = readContentPack(source, where);
  const deckName = new Map(pack.decks.map((d) => [d.id, d.name]));
  return {
    notetype: pack.notetype.name,
    deck: pack.deck,
    meta: pack.meta,
    rows: pack.notes.map((n) => ({ guid: n.guid, ...(deckName.get(n.did) !== pack.deck ? { deck: deckName.get(n.did)! } : {}), fields: n.fields, ...(n.tags.length ? { tags: n.tags } : {}) })),
  };
}

export function learnPackToText(data: LearnPackData): string {
  const nt = notetypeByName(data.notetype);
  if (!nt) throw new ContentPackError(`unbekannter Notiztyp „${data.notetype}“`);
  return writeContentPack({ notetype: data.notetype, deck: data.deck, meta: data.meta, rows: data.rows, html: nt.flds.map(() => true) });
}

// ---------------------------------------------------------------- Verzeichnis

/** Alle Inhaltsdateien mit Leser und Schreiber (Pfad unter `content/`, ohne `.txt`). Für Tests, Build und den Hub. */
export const CONTENT_FORMATS = {
  paare: { read: pairsPackFromText, write: pairsPackToText },
  quartett: { read: quartettSetFromText, write: quartettSetToText },
  kompendium: { read: compendiumFromText, write: compendiumToText },
  'bibelquiz/fragen': { read: bibleQuizFromText, write: bibleQuizToText },
  'wissensrad/fragen': { read: knowledgeWheelFromText, write: knowledgeWheelToText },
  'klassenspiele/schaetzen': { read: estimateCatalogFromText, write: estimateCatalogToText },
  'klassenspiele/mehrheit': { read: majorityCatalogFromText, write: majorityCatalogToText },
  'klassenspiele/zeitstrahl': { read: timelineCatalogFromText, write: timelineCatalogToText },
  'wortspiele/begriffe': { read: duelCatalogFromText, write: duelCatalogToText },
  'wortspiele/wer-bin-ich': { read: whoCatalogFromText, write: whoCatalogToText },
  'wortspiele/kategorien': { read: sprintCatalogFromText, write: sprintCatalogToText },
  'klostergarten/pflanzen': { read: gardenCatalogFromText, write: gardenCatalogToText },
  mathe: { read: learnPackFromText, write: learnPackToText },
  physik: { read: learnPackFromText, write: learnPackToText },
  biologie: { read: learnPackFromText, write: learnPackToText },
  englisch: { read: learnPackFromText, write: learnPackToText },
  geschichte: { read: learnPackFromText, write: learnPackToText },
  erdkunde: { read: learnPackFromText, write: learnPackToText },
  chemie: { read: learnPackFromText, write: learnPackToText },
  deutsch: { read: learnPackFromText, write: learnPackToText },
  latein: { read: learnPackFromText, write: learnPackToText },
  franzoesisch: { read: learnPackFromText, write: learnPackToText },
  musik: { read: learnPackFromText, write: learnPackToText },
} as const satisfies Record<string, { read: (text: string, where?: string) => unknown; write: (data: never) => string }>;

/** Das Format einer Datei unter `content/` (z. B. `paare/tiere` → Paare). */
export function contentFormatOf(path: string): (typeof CONTENT_FORMATS)[keyof typeof CONTENT_FORMATS] | undefined {
  const p = path.replace(/^content\//, '').replace(/\.txt$/, '');
  return (CONTENT_FORMATS as Record<string, (typeof CONTENT_FORMATS)[keyof typeof CONTENT_FORMATS]>)[p] ?? (CONTENT_FORMATS as Record<string, (typeof CONTENT_FORMATS)[keyof typeof CONTENT_FORMATS]>)[p.split('/')[0]!];
}

