import { claimHash, parseRedeemCode, validClaim, validRedeemKey, verifyRedeemCode, type RedeemOutcome, type RedeemReply } from '@brett-und-blatt/online';

/*
 * `POST /einloesen` – Backzeit-Gutscheine aus den Hausaufträgen (Plan `docs/spiele/hausauftraege-backzeit.md`).
 * Der Worker prüft die Unterschrift mit dem Secret `BACKZEIT_KEY` und lässt das Durable Object `RedeemLedger` die
 * Kennung genau einmal vergeben. Gespeichert werden nur Gutschein-Kennung, Zeitpunkt und der Hash eines zufälligen
 * Quittungs-Werts – kein Pass, kein Name, kein Gerät. Ohne Secret gibt es den Endpunkt nicht (404 `aus`).
 */

/** Was der Endpunkt vom Durable Object braucht (im Test nachgebildet). */
export interface RedeemLedgerLike {
  redeem(id: string, hashedClaim: string): Promise<RedeemOutcome>;
}

/** Was der Endpunkt von der Bremse für Fehlversuche braucht (`AttemptLimiter`). */
export interface RedeemLimiterLike {
  wait(): Promise<number>;
  miss(): Promise<void>;
}

export interface RedeemDeps {
  key: string | undefined;
  ledger: () => RedeemLedgerLike;
  limiter: () => RedeemLimiterLike;
}

/** Bearbeitet den Körper einer Einlöse-Anfrage; gibt Status und Antwort zurück. Herkunft prüft der Aufrufer. */
export async function handleRedeem(bodyText: string, deps: RedeemDeps): Promise<{ status: number; reply: RedeemReply; retryAfter?: number }> {
  if (!validRedeemKey(deps.key)) return { status: 404, reply: { ok: false, error: 'aus' } };
  let body: { code?: unknown; claim?: unknown };
  try {
    if (bodyText.length > 400) throw new Error('size');
    body = JSON.parse(bodyText) as typeof body;
  } catch {
    return { status: 400, reply: { ok: false, error: 'body' } };
  }
  if (typeof body?.code !== 'string' || !validClaim(body.claim)) return { status: 400, reply: { ok: false, error: 'body' } };
  const limiter = deps.limiter();
  const blockedFor = await limiter.wait();
  if (blockedFor) return { status: 429, reply: { ok: false, error: 'rate' }, retryAfter: blockedFor };
  const code = parseRedeemCode(body.code);
  if (!code || !(await verifyRedeemCode(code, deps.key))) {
    await limiter.miss();
    return { status: 400, reply: { ok: false, error: 'invalid' } };
  }
  const outcome = await deps.ledger().redeem(code.id, await claimHash(body.claim));
  if (outcome === 'used') return { status: 409, reply: { ok: false, error: 'used' } };
  return { status: 200, reply: { ok: true, minutes: code.minutes, id: code.id, ...(code.tier ? { tier: code.tier } : {}), ...(outcome === 'again' ? { again: true as const } : {}) } };
}
