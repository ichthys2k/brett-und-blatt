import { cardMailboxId, cardMailboxKey, isCardMailboxId, parseMailboxId, parseRedeemCode, validMailboxKey, type MailboxAction, type MailboxReply } from '@brett-und-blatt/online';

/*
 * Backzeit-Briefkasten in der App, reine Logik ohne Browser (Plan `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9).
 * Ein Pass ist mit höchstens einem Briefkasten verbunden; die Verbindung (Kennung + Geräte-Schlüssel) liegt nur auf
 * diesem Gerät. Abgeholte Codes wandern in die Liste der aufgehobenen Gutscheine und werden dort wie gescannte eingelöst.
 *
 * Briefkasten aus der Rettungskarte (Abschnitt 9.7): Kennung und Schlüssel ergeben sich aus dem Rettungscode des Passes
 * (`cardLink`). Die App sieht von Zeit zu Zeit nach, ob es ihn gibt (`shouldSearchCard`), und verbindet sich dann von selbst.
 */

export interface MailboxLink {
  /** Kennung des Briefkastens (32 Hex-Zeichen aus Home Assistant oder 40 aus der Rettungskarte). */
  id: string;
  /** Geräte-Schlüssel (32 Hex-Zeichen Zufall); der Server kennt nur seinen Hash. */
  key: string;
  /** Zeitpunkt des Verbindens (ms). */
  since: number;
}

export function sanitizeLink(raw: unknown): MailboxLink | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<MailboxLink>;
  const id = typeof e.id === 'string' ? (isCardMailboxId(e.id) ? e.id : parseMailboxId(e.id)) : null;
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

/** Verbindung zum Briefkasten aus der Rettungskarte; jedes Gerät mit diesem Rettungscode kommt auf dieselbe. */
export async function cardLink(rescueCode: string, now: number): Promise<MailboxLink> {
  const key = await cardMailboxKey(rescueCode);
  return { id: await cardMailboxId(key), key, since: now };
}

/** Wie oft die App höchstens nachsieht, ob es den Briefkasten aus der Rettungskarte gibt (solange sie ihn nicht kennt). */
export const CARD_SEARCH_MS = 30 * 60 * 1000;

/**
 * Stand der Suche nach dem Briefkasten aus der Rettungskarte (`brett-und-blatt:briefkasten-karte`, je Pass):
 * `id` und `checked`: zuletzt gesuchte Kennung und wann; `off`: Kennung, die dieses Gerät nicht mehr abholen soll
 * („Verbindung lösen“ – der Briefkasten selbst bleibt für die anderen Geräte des Passes).
 */
export interface CardSearch {
  id?: string;
  checked: number;
  off?: string;
}

export function sanitizeCardSearch(raw: unknown): CardSearch {
  const e = raw && typeof raw === 'object' ? (raw as Partial<CardSearch>) : {};
  return {
    ...(isCardMailboxId(e.id) ? { id: e.id } : {}),
    checked: typeof e.checked === 'number' && Number.isFinite(e.checked) ? e.checked : 0,
    ...(isCardMailboxId(e.off) ? { off: e.off } : {}),
  };
}

/** Soll die App jetzt nach dem Briefkasten mit dieser Kennung sehen? Neue Kennung (neue Karte) sofort, sonst höchstens alle 30 Minuten. */
export function shouldSearchCard(search: CardSearch, id: string, now: number): boolean {
  if (search.off === id) return false;
  return search.id !== id || now - search.checked >= CARD_SEARCH_MS || now < search.checked;
}
