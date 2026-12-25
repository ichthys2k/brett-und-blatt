import { collectionFromStored, dueRowIds, encodePairsOption, livePacks, packProblem, packsOf, sanitizeLearnBook, type UserPack } from '@brett-und-blatt/engine';
import { useEffect, useState } from 'react';
import { OwnContentNote, useOwnContentLocked } from './ownContent';

/** Wo die Bibliothek eines Passes liegt (Pass-Block `bibliothek`, je Pass getrennt). */
export const LIBRARY_KEY = 'brett-und-blatt:bibliothek';

/** Wo das Lernbuch liegt (Pass-Block `lernen`, #101 L5). */
export const LEARN_KEY = 'brett-und-blatt:lernen';

function loadLibrary() {
  try {
    const col = collectionFromStored(JSON.parse(window.localStorage.getItem(LIBRARY_KEY) ?? 'null'));
    return { col, packs: packsOf(col) };
  } catch {
    return { col: collectionFromStored(null), packs: [] as UserPack[] };
  }
}

/** Die Kennungen der Zeilen eines Pakets, die heute fällig sind (leer ohne Lernstand). */
function dueRows(col: ReturnType<typeof loadLibrary>['col'], pack: UserPack): Set<string> {
  try {
    const book = sanitizeLearnBook(JSON.parse(window.localStorage.getItem(LEARN_KEY) ?? 'null'));
    if (book.crt === 0 || Object.keys(book.cards).length === 0) return new Set();
    return dueRowIds(col, book, pack.rows.map((row) => row.id), Date.now());
  } catch {
    return new Set();
  }
}

/**
 * Ein importiertes Anki-Paket als Quelle für Paare (#581): je Stapel mit Paaren ein `UserPack`, dazu die heute fälligen Zeilen aus dem
 * Lernstand des Pakets selbst (nicht aus dem Lernbuch der eigenen Sammlung).
 */
export interface ImportedPairs {
  id: string;
  name: string;
  decks: UserPack[];
  due: (rowIds: string[]) => Set<string>;
}

let importedSource: (() => Promise<ImportedPairs[]>) | null = null;

/** Die Web-App meldet hier an, woher die importierten Anki-Pakete kommen (IndexedDB, nur im Browser). */
export function setImportedPairsSource(source: (() => Promise<ImportedPairs[]>) | null): void {
  importedSource = source;
}

/** Eine Zeile im Auswahlfeld: ein Paket der eigenen Bibliothek oder ein Stapel eines importierten Anki-Pakets. */
interface Choice {
  key: string;
  label: string;
  pack: UserPack;
  due: () => Set<string>;
}

/** Name im Spiel: Stapel eines importierten Pakets mit dem Paketnamen davor (wie beim Übernehmen nach „Eigene Paare“). */
export const importedDeckName = (pkg: string, deck: string): string => (deck.includes(pkg) ? deck : `${pkg}: ${deck}`);

/** Auswahl eines eigenen Pakets; an öffentlichen Tischen steht dort nur ein Hinweis. */
export function PackPicker(props: Parameters<typeof PackPickerForm>[0]) {
  return useOwnContentLocked() ? <OwnContentNote title="Eigenes Paket" /> : <PackPickerForm {...props} />;
}

/**
 * Auswahl eines eigenen Pakets in der Einrichtung (#101): trägt eine zufällige Auswahl der Paare als Wert der verborgenen Option ein.
 * Zur Wahl stehen die Pakete der eigenen Bibliothek und (#581) die Stapel importierter Anki-Pakete, jeweils nur mit genug Paaren;
 * „Fällige Karten bevorzugen“ nutzt den Lernstand der jeweiligen Quelle. „Pakete verwalten“ führt in die Bibliothek.
 */
function PackPickerForm({ options, setOption, optionId = 'pack' }: { options: Record<string, string>; setOption: (id: string, value: string) => void; optionId?: string }) {
  const [own] = useState<Choice[]>(() => {
    const { col, packs } = loadLibrary();
    return livePacks(packs)
      .filter((pack) => !packProblem(pack))
      .map((pack) => ({ key: `own:${pack.id}`, label: pack.name, pack, due: () => dueRows(col, pack) }));
  });
  const [imported, setImported] = useState<{ id: string; name: string; choices: Choice[] }[]>([]);
  useEffect(() => {
    if (!importedSource) return;
    let cancelled = false;
    importedSource().then(
      (list) => {
        if (cancelled) return;
        setImported(
          list
            .map((pkg) => ({
              id: pkg.id,
              name: pkg.name,
              choices: pkg.decks
                .filter((deck) => !packProblem(deck))
                .map((deck) => ({
                  key: `apkg:${pkg.id}:${deck.id}`,
                  label: deck.name,
                  pack: { ...deck, name: importedDeckName(pkg.name, deck.name) },
                  due: () => pkg.due(deck.rows.map((row) => row.id)),
                })),
            }))
            .filter((pkg) => pkg.choices.length > 0),
        );
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);
  const all = [...own, ...imported.flatMap((pkg) => pkg.choices)];
  const [preferDue, setPreferDue] = useState(true);
  const [chosen, setChosen] = useState('');
  const [dueCount, setDueCount] = useState(0);
  const choose = (choice: Choice, prefer: boolean) => {
    const due = choice.due();
    setDueCount(due.size);
    setOption(optionId, encodePairsOption(choice.pack, (n) => Math.floor(Math.random() * n), prefer ? due : undefined));
  };
  const current = options[optionId] ?? '';
  let currentName = '';
  try {
    currentName = current ? ((JSON.parse(current) as { n?: string }).n ?? '') : '';
  } catch {
    currentName = '';
  }
  const option = (choice: Choice) => (
    <option key={choice.key} value={choice.key}>
      {choice.label} ({choice.pack.rows.length} Paare)
    </option>
  );
  return (
    <fieldset className="space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm">Eigenes Paket</legend>
      {currentName && (
        <p className="flex items-center justify-between gap-2 text-sm">
          <span>
            Es spielt: <strong>{currentName}</strong>
          </span>
          <button type="button" className="text-muted underline" onClick={() => setOption(optionId, '')}>
            Nicht verwenden
          </button>
        </p>
      )}
      {all.length > 0 ? (
        <select
          className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
          aria-label="Eigenes Paket wählen"
          value=""
          onChange={(event) => {
            const choice = all.find((c) => c.key === event.target.value);
            if (choice) {
              setChosen(choice.key);
              choose(choice, preferDue);
            }
          }}
        >
          <option value="">{currentName ? 'Anderes Paket wählen …' : 'Paket wählen …'}</option>
          {imported.length === 0 ? (
            own.map(option)
          ) : (
            <>
              {own.length > 0 && <optgroup label="Eigene Paare">{own.map(option)}</optgroup>}
              {imported.map((pkg) => (
                <optgroup key={pkg.id} label={`📦 ${pkg.name} (Anki-Paket)`}>
                  {pkg.choices.map(option)}
                </optgroup>
              ))}
            </>
          )}
        </select>
      ) : (
        <p className="text-sm text-muted">Noch kein Paket mit mindestens 6 Paaren.</p>
      )}
      {all.length > 0 && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={preferDue}
            onChange={(event) => {
              setPreferDue(event.target.checked);
              const choice = all.find((c) => c.key === chosen);
              if (choice) choose(choice, event.target.checked);
            }}
          />
          <span>
            Fällige Karten bevorzugen
            {chosen && preferDue ? ` (${dueCount} ${dueCount === 1 ? 'Karte fällig' : 'Karten fällig'})` : ''}
          </span>
        </label>
      )}
      <a className="text-sm underline" href="#/bibliothek">
        Pakete verwalten
      </a>
    </fieldset>
  );
}
