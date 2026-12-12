/** Typen zu `abgleich.mjs` (#1506) – die Prüflogik bleibt ein Node-Skript, der Test ist TypeScript. */

export interface ExpectedEntry {
  stufen?: readonly string[];
}

export interface CompareOptions {
  expected: Map<string, ExpectedEntry | readonly string[]> | readonly (ExpectedEntry & { hash: string })[];
  keys: Iterable<string>;
}

export interface LevelRow {
  stufe: string;
  total: number;
  missing: number;
}

export interface CompareResult {
  total: number;
  present: number;
  missing: string[];
  orphans: string[];
  perLevel: LevelRow[];
}

export function compareInventory(options: CompareOptions): CompareResult;

export function manifestDrift(options: {
  contentHashes: Iterable<string>;
  manifestHashes: Iterable<string>;
}): { missingInManifest: string[]; staleInManifest: string[] };

export function formatReport(
  result: CompareResult,
  options?: { limit?: number; drift?: { missingInManifest: string[]; staleInManifest: string[] } },
): string;
