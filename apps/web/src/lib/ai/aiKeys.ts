import { AI_PROVIDERS, AI_PROVIDER_INFO, isAiProvider, validModel, type AiProvider } from './providers';

/*
 * Eigene KI-Schlüssel der Lehrkraft (#1053): im Browser-Speicher des aktiven Spielerpasses (`SCOPED_KEYS`), nie beim
 * Spieleserver im Klartext. Mit „Im Spielerpass mitnehmen“ (Standard an) wandern Schlüssel und Modell im Pass-Block `ki`
 * Ende-zu-Ende verschlüsselt auf die anderen Geräte des Passes; je Anbieter gewinnt die jüngere Änderung, ein gelöschter
 * Schlüssel bleibt als leerer Eintrag mit Zeitpunkt stehen, damit das Löschen ebenfalls mitwandert.
 */

export const AI_KEYS_KEY = 'brett-und-blatt:ki-schluessel';
export const AI_KEY_MAX = 300;

export interface AiSettings {
  provider: AiProvider;
  keys: Partial<Record<AiProvider, string>>;
  models: Partial<Record<AiProvider, string>>;
  /** Zeitpunkt der letzten Änderung von Schlüssel oder Modell je Anbieter (ms), für den Abgleich. */
  at: Partial<Record<AiProvider, number>>;
  /** Schlüssel mit dem Spielerpass auf andere Geräte mitnehmen. */
  sync: boolean;
}

export const DEFAULT_AI_SETTINGS: AiSettings = { provider: 'anthropic', keys: {}, models: {}, at: {}, sync: true };

const cleanKey = (value: unknown): string | null => (typeof value === 'string' && value.length <= AI_KEY_MAX ? value : null);
const cleanAt = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null);

/** Liest gespeicherte Einstellungen tolerant (Unbekanntes fällt weg). */
export function parseAiSettings(raw: string | null): AiSettings {
  if (!raw) return DEFAULT_AI_SETTINGS;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const out: AiSettings = { provider: isAiProvider(data.provider) ? data.provider : 'anthropic', keys: {}, models: {}, at: {}, sync: data.sync !== false };
    for (const p of AI_PROVIDERS) {
      const key = cleanKey((data.keys as Record<string, unknown> | undefined)?.[p]);
      const model = (data.models as Record<string, unknown> | undefined)?.[p];
      const at = cleanAt((data.at as Record<string, unknown> | undefined)?.[p]);
      if (key) out.keys[p] = key;
      if (typeof model === 'string' && validModel(model)) out.models[p] = model;
      if (at) out.at[p] = at;
    }
    return out;
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function loadAiSettings(): AiSettings {
  try {
    return parseAiSettings(window.localStorage.getItem(AI_KEYS_KEY));
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

let onChange: () => void = () => undefined;
/** Die Web-App meldet sich an, um nach einer Änderung den Pass abzugleichen (`passSyncSoon`). */
export function onAiSettingsChange(handler: () => void): void {
  onChange = handler;
}

export function saveAiSettings(settings: AiSettings, notify = true): void {
  try {
    const empty = Object.keys(settings.keys).length === 0 && Object.keys(settings.models).length === 0 && Object.keys(settings.at).length === 0 && settings.sync;
    if (empty) window.localStorage.removeItem(AI_KEYS_KEY);
    else window.localStorage.setItem(AI_KEYS_KEY, JSON.stringify(settings));
  } catch {
    // Privater Modus o. Ä.: dann gilt der Schlüssel nur bis zum Neuladen.
  }
  if (notify && settings.sync) onChange();
}

/** Ändert Schlüssel und/oder Modell eines Anbieters und merkt den Zeitpunkt; `''` löscht. */
export function withProvider(settings: AiSettings, provider: AiProvider, change: { key?: string; model?: string }, now = Date.now()): AiSettings {
  const keys = { ...settings.keys };
  const models = { ...settings.models };
  if (change.key !== undefined) {
    if (change.key) keys[provider] = change.key;
    else delete keys[provider];
  }
  if (change.model !== undefined) {
    if (change.model && validModel(change.model)) models[provider] = change.model;
    else delete models[provider];
  }
  return { ...settings, keys, models, at: { ...settings.at, [provider]: now } };
}

export const modelOf = (settings: AiSettings, provider: AiProvider): string => settings.models[provider] ?? AI_PROVIDER_INFO[provider].model;

/** Schlüssel für die Anzeige: nur Anfang und Ende. */
export const maskKey = (key: string): string => (key.length <= 12 ? '••••' : `${key.slice(0, 7)}…${key.slice(-4)}`);

// ---------------------------------------------------------------- Pass-Block `ki`

/** Ein Eintrag je Anbieter; `key: ''` heißt gelöscht. */
export type AiPassBlock = Partial<Record<AiProvider, { key: string; model: string; at: number }>>;

export function sanitizeAiBlock(value: unknown): AiPassBlock {
  const out: AiPassBlock = {};
  if (!value || typeof value !== 'object') return out;
  for (const p of AI_PROVIDERS) {
    const entry = (value as Record<string, unknown>)[p] as Record<string, unknown> | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const key = entry.key === '' ? '' : cleanKey(entry.key);
    const model = typeof entry.model === 'string' && (entry.model === '' || validModel(entry.model)) ? entry.model : '';
    const at = cleanAt(entry.at);
    if (key !== null && at) out[p] = { key, model, at };
  }
  return out;
}

/** Was dieses Gerät beisteuert; ohne „mitnehmen“ nichts. */
export function aiBlockOf(settings: AiSettings): AiPassBlock {
  if (!settings.sync) return {};
  const out: AiPassBlock = {};
  for (const p of AI_PROVIDERS) {
    const at = settings.at[p];
    if (at) out[p] = { key: settings.keys[p] ?? '', model: settings.models[p] ?? '', at };
  }
  return out;
}

/** Je Anbieter gewinnt der jüngere Eintrag. */
export function mergeAiBlocks(remote: AiPassBlock, local: AiPassBlock): AiPassBlock {
  const out: AiPassBlock = {};
  for (const p of AI_PROVIDERS) {
    const [r, l] = [remote[p], local[p]];
    const pick = !r ? l : !l ? r : r.at > l.at ? r : l;
    if (pick) out[p] = pick;
  }
  return out;
}

export const sameAiBlocks = (a: AiPassBlock, b: AiPassBlock): boolean => AI_PROVIDERS.every((p) => JSON.stringify(a[p] ?? null) === JSON.stringify(b[p] ?? null));

/** Übernimmt den abgeglichenen Block in die Einstellungen (nur mit „mitnehmen“); der gewählte Anbieter bleibt. */
export function applyAiBlock(settings: AiSettings, block: AiPassBlock): AiSettings {
  if (!settings.sync) return settings;
  let next = settings;
  for (const p of AI_PROVIDERS) {
    const entry = block[p];
    if (entry && entry.at > (next.at[p] ?? 0)) next = withProvider(next, p, { key: entry.key, model: entry.model }, entry.at);
  }
  return next;
}
