/*
 * Pässe per QR-Code oder Kurzcode übertragen (#732), Browser-Seite. Server-Logik: `packages/online/src/pairing.ts`,
 * Verschlüsselung: `pairingCrypto.ts`, Plan: `docs/spiele/pass-anmeldung.md`, Abschnitt 5.
 *
 * Ablauf: Ein Gerät legt den Vorgang an (Rolle „empfängt“ beim Holen, „gibt“ beim Schicken) und zeigt Kurzcode und
 * QR-Code (`#/koppeln/<Code>`). Das andere Gerät tritt bei. Beide zeigen dasselbe Prüfbild; die gebende Seite
 * bestätigt und legt die ausgewählten Pässe verschlüsselt ab, die empfangende holt sie ab und nimmt sie auf.
 */
import type { PairingRole } from '@brett-und-blatt/online';
import { VR_GAMES_DEVICE } from '@brett-und-blatt/online/vr-games';
import { GAME_SERVER } from './online';
import { generatePairingKeys, openEnvelope, pairingCheck, pairingKey, sealEnvelope, deviceName, type PairingKeys } from './pairingCrypto';
import { passBook, type TransferPass } from './passes';
import { offerAccountLink, passSyncSoon, syncPassEntry } from './playerPass';
import { storage } from './storage';

export type { PairingRole };

export class PairingError extends Error {}

const base = () => {
  if (!GAME_SERVER) throw new PairingError('Ohne Spieleserver lassen sich Pässe nicht übertragen.');
  return GAME_SERVER;
};

async function call<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  let response: Response;
  try {
    response = await fetch(`${base()}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  } catch {
    throw new PairingError('Keine Verbindung zum Spieleserver.');
  }
  if (response.status === 429) throw new PairingError('Zu viele Versuche. Bitte in einer Stunde noch einmal.');
  const body = (await response.json().catch(() => ({}))) as T;
  return { status: response.status, body };
}

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) });

const thisDevice = () => deviceName(typeof navigator === 'undefined' ? '' : navigator.userAgent);

/** Adresse für den QR-Code; öffnet auf dem anderen Gerät `#/koppeln/<Code>`. */
export function pairingLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/koppeln/${code}`;
}

/** Kurzcode zum Ablesen: „ABC-DEF“. */
export const formatPairingCode = (code: string) => `${code.slice(0, 3)}-${code.slice(3)}`;

export interface PairingSession {
  code: string;
  role: PairingRole;
  /** Bin ich der Anleger (zeige den Code) oder der Beitretende? */
  creator: boolean;
  token: string;
  keys: PairingKeys;
  expires: number;
  /** Öffentlicher Schlüssel des Anlegers (bei mir als Anleger: mein eigener). */
  creatorKey: string;
  /** Name des anderen Geräts, sobald bekannt. */
  peerDevice?: string;
  peerKey?: string;
}

/** Neuer Vorgang; dieses Gerät zeigt danach Kurzcode und QR-Code. */
export async function startPairing(role: PairingRole, device = thisDevice()): Promise<PairingSession> {
  const keys = await generatePairingKeys();
  const { status, body } = await post<{ code?: string; token?: string; expires?: number }>('/kopplung', { role, key: keys.publicKey, device });
  if (status !== 200 || !body.code || !body.token) throw new PairingError('Der Code ließ sich gerade nicht anlegen. Bitte noch einmal versuchen.');
  return { code: body.code, role, creator: true, token: body.token, keys, expires: body.expires ?? Date.now() + 180_000, creatorKey: keys.publicKey };
}

/** Einem Vorgang beitreten (QR-Code gescannt oder Kurzcode eingegeben). */
export async function joinPairing(code: string, device = thisDevice(), expectDevice?: string): Promise<PairingSession> {
  const looked = await call<{ role?: PairingRole; key?: string; device?: string; joined?: boolean; expires?: number }>(`/kopplung/${encodeURIComponent(code)}`);
  if (looked.status === 404) throw new PairingError('Diesen Code gibt es nicht (mehr). Codes gelten drei Minuten – lass dir einen neuen zeigen.');
  if (looked.status !== 200 || !looked.body.role || !looked.body.key) throw new PairingError('Der Code ließ sich nicht prüfen.');
  if (looked.body.joined) throw new PairingError('Mit diesem Code ist schon ein anderes Gerät verbunden. Lass dir einen neuen zeigen.');
  // Freundescodes (#1120) und Pass-Codes nutzen denselben Weg; ein Code der anderen Art wird nicht angenommen.
  // Freundescodes (#1120) und Codes für die VR-Brille (#1123) sind keine Pass-Codes.
  if (looked.body.device === VR_GAMES_DEVICE) throw new PairingError('Dieser Code holt Partien aus der VR-Brille – gib ihn dort ein.');
  if (expectDevice !== undefined ? looked.body.device !== expectDevice : looked.body.device === 'Freundschaft' || looked.body.device === 'VR-Brille') throw new PairingError(expectDevice !== undefined ? 'Das ist kein Freundescode.' : looked.body.device === 'VR-Brille' ? 'Dieser Code ist für die VR-Brille – gib ihn dort ein.' : 'Das ist ein Freundescode – gib ihn unter Online → Freunde ein.');
  const keys = await generatePairingKeys();
  const joined = await post<{ token?: string }>(`/kopplung/${encodeURIComponent(code)}/beitreten`, { key: keys.publicKey, device });
  if (joined.status !== 200 || !joined.body.token) throw new PairingError(joined.status === 409 ? 'Mit diesem Code ist schon ein anderes Gerät verbunden.' : 'Verbinden hat nicht geklappt. Bitte noch einmal versuchen.');
  return { code, role: looked.body.role, creator: false, token: joined.body.token, keys, expires: looked.body.expires ?? Date.now() + 180_000, creatorKey: looked.body.key, peerDevice: looked.body.device ?? '', peerKey: looked.body.key };
}

/** Gebe ich in diesem Vorgang die Pässe? */
export const iGive = (session: PairingSession) => (session.role === 'give') === session.creator;

/** Schlüssel des Beitretenden: beim Anleger der des anderen, beim Beitretenden der eigene. */
const joinerKey = (session: PairingSession) => (session.creator ? session.peerKey! : session.keys.publicKey);

/** Prüfbild, sobald beide Seiten da sind. */
export async function sessionCheck(session: PairingSession): Promise<string[] | null> {
  if (!session.peerKey) return null;
  return pairingCheck(session.code, session.creatorKey, joinerKey(session));
}

/** Fragt den Stand ab. `gone`: Vorgang abgelaufen oder abgebrochen. */
export async function pollPairing(session: PairingSession): Promise<{ session: PairingSession; envelope?: string; gone?: boolean }> {
  const { status, body } = await post<{ peer?: { key: string; device: string }; envelope?: string }>(`/kopplung/${session.code}/stand`, { token: session.token });
  if (status === 404) return { session, gone: true };
  if (status !== 200) return { session };
  const next = body.peer ? { ...session, peerKey: body.peer.key, peerDevice: body.peer.device } : session;
  return { session: next, ...(body.envelope ? { envelope: body.envelope } : {}) };
}

export async function cancelPairing(session: PairingSession): Promise<void> {
  await post(`/kopplung/${session.code}/abbrechen`, { token: session.token }).catch(() => undefined);
}

const keyFor = (session: PairingSession) => {
  if (!session.peerKey) throw new PairingError('Das andere Gerät ist noch nicht verbunden.');
  return pairingKey(session.keys, session.peerKey, session.code, session.creatorKey, joinerKey(session));
};

/** Beliebigen Inhalt verschlüsselt ablegen (gebende Seite, nach dem Prüfbild), z. B. den Freundschaftsschlüssel (#1120). */
export async function sendPairingPayload(session: PairingSession, payload: unknown): Promise<void> {
  const envelope = await sealEnvelope(await keyFor(session), payload);
  const { status } = await post(`/kopplung/${session.code}/umschlag`, { token: session.token, envelope });
  if (status !== 200) throw new PairingError(status === 404 ? 'Der Code ist abgelaufen.' : 'Senden hat nicht geklappt.');
}

/** Abgeholten Umschlag öffnen; `null`, wenn er nicht passt. */
export async function openPairingPayload(session: PairingSession, envelope: string): Promise<unknown> {
  return openEnvelope(await keyFor(session), envelope);
}

interface Payload {
  v: 1;
  passes: TransferPass[];
}

/** Übertragbare Pässe verschlüsselt an das andere Gerät schicken (auch Pässe, die nicht auf diesem Gerät liegen, #735). */
export async function sendTransfers(session: PairingSession, passes: readonly TransferPass[]): Promise<void> {
  if (passes.length === 0) throw new PairingError('Wähle mindestens einen Pass.');
  const envelope = await sealEnvelope(await keyFor(session), { v: 1, passes: [...passes] } satisfies Payload);
  const { status } = await post(`/kopplung/${session.code}/umschlag`, { token: session.token, envelope });
  if (status === 400) throw new PairingError('Die Pässe sind zu groß zum Übertragen.');
  if (status === 404) throw new PairingError('Der Code ist abgelaufen. Lass dir einen neuen zeigen.');
  if (status !== 200) throw new PairingError('Senden hat nicht geklappt. Bitte noch einmal versuchen.');
}

/** Die gewählten Pässe dieses Geräts verschlüsselt an das andere Gerät schicken. */
export async function sendPasses(session: PairingSession, passIds: readonly string[]): Promise<number> {
  syncPassEntry();
  const passes = passIds.map((id) => passBook.exportPass(id)).filter((item): item is TransferPass => item !== null);
  await sendTransfers(session, passes);
  // Kästchen „zweites Gerät“ (#736) für den aktiven Pass, wenn er dabei war.
  const active = passBook.activeId();
  if (active && passIds.includes(active)) storage.saveSecondDevice();
  return passes.length;
}

export interface Received {
  names: string[];
  /** Wurde ein Pass gleich aktiv (Gerät hatte noch keinen)? Dann neu laden. */
  activated: boolean;
  /** Kennung des ersten neuen Passes, zum Wechseln. */
  firstNew?: string;
}

/** Umschlag öffnen und die Pässe aufnehmen. */
export async function receivePasses(session: PairingSession, envelope: string): Promise<Received> {
  const payload = (await openEnvelope(await keyFor(session), envelope)) as Payload | null;
  if (!payload || payload.v !== 1 || !Array.isArray(payload.passes)) throw new PairingError('Die Pässe ließen sich nicht öffnen. Bitte noch einmal versuchen.');
  // Der bisherige Pass dieses Geräts bekommt zuerst seinen Eintrag, sonst gälte das Gerät als leer und er wiche dem neuen.
  syncPassEntry();
  const names: string[] = [];
  let activated = false;
  let firstNew: string | undefined;
  for (const item of payload.passes.slice(0, 12)) {
    // Der Pass liegt jetzt auf zwei Geräten (#736).
    const result = passBook.importPass({ ...item, data: { ...item.data, 'brett-und-blatt:zweites-geraet': 'true' } });
    if (!result) continue;
    names.push(String(item.entry?.name || 'Pass ohne Namen'));
    if (result.activated) activated = true;
    if (!result.existed && !firstNew) firstNew = result.id;
  }
  if (names.length === 0) throw new PairingError('Auf diesem Gerät ist kein Platz für weitere Pässe.');
  if (activated) offerAccountLink();
  passSyncSoon();
  return { names, activated, ...(firstNew ? { firstNew } : {}) };
}
