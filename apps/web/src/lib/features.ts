import { NO_FEATURES, featureOnFor, parseFeatureTestCodes, parseFeatures, type Feature, type Features } from '@brett-und-blatt/online';
import { useEffect, useSyncExternalStore } from 'react';
import { loadClasses } from './classes';
import { loadOrgs } from './orgServer';
import { GAME_SERVER } from './server';

/*
 * Freigabepflichtige Schulfunktionen (#1359): Der Spieleserver sagt unter `POST /freigaben`, welche Schalter an sind (Liste in
 * `packages/online/src/features.ts`) und welche der eigenen Klassen- und Schulcodes auf der Testliste stehen (dort ist alles an).
 * Bis die Antwort da ist, ohne Server oder bei einem Fehler gilt alles als aus; der Server prüft ohnehin selbst. Kein
 * Zwischenspeicher über Seitenaufrufe hinweg, damit ein Ausschalten sofort wirkt.
 */

let current: Features = NO_FEATURES;
let testCodes: ReadonlySet<string> = new Set();
let version = 0;
let loaded: Promise<void> | null = null;
let loadedFor = '';
let failedAt = 0;
const RETRY_MS = 60_000;
const listeners = new Set<() => void>();

function set(next: Features, test: ReadonlySet<string>): void {
  current = next;
  testCodes = test;
  version++;
  for (const listener of listeners) listener();
}

/** Codes der eigenen Klassen und Schulen (für Schalter, die über die Testliste laufen). */
export const knownCodes = (): string[] => [...loadClasses().map((c) => c.code), ...loadOrgs().map((o) => o.code)];

/** Fragt die Freigaben einmal je Seitenaufruf ab, neu, wenn eine Klasse oder Schule dazukam (nach einem Fehler frühestens nach einer Minute). */
export function loadFeatures(): Promise<void> {
  if (!GAME_SERVER) return Promise.resolve();
  const codes = knownCodes();
  const key = codes.join(',');
  if (loaded && key === loadedFor && !(failedAt && Date.now() - failedAt > RETRY_MS)) return loaded;
  failedAt = 0;
  loadedFor = key;
  loaded = fetch(`${GAME_SERVER}/freigaben`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codes }) })
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      const data: unknown = await response.json();
      set(parseFeatures(data), parseFeatureTestCodes(data));
    })
    .catch(() => {
      failedAt = Date.now();
    });
  return loaded;
}

/** Stand ohne Warten (vor der ersten Antwort: aus). `codes`: Klasse bzw. Schule, um die es geht (Testliste). */
export const featureOn = (feature: Feature, ...codes: (string | null | undefined)[]): boolean => featureOnFor(current, testCodes, feature, codes);

/** Nur für Tests: Freigaben setzen. */
export function setFeaturesForTest(features: Features, test: ReadonlySet<string> = new Set()): void {
  loaded = Promise.resolve();
  loadedFor = knownCodes().join(',');
  set(features, test);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Ist dieser Schalter an (global oder für eine der genannten Klassen/Schulen)? Lädt bei Bedarf und zeichnet neu, sobald die Antwort da ist. */
export function useFeature(feature: Feature, ...codes: (string | null | undefined)[]): boolean {
  useEffect(() => void loadFeatures(), []);
  useSyncExternalStore(subscribe, () => version, () => 0);
  return featureOn(feature, ...codes);
}
