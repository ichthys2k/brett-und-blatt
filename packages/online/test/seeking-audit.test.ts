import { describe, expect, it } from 'vitest';
import { SEEK_MAX_VOTERS_PER_NOTE, cleanPersonName } from '../src';
import { BOARD_PUSH_MAX, PUSH_BOOK_MAX, PushBook, SEEK_MAX_NOTES_PER_SOURCE, SEEK_POST_GAP_MS, SEEK_PROPOSAL_MS, SeekingBoard, boardPushFromJSON, newBoardPushState, type SeekDeps, type SeekGame, type PushSubscriptionData } from '../src';

const games: SeekGame[] = [
  { id: 'duo', min: 2, max: 2 },
  { id: 'party', min: 2, max: 6 },
  { id: 'big', min: 3, max: 6 },
];

function setup(saved?: ConstructorParameters<typeof SeekingBoard>[1]) {
  let time = 1_000_000;
  const deps: SeekDeps = { now: () => time, game: (id) => games.find((g) => g.id === id), games: () => games, room: () => undefined, random: () => 0 };
  const board = new SeekingBoard(deps, saved);
  return { board, advance: (ms: number) => (time += ms) };
}

const note = (games: string[] = ['party']) => ({ name: 'Anna', avatar: '🦊', games, seats: 'any', mood: 'relaxed' });
const names = (board: SeekingBoard) => (board.toJSON().names ?? {}) as Record<string, string>;

describe('SRV-C-1: Zählen verschluckt keine Treffer', () => {
  it('liveCount ändert nichts, tick liefert den Treffer danach', () => {
    const { board, advance } = setup();
    board.post('a', note(['big']));
    const id = board.view('a').notes[0]!.id;
    for (const v of ['b', 'c', 'd', 'e']) board.join(v, id, 'big', v);
    board.confirm('b', id, false); // neuer Vorschlag [a, c, d, e]
    board.confirm('c', id, true);
    board.confirm('d', id, true);
    advance(SEEK_PROPOSAL_MS + 1);
    const before = JSON.stringify(board.toJSON());
    expect(board.liveCount()).toBe(1);
    expect(JSON.stringify(board.toJSON())).toBe(before);
    const matches = board.tick();
    expect(matches).toHaveLength(1);
    expect(matches[0]!.owners.sort()).toEqual(['a', 'c', 'd']);
    expect(board.size).toBe(0);
  });

  it('liveCount blendet Abgelaufenes aus, ohne es zu entfernen', () => {
    const { board, advance } = setup();
    board.post('a', note());
    advance(31 * 60 * 1000);
    expect(board.liveCount()).toBe(0);
    expect(board.size).toBe(1);
  });
});

describe('SRV-C-2: Namensliste bleibt klein', () => {
  it('räumt Namen bei Rücknahme, Treffer und Abgang des Zettels auf', () => {
    const { board } = setup();
    board.post('a', note(['party']));
    const id = board.view('a').notes[0]!.id;
    board.join('b', id, 'party', 'Ben');
    expect(Object.keys(names(board))).toEqual(['b']); // Vorschlag a+b: b bleibt
    board.unjoin('b', id);
    expect(names(board)).toEqual({});
    board.join('c', id, 'party', 'Cleo');
    board.withdraw('a');
    expect(names(board)).toEqual({});
  });

  it('viele Stimmen mit Rücknahmen hinterlassen nichts', () => {
    const { board, advance } = setup();
    board.post('a', note(['duo']));
    const id = board.view('a').notes[0]!.id;
    for (let i = 0; i < 300; i++) {
      advance(61_000);
      board.join(`v${i}`, id, 'duo', 'X');
      board.confirm(`v${i}`, id, false);
    }
    expect(Object.keys(names(board)).length).toBeLessThanOrEqual(1);
  });

  it('filtert alte gespeicherte Namen beim Laden', () => {
    const { board } = setup({ notes: [], nextId: 1, names: { x1: 'Alt', x2: 'Alt' } });
    expect(names(board)).toEqual({});
  });
});

describe('SRV-B-10: Obergrenze je Absenderadresse', () => {
  it('lässt je Adresse nur wenige Zettel hängen; der älteste dieser Adresse fällt heraus', () => {
    const { board, advance } = setup();
    for (let i = 0; i < SEEK_MAX_NOTES_PER_SOURCE + 3; i++) {
      advance(SEEK_POST_GAP_MS + 1);
      board.post(`fake${i}`, note(), 's-bot');
    }
    advance(SEEK_POST_GAP_MS + 1);
    board.post('echt', note(), 's-echt');
    expect(board.size).toBe(SEEK_MAX_NOTES_PER_SOURCE + 1);
    expect(board.view('echt').notes.some((n) => n.mine)).toBe(true);
    expect(board.hasPresence('fake0')).toBe(false);
    expect(board.hasPresence(`fake${SEEK_MAX_NOTES_PER_SOURCE + 2}`)).toBe(true);
  });

  it('markAway meldet, ob sich etwas geändert hat', () => {
    const { board } = setup();
    board.post('a', note());
    expect(board.markAway('a', false)).toBe(false);
    expect(board.markAway('a', true)).toBe(true);
    expect(board.markAway('a', true)).toBe(false);
    expect(board.markAway('niemand', true)).toBe(false);
  });
});

describe('SRV-C-9: Push-Abos des Bretts', () => {
  const key = (n: number) => btoa(String.fromCharCode(...new Uint8Array(n).fill(1))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sub: PushSubscriptionData = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: key(65), auth: key(16) } };

  it('hasPresence gilt nur mit eigenem Zettel oder eigener Stimme', () => {
    const { board } = setup();
    board.post('a', note(['party']));
    const id = board.view('a').notes[0]!.id;
    expect(board.hasPresence('a')).toBe(true);
    expect(board.hasPresence('wegwerf')).toBe(false);
    board.join('b', id, 'party', 'Ben');
    expect(board.hasPresence('b')).toBe(true);
    board.unjoin('b', id);
    expect(board.hasPresence('b')).toBe(false);
  });

  it('das Buch des Bretts fasst mehr als 300 und verdrängt das älteste statt abzulehnen', () => {
    const state = newBoardPushState();
    for (let i = 0; i < BOARD_PUSH_MAX; i++) expect(state.book.set(`t${i}`, sub, i)).toBe(true);
    expect(state.book.size).toBe(BOARD_PUSH_MAX);
    expect(state.book.set('neu', sub, BOARD_PUSH_MAX)).toBe(true);
    expect(state.book.size).toBe(BOARD_PUSH_MAX);
    expect(state.book.has('t0')).toBe(false);
    expect(state.book.has('neu')).toBe(true);
  });

  it('das normale Buch lehnt weiter ab, wenn es voll ist', () => {
    const book = new PushBook();
    for (let i = 0; i < PUSH_BOOK_MAX; i++) book.set(`t${i}`, sub, i);
    expect(book.set('neu', sub, 1)).toBe(false);
  });

  it('das geladene Brett-Buch behält die eigene Grenze', () => {
    const raw = { book: Array.from({ length: 400 }, (_, i) => ({ token: `t${i}`, sub, at: i })), limiter: [] };
    expect(boardPushFromJSON(raw).book.size).toBe(400);
  });
});

describe('SRV-C-2 und SRV-B-10: Stimmen und Namen sind begrenzt', () => {
  it('ein Zettel nimmt nur eine begrenzte Zahl Zustimmende an', () => {
    const { board, advance } = setup();
    board.post('a', note(['big']));
    const id = board.view('a').notes[0]!.id;
    for (let i = 0; i < SEEK_MAX_VOTERS_PER_NOTE; i++) {
      advance(1);
      expect(board.join(`v${i}`, id, 'big', 'X').ok).toBe(true);
    }
    expect(board.join('zu-viel', id, 'big', 'X')).toMatchObject({ ok: false, error: 'busy' });
    // Wer schon dabei ist, darf das Spiel wechseln.
    expect(board.join('v0', id, 'big', 'Y').ok).toBe(true);
    expect(Object.keys(names(board)).length).toBeLessThanOrEqual(SEEK_MAX_VOTERS_PER_NOTE);
  });
});

describe('SRV-B-15: Ziffernfolgen in Namen', () => {
  it('lehnt Namen mit vier oder mehr Ziffern in Folge ab', () => {
    for (const bad of ['Anna 2015', 'Tel 0176 123', '12.03.2015', 'x1234']) expect(cleanPersonName(bad), bad).toBeNull();
    for (const ok of ['Anna', 'Max 7', 'Team 123', 'Level 99 Held']) expect(cleanPersonName(ok), ok).toBe(ok);
    for (const rude of ['Vollidiot', 'Sch3isser', 'DerTrottel']) expect(cleanPersonName(rude), rude).toBeNull();
  });
  it('gilt auf dem Brett für Zettel und Zustimmung', () => {
    const { board, advance } = setup();
    expect(board.post('a', { ...note(), name: 'Ben 2014' })).toMatchObject({ ok: false, error: 'name' });
    advance(SEEK_POST_GAP_MS + 1);
    board.post('a', note(['party']));
    const id = board.view('a').notes[0]!.id;
    board.join('b', id, 'party', 'Ben 2014');
    expect(names(board)['b']).toBe('Jemand');
  });
});
