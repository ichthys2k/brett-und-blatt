/*
 * Markierungen „falsch eingesprochen“: Der Betreiber tippt im Spiel einen vorgelesenen Satz an, der Server legt ihn ab,
 * `scripts/vorleser/markiert.mjs` holt ihn für die Neuaufnahme. Format gemeinsam für Web-App, Server und Skript.
 */

/** `vorleser` und `quest`/`ansager` sind Aufnahmen; `browser` heißt: Es gab keine, die Browserstimme sprach. */
export const VOICE_KINDS = ['vorleser', 'quest', 'ansager', 'browser'] as const;
export const VOICE_REASONS = ['aussprache', 'sprache', 'unvollstaendig', 'stimme', 'sonstiges'] as const;

export interface VoiceMark {
  /** 16 Hexzeichen aus Art, Dateien und Text: derselbe Satz ergibt dieselbe Markierung. */
  id: string;
  kind: (typeof VOICE_KINDS)[number];
  /** Sprechtext (bei Ansagen der Dateiname). */
  text: string;
  /** Aufnahmen ohne `.mp3`: Hash beim Vorleser, sonst Pfad im Klang-Repo (`quests/…`, `ansager/…`). */
  files: string[];
  reason: (typeof VOICE_REASONS)[number];
  note?: string;
  /** Adresse in der App, an der der Satz zu hören war (ohne Abfrage-Teil). */
  page: string;
  at: string;
}

export const VOICE_MARK_ID = /^[0-9a-f]{16}$/;
/** Höchstgröße der Anfrage in Zeichen. */
export const VOICE_MARK_MAX = 8000;

/** Prüft eine Markierung von außen und gibt nur die bekannten Felder zurück, sonst null. */
export function parseVoiceMark(value: unknown): VoiceMark | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const short = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max;
  if (!short(v.id, 16) || !VOICE_MARK_ID.test(v.id)) return null;
  if (!VOICE_KINDS.includes(v.kind as VoiceMark['kind']) || !VOICE_REASONS.includes(v.reason as VoiceMark['reason'])) return null;
  if (!short(v.text, 4000) || !v.text || !short(v.page, 200) || !short(v.at, 40)) return null;
  if (!Array.isArray(v.files) || v.files.length > 200 || !v.files.every((f) => short(f, 120) && /^[A-Za-z0-9_./-]+$/.test(f))) return null;
  if (v.note !== undefined && !short(v.note, 500)) return null;
  return {
    id: v.id,
    kind: v.kind as VoiceMark['kind'],
    text: v.text,
    files: v.files as string[],
    reason: v.reason as VoiceMark['reason'],
    ...(v.note ? { note: v.note as string } : {}),
    page: v.page,
    at: v.at,
  };
}

/**
 * Schlüssel nur zum Markieren, aus dem Betreiber-Schlüssel abgeleitet (HMAC-SHA256). Nur er bleibt auf dem Gerät;
 * löschen oder verwalten kann man damit nichts außer diesen Markierungen.
 */
export async function voiceReviewToken(operatorKey: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(operatorKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('brett-und-blatt:vorleser-pruefung'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
