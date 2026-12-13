import { isCardMailboxId, mailboxKeyHash, ownsCardMailbox, parseRedeemCode, validMailboxKey, validRedeemKey, verifyRedeemCode, type MailboxAction, type MailboxReply } from '@brett-und-blatt/online';
import type { RedeemLimiterLike } from './redeem';

/*
 * `POST /briefkasten/<Kennung>/<binden|einwerfen|abholen|loesen>` – Backzeit-Briefkasten (Plan
 * `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9). Home Assistant wirft unterschriebene Gutscheine ein, die
 * verbundene App holt sie ab und löst sie über `/einloesen` ein. Gespeichert werden je Briefkasten nur der Hash des
 * Geräte-Schlüssels, die offenen Codes und ein grober Zeitpunkt des letzten Zugriffs – kein Pass, kein Name, kein Gerät.
 * Die Briefkästen liegen im selben Durable Object wie die eingelösten Kennungen (`RedeemLedger`), damit „noch nicht
 * eingelöst“ ohne Wettlauf geprüft wird. Ohne Secret `BACKZEIT_KEY` gibt es die Endpunkte nicht (404 `aus`).
 */

export type DepositOutcome = { outcome: 'ok' | 'again' | 'full' | 'used'; open: number; bound: boolean };

/** Was der Endpunkt vom Durable Object braucht (im Test nachgebildet). */
export interface MailboxStoreLike {
  bind(id: string, keyHash: string): Promise<'ok' | 'again' | 'bound'>;
  deposit(id: string, code: string, codeId: string): Promise<DepositOutcome>;
  /** `owner`: Der Schlüssel gehört nachweislich zur Kennung (Briefkasten aus der Rettungskarte). */
  collect(id: string, keyHash: string, owner: boolean): Promise<{ codes: string[] } | 'key' | 'none'>;
  release(id: string, keyHash: string, owner: boolean): Promise<'ok' | 'key' | 'none'>;
}

export interface MailboxDeps {
  key: string | undefined;
  store: () => MailboxStoreLike;
  limiter: () => RedeemLimiterLike;
}

type Result = { status: number; reply: MailboxReply; retryAfter?: number };

const fail = (status: number, error: Extract<MailboxReply, { ok: false }>['error'], retryAfter?: number): Result => ({ status, reply: { ok: false, error }, ...(retryAfter ? { retryAfter } : {}) });

/** Bearbeitet eine Briefkasten-Anfrage. Herkunft prüft der Aufrufer (Einwerfen geht auch ohne `Origin`, aus Home Assistant). */
export async function handleMailbox(action: MailboxAction, id: string, bodyText: string, deps: MailboxDeps): Promise<Result> {
  if (!validRedeemKey(deps.key)) return fail(404, 'aus');
  let body: { code?: unknown; schluessel?: unknown };
  try {
    if (bodyText.length > 400) throw new Error('size');
    body = JSON.parse(bodyText) as typeof body;
    if (!body || typeof body !== 'object') throw new Error('form');
  } catch {
    return fail(400, 'body');
  }
  const limiter = deps.limiter();
  const blockedFor = await limiter.wait();
  if (blockedFor) return fail(429, 'rate', blockedFor);

  if (action === 'einwerfen') {
    if (typeof body.code !== 'string') return fail(400, 'body');
    const code = parseRedeemCode(body.code);
    if (!code || !(await verifyRedeemCode(code, deps.key))) {
      await limiter.miss();
      return fail(400, 'invalid');
    }
    const result = await deps.store().deposit(id, `${code.signed}.${code.mac}`, code.id);
    if (result.outcome === 'used') return fail(409, 'used');
    if (result.outcome === 'full') return fail(409, 'full');
    return { status: 200, reply: { ok: true, open: result.open, bound: result.bound, ...(result.outcome === 'again' ? { again: true as const } : {}) } };
  }

  if (!validMailboxKey(body.schluessel)) return fail(400, 'body');
  const keyHash = await mailboxKeyHash(body.schluessel);
  const store = deps.store();

  // Briefkasten aus der Rettungskarte: Nur wer den passenden Schlüssel hat, kommt hinein; verbunden wird nicht.
  const card = isCardMailboxId(id);
  const owner = card && (await ownsCardMailbox(id, body.schluessel));
  if (card && (action === 'binden' || !owner)) {
    await limiter.miss();
    return fail(403, 'key');
  }

  if (action === 'binden') {
    const outcome = await store.bind(id, keyHash);
    if (outcome === 'bound') {
      await limiter.miss();
      return fail(409, 'bound');
    }
    return { status: 200, reply: { ok: true, ...(outcome === 'again' ? { again: true as const } : {}) } };
  }

  const outcome = action === 'abholen' ? await store.collect(id, keyHash, owner) : await store.release(id, keyHash, owner);
  if (outcome === 'key') {
    await limiter.miss();
    return fail(403, 'key');
  }
  if (outcome === 'none') return fail(404, 'none');
  return { status: 200, reply: outcome === 'ok' ? { ok: true } : { ok: true, codes: outcome.codes } };
}
