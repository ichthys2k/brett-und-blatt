import { questWire, verifyQuestConfirm, verifyQuestOffer, verifyQuestSetting, isCardMailboxId, mailboxKeyHash, ownsCardMailbox, parseRedeemCode, sanitizeAvatar, sanitizeFigure, sanitizeStand, sanitizeVillage, QUEST_ID, validMailboxKey, validRedeemKey, verifyNote, verifyRedeemCode, type MailboxAction, type MailboxNote, type MailboxQuest, type MailboxSettings, type MailboxStand, type MailboxReply, type MailboxView, type MailboxVillage } from '@brett-und-blatt/online';
import type { RedeemLimiterLike } from './redeem';

/*
 * `POST /briefkasten/<Kennung>/<binden|einwerfen|abholen|loesen>` – Backzeit-Briefkasten (Plan
 * `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9). Home Assistant wirft unterschriebene Gutscheine ein, die
 * verbundene App holt sie ab und löst sie über `/einloesen` ein. Gespeichert werden je Briefkasten nur der Hash des
 * Geräte-Schlüssels, die offenen Codes und ein grober Zeitpunkt des letzten Zugriffs – kein Pass, kein Name, kein Gerät.
 * Die Briefkästen liegen im selben Durable Object wie die eingelösten Kennungen (`RedeemLedger`), damit „noch nicht
 * eingelöst“ ohne Wettlauf geprüft wird. Ohne Secret `BACKZEIT_KEY` gibt es die Endpunkte nicht (404 `aus`).
 *
 * Passbild, Dorfstand und Lob (#1575, #1576, #1578): Die verbundene App meldet (`melden`, mit Schlüssel) das Passbild
 * (ein Emoji aus `AVATARS`), das Aussehen des Tierbegleiters (`figur`, Text mit höchstens 160 Zeichen, `sanitizeFigure`) und den
 * Dorfstand (zwei Zahlen); Home Assistant liest beides mit der Kennung (`lesen`, holt
 * nichts ab). Ein Lob wirft Home Assistant unterschrieben ein (`lob`, HMAC mit `BACKZEIT_KEY`, Vorspann `brett-und-blatt:lob:`,
 * an die Kennung gebunden); die App bekommt es beim Abholen und quittiert es (`quittieren`), danach ist es beim Server weg.
 */

export type DepositOutcome = { outcome: 'ok' | 'again' | 'full' | 'used'; open: number; bound: boolean };

/** Was der Endpunkt vom Durable Object braucht (im Test nachgebildet). */
export interface MailboxStoreLike {
  bind(id: string, keyHash: string): Promise<'ok' | 'again' | 'bound'>;
  deposit(id: string, code: string, codeId: string): Promise<DepositOutcome>;
  /** `owner`: Der Schlüssel gehört nachweislich zur Kennung (Briefkasten aus der Rettungskarte). */
  collect(id: string, keyHash: string, owner: boolean): Promise<{ codes: string[] } | 'key' | 'none'>;
  release(id: string, keyHash: string, owner: boolean): Promise<'ok' | 'key' | 'none'>;
  /** Abholen samt offener Lobe (#1578); ersetzt `collect`, wenn vorhanden. */
  collectAll?(id: string, keyHash: string, owner: boolean): Promise<{ codes: string[]; notes: MailboxNote[]; quests?: MailboxQuest[]; confirmed?: string[]; settings?: MailboxSettings } | 'key' | 'none'>;
  report(id: string, keyHash: string, owner: boolean, report: { avatar: string | null; figure?: string | null; village: MailboxVillage | null; stand?: MailboxStand[] | null }): Promise<'ok' | 'key' | 'none'>;
  view(id: string): Promise<MailboxView | 'none'>;
  note(id: string, note: Omit<MailboxNote, 'at'>): Promise<'ok' | 'again' | 'full'>;
  ack(id: string, keyHash: string, owner: boolean, ids: string[], more?: { quests?: string[]; confirmed?: string[] }): Promise<'ok' | 'key' | 'none'>;
  /** Quest von zu Hause, Bestätigung und Elternschalter (Q3, #1655). */
  offer?(id: string, offer: Omit<MailboxQuest, 'at'>): Promise<'ok' | 'again' | 'full'>;
  confirm?(id: string, questId: string): Promise<'ok' | 'again' | 'full'>;
  setting?(id: string, name: 'erst-aufgabe', on: boolean, zeit: number): Promise<'ok' | 'again'>;
}

export interface MailboxDeps {
  key: string | undefined;
  /** Schalter `briefkasten-pass` (#1359): ohne ihn gibt es `melden`, `lesen`, `lob`, `quest`, `bestaetigen` und `einstellung` nicht (404 `aus`). Q3 hat keinen eigenen Schalter (Cornelius, 19.12.2026). */
  passOn?: boolean;
  store: () => MailboxStoreLike;
  limiter: () => RedeemLimiterLike;
  /**
   * Bremse fürs Anlegen (Audit SRV-A-5): Sekunden bis zum nächsten erlaubten `binden` dieses Absenders, 0 = frei (und gezählt).
   * Ohne Angabe ungebremst (Tests).
   */
  createBrake?: () => Promise<number>;
}

type Result = { status: number; reply: MailboxReply; retryAfter?: number };

const fail = (status: number, error: Extract<MailboxReply, { ok: false }>['error'], retryAfter?: number): Result => ({ status, reply: { ok: false, error }, ...(retryAfter ? { retryAfter } : {}) });

/** Bearbeitet eine Briefkasten-Anfrage. Herkunft prüft der Aufrufer (Einwerfen geht auch ohne `Origin`, aus Home Assistant). */
export async function handleMailbox(action: MailboxAction, id: string, bodyText: string, deps: MailboxDeps): Promise<Result> {
  if (!validRedeemKey(deps.key)) return fail(404, 'aus');
  if ((action === 'melden' || action === 'lesen' || action === 'lob' || action === 'quest' || action === 'bestaetigen' || action === 'einstellung') && !deps.passOn) return fail(404, 'aus');
  let body: { code?: unknown; schluessel?: unknown; bild?: unknown; figur?: unknown; dorf?: unknown; lob?: unknown; stand?: unknown; quests?: unknown; bestaetigt?: unknown; angebot?: unknown; einstellung?: unknown };
  try {
    if (bodyText.length > (action === 'lob' || action === 'quittieren' || action === 'quest' ? 2000 : action === 'melden' ? 1200 : 400)) throw new Error('size');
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

  if (action === 'lesen') {
    const view = await deps.store().view(id);
    if (view === 'none') return fail(404, 'none');
    return { status: 200, reply: { ok: true, open: view.open, ...(view.avatar ? { bild: view.avatar } : {}), ...(view.figure ? { figur: view.figure } : {}), ...(view.village ? { dorf: { brezeln: view.village.pretzels, proMinute: view.village.perMinute, stand: new Date(view.village.at).toISOString() } } : {}), ...(view.stand?.length ? { zaehler: view.stand } : {}), ...(view.erstAufgabe !== undefined ? { erstAufgabe: view.erstAufgabe } : {}) } };
  }

  if (action === 'quest' || action === 'bestaetigen' || action === 'einstellung') {
    const store = deps.store();
    if (action === 'quest' ? !store.offer : action === 'bestaetigen' ? !store.confirm : !store.setting) return fail(404, 'aus');
    let outcome: 'ok' | 'again' | 'full' | null = null;
    if (action === 'quest') {
      const offer = await verifyQuestOffer(body.angebot, id, deps.key);
      if (offer) outcome = await store.offer!(id, offer);
    } else if (action === 'bestaetigen') {
      const questId = await verifyQuestConfirm(body.bestaetigt, id, deps.key);
      if (questId) outcome = await store.confirm!(id, questId);
    } else {
      const setting = await verifyQuestSetting(body.einstellung, id, deps.key, Date.now());
      if (setting) outcome = await store.setting!(id, setting.name, setting.on, setting.zeit);
    }
    if (!outcome) {
      await limiter.miss();
      return fail(400, 'invalid');
    }
    if (outcome === 'full') return fail(409, 'full');
    return { status: 200, reply: { ok: true, ...(outcome === 'again' ? { again: true as const } : {}) } };
  }

  if (action === 'lob') {
    const note = await verifyNote(body.lob, id, deps.key);
    if (!note) {
      await limiter.miss();
      return fail(400, 'invalid');
    }
    const outcome = await deps.store().note(id, note);
    if (outcome === 'full') return fail(409, 'full');
    return { status: 200, reply: { ok: true, ...(outcome === 'again' ? { again: true as const } : {}) } };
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
    // Jedes Verbinden kann einen neuen Briefkasten anlegen; ein Gerät verbindet sich selten, ein Skript dagegen beliebig oft.
    const wait = deps.createBrake ? await deps.createBrake() : 0;
    if (wait) return fail(429, 'rate', wait);
    const outcome = await store.bind(id, keyHash);
    if (outcome === 'bound') {
      await limiter.miss();
      return fail(409, 'bound');
    }
    return { status: 200, reply: { ok: true, ...(outcome === 'again' ? { again: true as const } : {}) } };
  }

  if (action === 'melden' || action === 'quittieren') {
    let outcome: 'ok' | 'key' | 'none';
    if (action === 'melden') {
      const avatar = body.bild === undefined ? null : sanitizeAvatar(body.bild);
      const figure = body.figur === undefined ? null : sanitizeFigure(body.figur);
      const village = body.dorf === undefined ? null : sanitizeVillage(body.dorf, Date.now());
      const stand = body.stand === undefined ? null : sanitizeStand(body.stand);
      if ((body.bild !== undefined && !avatar) || (body.figur !== undefined && !figure) || (body.dorf !== undefined && !village) || (body.stand !== undefined && !stand) || (!avatar && !figure && !village && !stand)) return fail(400, 'body');
      outcome = await store.report(id, keyHash, owner, { avatar, figure, village, ...(stand ? { stand } : {}) });
    } else {
      const ids = Array.isArray(body.lob) ? body.lob.filter((v): v is string => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v)).slice(0, 20) : [];
      const questIds = Array.isArray(body.quests) ? body.quests.filter((v): v is string => typeof v === 'string' && QUEST_ID.test(v)).slice(0, 10) : [];
      const confirmedIds = Array.isArray(body.bestaetigt) ? body.bestaetigt.filter((v): v is string => typeof v === 'string' && QUEST_ID.test(v)).slice(0, 10) : [];
      if (!ids.length && !questIds.length && !confirmedIds.length) return fail(400, 'body');
      outcome = await store.ack(id, keyHash, owner, ids, { quests: questIds, confirmed: confirmedIds });
    }
    if (outcome === 'key') {
      await limiter.miss();
      return fail(403, 'key');
    }
    if (outcome === 'none') return fail(404, 'none');
    return { status: 200, reply: { ok: true } };
  }

  if (action === 'abholen' && store.collectAll) {
    const got = await store.collectAll(id, keyHash, owner);
    if (got === 'key') {
      await limiter.miss();
      return fail(403, 'key');
    }
    if (got === 'none') return fail(404, 'none');
    const ea = got.settings?.erstAufgabe;
    return {
      status: 200,
      reply: {
        ok: true,
        codes: got.codes,
        ...(got.notes.length ? { lob: got.notes.map((n) => ({ id: n.id, text: n.text, stempel: n.stamp, at: n.at })) } : {}),
        ...(got.quests?.length ? { quests: got.quests.map(questWire) } : {}),
        ...(got.confirmed?.length ? { bestaetigt: got.confirmed } : {}),
        ...(ea ? { einstellungen: { erstAufgabe: ea.on } } : {}),
      },
    };
  }

  const outcome = action === 'abholen' ? await store.collect(id, keyHash, owner) : await store.release(id, keyHash, owner);
  if (outcome === 'key') {
    await limiter.miss();
    return fail(403, 'key');
  }
  if (outcome === 'none') return fail(404, 'none');
  return { status: 200, reply: outcome === 'ok' ? { ok: true } : { ok: true, codes: outcome.codes } };
}
