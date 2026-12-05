import { NO_FEATURES, parseFeatures, type Feature, type Features } from '@brett-und-blatt/online';
import { useEffect, useSyncExternalStore } from 'react';
import { GAME_SERVER } from './server';

/*
 * Freigabepflichtige Schulfunktionen (#1359): Der Spieleserver sagt unter `GET /freigaben`, welche Schalter an sind (Liste in
 * `packages/online/src/features.ts`). Bis die Antwort da ist, ohne Server oder bei einem Fehler gilt alles als aus; der Server
 * prüft ohnehin selbst. Kein Zwischenspeicher über Seitenaufrufe hinweg, damit ein Ausschalten sofort wirkt.
 */

let current: Features = NO_FEATURES;
let loaded: Promise<void> | null = null;
let failedAt = 0;
const RETRY_MS = 60_000;
const listeners = new Set<() => void>();

function set(next: Features): void {
  current = next;
  for (const listener of listeners) listener();
}

/** Fragt die Freigaben einmal je Seitenaufruf ab (nach einem Fehler frühestens nach einer Minute wieder). */
export function loadFeatures(): Promise<void> {
  if (!GAME_SERVER) return Promise.resolve();
  if (loaded && !(failedAt && Date.now() - failedAt > RETRY_MS)) return loaded;
  failedAt = 0;
  loaded = fetch(`${GAME_SERVER}/freigaben`)
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      set(parseFeatures(await response.json()));
    })
    .catch(() => {
      failedAt = Date.now();
    });
  return loaded;
}

/** Stand ohne Warten (vor der ersten Antwort: aus). */
export const featureOn = (feature: Feature): boolean => current.has(feature);

/** Nur für Tests: Freigaben setzen. */
export function setFeaturesForTest(features: Features): void {
  loaded = Promise.resolve();
  set(features);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Ist dieser Schalter an? Lädt die Freigaben bei Bedarf und zeichnet neu, sobald sie da sind. */
export function useFeature(feature: Feature): boolean {
  useEffect(() => void loadFeatures(), []);
  return useSyncExternalStore(subscribe, () => current.has(feature), () => false);
}
