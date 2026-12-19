import { describe, expect, it } from 'vitest';
import { cardMailboxId, cardMailboxKey, isCardMailboxId, mayOpenMailbox, ownsCardMailbox, MAILBOX_IDLE_MS, MAILBOX_OPEN_MAX, MAILBOX_TOUCH_MS, decideBind, depositCode, dropRedeemed, emptyMailbox, mailboxExpired, mailboxKeyHash, mailboxKeyMatches, makeRedeemCode, parseMailboxId, parseMailboxPath, parseRedeemCode, touchMailbox, validMailboxKey, sanitizeAvatar, sanitizeFigure, FIGURE_MAX, sanitizeVillage, applyReport, mailboxView, cleanNoteText, NOTE_TEXT_MAX, NOTE_OPEN_MAX, addNote, ackNotes, noteMac, verifyNote, NOTE_STAMP_ICON, NOTE_STAMPS } from '../src';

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

describe('Passbild, Dorfstand und Lob (#1575, #1576, #1578)', () => {
  it('nimmt nur Passbilder aus AVATARS an, Variantenzeichen egal', () => {
    expect(sanitizeAvatar('🦒')).toBe('🦒');
    expect(sanitizeAvatar('💩')).toBeNull();
    expect(sanitizeAvatar(42)).toBeNull();
    expect(sanitizeAvatar('🦒'.repeat(9))).toBeNull();
  });

  it('nimmt einen Figurtext nur in fester Form an (Positivliste, Länge, Zeichen)', () => {
    const ok = 'tier:fuchs;fell:3;muster:punkte;hut:krone-2;brille:rund-5;hals:fliege-1';
    expect(sanitizeFigure(ok)).toBe(ok);
    expect(sanitizeFigure('tier:tiger-2')).toBe('tier:tiger-2');
    const bad = ['', 'tier', 'fell:3;tier:fuchs', 'tier:fuchs;tier:baer', 'tier:fuchs;haut:3', 'tier:Fuchs', 'tier:fuchs;hut:a b', 'tier:fuchs;hut:<x>', `tier:${'a'.repeat(FIGURE_MAX)}`, 'tier:fuchs;fell:1;muster:a;hut:b;brille:c;hals:d;extra:e', 7, undefined];
    for (const value of bad) expect(sanitizeFigure(value), String(value)).toBeNull();
  });

  it('merkt sich das Tieraussehen und gibt es in der Ansicht zurück', () => {
    const state = applyReport(emptyMailbox(1), { figure: 'tier:fuchs;fell:3' }, 2);
    expect(state?.figure).toBe('tier:fuchs;fell:3');
    expect(mailboxView(state!)).toMatchObject({ figure: 'tier:fuchs;fell:3' });
    expect(applyReport(state!, { figure: 'tier:fuchs;fell:3' }, 3)).toBeNull();
    expect(applyReport(state!, { figure: 'tier:fuchs;fell:4' }, 3)?.figure).toBe('tier:fuchs;fell:4');
  });

  it('nimmt einen Dorfstand nur mit vernünftigen Zahlen an', () => {
    expect(sanitizeVillage({ brezeln: 12.9, proMinute: 3.04 }, 5)).toEqual({ pretzels: 12, perMinute: 3, at: 5 });
    for (const bad of [null, {}, { brezeln: -1, proMinute: 1 }, { brezeln: 1, proMinute: Infinity }, { brezeln: 1e16, proMinute: 1 }, { brezeln: '3', proMinute: 1 }]) expect(sanitizeVillage(bad, 5), JSON.stringify(bad)).toBeNull();
  });

  it('übernimmt Meldungen nur, wenn sich etwas ändert, und lesen verrät keine Codes', () => {
    const box = emptyMailbox(1);
    const a = applyReport(box, { avatar: '🦒', village: null }, 2)!;
    expect(a.avatar).toBe('🦒');
    expect(applyReport(a, { avatar: '🦒', village: null }, 3)).toBeNull();
    expect(mailboxView({ ...a, codes: ['x'] })).toEqual({ open: 1, avatar: '🦒' });
  });

  it('säubert Lob-Texte und lehnt Steuerzeichen und Überlänge ab', () => {
    expect(cleanNoteText('  Super\n  gemacht! ')).toBe('Super gemacht!');
    expect(cleanNoteText('a\u202eb')).toBeNull();
    expect(cleanNoteText('a\u0007')).toBeNull();
    expect(cleanNoteText('🌟'.repeat(NOTE_TEXT_MAX))).toBe('🌟'.repeat(NOTE_TEXT_MAX));
    expect(cleanNoteText('x'.repeat(NOTE_TEXT_MAX + 1))).toBeNull();
  });

  it('legt Lobe ab, erkennt Doppelte, hält die Obergrenze und quittiert', () => {
    let box = emptyMailbox(1);
    for (let i = 0; i < NOTE_OPEN_MAX; i++) box = addNote(box, { id: i.toString(16).padStart(16, '0'), text: 'x', stamp: '' }, 2).state;
    expect(addNote(box, { id: '0'.repeat(16), text: 'x', stamp: '' }, 3).outcome).toBe('again');
    expect(addNote(box, { id: 'f'.repeat(16), text: 'x', stamp: '' }, 3).outcome).toBe('full');
    const rest = ackNotes(box, ['0'.repeat(16)])!;
    expect(rest.notes).toHaveLength(NOTE_OPEN_MAX - 1);
    expect(ackNotes(rest, ['e'.repeat(16)])).toBeNull();
    expect(ackNotes({ ...emptyMailbox(1), notes: [{ id: 'a'.repeat(16), text: 'x', stamp: '', at: 1 }] }, ['a'.repeat(16)])).not.toHaveProperty('notes');
  });

  it('prüft die Unterschrift eines Lobs und bindet sie an den Briefkasten', async () => {
    const id = '0123456789abcdef';
    const mac = await noteMac(TEST_KEY, BOX, id, 'stern', 'Danke!');
    expect(await verifyNote({ id, text: 'Danke!', stempel: 'stern', mac }, BOX, TEST_KEY)).toEqual({ id, text: 'Danke!', stamp: 'stern' });
    expect(await verifyNote({ id, text: 'Danke!', stempel: 'stern', mac }, 'f'.repeat(32), TEST_KEY)).toBeNull();
    expect(await verifyNote({ id, text: 'Danke!', stempel: 'herz', mac }, BOX, TEST_KEY)).toBeNull();
    expect(await verifyNote({ id, text: ' Danke! ', stempel: 'stern', mac }, BOX, TEST_KEY)).toBeNull();
    expect(await verifyNote({ id, text: '', stempel: '', mac: await noteMac(TEST_KEY, BOX, id, '', '') }, BOX, TEST_KEY)).toBeNull();
    expect(Object.keys(NOTE_STAMP_ICON)).toEqual([...NOTE_STAMPS]);
  });
});

const nodeProc = (globalThis as unknown as { process: { getBuiltinModule(name: string): unknown } }).process;
const { spawnSync } = nodeProc.getBuiltinModule('node:child_process') as { spawnSync(cmd: string, args: string[], options: { encoding: 'utf8' }): { status: number | null; stdout: string; stderr: string } };
const fsMod = nodeProc.getBuiltinModule('node:fs') as { mkdtempSync(prefix: string): string; rmSync(path: string, options: { recursive: true; force: true }): void; writeFileSync(path: string, data: string): void };
const { tmpdir } = nodeProc.getBuiltinModule('node:os') as { tmpdir(): string };
const hasPython = (() => {
  try {
    return spawnSync('python3', ['--version'], { encoding: 'utf8' }).status === 0;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasPython)('Lob aus dem Referenzskript für Home Assistant (Python)', () => {
  it('unterschreibt so, wie der Server prüft (auch mit Umlauten und Emoji über Base64)', async () => {
    const script = new URL('../../../scripts/hausauftraege/einloese_code.py', import.meta.url).pathname;
    const dir = fsMod.mkdtempSync(`${tmpdir()}/bub-lob-`);
    try {
      const keyFile = `${dir}/schluessel`;
      fsMod.writeFileSync(keyFile, `${TEST_KEY}\n`);
      const text = 'Danke fürs Aufräumen, „Bärchen“! 🌟';
      const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
      const run = spawnSync('python3', [script, '--lob', '--briefkasten', BOX, '--stempel', 'krone', '--text-b64', b64, '--trocken', '--schluessel-datei', keyFile], { encoding: 'utf8' });
      expect(run.status, run.stderr).toBe(0);
      const note = JSON.parse(run.stdout) as unknown;
      expect(await verifyNote(note, BOX, TEST_KEY)).toMatchObject({ text, stamp: 'krone' });
      const bad = spawnSync('python3', [script, '--lob', '--briefkasten', BOX, '--stempel', 'totenkopf', '--trocken', '--schluessel-datei', keyFile], { encoding: 'utf8' });
      expect(bad.status).toBe(1);
    } finally {
      fsMod.rmSync(dir, { recursive: true, force: true });
    }
  });
});
