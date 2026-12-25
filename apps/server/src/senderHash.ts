/**
 * Kurzer Hash eines Absenders für Sperren und Obergrenzen: mit geheimer Zutat gebildet (HMAC-SHA-256), damit sich aus dem
 * Hash keine Adresse zurückrechnen lässt. Ohne eingerichtetes Secret gilt ein Zufallswert je Worker-Instanz.
 */
let fallback: string | undefined;

export function senderSecret(configured: string | undefined): string {
  return configured || (fallback ??= [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join(''));
}

/** `scope` trennt die Verwendungen (etwa Raum oder Brett), der Tag lässt den Hash täglich wechseln. */
export async function senderHash(secret: string, scope: string, sender: string, now: number, bytes: number): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const day = new Date(now).toISOString().slice(0, 10);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`absender|${day}|${scope}|${sender}`)));
  return [...digest.slice(0, bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
