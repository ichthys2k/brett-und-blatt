import {
  collectionFromStored,
  deriveItems,
  encodeLearnOption,
  learnItemsOf,
  learnOptionSummary,
  LEARN_KIND_LABELS,
  LEARN_OPTION_ID,
  rowIdOf,
  Rng,
  type AnkiCollection,
  type LearnItem,
  type LearnKind,
  type LearnMappings,
} from '@brett-und-blatt/engine';
import { useEffect, useMemo, useState } from 'react';
import { LIBRARY_KEY } from './PackPicker';

/*
 * Auswahl eigenen Lernstoffs in Einrichtung und Lobby (Lernen-Hub #793): ein Stapel aus der eigenen Sammlung, aus einem importierten
 * Anki-Paket oder aus den offiziellen Paketen. Die Lernschicht leitet ihn in die Lernart des Spiels ab (z. B. Paare → Auswahlfragen
 * mit Falschantworten aus dem Stapel), gemischt kommt er als Wert der verborgenen Option `lern` in die Partie. Online geht der Wert an
 * den Server; zurück kommt nur die Kurzform (Name und Anzahl), die hier angezeigt wird.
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

/** Vom Hub („Spielen“) vorgemerkter Stapel: Die nächste Auswahl wählt ihn selbst (Schlüssel `<Quelle>:<Stapel-id>`). */
const PENDING_KEY = 'brett-und-blatt:lernwahl';

export function setPendingLearnChoice(key: string | null): void {
  try {
    if (key) window.sessionStorage.setItem(PENDING_KEY, key);
    else window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ohne Speicher muss man den Stapel in der Einrichtung selbst wählen
  }
}

function takePendingLearnChoice(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

/** Die Web-App meldet hier weitere Quellen an: importierte Anki-Pakete (IndexedDB) und die offiziellen Pakete. */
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
  items: LearnItem[];
  kind: LearnKind;
}

const lastSegment = (name: string) => name.split(/::| › /).pop()!;

/**
 * Lerneinträge eines Stapels in der Lernart `kind`. Ohne Kategorie bekommt ein Eintrag den Namen seines Unterstapels (das Wissensrad
 * bildet daraus seine Kategorien); aus dem eigenen Karteikasten tragen die Einträge die Kennung der Karteikarte (für den Lernstand).
 */
export function learnChoiceItems(source: LearnSource, deckId: number, kind: LearnKind, rng: Rng, mappings: LearnMappings = loadLearnMappings()): LearnItem[] {
  const deck = source.col.decks.find((d) => d.id === deckId);
  const base = learnItemsOf(source.col, [deckId], mappings).map((item) => (item.category || !item.deck || item.deck === deck?.name ? item : { ...item, category: lastSegment(item.deck) }));
  const derived = deriveItems(base, kind, rng);
  const seen = new Map<string, number>();
  return derived.map((item) => {
    let id = source.own && item.noteId !== undefined ? rowIdOf(item.noteId) : item.id.replace(/\s+/g, '_').slice(0, 60);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n > 0) id = `${id}~${n}`;
    return { ...item, id };
  });
}

function choicesOf(sources: readonly LearnSource[], kinds: readonly LearnKind[], min: number): Choice[] {
  const rng = Rng.fromSeed('auswahl', 'lern');
  const mappings = loadLearnMappings();
  const out: Choice[] = [];
  for (const source of sources) {
    for (const deck of source.col.decks) {
      if (deck.id === 1 && !source.col.notes.some((n) => n.did === 1)) continue;
      // Nimmt das Spiel mehrere Lernarten, gilt die mit den meisten Einträgen.
      const [kind, items] = kinds.map((k) => [k, learnChoiceItems(source, deck.id, k, rng, mappings)] as const).sort((a, b) => b[1].length - a[1].length)[0]!;
      if (items.length >= min) out.push({ key: `${source.key}:${deck.id}`, group: source.group, label: deck.name.replace(/^Brett & Blatt::/, '').replace(/::/g, ' › '), items, kind });
    }
  }
  return out;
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

export function LearnPicker({ options, setOption, kind, min }: { options: Record<string, string>; setOption: (id: string, value: string) => void; kind: LearnKind | readonly LearnKind[]; min: number }) {
  const kinds: readonly LearnKind[] = typeof kind === 'string' ? [kind] : kind;
  const kindsKey = kinds.join(',');
  const [sources, setSources] = useState<LearnSource[]>(() => ownSource());
  useEffect(() => {
    if (!extraSources) return;
    let cancelled = false;
    extraSources().then(
      (list) => !cancelled && setSources((prev) => [...prev.filter((s) => s.own), ...list]),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const choices = useMemo(() => choicesOf(sources, kinds, min), [sources, kindsKey, min]);
  const groups = [...new Set(choices.map((c) => c.group))];
  const summary = learnOptionSummary(options[LEARN_OPTION_ID]);
  const label = LEARN_KIND_LABELS[kinds[0]!];
  /** Wie viele Einträge der gewählte Stapel hat (für den Hinweis auf die zufällige Auswahl). */
  const [chosenTotal, setChosenTotal] = useState<{ name: string; total: number } | null>(null);
  const choose = (choice: Choice) => {
    const rng = Rng.fromSeed(String(Math.random()), 'mischen');
    const name = lastSegment(choice.label);
    setChosenTotal({ name, total: choice.items.length });
    setOption(LEARN_OPTION_ID, encodeLearnOption({ name, kind: choice.kind, items: rng.shuffle(choice.items) as never }));
  };
  const sampleNote = summary ? learnSampleNote(chosenTotal && chosenTotal.name.startsWith(summary.name) ? chosenTotal.total : null, summary.count) : null;
  // Vom Hub vorgemerkt: sobald der Stapel in der Liste steht, ist er gewählt.
  useEffect(() => {
    const pending = takePendingLearnChoice();
    const choice = pending ? pendingChoice(choices, pending) : undefined;
    if (choice) {
      setPendingLearnChoice(null);
      choose(choice);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choices]);
  return (
    <fieldset className="space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm">Eigener Lernstoff</legend>
      {summary && (
        <p className="flex items-center justify-between gap-2 text-sm">
          <span>
            Es spielt: <strong>{summary.name}</strong> ({summary.count} {summary.count === 1 ? LEARN_KIND_LABELS[summary.kind].one : LEARN_KIND_LABELS[summary.kind].many})
          </span>
          <button type="button" className="text-muted underline" onClick={() => setOption(LEARN_OPTION_ID, '')}>
            Nicht verwenden
          </button>
        </p>
      )}
      {sampleNote && <p className="text-sm text-muted">{sampleNote}</p>}
      {choices.length > 0 ? (
        <select
          className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
          aria-label="Stapel mit eigenem Lernstoff wählen"
          value=""
          onChange={(event) => {
            const choice = choices.find((c) => c.key === event.target.value);
            if (choice) choose(choice);
          }}
        >
          <option value="">{summary ? 'Anderen Stapel wählen …' : 'Stapel wählen …'}</option>
          {groups.map((group) => (
            <optgroup key={group} label={group}>
              {choices
                .filter((c) => c.group === group)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label} ({c.items.length} {c.items.length === 1 ? LEARN_KIND_LABELS[c.kind].one : LEARN_KIND_LABELS[c.kind].many})
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      ) : (
        <p className="text-sm text-muted">
          Noch kein Stapel mit mindestens {min} {label.many}. Paare, Lückentexte und Begriffe werden dafür passend umgewandelt.
        </p>
      )}
      <a className="text-sm underline" href="#/lernen">
        Lernstoff verwalten
      </a>
    </fieldset>
  );
}
