/*
 * Pass in der VR-App (#1123): Lese-Kopie aus der Web-App über den Kopplungsweg (Kurzcode mit Prüfbild, #732).
 * Die Web-App legt den Vorgang an (Gerätename „VR-Brille“), die VR-App tritt bei, vergleicht das Prüfbild und holt
 * den verschlüsselten Umschlag ab: Name, Bild, Anwesenheit an/aus, Freunde (#1120), Pokale und Stempel (Stube).
 * Bleibt nur auf diesem Gerät; neu koppeln ersetzt die Kopie.
 */
import { parsePairingCode } from '@brett-und-blatt/online';
import { sanitizeFriends, type Friend } from '@brett-und-blatt/online/friends-core';
import { generatePairingKeys, openEnvelope, pairingCheck, pairingKey } from '@brett-und-blatt/online/pairing-crypto';
import { parseVrLink } from '@brett-und-blatt/online/vr-games';
import { clearVrGames, otherLinkCount } from './vr-games';

export const VR_PASS_DEVICE = 'VR-Brille';
const STORE = 'brett-und-blatt-xr:pass';

export interface VrTrophy {
  game: string;
  emoji: string;
  at: number;
  mode: string;
  cert?: string;
}

export interface VrPass {
  name: string;
  avatar: string;
  presence: boolean;
  friends: Friend[];
  trophies: VrTrophy[];
  stamps: { icon: string; name: string }[];
  /** Verbindungsnummer des Passes; fehlt bei Kopien von früher (dann werden keine Partien gesammelt). */
  link?: string;
  /** Wann gekoppelt. */
  at: number;
}

const text = (v: unknown, max: number, fallback: string) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max) || fallback : fallback);

/** Prüft eine Lese-Kopie (aus dem Umschlag oder dem Speicher); Kaputtes wird verworfen. */
export function sanitizeVrPass(value: unknown, at = Date.now()): VrPass | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v !== 'object') return null;
  if (v.kind !== undefined && (v.kind !== 'vr-pass' || v.v !== 1)) return null;
  const trophies = (Array.isArray(v.trophies) ? v.trophies : []).slice(0, 30).flatMap((t): VrTrophy[] => {
    const x = t as Record<string, unknown>;
    if (!x || typeof x.at !== 'number' || !Number.isFinite(x.at)) return [];
    return [{ game: text(x.game, 40, 'Spiel'), emoji: text(x.emoji, 8, '🏆'), at: x.at, mode: text(x.mode, 12, 'solo'), ...(x.cert === 'turnier' || x.cert === 'schwer' ? { cert: x.cert } : {}) }];
  });
  const stamps = (Array.isArray(v.stamps) ? v.stamps : []).slice(0, 40).flatMap((s) => {
    const x = s as Record<string, unknown>;
    return x && typeof x.name === 'string' ? [{ icon: text(x.icon, 8, '⭐'), name: text(x.name, 40, 'Stempel') }] : [];
  });
  const link = parseVrLink(v.link);
  return { ...(link ? { link } : {}), name: text(v.name, 24, 'Gast'), avatar: text(v.avatar, 8, '🙂'), presence: v.presence === true, friends: sanitizeFriends(v.friends).filter((f) => !f.deleted), trophies, stamps, at: typeof v.at === 'number' ? v.at : at };
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: VrPass | null = null;

export function loadVrPass(): VrPass | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORE);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cached = raw ? sanitizeVrPass(JSON.parse(raw)) : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}

export function saveVrPass(pass: VrPass | null): void {
  try {
    if (pass) localStorage.setItem(STORE, JSON.stringify(pass));
    else localStorage.removeItem(STORE);
  } catch {
    // Speicher gesperrt.
  }
  listeners.forEach((fn) => fn());
}

export const subscribeVrPass = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export class VrPassError extends Error {}

/**
 * Kopplung mit der Web-App: Code nachschlagen, beitreten, Prüfbild melden (`onCheck`) und den Umschlag abholen.
 * `signal` bricht ab. Ergebnis: die gespeicherte Lese-Kopie.
 */
export async function linkVrPass(server: string, input: string, onCheck: (emojis: string[]) => void, signal?: AbortSignal, confirmDiscard: (count: number) => Promise<boolean> = async () => false): Promise<VrPass> {
  const code = parsePairingCode(input);
  if (!code) throw new VrPassError('Das ist kein gültiger Code.');
  const post = (path: string, body: unknown) => fetch(`${server}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const looked = await fetch(`${server}/kopplung/${code}`, { signal }).catch(() => null);
  if (!looked || looked.status === 404) throw new VrPassError('Diesen Code gibt es nicht (mehr). Lass dir in der Web-App einen neuen zeigen.');
  if (looked.status === 429) throw new VrPassError('Zu viele Versuche. Bitte später noch einmal.');
  const info = (await looked.json().catch(() => ({}))) as { key?: string; device?: string; joined?: boolean };
  if (!info.key || info.device !== VR_PASS_DEVICE) throw new VrPassError('Das ist kein Code für die VR-Brille. In der Web-App: Online → Freunde → „Pass in die VR-Brille“.');
  if (info.joined) throw new VrPassError('Mit diesem Code ist schon ein anderes Gerät verbunden.');
  const keys = await generatePairingKeys();
  const joined = await post(`/kopplung/${code}/beitreten`, { key: keys.publicKey, device: VR_PASS_DEVICE });
  const token = ((await joined.json().catch(() => ({}))) as { token?: string }).token;
  if (!joined.ok || !token) throw new VrPassError('Verbinden hat nicht geklappt. Bitte noch einmal.');
  onCheck(await pairingCheck(code, info.key, keys.publicKey));
  const key = await pairingKey(keys, info.key, code, info.key, keys.publicKey);
  for (;;) {
    if (signal?.aborted) throw new VrPassError('Abgebrochen.');
    await new Promise((r) => setTimeout(r, 1500));
    const polled = await post(`/kopplung/${code}/stand`, { token }).catch(() => null);
    if (!polled) continue;
    if (polled.status === 404) throw new VrPassError('Der Code ist abgelaufen oder wurde abgebrochen.');
    const body = (await polled.json().catch(() => ({}))) as { envelope?: string };
    if (!body.envelope) continue;
    const pass = sanitizeVrPass(await openEnvelope(key, body.envelope));
    if (!pass) throw new VrPassError('Der Pass passte nicht. Bitte noch einmal koppeln.');
    // Andere Verbindungsnummer und noch nicht abgeholte Partien: erst fragen, sonst bleibt alles beim Alten.
    const waiting = pass.link ? otherLinkCount(pass.link) : 0;
    if (waiting > 0) {
      if (!(await confirmDiscard(waiting))) throw new VrPassError('Nichts geändert. Hol die Partien zuerst mit dem bisherigen Pass ab.');
      clearVrGames();
    }
    saveVrPass(pass);
    return pass;
  }
}
