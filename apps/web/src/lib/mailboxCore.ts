import { parseMailboxId, parseRedeemCode, validMailboxKey, type MailboxAction, type MailboxReply } from '@brett-und-blatt/online';

/*
 * Backzeit-Briefkasten in der App, reine Logik ohne Browser (Plan `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9).
 * Ein Pass ist mit höchstens einem Briefkasten verbunden; die Verbindung (Kennung + Geräte-Schlüssel) liegt nur auf
 * diesem Gerät. Abgeholte Codes wandern in die Liste der aufgehobenen Gutscheine und werden dort wie gescannte eingelöst.
 */

export interface MailboxLink {
  /** Kennung des Briefkastens (32 Hex-Zeichen, aus Home Assistant). */
  id: string;
  /** Geräte-Schlüssel (32 Hex-Zeichen Zufall); der Server kennt nur seinen Hash. */
  key: string;
  /** Zeitpunkt des Verbindens (ms). */
  since: number;
}

export function sanitizeLink(raw: unknown): MailboxLink | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<MailboxLink>;
  const id = typeof e.id === 'string' ? parseMailboxId(e.id) : null;
  if (!id || !validMailboxKey(e.key)) return null;
  return { id, key: e.key, since: typeof e.since === 'number' && Number.isFinite(e.since) ? e.since : 0 };
}

/** Antwort des Servers, schon gedeutet. `offline`: keine Verbindung, kein Server oder unerwartete Antwort. */
export type MailboxAnswer =
  | { kind: 'ok'; again: boolean; codes: string[] }
  | { kind: 'bound' | 'key' | 'none' | 'off' | 'rate' | 'offline' };

/** Fragt den Spieleserver (`POST /briefkasten/<Kennung>/<Aktion>`). Wirft nie. */
export async function askMailbox(server: string | null, id: string, action: Exclude<MailboxAction, 'einwerfen'>, key: string, fetchImpl: typeof fetch): Promise<MailboxAnswer> {
  if (!server) return { kind: 'offline' };
  let response: Response;
  try {
    response = await fetchImpl(`${server.replace(/\/$/, '')}/briefkasten/${id}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schluessel: key }) });
  } catch {
    return { kind: 'offline' };
  }
  let reply: MailboxReply | null = null;
  try {
    reply = (await response.json()) as MailboxReply;
  } catch {
    reply = null;
  }
  if (reply?.ok === true) {
    // Nur Codes in der richtigen Form annehmen; geprüft werden sie beim Einlösen ohnehin noch einmal.
    const codes = Array.isArray(reply.codes) ? reply.codes.filter((c): c is string => typeof c === 'string' && parseRedeemCode(c) !== null).slice(0, 50) : [];
    return { kind: 'ok', again: reply.again === true, codes };
  }
  const error = reply && reply.ok === false ? reply.error : null;
  if (error === 'bound') return { kind: 'bound' };
  if (error === 'key') return { kind: 'key' };
  if (error === 'none') return { kind: 'none' };
  if (error === 'aus') return { kind: 'off' };
  if (error === 'rate') return { kind: 'rate' };
  return { kind: 'offline' };
}

/** Zufälliger Geräte-Schlüssel (32 Hex-Zeichen). */
export function newMailboxKey(random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (b) => crypto.getRandomValues(b)): string {
  return Array.from(random(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** So oft holt die offene App den Briefkasten ab. */
export const MAILBOX_POLL_MS = 5 * 60 * 1000;
