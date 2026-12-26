import { describe, expect, it } from 'vitest';
import { Tournament, parseTournamentMessage } from '../src';
import { BACKUP_DELETED, BACKUP_REVOKED, applyBackupPut } from '../src/backup';
import { DELETED_PASS_NAME } from '../src/names';
import { ORG_REQUESTS_KEEP_MS, ORG_REQUESTS_OPEN_TTL_MS, decideRequest, emptyDesk, nextDeskExpiry, pruneDesk, submitRequest, withdrawRequests } from '../src/org-requests';
import { PUBLIC_ANONYMOUS_AUTHOR, PUBLIC_AUTHOR_KEEP_MS, PUBLIC_LICENSE, anonymizePublicPacks, decidePublicPack, emptyPublicLibrary, markUploaded, nextPublicLibraryWakeup, removePublicPack, submitPublicPack } from '../src/public-library';
import { PUBLIC_RANK_TTL_MS, nextPublicRankExpiry, prunePublicRank, recordPublicRank, type PublicRankState } from '../src/rank';
import { SeriesBook, type SeriesEntry } from '../src/series-book';
import { PushBook, PushLimiter } from '../src/push';
import { forgetTournamentPush, newTournamentPushState } from '../src/tournament/push';

const NOW = 1_800_000_000_000;

describe('Sicherung löschen', () => {
  it('der Vermerk nimmt keinen Stand mehr an', () => {
    const first = applyBackupPut({ data: 'abcd', rev: 2, at: 0 }, { data: BACKUP_DELETED, rev: 2 }, NOW);
    expect(first.status).toBe(200);
    if (first.status !== 200) return;
    expect(applyBackupPut(first.stored, { data: 'abcd', rev: 3 }, NOW)).toEqual({ status: 410, reason: 'deleted' });
    expect(applyBackupPut({ data: BACKUP_REVOKED, rev: 1, at: 0 }, { data: 'abcd', rev: 1 }, NOW)).toEqual({ status: 410, reason: 'revoked' });
  });
});

describe('Anträge', () => {
  const input = { token: 'token-anna-123', name: 'Anna', orgName: 'Verein', kind: 'verein', purpose: 'Turniere' };

  it('offene verfallen nach 90 Tagen, entschiedene 30 Tage nach der Entscheidung', () => {
    const desk = emptyDesk();
    submitRequest(desk, input, NOW);
    expect(nextDeskExpiry(desk)).toBe(NOW + ORG_REQUESTS_OPEN_TTL_MS);
    expect(pruneDesk(desk, NOW + ORG_REQUESTS_OPEN_TTL_MS - 1)).toBe(false);
    decideRequest(desk, desk.requests[0]!.id, false, '', NOW + 1000);
    expect(nextDeskExpiry(desk)).toBe(NOW + 1000 + ORG_REQUESTS_KEEP_MS);
    expect(pruneDesk(desk, NOW + 1000 + ORG_REQUESTS_KEEP_MS)).toBe(true);
    submitRequest(desk, input, NOW);
    expect(pruneDesk(desk, NOW + ORG_REQUESTS_OPEN_TTL_MS)).toBe(true);
    expect(nextDeskExpiry(desk)).toBeNull();
  });

  it('lassen sich zurückziehen', () => {
    const desk = emptyDesk();
    submitRequest(desk, input, NOW);
    expect(withdrawRequests(desk, 'fremde-kennung')).toBe(0);
    expect(withdrawRequests(desk, input.token)).toBe(1);
    expect(desk.requests).toEqual([]);
  });
});

describe('öffentliche Rangliste', () => {
  it('Einträge verfallen nach 365 Tagen auch ohne neue Meldung', () => {
    const state: PublicRankState = { entries: {} };
    recordPublicRank(state, 'k', { id: 'r', players: 2, seats: [{ token: 'a', name: 'A', place: 1 }, { token: 'b', name: 'B', place: 2 }] }, 'a', NOW);
    expect(nextPublicRankExpiry(state)).toBe(NOW + PUBLIC_RANK_TTL_MS);
    expect(prunePublicRank(state, NOW + PUBLIC_RANK_TTL_MS - 1)).toBe(false);
    expect(prunePublicRank(state, NOW + PUBLIC_RANK_TTL_MS)).toBe(true);
    expect(nextPublicRankExpiry(state)).toBeNull();
  });
});

describe('öffentliche Bibliothek', () => {
  it('ein Jahr nach der Veröffentlichung fallen Name und Schule weg, zurückziehen geht weiter', () => {
    const state = emptyPublicLibrary();
    const made = submitPublicPack(state, { name: 'P', subject: 'Mathe', level: '5', topic: 'T', author: 'Frau A', cards: 3, license: PUBLIC_LICENSE }, { owner: 'o', school: 'SCHULE' }, NOW);
    const id = (made as { id: string }).id;
    markUploaded(state, id, 'o', 100, NOW);
    decidePublicPack(state, id, true, '', NOW + 1000);
    expect(nextPublicLibraryWakeup(state)).toBe(NOW + 1000 + PUBLIC_AUTHOR_KEEP_MS);
    expect(anonymizePublicPacks(state, NOW + PUBLIC_AUTHOR_KEEP_MS)).toBe(false);
    expect(anonymizePublicPacks(state, NOW + 1000 + PUBLIC_AUTHOR_KEEP_MS)).toBe(true);
    expect(state.packs[0]).toMatchObject({ author: PUBLIC_ANONYMOUS_AUTHOR, school: '', owner: 'o' });
    expect(nextPublicLibraryWakeup(state)).toBeNull();
    expect(removePublicPack(state, id, 'o')).toBe(true);
  });
});

describe('Serie', () => {
  const key = '0123456789abcdef';
  const entry = (code: string, at: number): SeriesEntry => ({ code, name: code, at, players: [{ id: 'p1', name: 'Anna', key }, { id: 'p2', name: DELETED_PASS_NAME }], matches: [], ranking: ['p1', 'p2'] });

  it('ersetzt den eigenen Namen und behält die Ergebnisse in einer Zeile; Gelöschte ohne Kennung bleiben getrennt', () => {
    const book = SeriesBook.create('ABCDEFGH', 'S', 'linear', 'leitung-kennung-1234', { now: () => NOW, randomKey: () => 'ABCDEFGH' }) as SeriesBook;
    book.report('ABCDEFGH', entry('T1', 1));
    book.report('ABCDEFGH', entry('T2', 2));
    const expiry = book.expiresAt();
    expect(book.forget(key)).toBe(2);
    expect(book.forget(key)).toBe(0);
    expect(book.expiresAt()).toBe(expiry);
    const rows = book.view(null).standings;
    expect(rows.every((r) => r.name === DELETED_PASS_NAME)).toBe(true);
    expect(rows.map((r) => r.tournaments).sort()).toEqual([1, 1, 2]);
    expect(rows.find((r) => r.tournaments === 2)!.points).toBe(4);
  });
});

describe('Hinweise', () => {
  it('vergisst Abo, Merker und Spam-Schutz einer Kennung', () => {
    const state = newTournamentPushState();
    state.book = new PushBook();
    state.limiter = new PushLimiter();
    state.book.set('weg', { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } }, NOW);
    state.limiter.allow('weg', 'matchCalled', NOW);
    state.sent.add('matchCalled:m1.0:weg');
    state.sent.add('matchCalled:m1.0:bleibt');
    forgetTournamentPush(state, 'weg');
    expect(state.book.size).toBe(0);
    expect(state.limiter.toJSON()).toEqual([]);
    expect([...state.sent]).toEqual(['matchCalled:m1.0:bleibt']);
  });
});

describe('Turnier', () => {
  const settings = { name: 'Cup', gameId: 'chess', format: 'world' as const, time: 'normal' as const, days: 7, thirdPlace: false };
  const tok = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
  const create = () => Tournament.create('ABCD2345', 'seed', settings, { token: 'kennung-der-leitung-01', name: 'Leitung' }, { now: () => NOW, randomClaim: () => 'NEUCODE1' });

  it('wer sich nur eingeschrieben hat, verschwindet', () => {
    const t = create();
    t.join(tok(1), 'Anna', '🦊');
    t.forgetMe(tok(1));
    expect(t.snapshot().players).toEqual([]);
  });

  it('im laufenden Turnier bleibt das Ergebnis, Name, Bild und Kennung nicht', () => {
    const t = create();
    for (let i = 0; i < 8; i++) t.join(tok(i), `Kind${i}`, '🦊');
    expect(t.start('kennung-der-leitung-01')).toBeNull();
    t.forgetMe(tok(2));
    const players = t.snapshot().players;
    expect(players).toHaveLength(8);
    expect(JSON.stringify(t.snapshot())).not.toContain(tok(2));
    expect(players.find((p) => p.name === DELETED_PASS_NAME)).toMatchObject({ token: '', avatar: '👤', withdrawn: true });
    expect(parseTournamentMessage(JSON.stringify({ type: 'forgetMe' }))).toEqual({ type: 'forgetMe' });
  });
});
