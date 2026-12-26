import {
  collectionFromStored,
  deriveItems,
  encodeLearnOption,
  encodeLearnRef,
  learnItemsOf,
  learnOptionSummary,
  LEARN_KIND_LABELS,
  LEARN_OPTION_ID,
  fitToDisplay,
  type ImageDisplay,
  calmOnly,
  rowIdOf,
  Rng,
  type AnkiCollection,
  type LearnItem,
  type LearnKind,
  type LearnMappings,
  type LearnSource,
} from '@brett-und-blatt/engine';
import { CLASS_LEVELS, classLevelName, type ClassLevel } from '@brett-und-blatt/engine/raetsel/levels';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadClassRiddles, setClassLevel, useClassLevel } from '../classLevel';
import { displayVariant, learnTopics, topicChoiceItems, topicGroup, topicLabel, withoutOfficialCopies, type CatalogTopic } from './learnTopics';
import { OfficialOnlyNote, useOwnContentLocked } from './ownContent';
import { LIBRARY_KEY } from './PackPicker';

/*
 * Auswahl eigenen Lernstoffs in Einrichtung und Lobby (Lernen-Hub #793): ein Stapel aus der eigenen Sammlung, aus einem importierten
 * Anki-Paket oder aus den offiziellen Paketen. Die Lernschicht leitet ihn in die Lernart des Spiels ab (z. B. Paare → Auswahlfragen
 * mit Falschantworten aus dem Stapel), gemischt kommt er als Wert der verborgenen Option `lern` in die Partie. Online geht der Wert an
 * den Server; zurück kommt nur die Kurzform (Name und Anzahl), die hier angezeigt wird. An öffentlichen Tischen stehen nur die
 * offiziellen Themen zur Wahl, und es geht nur ein Verweis an den Server (`encodeLearnRef`), der den Stoff selbst einsetzt.
 */

export type { LearnSource };

let extraSources: (() => Promise<LearnSource[]>) | null = null;

/** Gemerkte Zuordnungen „Was ist was?“ je Notiztyp (Kennung → Lernart und Felder), auf diesem Gerät. */
export const LEARN_MAPPING_KEY = 'brett-und-blatt:lernzuordnung';

export function loadLearnMappings(): LearnMappings {
  try {
    const value = JSON.parse(window.localStorage.getItem(LEARN_MAPPING_KEY) ?? '{}') as unknown;
    return value && typeof value === 'object' ? (value as LearnMappings) : {};
  } catch {
    return {};
  }
}

export function saveLearnMappings(mappings: LearnMappings): void {
  try {
    window.localStorage.setItem(LEARN_MAPPING_KEY, JSON.stringify(mappings));
  } catch {
    // ohne Speicher gilt die Zuordnung nur bis zum Neuladen
  }
}

/** Vom Hub („Spielen“) vorgemerktes Thema: Die nächste Auswahl wählt es selbst (Schlüssel `thema:<Fach>|<Klasse>|<Thema>`, #1186). */
const PENDING_KEY = 'brett-und-blatt:lernwahl';

export function setPendingLearnChoice(key: string | null): void {
  try {
    if (key) window.sessionStorage.setItem(PENDING_KEY, key);
    else window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ohne Speicher muss man den Stapel in der Einrichtung selbst wählen
  }
}

/** Ist vom Hub oder von der Klasse Stoff vorgemerkt? Dann greifen die Rätsel nach Klassenstufe nicht. */
function takesPending(): boolean {
  return takePendingLearnChoice() !== null;
}

function takePendingLearnChoice(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

/** Die offiziellen Pakete: erst nur das vorab gebaute Themenverzeichnis, die Pakete selbst erst für das gewählte Thema. */
export interface LearnCatalog {
  /** Wirft, wenn das Verzeichnis nicht zu laden ist. */
  topics(): Promise<CatalogTopic[]>;
  /** Die Pakete eines Themas; wirft, wenn eines fehlt – nie still mit einem Teil weiterspielen. */
  packs(pfade: readonly string[]): Promise<LearnSource[]>;
}

let catalog: LearnCatalog | null = null;

export function setLearnCatalog(next: LearnCatalog | null): void {
  catalog = next;
}

/** Die Web-App meldet hier weitere Quellen an: importierte Anki-Pakete (IndexedDB). */
export function setLearnSources(source: (() => Promise<LearnSource[]>) | null): void {
  extraSources = source;
}

function ownSource(): LearnSource[] {
  try {
    const col = collectionFromStored(JSON.parse(window.localStorage.getItem(LIBRARY_KEY) ?? 'null'));
    return [{ key: 'own', group: 'Eigene Sammlung', col, own: true }];
  } catch {
    return [];
  }
}

interface Choice {
  key: string;
  group: string;
  label: string;
  /** Name in der Partie („Brüche“). */
  name: string;
  /** Einträge aus den Quellen auf dem Gerät. */
  items: LearnItem[];
  kind: LearnKind;
  /** So viele Einträge hat das Thema samt offiziellen Paketen. */
  count: number;
  /** Offizielle Pakete, die beim Wählen geladen werden. */
  packs?: string[];
}

const lastSegment = (name: string) => name.split(/::| › /).pop()!;

/**
 * Lerneinträge eines Stapels in der Lernart `kind`. Ohne Kategorie bekommt ein Eintrag den Namen seines Unterstapels (das Wissensrad
 * bildet daraus seine Kategorien); aus dem eigenen Karteikasten tragen die Einträge die Kennung der Karteikarte (für den Lernstand).
 */
export function learnChoiceItems(source: LearnSource, deckId: number, kind: LearnKind, rng: Rng, mappings: LearnMappings = loadLearnMappings(), display: ImageDisplay = {}): LearnItem[] {
  const deck = source.col.decks.find((d) => d.id === deckId);
  const base = learnItemsOf(source.col, [deckId], mappings)
    .filter((item) => !calmOnly(item))
    .map((item) => (item.category || !item.deck || item.deck === deck?.name ? item : { ...item, category: lastSegment(item.deck) }));
  const derived = deriveItems(fitToDisplay(base, display), kind, rng);
  const seen = new Map<string, number>();
  return derived.map((item) => {
    let id = source.own && item.noteId !== undefined ? rowIdOf(item.noteId) : item.id.replace(/\s+/g, '_').slice(0, 60);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n > 0) id = `${id}~${n}`;
    return { ...item, id };
  });
}

/** Auswahl nach Themen (#1186): gleiches Thema aus allen Quellen zusammen, gruppiert nach Fach und Klasse. */
function choicesOf(sources: readonly LearnSource[], kinds: readonly LearnKind[], min: number, display: ImageDisplay): Choice[] {
  const rng = Rng.fromSeed('auswahl', 'lern');
  const out: Choice[] = [];
  for (const topic of learnTopics(sources, loadLearnMappings(), null, { counts: false })) {
    // Nimmt das Spiel mehrere Lernarten, gilt die mit den meisten Einträgen.
    const [kind, items] = kinds.map((k) => [k, topicChoiceItems(topic, k, rng, display)] as const).sort((a, b) => b[1].length - a[1].length)[0]!;
    out.push({ key: topic.key, group: topicGroup(topic), label: topicLabel(topic), name: topic.topic, items, kind, count: items.length });
  }
  return out.filter((c) => c.items.length >= min);
}

/** Die Themen auf dem Gerät, ergänzt um die offiziellen aus dem Verzeichnis; nur solche mit genug Einträgen, nach Fach, Klasse und Kapitel. */
export function mergedChoices(sources: readonly LearnSource[], official: readonly CatalogTopic[], kinds: readonly LearnKind[], min: number, display: ImageDisplay): Choice[] {
  const byKey = new Map(choicesOf(sources, kinds, 0, display).map((c) => [c.key, c]));
  const variant = displayVariant(display);
  // Neben dem offiziellen Thema zählen übernommene Karten nicht noch einmal.
  const added = new Map(choicesOf(sources.map(withoutOfficialCopies), kinds, 0, display).map((c) => [c.key, c]));
  for (const topic of official) {
    const counts = topic.counts[variant];
    const local = byKey.get(topic.key);
    const extra = added.get(topic.key);
    const total = (k: LearnKind) => (counts[k] ?? 0) + (extra && extra.kind === k ? extra.items.length : 0);
    const kind = [...kinds].sort((a, b) => total(b) - total(a))[0]!;
    if (total(kind) === 0) continue;
    byKey.set(topic.key, { key: topic.key, group: topicGroup(topic), label: topicLabel(topic), name: topic.topic, items: local?.items ?? [], kind, count: total(kind), packs: topic.packs });
  }
  const order = [...official.map((t) => t.key)];
  const rank = (key: string) => {
    const i = order.indexOf(key);
    return i < 0 ? order.length : i;
  };
  return [...byKey.values()].filter((c) => c.count >= min).sort((a, b) => a.group.localeCompare(b.group, 'de', { numeric: true }) || rank(a.key) - rank(b.key));
}

/**
 * Vorgemerkt ist eine ganze Quelle (Aufgabe der Klasse, #1178, Schlüssel z. B. `apkg:<id>`): Dann gilt nur ihr Stoff, nicht mit anderen
 * Quellen zum selben Thema gemischt – das größte Thema dieser Quelle.
 */
function sourceChoice(sources: readonly LearnSource[], kinds: readonly LearnKind[], min: number, pending: string, display: ImageDisplay): Choice | undefined {
  const source = sources.find((s) => s.key === pending);
  return source ? choicesOf([source], kinds, min, display).sort((a, b) => b.items.length - a.items.length)[0] : undefined;
}

/**
 * Der vorgemerkte Stapel: genau der Schlüssel `<Quelle>:<Stapel-id>`, sonst bei einem Schlüssel nur mit Quelle (z. B. `apkg:<id>`, von einer
 * Aufgabe der Klasse, #1178) der größte Stapel dieser Quelle.
 */
export function pendingChoice<T extends { key: string; items: readonly unknown[] }>(choices: readonly T[], pending: string): T | undefined {
  return choices.find((c) => c.key === pending) ?? [...choices.filter((c) => c.key.startsWith(`${pending}:`))].sort((a, b) => b.items.length - a.items.length)[0];
}

/**
 * Hinweis, wenn ein Stapel mehr Einträge hat, als in die Option passen (`LEARN_ENTRIES_MAX`, `LEARN_OPTION_MAX`, #1177): Es spielt eine zufällige
 * Auswahl. `null`, wenn alles verwendet wird oder die Gesamtzahl unbekannt ist.
 */
export function learnSampleNote(total: number | null, used: number): string | null {
  if (total === null || total <= used) return null;
  return `Zufällige Auswahl: ${used} von ${total}. Für eine bestimmte Auswahl einen Unterstapel wählen.`;
}

/** So lange zeigt die Auswahl höchstens „wird geladen“, wenn der Server das Thema einsetzt. */
const SERVER_WAIT_MS = 15_000;

/** Auswahl des Lernstoffs; an öffentlichen Tischen nur aus den mitgelieferten Themen. */
export function LearnPicker(props: Omit<Parameters<typeof LearnPickerForm>[0], 'officialOnly'>) {
  const officialOnly = useOwnContentLocked();
  // Beim Wechsel zwischen öffentlich und privat neu aufbauen: andere Quellen, anderer Weg.
  return <LearnPickerForm key={officialOnly ? 'offiziell' : 'alle'} {...props} officialOnly={officialOnly} />;
}

function LearnPickerForm({
  officialOnly,
  options,
  setOption,
  kind,
  min,
  images = false,
  emojis = false,
  optionId = LEARN_OPTION_ID,
  arrange,
  classRiddles = 'offer',
}: {
  /** Ordnet die gemischten Einträge vor dem Kürzen auf die Länge der Option (z. B. volle Kategorien nach vorn). */
  arrange?: (items: LearnItem[]) => LearnItem[];
  /** Nur mitgelieferte Themen; der Server setzt den Stoff ein. */
  officialOnly: boolean;
  /** Unter welcher Option der Stoff in die Partie geht (Quiz-Hülle um Spiele mit eigenem `lern`). */
  optionId?: string;
  options: Record<string, string>;
  setOption: (id: string, value: string) => void;
  kind: LearnKind | readonly LearnKind[];
  min: number;
  /**
   * Was das Spiel vom Bild einer Auswahlfrage zeigt (`ImageDisplay`): Fragen mit einem Bild, das es nicht zeigen kann, fallen weg;
   * Emoji wandern sonst in den Fragetext.
   */
  images?: ImageDisplay['images'];
  emojis?: boolean;
  /**
   * Rätsel nach Klassenstufe (nur Auswahlfragen): `offer` bietet sie an, `auto` wählt sie ohne eigenen Stoff gleich für die auf dem
   * Gerät gemerkte Stufe, `off` lässt sie weg (Spiele mit festem Thema).
   */
  classRiddles?: 'offer' | 'auto' | 'off';
}) {
  const kinds: readonly LearnKind[] = typeof kind === 'string' ? [kind] : kind;
  const kindsKey = kinds.join(',');
  const [sources, setSources] = useState<LearnSource[]>(() => (officialOnly ? [] : ownSource()));
  useEffect(() => {
    if (!extraSources || officialOnly) return;
    let cancelled = false;
    extraSources().then(
      (list) => !cancelled && setSources((prev) => [...prev.filter((s) => s.own), ...list]),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [officialOnly]);
  const [official, setOfficial] = useState<CatalogTopic[]>([]);
  const [officialState, setOfficialState] = useState<'loading' | 'ready' | 'failed'>(() => (catalog ? 'loading' : 'ready'));
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!catalog) return;
    let cancelled = false;
    setOfficialState('loading');
    catalog.topics().then(
      (list) => {
        if (cancelled) return;
        setOfficial(list);
        setOfficialState('ready');
      },
      () => !cancelled && setOfficialState('failed'),
    );
    return () => {
      cancelled = true;
    };
  }, [round]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const choices = useMemo(() => mergedChoices(sources, official, kinds, min, { images, emojis }), [sources, official, kindsKey, min, images, emojis]);
  const groups = [...new Set(choices.map((c) => c.group))];
  const summary = learnOptionSummary(options[optionId]);
  const label = LEARN_KIND_LABELS[kinds[0]!];
  /** Wie viele Einträge der gewählte Stapel hat (für den Hinweis auf die zufällige Auswahl). */
  const [chosenTotal, setChosenTotal] = useState<{ name: string; total: number } | null>(null);
  const [loadingTopic, setLoadingTopic] = useState<string | null>(null);
  const [failedTopic, setFailedTopic] = useState<Choice | null>(null);
  /** Nur die zuletzt angeforderte Wahl zählt. */
  const request = useRef(0);
  const use = (choice: Choice, items: LearnItem[]) => {
    const rng = Rng.fromSeed(String(Math.random()), 'mischen');
    setChosenTotal({ name: choice.name, total: items.length });
    const mixed = rng.shuffle(items);
    setOption(optionId, encodeLearnOption({ name: choice.name, kind: choice.kind, items: (arrange ? arrange(mixed) : mixed) as never }));
  };
  const choose = (choice: Choice) => {
    const mine = ++request.current;
    setFailedTopic(null);
    if (officialOnly) {
      // Die Anzahl der Einträge kennt das Verzeichnis; gemischt und gekürzt wird auf dem Server.
      setChosenTotal({ name: choice.name, total: choice.count });
      // Dasselbe Thema noch einmal wird nur neu gemischt; daran ändert sich in der Anzeige nichts.
      setLoadingTopic(summary && choice.name.startsWith(summary.name) ? null : choice.name);
      setOption(optionId, encodeLearnRef({ topic: choice.key, kind: choice.kind, display: { images, emojis } }));
      return;
    }
    if (!choice.packs || !catalog) {
      setLoadingTopic(null);
      use(choice, choice.items);
      return;
    }
    setLoadingTopic(choice.name);
    catalog.packs(choice.packs).then(
      (packs) => {
        if (mine !== request.current) return;
        const topic = learnTopics([...sources, ...packs], loadLearnMappings(), null, { counts: false }).find((t) => t.key === choice.key);
        setLoadingTopic(null);
        if (topic) use(choice, topicChoiceItems(topic, choice.kind, Rng.fromSeed('auswahl', 'lern'), { images, emojis }));
        else setFailedTopic(choice);
      },
      () => {
        if (mine !== request.current) return;
        setLoadingTopic(null);
        setFailedTopic(choice);
      },
    );
  };
  // Der Server hat das Thema eingesetzt (oder abgelehnt, dann steht seine Meldung in der Lobby).
  const current = options[optionId];
  useEffect(() => {
    if (officialOnly) setLoadingTopic(null);
  }, [officialOnly, current]);
  useEffect(() => {
    if (!officialOnly || !loadingTopic) return;
    const timer = window.setTimeout(() => setLoadingTopic(null), SERVER_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [officialOnly, loadingTopic]);
  const sampleNote = summary ? learnSampleNote(chosenTotal && chosenTotal.name.startsWith(summary.name) ? chosenTotal.total : null, summary.count) : null;
  const gradeable = classRiddles !== 'off' && kinds.includes('choice');
  const level = useClassLevel();
  /** „Nicht verwenden“ gilt, solange diese Einrichtung offen ist. */
  const declined = useRef(false);
  const pickLevel = (next: ClassLevel) => {
    const mine = ++request.current;
    declined.current = false;
    setClassLevel(next);
    setFailedTopic(null);
    setLoadingTopic(null);
    void loadClassRiddles(next).then((items) => {
      if (mine !== request.current) return;
      const name = `Rätsel ${classLevelName(next)}`;
      const fitted = fitToDisplay(items, { images, emojis });
      use({ key: `raetsel:${next}`, group: '', label: name, name, items: fitted, kind: 'choice', count: fitted.length }, fitted);
    });
  };
  useEffect(() => {
    if (!gradeable || classRiddles !== 'auto' || declined.current || level === null || options[optionId] || takesPending()) return;
    pickLevel(level);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradeable, classRiddles, level, options[optionId]]);
  // Vom Hub vorgemerkt: sobald der Stapel in der Liste steht, ist er gewählt.
  useEffect(() => {
    const pending = takePendingLearnChoice();
    // Ein Thema kann auch offizielle Teile haben: erst wählen, wenn das Verzeichnis da ist.
    if (pending?.startsWith('thema:') && officialState === 'loading') return;
    const choice = pending ? (pendingChoice(choices, pending) ?? sourceChoice(sources, kinds, min, pending, { images, emojis })) : undefined;
    if (choice) {
      setPendingLearnChoice(null);
      choose(choice);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choices, officialState]);
  return (
    <fieldset className="space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm">{officialOnly ? 'Lernstoff' : 'Eigener Lernstoff'}</legend>
      {officialOnly && <OfficialOnlyNote />}
      {summary && (
        <p className="flex items-center justify-between gap-2 text-sm">
          <span>
            Es spielt: <strong>{summary.name}</strong> ({summary.count} {summary.count === 1 ? LEARN_KIND_LABELS[summary.kind].one : LEARN_KIND_LABELS[summary.kind].many})
          </span>
          <button type="button" className="text-muted underline" onClick={() => {
              declined.current = true;
              request.current += 1;
              setOption(optionId, '');
            }}
          >
            Nicht verwenden
          </button>
        </p>
      )}
      {sampleNote && <p className="text-sm text-muted">{sampleNote}</p>}
      {officialState === 'loading' && <p className="text-sm text-muted" role="status">Themen werden geladen …</p>}
      {officialState === 'failed' && (
        <p className="text-sm" role="alert">
          Die offiziellen Themen ließen sich nicht laden.{' '}
          <button type="button" className="underline" onClick={() => setRound((r) => r + 1)}>
            Erneut versuchen
          </button>
        </p>
      )}
      {loadingTopic && <p className="text-sm text-muted" role="status">„{loadingTopic}“ wird geladen …</p>}
      {failedTopic && (
        <p className="text-sm" role="alert">
          „{failedTopic.name}“ ließ sich nicht laden.{' '}
          <button type="button" className="underline" onClick={() => choose(failedTopic)}>
            Erneut versuchen
          </button>
        </p>
      )}
      {gradeable && (
        <select
          className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
          aria-label="Rätsel nach Klassenstufe wählen"
          data-class-select
          value=""
          onChange={(event) => {
            if (event.target.value !== '') pickLevel(Number(event.target.value) as ClassLevel);
          }}
        >
          <option value="">{level === null ? 'In welcher Klasse bist du?' : `Rätsel für eine andere Stufe (gemerkt: ${classLevelName(level)}) …`}</option>
          {CLASS_LEVELS.map((value) => (
            <option key={value} value={value}>
              Rätsel {classLevelName(value)}
            </option>
          ))}
        </select>
      )}
      {choices.length > 0 ? (
        <select
          className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
          aria-label={officialOnly ? 'Mitgeliefertes Thema wählen' : 'Thema mit eigenem Lernstoff wählen'}
          value=""
          onChange={(event) => {
            const choice = choices.find((c) => c.key === event.target.value);
            if (choice) choose(choice);
          }}
        >
          <option value="">{summary ? 'Anderes Thema wählen …' : 'Thema wählen …'}</option>
          {groups.map((group) => (
            <optgroup key={group} label={group}>
              {choices
                .filter((c) => c.group === group)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label} ({c.count} {c.count === 1 ? LEARN_KIND_LABELS[c.kind].one : LEARN_KIND_LABELS[c.kind].many})
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      ) : officialState !== 'ready' ? null : (
        <p className="text-sm text-muted">
          Noch kein Thema mit mindestens {min} {label.many}. Paare, Lückentexte und Begriffe werden dafür passend umgewandelt.
        </p>
      )}
      <a className="text-sm underline" href="#/lernen">
        Lernstoff verwalten
      </a>
    </fieldset>
  );
}
