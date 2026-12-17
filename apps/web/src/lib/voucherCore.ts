import { applyChoreReward, choreFitsToday, choreSessionId, type BrezelbachState, type Reward } from '@brett-und-blatt/brezelbach';
import { parseRedeemCode, validClaim, type RedeemCode, type RedeemReply } from '@brett-und-blatt/online';

/*
 * Backzeit-Gutscheine aus den Hausaufträgen (Plan `docs/spiele/hausauftraege-backzeit.md`), reine Logik ohne Browser:
 * Ein gescannter Code kommt zuerst in die Liste „wartende Gutscheine“ des Passes (mit einem zufälligen Quittungs-Wert).
 * Erst wenn er heute ganz in die Tagesration passt und der Server erreichbar ist, wird er eingelöst und gebucht.
 * Ohne Netz oder bei vollen Öfen wartet er – Gutscheine verfallen nie.
 */

export interface PendingVoucher {
  /** Der ganze Code (`b1.<Minuten>.<Kennung>.<Unterschrift>`). */
  code: string;
  id: string;
  minutes: number;
  /** Nur bei Wertmarken für den Figuren-Laden (#1603): Stufe 1–3; sie bringen keine Backzeit. */
  tier?: 1 | 2 | 3;
  /** Zufälliger Quittungs-Wert (32 Hex-Zeichen) für ein wiederholbares Einlösen nach Abbruch. */
  claim: string;
  /** Zeitpunkt des Scannens (ms). */
  added: number;
  /** Kam aus dem Briefkasten von zu Hause (nicht gescannt). */
  box?: true;
}

/** Höchstens so viele wartende Gutscheine je Pass. */
export const PENDING_LIMIT = 50;

/** Liest die gespeicherte Liste; Kaputtes fällt heraus. */
export function sanitizePending(raw: unknown): PendingVoucher[] {
  if (!Array.isArray(raw)) return [];
  const out: PendingVoucher[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<PendingVoucher>;
    const code = typeof entry.code === 'string' ? parseRedeemCode(entry.code) : null;
    if (!code || !validClaim(entry.claim) || out.some((e) => e.id === code.id)) continue;
    out.push({ code: `${code.signed}.${code.mac}`, id: code.id, minutes: code.minutes, ...(code.tier ? { tier: code.tier } : {}), claim: entry.claim, added: typeof entry.added === 'number' && Number.isFinite(entry.added) ? entry.added : 0, ...(entry.box === true ? { box: true as const } : {}) });
  }
  return out.slice(-PENDING_LIMIT);
}

/** Nimmt einen Code in die Liste auf (oder liefert den schon wartenden). */
export function addPending(list: readonly PendingVoucher[], code: RedeemCode, claim: string, now: number, box = false): { list: PendingVoucher[]; entry: PendingVoucher } {
  const existing = list.find((e) => e.id === code.id);
  if (existing) return { list: [...list], entry: existing };
  const entry: PendingVoucher = { code: `${code.signed}.${code.mac}`, id: code.id, minutes: code.minutes, ...(code.tier ? { tier: code.tier } : {}), claim, added: now, ...(box ? { box: true as const } : {}) };
  return { list: [...list, entry].slice(-PENDING_LIMIT), entry };
}

export const removePending = (list: readonly PendingVoucher[], id: string): PendingVoucher[] => list.filter((e) => e.id !== id);

/** Antwort des Servers, schon gedeutet. `offline`: keine Verbindung oder kein Server. */
export type ServerAnswer = { kind: 'ok'; minutes: number } | { kind: 'used' | 'invalid' | 'off' | 'rate' | 'offline' };

/** Fragt den Spieleserver (`POST /einloesen`). Wirft nie. */
export async function askServer(server: string | null, entry: PendingVoucher, fetchImpl: typeof fetch): Promise<ServerAnswer> {
  if (!server) return { kind: 'offline' };
  let response: Response;
  try {
    response = await fetchImpl(`${server.replace(/\/$/, '')}/einloesen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: entry.code, claim: entry.claim }) });
  } catch {
    return { kind: 'offline' };
  }
  let reply: RedeemReply | null = null;
  try {
    reply = (await response.json()) as RedeemReply;
  } catch {
    reply = null;
  }
  if (reply?.ok === true && reply.id === entry.id && reply.minutes === entry.minutes) return { kind: 'ok', minutes: reply.minutes };
  const error = reply && reply.ok === false ? reply.error : null;
  if (error === 'used') return { kind: 'used' };
  if (error === 'invalid') return { kind: 'invalid' };
  if (error === 'aus') return { kind: 'off' };
  if (error === 'rate') return { kind: 'rate' };
  // Alles andere (Serverfehler, falsche Herkunft, kaputte Antwort): später noch einmal versuchen.
  return { kind: 'offline' };
}

/** Ergebnis eines Einlöseversuchs. `keep` sagt, ob der Gutschein in der Liste bleibt. */
export type VoucherOutcome =
  | { kind: 'booked'; reward: Reward; keep: false }
  | { kind: 'duplicate' | 'used' | 'invalid'; keep: false }
  | { kind: 'full' | 'offline' | 'off' | 'rate'; keep: true }
  /** Wertmarke: wartet im Beutel, bis man im Laden damit zahlt. */
  | { kind: 'token'; keep: true };

export interface VoucherDeps {
  server: string | null;
  fetch: typeof fetch;
  now: () => number;
  /** Aktueller Dorfstand des Passes. */
  load: () => BrezelbachState;
  /** Ändert den Dorfstand in einem Zug. */
  update: (change: (state: BrezelbachState) => BrezelbachState) => void;
  deviceId: string;
}

/**
 * Löst einen wartenden Gutschein ein: erst prüfen, ob er heute ganz in die Tagesration passt (sonst bleibt er, ohne den
 * Server zu fragen), dann den Server fragen, dann buchen. Bucht nie ohne Zusage des Servers.
 */
export async function redeemVoucher(entry: PendingVoucher, deps: VoucherDeps): Promise<VoucherOutcome> {
  if (entry.tier) return { kind: 'token', keep: true };
  const before = deps.load();
  if (before.credited.includes(choreSessionId(entry.id))) return { kind: 'duplicate', keep: false };
  if (!choreFitsToday(before, entry.minutes, deps.now())) return { kind: 'full', keep: true };
  const answer = await askServer(deps.server, entry, deps.fetch);
  if (answer.kind === 'used' || answer.kind === 'invalid') return { kind: answer.kind, keep: false };
  if (answer.kind !== 'ok') return { kind: answer.kind, keep: true };
  let reward: Reward | null = null;
  deps.update((state) => {
    const result = applyChoreReward(state, deps.deviceId, entry.id, answer.minutes, deps.now());
    reward = result.reward;
    return result.state;
  });
  const booked = reward as Reward | null;
  if (!booked || booked.duplicate) return { kind: 'duplicate', keep: false };
  return { kind: 'booked', reward: booked, keep: false };
}

/** Zufälliger Quittungs-Wert (32 Hex-Zeichen). */
export function newClaim(random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (b) => crypto.getRandomValues(b)): string {
  return Array.from(random(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}
