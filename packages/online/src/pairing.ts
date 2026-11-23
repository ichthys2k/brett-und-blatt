/*
 * Pässe von Gerät zu Gerät per QR-Code oder Kurzcode (#732, Plan `docs/spiele/pass-anmeldung.md`, Abschnitt 5).
 *
 * Ein Gerät legt einen Kopplungsvorgang an (Rolle „gibt“ oder „empfängt“) und zeigt Kurzcode und QR-Code. Das andere
 * Gerät tritt bei. Beide haben je ein Einmal-Schlüsselpaar; der Server reicht nur die öffentlichen Schlüssel, die
 * Gerätenamen und genau einen verschlüsselten Umschlag weiter. Nach dem Abholen des Umschlags oder nach drei Minuten
 * ist der Vorgang weg. Reine Logik ohne Anbieterbindung; Speicher und Frist im Durable Object `PassPairing`.
 */

export type PairingRole = 'give' | 'receive';

export interface PairingSide {
  /** Öffentlicher ECDH-Schlüssel (P-256, roh, base64url). */
  key: string;
  /** Kurzer Gerätename aus Browser und System, z. B. „Edge · Windows“. */
  device: string;
  /** Geheimnis dieser Seite für weitere Aufrufe; geht nie an die andere Seite. */
  token: string;
}

export interface PairingState {
  code: string;
  role: PairingRole;
  createdAt: number;
  creator: PairingSide;
  joiner?: PairingSide;
  envelope?: string;
}

/** Lebensdauer eines Vorgangs. */
export const PAIRING_TTL_MS = 3 * 60 * 1000;
/** Kurzcode: sechs Zeichen ohne Verwechsler (kein 0/O, 1/I). */
export const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PAIRING_CODE_LENGTH = 6;
/** Höchstgröße des verschlüsselten Umschlags (Zeichen). Ganze Pässe mit Narrenhof und Bibliothek passen hinein. */
export const PAIRING_MAX_ENVELOPE = 1_500_000;

const KEY_PATTERN = /^[A-Za-z0-9_-]{80,100}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;

/** Neuer Kurzcode aus Zufall. */
export function randomPairingCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(PAIRING_CODE_LENGTH));
  return Array.from(bytes, (b) => PAIRING_ALPHABET[b % PAIRING_ALPHABET.length]).join('');
}

/** Liest einen eingegebenen Kurzcode (Leerzeichen, Bindestriche und Kleinschreibung erlaubt); `null`, wenn er keiner ist. */
export function parsePairingCode(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const code = text.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== PAIRING_CODE_LENGTH) return null;
  for (const ch of code) if (!PAIRING_ALPHABET.includes(ch)) return null;
  return code;
}

/** Gerätename säubern: kurz, nur druckbare Zeichen. */
export function cleanDeviceName(value: unknown): string {
  if (typeof value !== 'string') return 'Unbekanntes Gerät';
  const cleaned = value.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60);
  return cleaned || 'Unbekanntes Gerät';
}

const validKey = (value: unknown): value is string => typeof value === 'string' && KEY_PATTERN.test(value);
const validToken = (value: unknown): value is string => typeof value === 'string' && TOKEN_PATTERN.test(value);

export const isPairingExpired = (state: PairingState, now: number): boolean => now >= state.createdAt + PAIRING_TTL_MS;

/** Wer gibt die Pässe? Die Rolle gehört dem Anleger; der Beitretende hat die andere. */
const giverOf = (state: PairingState): 'creator' | 'joiner' => (state.role === 'give' ? 'creator' : 'joiner');

/** Anlegen. `token` erzeugt der Server. */
export function createPairing(code: string, body: unknown, token: string, now: number): { state: PairingState } | { status: number } {
  const { role, key, device } = (body ?? {}) as Record<string, unknown>;
  if ((role !== 'give' && role !== 'receive') || !validKey(key)) return { status: 400 };
  return { state: { code, role, createdAt: now, creator: { key, device: cleanDeviceName(device), token } } };
}

/** Was jedes Gerät mit dem Code sieht: Rolle, Schlüssel und Name des Anlegers, und ob schon jemand beigetreten ist. */
export function pairingPublic(state: PairingState): { role: PairingRole; key: string; device: string; joined: boolean; expires: number } {
  return { role: state.role, key: state.creator.key, device: state.creator.device, joined: Boolean(state.joiner), expires: state.createdAt + PAIRING_TTL_MS };
}

/** Beitreten: genau einmal. */
export function joinPairing(state: PairingState, body: unknown, token: string): { state: PairingState } | { status: number } {
  if (state.joiner) return { status: 409 };
  const { key, device } = (body ?? {}) as Record<string, unknown>;
  if (!validKey(key) || key === state.creator.key) return { status: 400 };
  return { state: { ...state, joiner: { key, device: cleanDeviceName(device), token } } };
}

function sideOf(state: PairingState, token: unknown): 'creator' | 'joiner' | null {
  if (!validToken(token)) return null;
  if (token === state.creator.token) return 'creator';
  if (state.joiner && token === state.joiner.token) return 'joiner';
  return null;
}

/**
 * Stand für eine Seite: Schlüssel und Name der anderen Seite (sobald da) und, nur für die empfangende Seite, der Umschlag.
 * `done`: Der Umschlag ist abgeholt, der Vorgang kann weg.
 */
export function pairingStatus(state: PairingState, body: unknown): { status: number; reply?: { peer?: { key: string; device: string }; envelope?: string }; done?: boolean } {
  const side = sideOf(state, (body as Record<string, unknown> | null)?.token);
  if (!side) return { status: 401 };
  const peer = side === 'creator' ? state.joiner : state.creator;
  const receiving = side !== giverOf(state);
  const envelope = receiving ? state.envelope : undefined;
  return { status: 200, reply: { ...(peer ? { peer: { key: peer.key, device: peer.device } } : {}), ...(envelope ? { envelope } : {}) }, ...(envelope ? { done: true } : {}) };
}

/** Umschlag ablegen: nur die gebende Seite, erst nach dem Beitritt, genau einmal. */
export function putEnvelope(state: PairingState, body: unknown): { state: PairingState } | { status: number } {
  const { token, envelope } = (body ?? {}) as Record<string, unknown>;
  const side = sideOf(state, token);
  if (!side) return { status: 401 };
  if (side !== giverOf(state)) return { status: 403 };
  if (!state.joiner) return { status: 409 };
  if (state.envelope) return { status: 409 };
  if (typeof envelope !== 'string' || envelope.length === 0 || envelope.length > PAIRING_MAX_ENVELOPE || !/^[A-Za-z0-9_.-]+$/.test(envelope)) return { status: 400 };
  return { state: { ...state, envelope } };
}

/** Abbrechen: jede beteiligte Seite darf. */
export function mayCancelPairing(state: PairingState, body: unknown): boolean {
  return sideOf(state, (body as Record<string, unknown> | null)?.token) !== null;
}
