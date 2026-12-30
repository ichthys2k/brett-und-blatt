/*
 * `/betreiber/vorleser`: Markierungen falsch eingesprochener Sätze. Sie liegen als JSON unter `pruefung/` im Bucket des
 * Vorlesers (die Prüfwerkzeuge zählen nur `.mp3`), ausgeliefert wird von dort öffentlich nur `<hash>.mp3`.
 * Zugang: Betreiber-Schlüssel oder der daraus abgeleitete Markier-Schlüssel.
 */
import { parseVoiceMark, VOICE_MARK_ID, VOICE_MARK_MAX, voiceReviewToken, type VoiceMark } from '@brett-und-blatt/online';
import { bearerKey, isOperator, sameKey } from './operator';

const PREFIX = 'pruefung/';

/** Der Teil eines R2-Buckets, den die Route braucht. */
export interface MarkBucket {
  put(key: string, value: string, options?: { httpMetadata?: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<{ json(): Promise<unknown> } | null>;
  delete(key: string): Promise<void>;
  list(options: { prefix: string; limit: number; cursor?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>;
}

export async function mayReview(request: Request, operatorKey: string): Promise<boolean> {
  if (await isOperator(request, operatorKey)) return true;
  const given = bearerKey(request);
  return given !== null && (await sameKey(given, await voiceReviewToken(operatorKey)));
}

/** Nach der Zugangsprüfung: GET alle, POST eine (ersetzt dieselbe), DELETE `/<id>`. */
export async function voiceReviewRoute(request: Request, id: string | undefined, bucket: MarkBucket): Promise<{ status: number; body: Record<string, unknown> }> {
  if (request.method === 'GET' && !id) {
    const marks: VoiceMark[] = [];
    let cursor: string | undefined;
    do {
      const page: Awaited<ReturnType<MarkBucket['list']>> = await bucket.list({ prefix: PREFIX, limit: 500, ...(cursor ? { cursor } : {}) });
      for (const { key } of page.objects) {
        const object = await bucket.get(key);
        const mark = object ? parseVoiceMark(await object.json().catch(() => null)) : null;
        if (mark) marks.push(mark);
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor && marks.length < 900);
    return { status: 200, body: { marks } };
  }
  if (request.method === 'POST' && !id) {
    const text = await request.text();
    if (text.length > VOICE_MARK_MAX) return { status: 413, body: { error: 'size' } };
    let mark: VoiceMark | null = null;
    try {
      mark = parseVoiceMark(JSON.parse(text));
    } catch {
      // kein JSON
    }
    if (!mark) return { status: 400, body: { error: 'body' } };
    await bucket.put(`${PREFIX}${mark.id}.json`, JSON.stringify(mark), { httpMetadata: { contentType: 'application/json' } });
    return { status: 200, body: { ok: true } };
  }
  if (request.method === 'DELETE' && id && VOICE_MARK_ID.test(id)) {
    await bucket.delete(`${PREFIX}${id}.json`);
    return { status: 200, body: { ok: true } };
  }
  return { status: 405, body: { error: 'method' } };
}
