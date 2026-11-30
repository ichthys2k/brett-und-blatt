import { AI_PROVIDERS, AI_PROVIDER_INFO, isAiProvider, validModel, type AiProvider } from './providers';

/*
 * Eigene KI-Schlüssel der Lehrkraft (#1053): nur auf diesem Gerät im Browser-Speicher, nicht im Spielerpass und nie beim
 * Spieleserver. Je Anbieter Schlüssel und optional ein eigenes Modell, dazu der zuletzt gewählte Anbieter.
 */

export const AI_KEYS_KEY = 'brett-und-blatt:ki-schluessel';

export interface AiSettings {
  provider: AiProvider;
  keys: Partial<Record<AiProvider, string>>;
  models: Partial<Record<AiProvider, string>>;
}

export const DEFAULT_AI_SETTINGS: AiSettings = { provider: 'anthropic', keys: {}, models: {} };

/** Liest gespeicherte Einstellungen tolerant (Unbekanntes fällt weg). */
export function parseAiSettings(raw: string | null): AiSettings {
  if (!raw) return DEFAULT_AI_SETTINGS;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const keys: AiSettings['keys'] = {};
    const models: AiSettings['models'] = {};
    for (const p of AI_PROVIDERS) {
      const key = (data.keys as Record<string, unknown> | undefined)?.[p];
      const model = (data.models as Record<string, unknown> | undefined)?.[p];
      if (typeof key === 'string' && key.length <= 300) keys[p] = key;
      if (typeof model === 'string' && validModel(model)) models[p] = model;
    }
    return { provider: isAiProvider(data.provider) ? data.provider : 'anthropic', keys, models };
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

export function saveAiSettings(settings: AiSettings): void {
  try {
    if (Object.keys(settings.keys).length === 0 && Object.keys(settings.models).length === 0) window.localStorage.removeItem(AI_KEYS_KEY);
    else window.localStorage.setItem(AI_KEYS_KEY, JSON.stringify(settings));
  } catch {
    // Privater Modus o. Ä.: dann gilt der Schlüssel nur bis zum Neuladen.
  }
}

export const modelOf = (settings: AiSettings, provider: AiProvider): string => settings.models[provider] ?? AI_PROVIDER_INFO[provider].model;

/** Schlüssel für die Anzeige: nur Anfang und Ende. */
export const maskKey = (key: string): string => (key.length <= 12 ? '••••' : `${key.slice(0, 7)}…${key.slice(-4)}`);
