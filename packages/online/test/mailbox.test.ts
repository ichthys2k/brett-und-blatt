import { describe, expect, it } from 'vitest';
import { cardMailboxId, cardMailboxKey, isCardMailboxId, mayOpenMailbox, ownsCardMailbox, MAILBOX_IDLE_MS, MAILBOX_OPEN_MAX, MAILBOX_TOUCH_MS, decideBind, depositCode, dropRedeemed, emptyMailbox, mailboxExpired, mailboxKeyHash, mailboxKeyMatches, makeRedeemCode, parseMailboxId, parseMailboxPath, parseRedeemCode, touchMailbox, validMailboxKey } from '../src';

const TEST_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const BOX = '0123456789abcdef0123456789abcdef';

describe('Backzeit-Briefkasten', () => {
  it('liest Kennungen aus Links und Text', () => {
    expect(parseMailboxId(BOX)).toBe(BOX);
    expect(parseMailboxId(`https://spiele.lipponer.de/#/verbinden/${BOX.toUpperCase()}`)).toBe(BOX);
    expect(parseMailboxId(` ${BOX}/ `)).toBe(BOX);
    for (const bad of ['', 'abc', BOX.slice(1), `${BOX}0`, 'g'.repeat(32)]) expect(parseMailboxId(bad), bad).toBeNull();
    expect(validMailboxKey('a'.repeat(32))).toBe(true);
    expect(validMailboxKey('A'.repeat(32))).toBe(false);
  });

  it('Briefkasten aus der Rettungskarte: fester Prüfwert (gleich im Familienrat, Repo startseite)', async () => {
    const key = await cardMailboxKey('ABCD2345EFGH6789');
    expect(key).toBe('7547a7b87c88e067fe0d0ce7a81dd076');
    const id = await cardMailboxId(key);
    expect(id).toBe('431f9e3c41b543bdbaaffbdbe5475bdd4a73579b');
    expect(isCardMailboxId(id)).toBe(true);
    expect(isCardMailboxId(BOX)).toBe(false);
    // Die Verbinde-Links bleiben bei 32 Zeichen; eine Karten-Kennung ist kein Verbinde-Code.
    expect(parseMailboxId(id)).toBeNull();
    expect(await ownsCardMailbox(id, key)).toBe(true);
    expect(await ownsCardMailbox(id, '1'.repeat(32))).toBe(false);
    expect(await ownsCardMailbox(BOX, key)).toBe(false);
    expect(mayOpenMailbox(undefined, 'x', true)).toBe(true);
    expect(mayOpenMailbox(emptyMailbox(0), 'x', false)).toBe(false);
  });

  it('liest Pfade', () => {
    expect(parseMailboxPath(`/briefkasten/${BOX}/einwerfen`)).toEqual({ id: BOX, action: 'einwerfen' });
    expect(parseMailboxPath(`/briefkasten/${'a'.repeat(40)}/abholen`)).toEqual({ id: 'a'.repeat(40), action: 'abholen' });
    expect(parseMailboxPath(`/briefkasten/${'a'.repeat(36)}/abholen`)).toBeNull();
    expect(parseMailboxPath(`/briefkasten/${BOX}/oeffnen`)).toBeNull();
    expect(parseMailboxPath('/briefkasten/kurz/binden')).toBeNull();
  });

  it('erstes Verbinden gewinnt', async () => {
    const mine = await mailboxKeyHash('1'.repeat(32));
    const other = await mailboxKeyHash('2'.repeat(32));
    expect(mine).toMatch(/^[0-9a-f]{64}$/);
    expect(decideBind(undefined, mine)).toBe('ok');
    const bound = { ...emptyMailbox(0), keyHash: mine };
    expect(decideBind(bound, mine)).toBe('again');
    expect(decideBind(bound, other)).toBe('bound');
    expect(mailboxKeyMatches(bound, mine)).toBe(true);
    expect(mailboxKeyMatches(emptyMailbox(0), mine)).toBe(false);
  });

  it('wirft ein, begrenzt und räumt eingelöste Codes weg', async () => {
    let state = emptyMailbox(0);
    const first = parseRedeemCode(await makeRedeemCode(TEST_KEY, 10, '0000000000000000'))!;
    let step = depositCode(state, first, 5);
    expect(step.outcome).toBe('ok');
    state = step.state;
    expect(depositCode(state, first, 6).outcome).toBe('again');
    for (let i = 1; i < MAILBOX_OPEN_MAX; i++) state = depositCode(state, parseRedeemCode(await makeRedeemCode(TEST_KEY, 10, i.toString(16).padStart(16, '0')))!, 7).state;
    expect(state.codes).toHaveLength(MAILBOX_OPEN_MAX);
    step = depositCode(state, parseRedeemCode(await makeRedeemCode(TEST_KEY, 10, 'ffffffffffffffff'))!, 8);
    expect(step.outcome).toBe('full');
    const cleaned = dropRedeemed(state, (id) => id === '0000000000000000');
    expect(cleaned.codes).toHaveLength(MAILBOX_OPEN_MAX - 1);
    expect(dropRedeemed(cleaned, () => false)).toBe(cleaned);
  });

  it('merkt sich den letzten Zugriff grob und verfällt nach 13 Monaten', () => {
    const state = emptyMailbox(0);
    expect(touchMailbox(state, MAILBOX_TOUCH_MS - 1)).toBeNull();
    expect(touchMailbox(state, MAILBOX_TOUCH_MS)?.touched).toBe(MAILBOX_TOUCH_MS);
    expect(mailboxExpired(state, MAILBOX_IDLE_MS)).toBe(false);
    expect(mailboxExpired(state, MAILBOX_IDLE_MS + 1)).toBe(true);
  });
});
