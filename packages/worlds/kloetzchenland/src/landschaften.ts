import { hashVoxelSeed, hoehlenfundAt, nestAt, terrainHeightFor, terrainShift, type VoxelBiome } from '@brett-und-blatt/welt3d/light';
import { DUNGEON_INHALT, dungeonTruhe } from './dungeon';
import type { ItemKey } from './hud';

/*
 * Landschaften im Klötzchenland (Welten-Ausbau 3.F, #1847): Schalter für neue Welten der Generator-Version 2 und die
 * Höhlenfunde. Ein Höhlenfund ist eine Kiste mit **festem** Inhalt je Biom – kein Zufall, keine Seltenheit, für jeden
 * Spieler gleich. Jeder Spieler nimmt ihn einmal; was schon genommen ist, merkt sich das Gerät (lokale Merkliste, keine
 * Daten an den Server). Rein bis auf die zwei kleinen localStorage-Zugriffe.
 */

/**
 * Neue Welten mit Landschaften (Biome, Fundorte): seit 19.12.2026 standardmäßig an; aus mit `?landschaften=0` (Adresse oder Hash) oder gespeichert `0`
 * unter `brett-und-blatt:landschaften`. Bestehende Welten behalten ihre Version immer.
 */
export const LANDSCHAFTEN_SWITCH_KEY = 'brett-und-blatt:landschaften';

export function landschaftenEnabled(
  search: string = typeof location !== 'undefined' ? location.search + location.hash : '',
  stored?: string | null,
): boolean {
  const q = /[?&]landschaften=([^&#]*)/.exec(search)?.[1];
  if (q === '1' || q === 'an') return true;
  if (q === '0' || q === 'aus') return false;
  if (stored !== undefined) return stored !== '0';
  try {
    return globalThis.localStorage?.getItem(LANDSCHAFTEN_SWITCH_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Fester Inhalt eines Höhlenfunds je Biom. */
export const FUND_INHALT: Readonly<Record<VoxelBiome, readonly { item: ItemKey; count: number }[]>> = {
  wiese: [
    { item: 'glas', count: 4 },
    { item: 'leuchtstein', count: 2 },
  ],
  wald: [
    { item: 'planken', count: 6 },
    { item: 'leuchtstein', count: 2 },
  ],
  wueste: [
    { item: 'kaktus', count: 3 },
    { item: 'glas', count: 4 },
  ],
  schnee: [
    { item: 'eis', count: 4 },
    { item: 'leuchtstein', count: 2 },
  ],
  sumpf: [
    { item: 'gluehpilz', count: 3 },
    { item: 'pilz', count: 2 },
  ],
};

/** Fester Inhalt der Kiste in einem Nest (#2230, Etappe 5); sie gibt ihn her, sobald es rundum hell ist (`nest.ts`). */
export const NEST_INHALT: readonly { item: ItemKey; count: number }[] = [
  { item: 'erz', count: 8 },
  { item: 'leuchtstein', count: 4 },
  { item: 'brezel', count: 2 },
];

/** So tief unter dem gewachsenen Boden zählt jemand als unter der Erde. */
export const CAVE_DEPTH = 5;
/** Tiefe unter dem gewachsenen Boden einer tiefen Welt (Version 3), sonst 0. */
export const depthBelow = (gen: number, pos: readonly [number, number, number], seedHash: number): number =>
  gen === 3 ? Math.max(0, terrainHeightFor(3, Math.floor(pos[0]), Math.floor(pos[2]), seedHash) - pos[1]) : 0;
/** Wie sehr Nebel und Licht der Figuren in der Höhle abdunkeln (0 oben, 1 tief unten); in der Rampe gleitet es. */
export const caveGloom = (depth: number): number => Math.min(1, Math.max(0, (depth - 3) / 9));

/** Schlüssel eines Fundorts in der Merkliste: Welt (Seed) und Ort. */
export const fundKey = (seed: string, pos: readonly [number, number, number]): string => `${seed}|${pos[0]},${pos[1]},${pos[2]}`;

/**
 * Höhlenfund oder Nest (Version 3) an der Kisten-Stelle `pos` einer Welt ab Version 2, sonst `null`. Gilt nur, solange dort noch der Kisten-
 * block steht (die Bühne fragt beim Öffnen einer Kiste).
 */
export function fundAt(doc: { seed: string; gen?: 2 | 3 }, pos: readonly [number, number, number]): { key: string; biome: VoxelBiome; nest?: true; stacks: readonly { item: ItemKey; count: number }[] } | null {
  if (doc.gen !== 2 && doc.gen !== 3) return null;
  const hash = hashVoxelSeed(doc.seed);
  if (doc.gen === 3 && nestAt(pos[0], pos[1], pos[2], hash)) return { key: fundKey(doc.seed, pos), biome: 'wiese', nest: true, stacks: NEST_INHALT };
  const plan = dungeonTruhe(doc.gen, pos, hash);
  if (plan) return { key: fundKey(doc.seed, pos), biome: 'wiese', stacks: DUNGEON_INHALT[plan.thema] };
  const found = hoehlenfundAt(pos[0], pos[1], pos[2], hash, terrainShift(doc.gen));
  return found ? { key: fundKey(doc.seed, pos), biome: found.biome, stacks: FUND_INHALT[found.biome] } : null;
}

/** Text der Meldung beim Fund, z. B. „Du findest: 4 Glas, 2 Leuchtstein.“ */
export function fundText(stacks: readonly { item: ItemKey; count: number }[], names: Readonly<Record<string, string>>): string {
  return `Du findest: ${stacks.map((s) => `${s.count} ${names[s.item] ?? s.item}`).join(', ')}.`;
}

/** Merkliste der genommenen Funde (je Gerät). */
export const FUNDE_KEY = 'brett-und-blatt:welt:kloetzchenland:funde';
/** Höchstens so viele Einträge; die ältesten fallen heraus (dann gibt es den Fund dort noch einmal, nichts geht verloren). */
export const FUNDE_MAX = 512;

export function parseFunde(raw: string | null): string[] {
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(-FUNDE_MAX) : [];
  } catch {
    return [];
  }
}

export function withFund(list: readonly string[], key: string): string[] {
  if (list.includes(key)) return [...list];
  return [...list, key].slice(-FUNDE_MAX);
}

export function loadFunde(): string[] {
  try {
    return parseFunde(globalThis.localStorage?.getItem(FUNDE_KEY) ?? null);
  } catch {
    return [];
  }
}

export function saveFunde(list: readonly string[]): void {
  try {
    globalThis.localStorage?.setItem(FUNDE_KEY, JSON.stringify(list));
  } catch {
    // Speicher gesperrt: die Merkliste gilt bis zum Neuladen
  }
}
