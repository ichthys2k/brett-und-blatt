import { chainProblem, decodeChain, emptyRun, sanitizeRun, type ChainRun, type LockChain } from '@brett-und-blatt/quests';
import { useSyncExternalStore } from 'react';
import { countQuestEvent } from './questStore';
import { passBook } from './passes';

/*
 * Rätselketten auf diesem Gerät (#1770): eigene und geöffnete Ketten sowie der Stand je Kette. Beides liegt nur im Browser dieses Geräts
 * (`brett-und-blatt:raetsel`, `…:raetsel-lauf`), nicht im Pass. Ketten aus Links tragen nur Prüfsummen. Der Stand wächst nur: nichts
 * wird zurückgesetzt oder verfällt, einen neuen Versuch gibt es über „Von vorn“ aus freien Stücken.
 */

const CHAINS_KEY = 'brett-und-blatt:raetsel';
const RUNS_KEY = 'brett-und-blatt:raetsel-lauf';
export const MAX_CHAINS = 12;

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

const listeners = new Set<() => void>();
let chainsCache: LockChain[] | null = null;
let runsCache: Record<string, ChainRun> | null = null;
const notify = () => listeners.forEach((l) => l());

function validChain(raw: unknown): LockChain | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const chain = raw as LockChain;
  return Array.isArray(chain.locks) && typeof chain.id === 'string' && chainProblem(chain) === null ? chain : null;
}

/** Die Ketten dieses Geräts (neueste zuerst). */
export function loadChains(): LockChain[] {
  if (chainsCache) return chainsCache;
  const raw = read(CHAINS_KEY);
  chainsCache = (Array.isArray(raw) ? raw : []).map(validChain).filter((c): c is LockChain => c !== null).slice(0, MAX_CHAINS);
  return chainsCache;
}

/** Legt eine Kette an oder ersetzt die mit gleicher Kennung; die neueste steht vorn. */
export function saveChain(chain: LockChain): boolean {
  if (chainProblem(chain) !== null) return false;
  const rest = loadChains().filter((c) => c.id !== chain.id);
  chainsCache = [chain, ...rest].slice(0, MAX_CHAINS);
  write(CHAINS_KEY, chainsCache);
  notify();
  return true;
}

export function deleteChain(id: string): void {
  chainsCache = loadChains().filter((c) => c.id !== id);
  write(CHAINS_KEY, chainsCache);
  const runs = { ...loadRuns() };
  delete runs[id];
  runsCache = runs;
  write(RUNS_KEY, runs);
  notify();
}

/** Öffnet eine geteilte Kette: speichert sie (wenn sie noch nicht da ist) und gibt sie zurück; `null` bei unbrauchbarem Text. */
export function importChain(code: string): LockChain | null {
  const chain = decodeChain(code);
  if (!chain) return null;
  const known = loadChains().find((c) => c.id === chain.id);
  if (known) return known;
  saveChain(chain);
  return chain;
}

function loadRuns(): Record<string, ChainRun> {
  if (runsCache) return runsCache;
  const raw = read(RUNS_KEY);
  const out: Record<string, ChainRun> = {};
  if (typeof raw === 'object' && raw !== null) {
    for (const [id, run] of Object.entries(raw as Record<string, unknown>)) {
      const chain = loadChains().find((c) => c.id === id) ?? null;
      // Eingebaute Ketten kennt dieses Modul nicht; ihr Stand wird beim Lesen (`runOf`) gegen die Kette geprüft.
      out[id] = chain ? sanitizeRun(run, chain) : (run as ChainRun);
    }
  }
  runsCache = out;
  return out;
}

/** Der Stand einer Kette (leer, wenn noch nichts passiert ist). */
export function runOf(chain: LockChain): ChainRun {
  const stored = loadRuns()[chain.id];
  return stored ? sanitizeRun(stored, chain) : emptyRun();
}

export function saveRun(chain: LockChain, run: ChainRun): void {
  runsCache = { ...loadRuns(), [chain.id]: run };
  write(RUNS_KEY, runsCache);
  notify();
}

/** Von vorn anfangen (freiwillig, auch nach dem Geschafft). Ein einmal gezähltes Schloss zählt in den Quests weiter. */
export function restartRun(chain: LockChain): void {
  saveRun(chain, emptyRun());
}

/** Meldet ein geöffnetes Schloss den Quests (nur Pass, kein Gast); Quests sind Zugabe und dürfen nie stören. */
export function reportLockOpened(chainId: string, lockNumber: number, at = Date.now()): string[] {
  if (passBook.activeIsGuest()) return [];
  try {
    return countQuestEvent(null, { kind: 'lockOpened', at, chainId, lock: lockNumber });
  } catch {
    return [];
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CHAINS_KEY || event.key === RUNS_KEY) {
      chainsCache = null;
      runsCache = null;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

const NONE: LockChain[] = [];

/** Die gespeicherten Ketten dieses Geräts, aktuell gehalten. */
export function useChains(): LockChain[] {
  return useSyncExternalStore(subscribe, loadChains, () => NONE);
}

/** Der Stand einer Kette, aktuell gehalten; die Fassung ändert sich nur, wenn sich etwas ändert. */
export function useRun(chain: LockChain): ChainRun {
  useSyncExternalStore(subscribe, () => loadRuns(), () => ({}));
  return runOf(chain);
}

/** Wie `useRun`, aber für eine Kette, die es vielleicht noch nicht gibt (`null`): dann `null`. */
export function useRunOf(chain: LockChain | null): ChainRun | null {
  useSyncExternalStore(subscribe, () => loadRuns(), () => ({}));
  return chain ? runOf(chain) : null;
}

/** Nur für Tests: Zwischenspeicher leeren. */
export function resetRaetselCache(): void {
  chainsCache = null;
  runsCache = null;
}
