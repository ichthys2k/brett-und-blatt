import { checkSession, parseSessionLink, type SessionReply } from '@brett-und-blatt/online';

/*
 * `POST /sitzung` – prüft den Link einer bezahlten Spielzeit-Sitzung (`?sitzung=<bis>.<Unterschrift>`, siehe
 * `packages/online/src/sitzung.ts`) mit dem Secret `BACKZEIT_KEY` und nennt die Restzeit nach der Uhr des Servers.
 * Es wird nichts gespeichert. Ohne Secret gibt es den Endpunkt nicht (404 `aus`).
 */

/** Was der Endpunkt von der Bremse für Fehlversuche braucht (`AttemptLimiter`). */
export interface SessionLimiterLike {
  wait(): Promise<number>;
  miss(): Promise<void>;
}

export interface SessionDeps {
  key: string | undefined;
  limiter: () => SessionLimiterLike;
  /** Jetzt in Millisekunden (im Test festgelegt). */
  now?: () => number;
}

/** Bearbeitet den Körper `{ sitzung }`; gibt Status und Antwort zurück. Herkunft prüft der Aufrufer. */
export async function handleSession(bodyText: string, deps: SessionDeps): Promise<{ status: number; reply: SessionReply; retryAfter?: number }> {
  let body: { sitzung?: unknown };
  try {
    if (bodyText.length > 200) throw new Error('size');
    body = JSON.parse(bodyText) as typeof body;
  } catch {
    return { status: 400, reply: { ok: false, error: 'body' } };
  }
  const link = parseSessionLink(body?.sitzung);
  if (!link) return { status: 400, reply: { ok: false, error: 'body' } };
  const limiter = deps.limiter();
  const blockedFor = await limiter.wait();
  if (blockedFor) return { status: 429, reply: { ok: false, error: 'rate' }, retryAfter: blockedFor };
  const reply = await checkSession(link, deps.key, (deps.now ?? Date.now)());
  if (!reply.ok) {
    if (reply.error === 'aus') return { status: 404, reply };
    if (reply.error === 'invalid') await limiter.miss();
    return { status: reply.error === 'expired' ? 200 : 400, reply };
  }
  return { status: 200, reply };
}
