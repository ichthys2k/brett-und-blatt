/** Eigene frühere Lösungen je Auftrag, nur auf diesem Gerät und je Spielerpass. */
export interface Try {
  cells: number;
  minutes: number;
}

const KEY = 'brett-und-blatt:tueftelwerkstatt';

function readAll(): Record<string, Try[]> {
  try {
    return (JSON.parse(window.localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, Try[]>;
  } catch {
    return {};
  }
}

export const readTries = (puzzle: string): Try[] => readAll()[puzzle] ?? [];

/** Merkt sich die Lösung; behalten werden die sparsamsten fünf. */
export function addTry(puzzle: string, next: Try): void {
  const all = readAll();
  const list = (all[puzzle] ?? []).filter((t) => t.cells !== next.cells || t.minutes !== next.minutes);
  all[puzzle] = [...list, next].sort((a, b) => a.cells - b.cells || a.minutes - b.minutes).slice(0, 5);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Ohne Speicher gibt es eben keine früheren Versuche.
  }
}

/** Alle Aufträge, die dieser Pass schon geschafft hat. */
export const solvedPuzzles = (): ReadonlySet<string> => new Set(Object.entries(readAll()).filter(([, list]) => list.length > 0).map(([id]) => id));
