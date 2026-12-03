/*
 * KI-Anbieter für die Erstellung von Lernkarten (#1053). Der Browser ruft den Anbieter direkt mit dem eigenen Schlüssel der
 * Lehrkraft auf; kein Server von Brett & Blatt sieht Inhalt oder Schlüssel. Hier steht die reine Logik (Anfrage bauen, Antwort
 * lesen, Fehler übersetzen); den Aufruf selbst macht `aiGenerate.ts`.
 *
 * Voreingestellt sind die günstigen Modelle (Entscheidung Cornelius, 30.11.2026). Die Modellnamen ändern sich bei den Anbietern
 * schneller als diese Datei; deshalb lässt sich das Modell in der Oberfläche überschreiben.
 */

export const AI_PROVIDERS = ['anthropic', 'google', 'openai'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

/**
 * Die Adressen, mit denen der Browser beim eigenen Schlüssel direkt spricht (#1151). Die Content-Security-Policy der gebauten App
 * (`apps/web/csp.ts`) erlaubt genau diese; ein neuer Anbieter gehört hierher.
 */
export const AI_PROVIDER_ORIGINS: Record<AiProvider, string> = {
  anthropic: 'https://api.anthropic.com',
  google: 'https://generativelanguage.googleapis.com',
  openai: 'https://api.openai.com',
};

export interface ProviderInfo {
  label: string;
  /** Voreingestelltes Modell. */
  model: string;
  /** Wo man einen Schlüssel bekommt. */
  keyPage: string;
  /** Grobe Prüfung des Schlüssels (Vertipper abfangen, keine Sicherheit). */
  keyPattern: RegExp;
}

export const AI_PROVIDER_INFO: Record<AiProvider, ProviderInfo> = {
  anthropic: { label: 'Anthropic – Claude Haiku', model: 'claude-haiku-5-5', keyPage: 'https://console.anthropic.com/settings/keys', keyPattern: /^sk-ant-[A-Za-z0-9_-]{20,}$/ },
  google: { label: 'Google – Gemini Flash-Lite', model: 'gemini-3.5-flash-lite', keyPage: 'https://aistudio.google.com/apikey', keyPattern: /^[A-Za-z0-9_-]{30,}$/ },
  openai: { label: 'OpenAI – GPT nano', model: 'gpt-5-nano', keyPage: 'https://platform.openai.com/api-keys', keyPattern: /^sk-[A-Za-z0-9_-]{20,}$/ },
};

export const isAiProvider = (value: unknown): value is AiProvider => typeof value === 'string' && (AI_PROVIDERS as readonly string[]).includes(value);

/** Gültiger Modellname (nur übliche Zeichen, damit nichts in die Adresse rutscht). */
export const validModel = (model: string): boolean => /^[A-Za-z0-9._:-]{2,80}$/.test(model);

export interface AiCall {
  model: string;
  key: string;
  system: string;
  user: string;
  schema: Record<string, unknown>;
  /** Foto als Vorlage (#1054), schon verkleinert und ohne Metadaten (`aiImage.ts`). */
  image?: { mediaType: 'image/jpeg'; data: string };
}

export interface HttpRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** Google Gemini: `generateContent` mit JSON-Schema als Antwortformat. */
export function googleRequest(call: AiCall): HttpRequest {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(call.model)}:generateContent`,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': call.key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: call.system }] },
      contents: [{ role: 'user', parts: [...(call.image ? [{ inlineData: { mimeType: call.image.mediaType, data: call.image.data } }] : []), { text: call.user }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: call.schema },
    }),
  };
}

/** Text aus der Antwort von Gemini; `null`, wenn keiner da ist (z. B. blockiert). */
export function googleText(data: unknown): string | null {
  const parts = (data as { candidates?: { content?: { parts?: { text?: unknown; thought?: unknown }[] } }[] })?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text as string).join('');
  return text || null;
}

/** OpenAI: Chat Completions mit strikter JSON-Schema-Ausgabe. */
export function openaiRequest(call: AiCall): HttpRequest {
  return {
    url: 'https://api.openai.com/v1/chat/completions',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${call.key}` },
    body: JSON.stringify({
      model: call.model,
      messages: [
        { role: 'system', content: call.system },
        { role: 'user', content: call.image ? [{ type: 'image_url', image_url: { url: `data:${call.image.mediaType};base64,${call.image.data}` } }, { type: 'text', text: call.user }] : call.user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'lernkarten', strict: true, schema: call.schema } },
    }),
  };
}

/** Text aus der Antwort von OpenAI; `null` bei Ablehnung oder ohne Inhalt. */
export function openaiText(data: unknown): string | null {
  const message = (data as { choices?: { message?: { content?: unknown; refusal?: unknown } }[] })?.choices?.[0]?.message;
  if (!message || (typeof message.refusal === 'string' && message.refusal)) return null;
  return typeof message.content === 'string' && message.content ? message.content : null;
}

/** Fehlertext für die Oberfläche aus einem HTTP-Status. */
export function aiErrorText(status: number | undefined, provider?: AiProvider): string {
  if (status === 400) return 'Der Anbieter hat die Anfrage abgelehnt. Stimmen Schlüssel und Modellname?';
  if (status === 401 || status === 403) return 'Der Schlüssel wurde nicht angenommen. Bitte prüfen oder neu eintragen.';
  if (status === 404) return 'Dieses Modell kennt der Anbieter nicht. Bitte den Modellnamen prüfen.';
  if (status === 429) return 'Zu viele Anfragen oder kein Guthaben mehr beim Anbieter. Später noch einmal versuchen.';
  if (status !== undefined && status >= 500) return 'Der Anbieter ist gerade gestört. Später noch einmal versuchen.';
  // OpenAI schickt Fehlerantworten ohne Freigabe für den Browser; ein falscher Schlüssel sieht deshalb wie ein Netzfehler aus (#1151).
  if (provider === 'openai') return 'Keine Antwort von OpenAI. Bitte Schlüssel und Internetverbindung prüfen.';
  return 'Keine Verbindung zum Anbieter. Bitte die Internetverbindung prüfen.';
}
