import { describe, expect, it } from 'vitest';
import { ackNotes, ackQuestItems, addNote, addQuestConfirmation, addQuestOffer, applyQuestSetting, applyReport, questMac, questOfferSigned, questSettingSigned, cardMailboxId, cardMailboxKey, decideBind, depositCode, dropRedeemed, emptyMailbox, mailboxView, makeRedeemCode, mayOpenMailbox, noteMac, parseRedeemCode, type MailboxState } from '@brett-und-blatt/online';
import { handleMailbox, type MailboxDeps, type MailboxStoreLike } from '../src/mailbox';

// Nur ein Testschlüssel – kein echter Schlüssel gehört ins Repo.
const TEST_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const BOX = 'ab'.repeat(16);
const DEVICE = '1'.repeat(32);
const SIBLING = '2'.repeat(32);

/** Nachgebildetes Durable Object (wie `RedeemLedger`) und Bremse. */
function fakeDeps(key: string | null = TEST_KEY) {
  const boxes = new Map<string, MailboxState>();
  const redeemed = new Set<string>();
  let misses = 0;
  let blocked = 0;
  const clean = (state: MailboxState) => dropRedeemed(state, (id) => redeemed.has(id));
  const store: MailboxStoreLike = {
    async bind(id, keyHash) {
      const state = boxes.get(id);
      const outcome = decideBind(state, keyHash);
      if (outcome === 'ok') boxes.set(id, { ...(state ?? emptyMailbox(1)), keyHash });
      return outcome;
    },
    async deposit(id, code, codeId) {
      const before = clean(boxes.get(id) ?? emptyMailbox(1));
      if (redeemed.has(codeId)) return { outcome: 'used', open: before.codes.length, bound: !!before.keyHash };
      const { outcome, state } = depositCode(before, parseRedeemCode(code)!, 2);
      if (outcome === 'ok') boxes.set(id, state);
      return { outcome, open: state.codes.length, bound: !!state.keyHash };
    },
    async collect(id, keyHash, owner) {
      const state = boxes.get(id);
      if (!state) return 'none';
      if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
      if (owner && !state.keyHash) boxes.set(id, { ...state, keyHash });
      return { codes: clean(state).codes };
    },
    async release(id, keyHash, owner) {
      const state = boxes.get(id);
      if (!state) return 'none';
      if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
      boxes.delete(id);
      return 'ok';
    },
    async collectAll(id, keyHash, owner) {
      const got = await this.collect(id, keyHash, owner);
      if (typeof got === 'string') return got;
      const box = boxes.get(id);
      return { codes: got.codes, notes: box?.notes ?? [], ...(box?.quests ? { quests: box.quests } : {}), ...(box?.confirmed ? { confirmed: box.confirmed } : {}), ...(box?.settings ? { settings: box.settings } : {}) };
    },
    async report(id, keyHash, owner, report) {
      const state = boxes.get(id);
      if (!state) return 'none';
      if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
      const next = applyReport(state, report, 3);
      if (next) boxes.set(id, next);
      return 'ok';
    },
    async view(id) {
      const state = boxes.get(id);
      return state ? mailboxView(clean(state)) : 'none';
    },
    async note(id, note) {
      const { outcome, state } = addNote(boxes.get(id) ?? emptyMailbox(1), note, 4);
      if (outcome === 'ok') boxes.set(id, state);
      return outcome;
    },
    async ack(id, keyHash, owner, ids, more) {
      const state = boxes.get(id);
      if (!state) return 'none';
      if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
      const next = ackQuestItems(ackNotes(state, ids) ?? state, more ?? {}) ?? ackNotes(state, ids);
      if (next) boxes.set(id, next);
      return 'ok';
    },
    async offer(id, offer) {
      const { outcome, state } = addQuestOffer(boxes.get(id) ?? emptyMailbox(1), offer, 5);
      if (outcome === 'ok') boxes.set(id, state);
      return outcome;
    },
    async confirm(id, questId) {
      const { outcome, state } = addQuestConfirmation(boxes.get(id) ?? emptyMailbox(1), questId, 5);
      if (outcome === 'ok') boxes.set(id, state);
      return outcome;
    },
    async setting(id, name, on, zeit) {
      const { outcome, state } = applyQuestSetting(boxes.get(id) ?? emptyMailbox(1), name, on, zeit, 5);
      if (outcome === 'ok') boxes.set(id, state);
      return outcome;
    },
  };
  const deps: MailboxDeps = {
    key: key ?? undefined,
    passOn: true,
    store: () => store,
    limiter: () => ({ wait: async () => blocked, miss: async () => void misses++ }),
  };
  return { deps, boxes, redeemed, misses: () => misses, block: (s: number) => (blocked = s) };
}

const keyBody = (schluessel: string) => JSON.stringify({ schluessel });
const codeBody = (code: string) => JSON.stringify({ code });

describe('POST /briefkasten/<Kennung>/…', () => {
  it('ohne Schlüssel gibt es den Briefkasten nicht', async () => {
    const { deps } = fakeDeps(null);
    expect(await handleMailbox('binden', BOX, keyBody(DEVICE), deps)).toMatchObject({ status: 404, reply: { error: 'aus' } });
  });

  it('Verbinden zählt die Bremse fürs Anlegen und hält bei Sperre an (SRV-A-5)', async () => {
    const { deps, boxes } = fakeDeps();
    let wait = 0;
    let taken = 0;
    deps.createBrake = async () => {
      if (!wait) taken++;
      return wait;
    };
    expect(await handleMailbox('binden', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true } });
    expect(taken).toBe(1);
    wait = 120;
    expect(await handleMailbox('binden', 'cd'.repeat(16), keyBody(DEVICE), deps)).toEqual({ status: 429, reply: { ok: false, error: 'rate' }, retryAfter: 120 });
    expect(boxes.has('cd'.repeat(16))).toBe(false);
  });

  it('erstes Verbinden gewinnt; das Geschwisterkind hört „schon verbunden“', async () => {
    const { deps, misses } = fakeDeps();
    expect(await handleMailbox('binden', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true } });
    expect(await handleMailbox('binden', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true, again: true } });
    expect(await handleMailbox('binden', BOX, keyBody(SIBLING), deps)).toMatchObject({ status: 409, reply: { error: 'bound' } });
    expect(await handleMailbox('abholen', BOX, keyBody(SIBLING), deps)).toMatchObject({ status: 403, reply: { error: 'key' } });
    expect(misses()).toBe(2);
  });

  it('nimmt nur echte, noch nicht eingelöste Gutscheine an und gibt sie dem verbundenen Gerät', async () => {
    const { deps, redeemed, misses } = fakeDeps();
    const code = await makeRedeemCode(TEST_KEY, 15, '0123456789abcdef');
    // Einwerfen geht auch, bevor ein Gerät verbunden ist.
    expect(await handleMailbox('einwerfen', BOX, codeBody(code), deps)).toEqual({ status: 200, reply: { ok: true, open: 1, bound: false } });
    expect(await handleMailbox('einwerfen', BOX, codeBody(code), deps)).toEqual({ status: 200, reply: { ok: true, open: 1, bound: false, again: true } });
    const forged = code.replace('b1.15.', 'b1.60.');
    expect(await handleMailbox('einwerfen', BOX, codeBody(forged), deps)).toMatchObject({ status: 400, reply: { error: 'invalid' } });
    expect(await handleMailbox('einwerfen', BOX, codeBody('Müll'), deps)).toMatchObject({ status: 400, reply: { error: 'invalid' } });
    expect(misses()).toBe(2);
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    expect(await handleMailbox('abholen', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true, codes: [code] } });
    // Eingelöste Codes verschwinden und lassen sich nicht noch einmal einwerfen.
    redeemed.add('0123456789abcdef');
    expect(await handleMailbox('abholen', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true, codes: [] } });
    expect(await handleMailbox('einwerfen', BOX, codeBody(code), deps)).toMatchObject({ status: 409, reply: { error: 'used' } });
  });

  it('Lösen geht nur mit dem Geräte-Schlüssel; danach ist der Briefkasten weg', async () => {
    const { deps, boxes } = fakeDeps();
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    expect(await handleMailbox('loesen', BOX, keyBody(SIBLING), deps)).toMatchObject({ status: 403 });
    expect(await handleMailbox('loesen', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true } });
    expect(boxes.size).toBe(0);
    expect(await handleMailbox('abholen', BOX, keyBody(DEVICE), deps)).toMatchObject({ status: 404, reply: { error: 'none' } });
  });

  it('prüft den Körper und bremst', async () => {
    const { deps, block } = fakeDeps();
    expect((await handleMailbox('binden', BOX, 'kein json', deps)).reply).toMatchObject({ error: 'body' });
    expect((await handleMailbox('binden', BOX, keyBody('kurz'), deps)).reply).toMatchObject({ error: 'body' });
    expect((await handleMailbox('einwerfen', BOX, '{}', deps)).reply).toMatchObject({ error: 'body' });
    expect((await handleMailbox('abholen', BOX, 'null', deps)).reply).toMatchObject({ error: 'body' });
    expect((await handleMailbox('abholen', BOX, 'x'.repeat(500), deps)).reply).toMatchObject({ error: 'body' });
    block(30);
    expect(await handleMailbox('binden', BOX, keyBody(DEVICE), deps)).toMatchObject({ status: 429, retryAfter: 30, reply: { error: 'rate' } });
  });

  it('Briefkasten aus der Rettungskarte: nur der passende Schlüssel holt ab, verbunden wird nicht', async () => {
    const { deps, misses } = fakeDeps();
    const key = await cardMailboxKey('ABCD2345EFGH6789');
    const id = await cardMailboxId(key);
    const code = await makeRedeemCode(TEST_KEY, 15, '00112233445566ff');
    // Home Assistant kennt nur die Kennung: einwerfen ja, abholen nein.
    expect(await handleMailbox('einwerfen', id, codeBody(code), deps)).toEqual({ status: 200, reply: { ok: true, open: 1, bound: false } });
    expect(await handleMailbox('abholen', id, keyBody(DEVICE), deps)).toMatchObject({ status: 403, reply: { error: 'key' } });
    expect(await handleMailbox('binden', id, keyBody(DEVICE), deps)).toMatchObject({ status: 403, reply: { error: 'key' } });
    expect(await handleMailbox('binden', id, keyBody(key), deps)).toMatchObject({ status: 403, reply: { error: 'key' } });
    expect(misses()).toBe(3);
    // Jedes Gerät mit diesem Pass rechnet denselben Schlüssel aus und holt ab – beliebig viele.
    expect(await handleMailbox('abholen', id, keyBody(key), deps)).toEqual({ status: 200, reply: { ok: true, codes: [code] } });
    expect(await handleMailbox('abholen', id, keyBody(key), deps)).toEqual({ status: 200, reply: { ok: true, codes: [code] } });
    // Danach meldet das Einwerfen „verbunden“.
    const second = await makeRedeemCode(TEST_KEY, 5, '00112233445566fe');
    expect(await handleMailbox('einwerfen', id, codeBody(second), deps)).toEqual({ status: 200, reply: { ok: true, open: 2, bound: true } });
    // Noch kein Briefkasten (nichts eingeworfen): `none`, und der Server legt nichts an.
    const otherKey = await cardMailboxKey('ZZZZ2345EFGH6789');
    const { deps: fresh, boxes } = fakeDeps();
    expect(await handleMailbox('abholen', await cardMailboxId(otherKey), keyBody(otherKey), fresh)).toMatchObject({ status: 404, reply: { error: 'none' } });
    expect(boxes.size).toBe(0);
  });
});

describe('Passbild, Dorfstand und Lob (#1575, #1576, #1578)', () => {
  it('ohne den Schalter briefkasten-pass gibt es melden, lesen und lob nicht', async () => {
    const { deps } = fakeDeps();
    const aus = { ...deps, passOn: false };
    await handleMailbox('binden', BOX, keyBody(DEVICE), aus);
    expect((await handleMailbox('lesen', BOX, '{}', aus)).reply).toEqual({ ok: false, error: 'aus' });
    expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, bild: '🦒' }), aus)).status).toBe(404);
    expect((await handleMailbox('abholen', BOX, keyBody(DEVICE), aus)).status).toBe(200);
  });

  const lob = async (id: string, text: string, stempel = '', box = BOX) => ({ id, text, stempel, mac: await noteMac(TEST_KEY, box, id, stempel, text) });

  it('die verbundene App meldet Passbild und Dorfstand, Home Assistant liest sie ohne Schlüssel', async () => {
    const { deps } = fakeDeps();
    expect((await handleMailbox('binden', BOX, keyBody(DEVICE), deps)).status).toBe(200);
    const meldung = await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, bild: '🦒', dorf: { brezeln: 12930.7, proMinute: 37.54 } }), deps);
    expect(meldung.status).toBe(200);
    const gelesen = await handleMailbox('lesen', BOX, '{}', deps);
    expect(gelesen.reply).toMatchObject({ ok: true, open: 0, bild: '🦒', dorf: { brezeln: 12930, proMinute: 37.5 } });
    expect(gelesen.reply).not.toHaveProperty('codes');
  });

  it('die App meldet das Tieraussehen, Home Assistant liest es als figur; Ungültiges wird abgelehnt', async () => {
    const { deps } = fakeDeps();
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    const figur = 'tier:fuchs;fell:3;muster:punkte;hut:krone-2;brille:rund-5;hals:fliege-1';
    expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, figur }), deps)).status).toBe(200);
    expect((await handleMailbox('lesen', BOX, '{}', deps)).reply).toMatchObject({ ok: true, figur });
    for (const bad of ['', 'x'.repeat(161), 'tier:Fuchs', 'fell:3', 'tier:fuchs;tier:baer', 'tier:fuchs;evil:1', 'tier:fuchs;hut:<b>', 42, null]) {
      expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, figur: bad }), deps)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await handleMailbox('lesen', BOX, '{}', deps)).reply).toMatchObject({ figur });
  });

  it('melden geht nur mit dem passenden Schlüssel und nur mit Bildern aus dem Pass', async () => {
    const { deps } = fakeDeps();
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: SIBLING, bild: '🦒' }), deps)).status).toBe(403);
    expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, bild: '💩' }), deps)).status).toBe(400);
    expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, dorf: { brezeln: -1, proMinute: 1 } }), deps)).status).toBe(400);
    expect((await handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE }), deps)).status).toBe(400);
    expect((await handleMailbox('lesen', 'cd'.repeat(16), '{}', deps)).status).toBe(404);
  });

  it('ein unterschriebenes Lob kommt beim Abholen an und ist nach dem Quittieren weg', async () => {
    const { deps, boxes } = fakeDeps();
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    const eins = await lob('0123456789abcdef', 'Super aufgeräumt!', 'stern');
    expect((await handleMailbox('lob', BOX, JSON.stringify({ lob: eins }), deps)).status).toBe(200);
    expect((await handleMailbox('lob', BOX, JSON.stringify({ lob: eins }), deps)).reply).toMatchObject({ ok: true, again: true });
    const geholt = await handleMailbox('abholen', BOX, keyBody(DEVICE), deps);
    expect(geholt.reply).toMatchObject({ ok: true, lob: [{ id: '0123456789abcdef', text: 'Super aufgeräumt!', stempel: 'stern' }] });
    expect((await handleMailbox('quittieren', BOX, JSON.stringify({ schluessel: DEVICE, lob: ['0123456789abcdef'] }), deps)).status).toBe(200);
    expect(boxes.get(BOX)?.notes).toBeUndefined();
  });

  it('ohne gültige Unterschrift, mit fremdem Stempel oder für einen anderen Briefkasten gibt es kein Lob', async () => {
    const { deps, misses } = fakeDeps();
    const gut = await lob('0123456789abcdef', 'Danke!');
    expect((await handleMailbox('lob', BOX, JSON.stringify({ lob: { ...gut, text: 'Gefälscht' } }), deps)).status).toBe(400);
    expect((await handleMailbox('lob', 'cd'.repeat(16), JSON.stringify({ lob: gut }), deps)).status).toBe(400);
    const stempel = { id: '0123456789abcdef', text: '', stempel: 'totenkopf', mac: await noteMac(TEST_KEY, BOX, '0123456789abcdef', 'totenkopf', '') };
    expect((await handleMailbox('lob', BOX, JSON.stringify({ lob: stempel }), deps)).status).toBe(400);
    expect((await handleMailbox('lob', BOX, JSON.stringify({ lob: await lob('0123456789abcdef', 'x'.repeat(141)) }), deps)).status).toBe(400);
    expect(misses()).toBe(4);
  });
});

describe('Quests von zu Hause und Elternschalter (Q3, #1655)', () => {
  const offerWire = async (patch: Record<string, unknown> = {}) => {
    const o = { id: 'tisch-decken', vorlage: 'bestaetigt', soll: 1, titel: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', von: 'Mama', belohnung: 'backzeit:10', koop: false, ...patch };
    const mac = await questMac(TEST_KEY, questOfferSigned(BOX, { id: o.id as string, tpl: o.vorlage as string, n: o.soll as number, title: o.titel as string, text: o.text as string, from: o.von as string, reward: o.belohnung as string, coop: o.koop as boolean }));
    return { ...o, mac };
  };
  const body = (field: string, value: unknown) => JSON.stringify({ [field]: value });

  it('gibt es nur mit dem Schalter briefkasten-pass (kein eigener Schalter für Q3)', async () => {
    const { deps } = fakeDeps();
    deps.passOn = false;
    for (const action of ['quest', 'bestaetigen', 'einstellung'] as const) expect(await handleMailbox(action, BOX, '{}', deps)).toMatchObject({ status: 404, reply: { error: 'aus' } });
  });

  it('nimmt nur unterschriebene Angebote an; die App holt sie ab und quittiert', async () => {
    const { deps, misses } = fakeDeps();
    const wire = await offerWire();
    expect(await handleMailbox('quest', BOX, body('angebot', wire), deps)).toEqual({ status: 200, reply: { ok: true } });
    expect(await handleMailbox('quest', BOX, body('angebot', wire), deps)).toEqual({ status: 200, reply: { ok: true, again: true } });
    expect(await handleMailbox('quest', BOX, body('angebot', { ...wire, soll: 3 }), deps)).toMatchObject({ status: 400, reply: { error: 'invalid' } });
    expect(await handleMailbox('quest', BOX, body('angebot', { ...wire, mac: '0'.repeat(32) }), deps)).toMatchObject({ status: 400 });
    expect(misses()).toBe(2);
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    const got = await handleMailbox('abholen', BOX, keyBody(DEVICE), deps);
    expect(got).toEqual({ status: 200, reply: { ok: true, codes: [], quests: [{ id: 'tisch-decken', vorlage: 'bestaetigt', soll: 1, titel: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', von: 'Mama', belohnung: 'backzeit:10', koop: false }] } });
    // Ein fremdes Gerät kommt nicht heran.
    expect(await handleMailbox('abholen', BOX, keyBody(SIBLING), deps)).toMatchObject({ status: 403 });
    expect(await handleMailbox('quittieren', BOX, JSON.stringify({ schluessel: DEVICE, quests: ['tisch-decken'] }), deps)).toEqual({ status: 200, reply: { ok: true } });
    expect(await handleMailbox('abholen', BOX, keyBody(DEVICE), deps)).toEqual({ status: 200, reply: { ok: true, codes: [] } });
    expect(await handleMailbox('quittieren', BOX, keyBody(DEVICE), deps)).toMatchObject({ status: 400 });
  });

  it('Bestätigung und Elternschalter: nur unterschrieben, Schalter bleibt stehen, nur Neueres überschreibt', async () => {
    const { deps } = fakeDeps();
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    const confirm = { quest: 'tisch-decken', mac: await questMac(TEST_KEY, ['bestaetigt', BOX, 'tisch-decken'].join('\n')) };
    expect(await handleMailbox('bestaetigen', BOX, body('bestaetigt', confirm), deps)).toEqual({ status: 200, reply: { ok: true } });
    expect(await handleMailbox('bestaetigen', BOX, body('bestaetigt', { ...confirm, quest: 'anderes-ding' }), deps)).toMatchObject({ status: 400 });
    const zeit = Math.floor(Date.now() / 1000);
    const setting = async (on: boolean, at: number) => ({ name: 'erst-aufgabe', wert: on ? 1 : 0, zeit: at, mac: await questMac(TEST_KEY, questSettingSigned(BOX, 'erst-aufgabe', on, at)) });
    expect(await handleMailbox('einstellung', BOX, body('einstellung', await setting(true, zeit)), deps)).toEqual({ status: 200, reply: { ok: true } });
    let got = await handleMailbox('abholen', BOX, keyBody(DEVICE), deps);
    expect(got.reply).toEqual({ ok: true, codes: [], bestaetigt: ['tisch-decken'], einstellungen: { erstAufgabe: true } });
    await handleMailbox('quittieren', BOX, JSON.stringify({ schluessel: DEVICE, bestaetigt: ['tisch-decken'] }), deps);
    // Der Schalter bleibt, auch nach dem Quittieren; eine ältere Nachricht hebt ihn nicht auf.
    expect(await handleMailbox('einstellung', BOX, body('einstellung', await setting(false, zeit - 10)), deps)).toEqual({ status: 200, reply: { ok: true, again: true } });
    got = await handleMailbox('abholen', BOX, keyBody(DEVICE), deps);
    expect(got.reply).toEqual({ ok: true, codes: [], einstellungen: { erstAufgabe: true } });
    // Aufheben: eine neuere „Aus“-Nachricht.
    expect(await handleMailbox('einstellung', BOX, body('einstellung', await setting(false, zeit + 5)), deps)).toEqual({ status: 200, reply: { ok: true } });
    got = await handleMailbox('abholen', BOX, keyBody(DEVICE), deps);
    expect(got.reply).toEqual({ ok: true, codes: [], einstellungen: { erstAufgabe: false } });
    // Home Assistant sieht den Stand des Schalters beim Lesen (ohne etwas abzuholen).
    expect(await handleMailbox('lesen', BOX, '{}', deps)).toEqual({ status: 200, reply: { ok: true, open: 0, erstAufgabe: false } });
  });

  it('Zähler melden (nur Zahlen) und lesen', async () => {
    const { deps, boxes } = fakeDeps();
    await handleMailbox('binden', BOX, keyBody(DEVICE), deps);
    const report = (stand: unknown) => handleMailbox('melden', BOX, JSON.stringify({ schluessel: DEVICE, stand }), deps);
    expect(await report([{ quest: 'tisch-decken', n: 1 }, { quest: 'familie-spielt', n: 3 }])).toEqual({ status: 200, reply: { ok: true } });
    expect(await report([{ quest: 'tisch-decken', n: 'viele' }])).toMatchObject({ status: 400 });
    expect(await report([{ quest: 'Anna Müller', n: 1 }])).toMatchObject({ status: 400 });
    expect(await report([])).toMatchObject({ status: 400 });
    expect(boxes.get(BOX)?.stand).toEqual([{ quest: 'tisch-decken', n: 1 }, { quest: 'familie-spielt', n: 3 }]);
    expect(await handleMailbox('lesen', BOX, '{}', deps)).toEqual({ status: 200, reply: { ok: true, open: 0, zaehler: [{ quest: 'tisch-decken', n: 1 }, { quest: 'familie-spielt', n: 3 }] } });
  });
});
