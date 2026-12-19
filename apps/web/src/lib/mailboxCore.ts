import type { HomeQuestOffer } from '@brett-und-blatt/quests';
import { cardMailboxId, cardMailboxKey, cleanNoteText, isCardMailboxId, NOTE_STAMPS, QUEST_ID, parseMailboxId, parseRedeemCode, sanitizeAvatar, sanitizeFigure, validMailboxKey, type MailboxAction, type MailboxReply } from '@brett-und-blatt/online';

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
  | { kind: 'ok'; again: boolean; codes: string[]; notes: HomeNote[]; quests: HomeQuestOffer[]; confirmed: string[]; settings: { firstTask?: boolean } }
  | { kind: 'bound' | 'key' | 'none' | 'off' | 'rate' | 'offline' };

/** Fragt den Spieleserver (`POST /briefkasten/<Kennung>/<Aktion>`). Wirft nie. */
export async function askMailbox(server: string | null, id: string, action: Exclude<MailboxAction, 'einwerfen' | 'lesen' | 'lob' | 'quest' | 'bestaetigen' | 'einstellung'>, key: string, fetchImpl: typeof fetch, extra: Record<string, unknown> = {}): Promise<MailboxAnswer> {
  if (!server) return { kind: 'offline' };
  let response: Response;
  try {
    response = await fetchImpl(`${server.replace(/\/$/, '')}/briefkasten/${id}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schluessel: key, ...extra }) });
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
    return { kind: 'ok', again: reply.again === true, codes, notes: sanitizeNotes(reply.lob), quests: sanitizeOffers(reply.quests), confirmed: sanitizeConfirmed(reply.bestaetigt), settings: typeof reply.einstellungen?.erstAufgabe === 'boolean' ? { firstTask: reply.einstellungen.erstAufgabe } : {} };
  }
  const error = reply && reply.ok === false ? reply.error : null;
  if (error === 'bound') return { kind: 'bound' };
  if (error === 'key') return { kind: 'key' };
  if (error === 'none') return { kind: 'none' };
  if (error === 'aus') return { kind: 'off' };
  if (error === 'rate') return { kind: 'rate' };
  return { kind: 'offline' };
}

/** Quest-Angebote aus einer Antwort (Q3); die inhaltliche Prüfung macht `homeQuestFromOffer`, hier nur die Form. */
export function sanitizeOffers(raw: unknown): HomeQuestOffer[] {
  if (!Array.isArray(raw)) return [];
  const out: HomeQuestOffer[] = [];
  for (const item of raw.slice(0, 10)) {
    const o = (item ?? {}) as { id?: unknown; vorlage?: unknown; soll?: unknown; titel?: unknown; text?: unknown; von?: unknown; belohnung?: unknown; koop?: unknown };
    if (typeof o.id !== 'string' || !QUEST_ID.test(o.id) || typeof o.vorlage !== 'string' || typeof o.soll !== 'number' || typeof o.titel !== 'string') continue;
    if (out.some((e) => e.id === o.id)) continue;
    out.push({ id: o.id, tpl: o.vorlage, n: o.soll, title: o.titel, text: typeof o.text === 'string' ? o.text : '', from: typeof o.von === 'string' ? o.von : '', reward: typeof o.belohnung === 'string' ? o.belohnung : '', coop: o.koop === true });
  }
  return out;
}

/** Bestätigte Quests aus einer Antwort: nur gültige Kennungen. */
export function sanitizeConfirmed(raw: unknown): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((v): v is string => typeof v === 'string' && QUEST_ID.test(v)))].slice(0, 10) : [];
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

// --- Lob von zu Hause, Passbild und Dorfstand (#1575, #1576, #1578) ------------------------------------------------

/** Ein Lob aus dem Familienrat, wie die App es aufhebt (`at`: Eingang beim Server). */
export interface HomeNote {
  id: string;
  text: string;
  stamp: string;
  at: number;
}

/** Lobe aus einer Antwort des Servers; Unbrauchbares fällt weg (geprüft hat der Server die Unterschrift schon). */
export function sanitizeNotes(raw: unknown): HomeNote[] {
  if (!Array.isArray(raw)) return [];
  const out: HomeNote[] = [];
  for (const item of raw.slice(0, 20)) {
    const n = (item ?? {}) as { id?: unknown; text?: unknown; stempel?: unknown; stamp?: unknown; at?: unknown };
    const stampRaw = n.stempel ?? n.stamp ?? '';
    const text = cleanNoteText(n.text ?? '');
    const stamp = stampRaw === '' ? '' : (NOTE_STAMPS as readonly unknown[]).includes(stampRaw) ? (stampRaw as string) : null;
    if (typeof n.id !== 'string' || !/^[0-9a-f]{16}$/.test(n.id) || text === null || stamp === null || (!text && !stamp)) continue;
    if (out.some((e) => e.id === n.id)) continue;
    out.push({ id: n.id, text, stamp, at: typeof n.at === 'number' && Number.isFinite(n.at) ? n.at : 0 });
  }
  return out;
}

/** Höchstens so viele Lobe hebt der Pass auf (die ältesten fallen heraus). */
export const NOTES_KEEP_MAX = 200;

/** Neue Lobe vorn in die Liste des Passes; gibt die Liste und die wirklich neuen zurück. Rein. */
export function mergeNotes(list: readonly HomeNote[], incoming: readonly HomeNote[]): { list: HomeNote[]; fresh: HomeNote[] } {
  const known = new Set(list.map((n) => n.id));
  const fresh = incoming.filter((n) => !known.has(n.id));
  return { list: [...fresh, ...list].sort((a, b) => b.at - a.at).slice(0, NOTES_KEEP_MAX), fresh };
}

/** Was die App zuletzt gemeldet hat (`brett-und-blatt:briefkasten-meldung`, je Pass). */
export interface LastReport {
  /** Briefkasten, an den gemeldet wurde (beim Wechsel neu melden). */
  box: string;
  avatar?: string;
  /** Aussehen des Tierbegleiters (Figurtext, `petFigureText`). */
  figure?: string;
  pretzels?: number;
  perMinute?: number;
  /** Zähler der Quests von zu Hause (nur Kennung und Zahl). */
  stand?: { quest: string; n: number }[];
  at: number;
}

export function sanitizeLastReport(raw: unknown): LastReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<LastReport>;
  if (typeof e.box !== 'string' || typeof e.at !== 'number' || !Number.isFinite(e.at)) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  const avatar = sanitizeAvatar(e.avatar);
  const figure = sanitizeFigure(e.figure);
  const pretzels = num(e.pretzels);
  const perMinute = num(e.perMinute);
  const stand = Array.isArray(e.stand) ? e.stand.filter((x) => typeof x?.quest === 'string' && QUEST_ID.test(x.quest) && Number.isInteger(x.n) && x.n >= 0).slice(0, 10) : [];
  return { box: e.box, at: e.at, ...(stand.length ? { stand } : {}), ...(avatar ? { avatar } : {}), ...(figure ? { figure } : {}), ...(pretzels !== undefined ? { pretzels } : {}), ...(perMinute !== undefined ? { perMinute } : {}) };
}

/** Frühestens so oft meldet die App einen geänderten Dorfstand … */
export const REPORT_MIN_MS = 5 * 60 * 1000;
/** Ein geändertes Tieraussehen (Fell, Zubehör …) geht höchstens so oft hinaus; ein neues Passbild oder ein neuer Briefkasten sofort. */
export const REPORT_MIN_FIGURE_MS = 60 * 1000;
/** … und spätestens so oft auch einen unveränderten (damit die Hausautomation weiß, dass er noch stimmt). */
export const REPORT_MAX_MS = 30 * 60 * 1000;

/**
 * Was jetzt zu melden ist (`null`: nichts). Ein neues Passbild oder ein anderer Briefkasten sofort; ein geänderter Dorfstand
 * höchstens alle 5 Minuten; ein unveränderter spätestens alle 30 Minuten. Rein.
 */
export function reportDue(last: LastReport | null, box: string, now: { avatar: string | null; figure?: string | null; pretzels: number | null; perMinute: number | null; stand?: { quest: string; n: number }[] }, at: number): { bild?: string; figur?: string; dorf?: { brezeln: number; proMinute: number }; stand?: { quest: string; n: number }[] } | null {
  const avatar = sanitizeAvatar(now.avatar);
  const figure = sanitizeFigure(now.figure);
  const village = now.pretzels !== null && now.perMinute !== null ? { brezeln: Math.floor(now.pretzels), proMinute: Math.round(now.perMinute * 10) / 10 } : null;
  const stand = now.stand && now.stand.length > 0 ? now.stand : null;
  if (!avatar && !figure && !village && !stand) return null;
  const fresh = !last || last.box !== box || at < last.at;
  const age = fresh ? Infinity : at - last.at;
  const avatarChanged = !!avatar && (fresh || avatar !== last?.avatar);
  const figureChanged = !!figure && (fresh || figure !== last?.figure);
  const villageChanged = !!village && (fresh || village.brezeln !== last?.pretzels || village.proMinute !== last?.perMinute);
  const standChanged = !!stand && (fresh || JSON.stringify(stand) !== JSON.stringify(last?.stand ?? []));
  const due = avatarChanged || (standChanged && age >= REPORT_MIN_FIGURE_MS) || (figureChanged && age >= REPORT_MIN_FIGURE_MS) || (villageChanged && age >= REPORT_MIN_MS) || age >= REPORT_MAX_MS;
  if (!due) return null;
  return { ...(avatar ? { bild: avatar } : {}), ...(figure ? { figur: figure } : {}), ...(village ? { dorf: village } : {}), ...(stand ? { stand } : {}) };
}
