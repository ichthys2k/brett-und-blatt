import { Rng } from '../random';
import type { LearnKind } from '../types';
import { calmOnly, derivableCounts, deriveItems, fitToDisplay, LEARN_KINDS, learnItemsOf, type ImageDisplay, type LearnItem, type LearnMappings } from './learnItems';
import { rowIdOf } from './pairs';
import type { AnkiCollection } from './types';

/*
 * Lernstoff nach Fach, Klasse und Thema (#1186): Jeder Lerneintrag bekommt aus Schlagwörtern (`fach::`, `klasse::`, `thema::`,
 * `niveau::g|m|e`), aus dem Stapelnamen (`Mathe 6::01 Brüche::…`) oder – bei den mitgelieferten Paketen – aus einer festen Zuordnung
 * sein Fach, seine Klasse und sein Thema. Gleiches Thema aus mehreren Quellen (offizielles Paket, Anki-Paket, Karteikasten) wird
 * ein Eintrag. Reine Logik: Hub, Druckbögen, `LearnPicker` und der Spieleserver (mitgelieferter Stoff an öffentlichen Tischen) nutzen
 * sie gleich.
 */

/** Eine Sammlung, aus der Stapel gewählt werden können. */
export interface LearnSource {
  key: string;
  /** Überschrift der Gruppe in der Auswahl, z. B. „Anki-Paket: Vokabeln“. */
  group: string;
  col: AnkiCollection;
  /** Gehört die Sammlung zum eigenen Karteikasten? Dann zählt die Partie für den Lernstand (Kennungen `n-…`). */
  own?: boolean;
}

export type LearnLevel = 'g' | 'm' | 'e';
export const LEARN_LEVELS: readonly LearnLevel[] = ['g', 'm', 'e'];

/** Ohne Angabe: Fach bzw. Klasse sind unbekannt. */
export const NO_SUBJECT = 'Ohne Fach';

export interface TopicInfo {
  subject: string;
  /** Klassenstufe als Text („6“), leer ohne Angabe. */
  grade: string;
  /** Anzeigename des Themas ohne Kapitelnummer. */
  topic: string;
  /** Kapitelnummer aus dem Stapelnamen („01“), falls vorhanden. */
  nr?: string;
}

/** Fachnamen in Kleinschrift → Anzeige; auch übliche Kurzformen. */
const SUBJECTS: Record<string, string> = {
  mathe: 'Mathe',
  mathematik: 'Mathe',
  math: 'Mathe',
  deutsch: 'Deutsch',
  englisch: 'Englisch',
  english: 'Englisch',
  französisch: 'Französisch',
  franzoesisch: 'Französisch',
  latein: 'Latein',
  spanisch: 'Spanisch',
  religion: 'Religion',
  reli: 'Religion',
  ethik: 'Ethik',
  bio: 'Biologie',
  biologie: 'Biologie',
  physik: 'Physik',
  chemie: 'Chemie',
  erdkunde: 'Erdkunde',
  geographie: 'Erdkunde',
  geografie: 'Erdkunde',
  geschichte: 'Geschichte',
  gemeinschaftskunde: 'Gemeinschaftskunde',
  gk: 'Gemeinschaftskunde',
  wbs: 'WBS',
  informatik: 'Informatik',
  musik: 'Musik',
  kunst: 'Kunst',
  sport: 'Sport',
  technik: 'Technik',
  nwt: 'NwT',
  allgemeinwissen: 'Allgemeinwissen',
  sachunterricht: 'Sachunterricht',
  politik: 'Politik',
};

/** Fächer der mitgelieferten Pakete nach Pfad; der längste passende Anfang gilt. */
const OFFICIAL_SUBJECTS: Record<string, string> = {
  'mathe/': 'Mathe',
  'biologie/': 'Biologie',
  'englisch/': 'Englisch',
  'physik/': 'Physik',
  'geschichte/': 'Geschichte',
  'erdkunde/': 'Erdkunde',
  'chemie/': 'Chemie',
  'deutsch/': 'Deutsch',
  'latein/': 'Latein',
  'franzoesisch/': 'Französisch',
  'musik/': 'Musik',
  'paare/': 'Mathe',
  'paare/englisch': 'Englisch',
  'paare/tiere': 'Biologie',
  'bibelquiz/': 'Religion',
  'quartett/': 'Allgemeinwissen',
  'quartett/bibel': 'Religion',
  'quartett/geometrie': 'Mathe',
  'kompendium/': 'Allgemeinwissen',
  'klassenspiele/': 'Allgemeinwissen',
  'klostergarten/': 'Biologie',
  'wortspiele/': 'Deutsch',
};

/** Ordner der Lernpakete, deren Notizen Fach, Klasse und Niveau als Schlagwörter tragen; die übrigen mitgelieferten Pakete bleiben als Ganzes ein Thema. */
const TAGGED_FOLDERS = ['mathe', 'physik', 'biologie', 'englisch', 'geschichte', 'erdkunde', 'chemie', 'deutsch', 'latein', 'franzoesisch', 'musik'];

const canonicalSubject = (name: string): string | null => SUBJECTS[name.trim().toLocaleLowerCase('de')] ?? null;
const titleCase = (s: string) => (s ? s[0]!.toLocaleUpperCase('de') + s.slice(1) : s);

/** Werte aller Schlagwörter `name::wert`. Groß- und Kleinschreibung des Namens zählen nicht. */
function tagValues(tags: readonly string[] | undefined, name: string): string[] {
  const out: string[] = [];
  for (const tag of tags ?? []) {
    const m = /^([^:]+)::(.+)$/.exec(tag);
    if (m && m[1]!.toLocaleLowerCase('de') === name) out.push(m[2]!.replace(/_/g, ' ').trim());
  }
  return out;
}

/** Wert des ersten Schlagworts `name::wert`, sonst null. */
const tagValue = (tags: readonly string[] | undefined, name: string): string | null => tagValues(tags, name)[0] ?? null;

/** Klassenstufen aus allen `klasse::`-Schlagwörtern, auch Bereiche („5-6“) und Aufzählungen („5/6“), aufsteigend. */
function tagGrades(tags: readonly string[] | undefined): string[] {
  const out = new Set<number>();
  for (const value of tagValues(tags, 'klasse')) {
    for (const m of value.matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)) {
      const from = Number(m[1]);
      const to = m[2] === undefined ? from : Number(m[2]);
      for (let grade = Math.max(1, from); grade <= Math.min(13, to); grade++) out.add(grade);
    }
  }
  return [...out].sort((a, b) => a - b).map(String);
}

/** Niveaus eines Eintrags aus `niveau::g|m|e` (auch „G-Niveau“ o. Ä.); leer = für alle. */
export function levelsOf(item: Pick<LearnItem, 'tags'>): LearnLevel[] {
  const out = new Set<LearnLevel>();
  for (const tag of item.tags ?? []) {
    const m = /^niveau::\s*([gme])/i.exec(tag);
    if (m) out.add(m[1]!.toLowerCase() as LearnLevel);
  }
  return LEARN_LEVELS.filter((l) => out.has(l));
}

/** „Mathe 6“, „Mathe Klasse 6“, „Klasse 6“ → Name und Klasse. */
function splitGrade(seg: string): { name: string; grade: string } | null {
  const m = /^(.*?)\s*(?:(Klasse|Kl\.)\s*)?(\d{1,2})$/i.exec(seg.trim());
  if (!m) return null;
  const grade = Number(m[3]);
  // Eine Zahl allein („12“) ist noch keine Klassenstufe.
  if (!m[1]!.trim() && !m[2]) return null;
  return grade >= 1 && grade <= 13 ? { name: m[1]!.trim(), grade: String(grade) } : null;
}

/** „01 Brüche“ → Nummer und Name. */
function splitNumber(seg: string): { nr?: string; name: string } {
  const m = /^(\d{1,3})[\s.)_-]+(?!›)(.+)$/.exec(seg.trim());
  return m ? { nr: m[1]!, name: m[2]!.trim() } : { name: seg.trim() };
}

/** Fach, Klasse und Thema eines Eintrags. `sourceKey` wie in `LearnSource` (`bub:<pfad>` für mitgelieferte Pakete). Bei mehreren Klassen die niedrigste. */
export function classifyLearnItem(item: Pick<LearnItem, 'deck' | 'tags'>, sourceKey: string): TopicInfo {
  return classifyLearnItemGrades(item, sourceKey)[0]!;
}

/** Wie `classifyLearnItem`, mit je einem Eintrag für jede Klassenstufe aus den Schlagwörtern. */
function classifyLearnItemGrades(item: Pick<LearnItem, 'deck' | 'tags'>, sourceKey: string): TopicInfo[] {
  const segs = (item.deck ?? '')
    .replace(/^Brett & Blatt::/, '')
    .split('::')
    .map((s) => s.trim())
    .filter(Boolean);
  // Mitgelieferte Pakete bleiben als Ganzes wählbar; nur die Lernpakete der Fächer (`TAGGED_FOLDERS`) sind nach Klasse verschlagwortet. Die Fach- und Klassen-
  // Schlagwörter des Kompendiums (je Frage) würden es sonst in viele kleine Themen zerlegen, die kein Spiel mehr füllen.
  const official = sourceKey.startsWith('bub:');
  const useTags = !official || TAGGED_FOLDERS.some((folder) => sourceKey.startsWith(`bub:${folder}/`));
  // Verschachtelte Schlagwörter (`fach::Mathe::Brüche`): das Fach ist der erste Teil.
  const tagSubject = useTags ? tagValue(item.tags, 'fach')?.split('::')[0]!.trim() : null;
  let subject = tagSubject ? (canonicalSubject(tagSubject) ?? titleCase(tagSubject)) : null;
  const grades = useTags ? tagGrades(item.tags) : [];
  let headGrade = '';
  let topicSeg: string | undefined;
  if (official) {
    const path = sourceKey.slice(4);
    const prefix = Object.keys(OFFICIAL_SUBJECTS)
      .filter((p) => path.startsWith(p))
      .sort((a, b) => b.length - a.length)[0];
    subject ??= prefix ? OFFICIAL_SUBJECTS[prefix]! : null;
    topicSeg = segs[1] ?? segs[0];
    // Kompendium-Fragen tragen ihr Fach selbst; der Bereich bleibt als Herkunft im Namen erkennbar.
    if (path.startsWith('kompendium/') && segs[1]) topicSeg = `Kompendium: ${segs[1]}`;
  } else if (segs.length > 0) {
    const head = splitGrade(segs[0]!);
    const headSubject = canonicalSubject(head ? head.name : segs[0]!);
    if (head && (headSubject || head.name === '')) {
      subject ??= headSubject;
      headGrade = head.grade;
      topicSeg = segs[1];
    } else if (headSubject) {
      subject ??= headSubject;
      topicSeg = segs[1];
    } else {
      topicSeg = segs.slice(0, 2).join(' › ');
    }
  }
  topicSeg ||= tagValue(item.tags, 'thema') ?? segs[0] ?? 'Ohne Thema';
  const { nr, name } = splitNumber(topicSeg);
  return (grades.length > 0 ? grades : [headGrade]).map((grade) => ({ subject: subject ?? NO_SUBJECT, grade, topic: name, ...(nr ? { nr } : {}) }));
}

/** Ein Teil eines Themas aus einer Quelle. */
export interface TopicPart {
  source: LearnSource;
  items: LearnItem[];
}

export interface LearnTopic extends TopicInfo {
  /** Schlüssel für `setPendingLearnChoice` und die Auswahl: `thema:<Fach>|<Klasse>|<Thema>`. */
  key: string;
  parts: TopicPart[];
  /** Niveaus, die im Thema vorkommen. */
  levels: LearnLevel[];
  /** Einträge je Lernart, direkt. */
  direct: Partial<Record<LearnKind, number>>;
  /** Einträge je Lernart nach dem Ableiten, wie Spiele sie bekommen (ohne Stoff nur für ruhige Lernformen). */
  derived: Record<LearnKind, number>;
  notes: number;
  /** Ernstes Thema (`spielform::ruhig`): nur Karteikasten, kein Spiel. */
  calm: boolean;
  /** Enthält Stoff aus dem eigenen Karteikasten (zählt für den Lernstand). */
  own: boolean;
}

const topicKeyOf = (info: TopicInfo) => `thema:${info.subject}|${info.grade}|${info.topic.toLocaleLowerCase('de')}`;

/** Behält Einträge des Niveaus; Einträge ohne Niveau gelten für alle. */
export function filterLevel(items: readonly LearnItem[], level: LearnLevel | null): LearnItem[] {
  if (!level) return [...items];
  return items.filter((item) => {
    const levels = levelsOf(item);
    return levels.length === 0 || levels.includes(level);
  });
}

/** Kennung einer Notiz aus einem mitgelieferten Paket; sie bleibt beim Übernehmen in den Karteikasten erhalten. */
const isOfficialGuid = (guid: string | undefined): guid is string => guid?.startsWith('bub:') === true;

/**
 * Die Quelle ohne übernommene Karten aus mitgelieferten Paketen, zum Zählen neben dem Themenverzeichnis: Dort sind sie schon
 * enthalten. Die gespeicherte Sammlung bleibt, wie sie ist.
 */
export const withoutOfficialCopies = (source: LearnSource): LearnSource => ({ ...source, col: { ...source.col, notes: source.col.notes.filter((n) => !isOfficialGuid(n.guid)) } });

/** Alle Themen aller Quellen, sortiert nach Fach, Klasse, Kapitelnummer und Name. */
export function learnTopics(sources: readonly LearnSource[], mappings: LearnMappings, level: LearnLevel | null = null, { counts = true }: { counts?: boolean } = {}): LearnTopic[] {
  const byKey = new Map<string, { info: TopicInfo; parts: Map<LearnSource, LearnItem[]> }>();
  // Übernommene Karten liegen doppelt vor (Karteikasten und Paket): Je Thema zählt die erste Quelle, der Karteikasten steht vorn.
  const firstSource = new Map<string, LearnSource>();
  for (const source of sources) {
    const guids = new Map(source.col.notes.map((n) => [n.id, n.guid]));
    for (const item of filterLevel(learnItemsOf(source.col, undefined, mappings), level)) {
      for (const info of classifyLearnItemGrades(item, source.key)) {
        const key = topicKeyOf(info);
        let entry = byKey.get(key);
        if (!entry) byKey.set(key, (entry = { info, parts: new Map() }));
        else if (!entry.info.nr && info.nr) entry.info = { ...entry.info, nr: info.nr };
        const list = entry.parts.get(source) ?? [];
        // Die Quelle bleibt auch ohne eigene Einträge genannt (Herkunft, Verweise).
        entry.parts.set(source, list);
        const guid = item.noteId === undefined ? undefined : guids.get(item.noteId);
        if (isOfficialGuid(guid)) {
          const copy = `${key} ${guid}`;
          const first = firstSource.get(copy);
          if (first && first !== source) continue;
          firstSource.set(copy, source);
        }
        list.push(item);
      }
    }
  }
  const rng = Rng.fromSeed('themen', 'lern');
  const out: LearnTopic[] = [];
  for (const [key, { info, parts }] of byKey) {
    const all = [...parts.values()].flat();
    const direct: Partial<Record<LearnKind, number>> = {};
    for (const item of all) direct[item.kind] = (direct[item.kind] ?? 0) + 1;
    const levels = new Set(all.flatMap(levelsOf));
    out.push({
      ...info,
      key,
      parts: [...parts].map(([source, items]) => ({ source, items })),
      levels: LEARN_LEVELS.filter((l) => levels.has(l)),
      direct,
      // Die Ableitung ist teuer; die Stoffauswahl im Spiel braucht sie nicht.
      derived: counts ? derivableCounts(all.filter((i) => !calmOnly(i)), rng) : (Object.fromEntries(LEARN_KINDS.map((k) => [k, 0])) as Record<LearnKind, number>),
      notes: all.length,
      calm: all.length > 0 && all.every(calmOnly),
      own: [...parts.keys()].some((s) => s.own),
    });
  }
  return out.sort(compareTopics);
}

const gradeRank = (g: string) => (g ? Number(g) : 99);

/** Reihenfolge der Themen: Fach (ohne Fach zuletzt), Klasse, Kapitelnummer, Name. */
export const compareTopics = (a: TopicInfo, b: TopicInfo): number =>
  (a.subject === NO_SUBJECT ? 1 : 0) - (b.subject === NO_SUBJECT ? 1 : 0) ||
  a.subject.localeCompare(b.subject, 'de') ||
  gradeRank(a.grade) - gradeRank(b.grade) ||
  (a.nr ? Number(a.nr) : 999) - (b.nr ? Number(b.nr) : 999) ||
  a.topic.localeCompare(b.topic, 'de');

/** Überschrift eines Themas mit Fach und Klasse, z. B. „Mathe · Klasse 6“. */
export const topicGroup = (t: Pick<TopicInfo, 'subject' | 'grade'>): string => (t.grade ? `${t.subject} · Klasse ${t.grade}` : t.subject);

/** Name mit Kapitelnummer, z. B. „01 Brüche“. */
export const topicLabel = (t: Pick<TopicInfo, 'topic' | 'nr'>): string => (t.nr ? `${t.nr} ${t.topic}` : t.topic);

/** Quellen eines Themas in Worten, z. B. „Offizielles Paket · Anki-Paket: Mathe 6“. */
export function topicSources(t: Pick<LearnTopic, 'parts'>): string[] {
  return [...new Set(t.parts.map(({ source }) => (source.own ? 'Dein Karteikasten' : source.key.startsWith('bub:') ? 'Offizielles Paket' : source.group)))];
}

const lastSegment = (name: string) => name.split(/::| › /).pop()!;

/**
 * Lerneinträge eines Themas in der Lernart `kind`, über alle Quellen. Ohne Kategorie bekommt ein Eintrag den Namen seines Unterstapels
 * (daraus bildet das Wissensrad seine Kategorien); aus dem eigenen Karteikasten tragen die Einträge die Kennung der Karteikarte (für den
 * Lernstand). Kennungen bleiben über die Quellen hinweg eindeutig.
 */
export function topicChoiceItems(topic: Pick<LearnTopic, 'parts' | 'topic'>, kind: LearnKind, rng: Rng, options: ImageDisplay = {}): LearnItem[] {
  const seen = new Map<string, number>();
  const out: LearnItem[] = [];
  for (const { source, items } of topic.parts) {
    // Ernste Themen (`spielform::ruhig`) gehen nie in ein Spiel, nur in den Karteikasten.
    const base = items.filter((item) => !calmOnly(item)).map((item) => {
      if (item.category || !item.deck) return item;
      const sub = lastSegment(item.deck);
      return sub.toLocaleLowerCase('de').includes(topic.topic.toLocaleLowerCase('de')) ? item : { ...item, category: sub };
    });
    for (const item of deriveItems(fitToDisplay(base, options), kind, rng)) {
      let id = source.own && item.noteId !== undefined ? rowIdOf(item.noteId) : item.id.replace(/\s+/g, '_').slice(0, 60);
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      if (n > 0) id = `${id}~${n}`;
      out.push({ ...item, id });
    }
  }
  return out;
}

// ---------------------------------------------------------------- Themenverzeichnis der offiziellen Pakete

/** Was ein Spiel von Bildern zeigt, in drei Stufen (nur davon hängt die Anzahl der Einträge ab). */
export const DISPLAY_VARIANTS = { keine: {}, figuren: { images: true }, alle: { images: 'files' } } as const satisfies Record<string, ImageDisplay>;
export type DisplayVariant = keyof typeof DISPLAY_VARIANTS;
export const displayVariant = (display: ImageDisplay): DisplayVariant => (display.images === 'files' ? 'alle' : display.images ? 'figuren' : 'keine');

/** Ein Thema im vorab gebauten Verzeichnis (`inhalte/themen.json`): Name, Umfang und in welchen Paketen es steht. */
/** Was die Themenliste je Thema zeigt, ohne ein Paket zu laden. */
export type CatalogStats = Pick<LearnTopic, 'levels' | 'direct' | 'notes' | 'calm'>;

export interface CatalogTopic extends TopicInfo, CatalogStats {
  /** Dasselbe mit Niveaufilter; `null`: mit diesem Niveau fällt das Thema weg. Fehlt es, ändert der Filter nichts. */
  byLevel?: Partial<Record<LearnLevel, CatalogStats | null>>;
  key: string;
  /** Pfade der Pakete (`inhalte/<pfad>.txt`). */
  packs: string[];
  /** Einträge je Lernart, wie ein Spiel sie bekäme; fehlt eine Lernart, sind es keine. */
  counts: Record<DisplayVariant, Partial<Record<LearnKind, number>>>;
}

/** Baut das Verzeichnis aus den offiziellen Paketen (Schlüssel `bub:<pfad>`); läuft beim Bauen der Web-App. */
export function buildTopicCatalog(sources: readonly LearnSource[]): CatalogTopic[] {
  const statsOf = ({ levels, direct, notes, calm }: LearnTopic): CatalogStats => ({ levels, direct, notes, calm });
  const filtered = LEARN_LEVELS.map((level) => [level, new Map(learnTopics(sources, {}, level, { counts: false }).map((t) => [t.key, statsOf(t)]))] as const);
  return learnTopics(sources, {}, null, { counts: false }).map((topic) => {
    const counts = Object.fromEntries(
      Object.entries(DISPLAY_VARIANTS).map(([variant, display]) => {
        const perKind = LEARN_KINDS.map((kind) => [kind, topicChoiceItems(topic, kind, Rng.fromSeed('auswahl', 'lern'), display).length] as const);
        return [variant, Object.fromEntries(perKind.filter(([, n]) => n > 0))];
      }),
    ) as CatalogTopic['counts'];
    return {
      key: topic.key,
      subject: topic.subject,
      grade: topic.grade,
      topic: topic.topic,
      ...(topic.nr ? { nr: topic.nr } : {}),
      packs: topic.parts.map(({ source }) => source.key.replace(/^bub:/, '')),
      counts,
      ...statsOf(topic),
      // Nur Themen mit Niveau-Angaben ändern sich durch den Filter.
      ...(topic.levels.length > 0 ? { byLevel: Object.fromEntries(filtered.map(([level, byKey]) => [level, byKey.get(topic.key) ?? null])) } : {}),
    };
  });
}
