import { describe, expect, it } from 'vitest';
import { decideBind, depositCode, dropRedeemed, emptyMailbox, makeRedeemCode, mailboxKeyMatches, parseRedeemCode, type MailboxState } from '@brett-und-blatt/online';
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
    async collect(id, keyHash) {
      const state = boxes.get(id);
      if (!state) return 'none';
      if (!mailboxKeyMatches(state, keyHash)) return 'key';
      return { codes: clean(state).codes };
    },
    async release(id, keyHash) {
      const state = boxes.get(id);
      if (!state) return 'none';
      if (!mailboxKeyMatches(state, keyHash)) return 'key';
      boxes.delete(id);
      return 'ok';
    },
  };
  const deps: MailboxDeps = {
    key: key ?? undefined,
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
});
