import { describe, expect, it } from 'vitest';
import { Tournament, parseTournamentMessage } from '../src';

/** Freie Spielwahl pro Paar im Spieleabend (#1644). */

const token = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
const LEADER = 'kennung-der-leitung-01';

function setup(pairChoice = true) {
  const clock = { now: 1_000_000 };
  const t = Tournament.create(
    'ABCD2345',
    'seed-1',
    { name: 'Spieleabend', gameId: 'chess', format: 'league', time: 'fast', days: 1, minutes: 10, disciplines: ['chess', 'reversi', 'checkers'], ...(pairChoice ? { pairChoice: true } : {}), thirdPlace: false },
    { token: LEADER, name: 'Leitung' },
    { now: () => clock.now, randomClaim: () => 'NEUCODE1' },
  );
  for (let i = 0; i < 4; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
  t.start(LEADER);
  t.startRound(LEADER);
  return { t, clock };
}

const tokenOf = (t: Tournament, playerId: string | null) => t.snapshot().players.find((p) => p.id === playerId)!.token;
const first = (t: Tournament) => t.view(LEADER).matches.find((m) => m.stage === 0)!;

describe('Freie Spielwahl pro Paar', () => {
  it('Nachricht wird gelesen', () => {
    expect(parseTournamentMessage(JSON.stringify({ type: 'pick', match: 't0-0', discipline: 'chess' }))).toEqual({ type: 'pick', match: 't0-0', discipline: 'chess' });
  });

  it('ohne Wahl startet keine Partie, keine Raumanfrage', () => {
    const { t } = setup();
    expect(t.view(LEADER).matches.filter((m) => m.stage === 0).every((m) => m.status === 'open')).toBe(true);
    expect(t.pendingRooms()).toEqual([]);
    expect(t.ready(tokenOf(t, first(t).slots[0].player), first(t).id, true)).toBe('Wählt zuerst das Spiel.');
  });

  it('wählen beide dasselbe, gilt es; die Partie startet mit diesem Spiel', () => {
    const { t } = setup();
    const m = first(t);
    expect(t.pick(tokenOf(t, m.slots[0].player), m.id, 'reversi')).toBeNull();
    // Eine Wahl allein reicht nicht, ändern ist erlaubt.
    expect(t.view(LEADER).matches.find((x) => x.id === m.id)!.gameId).toBeUndefined();
    expect(t.pick(tokenOf(t, m.slots[0].player), m.id, 'checkers')).toBeNull();
    expect(t.pick(tokenOf(t, m.slots[1].player), m.id, 'checkers')).toBeNull();
    expect(t.view(LEADER).matches.find((x) => x.id === m.id)).toMatchObject({ gameId: 'checkers', status: 'running' });
    expect(t.pendingRooms().find((r) => r.match === m.id)?.gameId).toBe('checkers');
    expect(t.pick(tokenOf(t, m.slots[1].player), m.id, 'chess')).toBe('Diese Partie ist gerade nicht spielbar.');
  });

  it('wählen sie Verschiedenes, entscheidet das Los – und zwar eine der beiden Wahlen', () => {
    const { t } = setup();
    const m = first(t);
    t.pick(tokenOf(t, m.slots[0].player), m.id, 'chess');
    t.pick(tokenOf(t, m.slots[1].player), m.id, 'reversi');
    expect(['chess', 'reversi']).toContain(t.view(LEADER).matches.find((x) => x.id === m.id)!.gameId);
  });

  it('prüft Teilnahme, Liste und Turnierart', () => {
    const { t } = setup();
    const m = first(t);
    const outsider = t.snapshot().players.find((p) => !m.slots.some((s) => s.player === p.id))!;
    expect(t.pick(outsider.token, m.id, 'chess')).toBe('Das ist nicht deine Partie.');
    expect(t.pick(tokenOf(t, m.slots[0].player), m.id, 'skat')).toBe('Dieses Spiel gibt es hier nicht.');
    const other = setup(false).t;
    const om = first(other);
    expect(other.pick(tokenOf(other, om.slots[0].player), om.id, 'chess')).toBe('In diesem Turnier wählt nicht jedes Paar sein Spiel.');
  });

  it('Tabellen je Spiel zählen die gewählten Partien; wer wählte, gewinnt kampflos gegen den, der nicht wählte', () => {
    const { t, clock } = setup();
    const m = first(t);
    t.pick(tokenOf(t, m.slots[0].player), m.id, 'chess');
    clock.now += 11 * 60_000;
    t.tick();
    const done = t.view(LEADER).matches.find((x) => x.id === m.id)!;
    expect(done.outcome).toMatchObject({ winner: 0, walkover: true });
    expect(t.view(LEADER).disciplineTables.map((d) => d.id)).toEqual(['chess', 'reversi', 'checkers']);
  });

  it('mit Spielwahl hat der Spieltag keine feste Disziplin', () => {
    const { t } = setup();
    const m = first(t);
    t.pick(tokenOf(t, m.slots[0].player), m.id, 'checkers');
    t.pick(tokenOf(t, m.slots[1].player), m.id, 'checkers');
    t.roomCreated(m.id, 'raum-a');
    t.report(m.id, 'raum-a', { kind: 'played', winner: 0 });
    const table = t.view(LEADER).disciplineTables.find((d) => d.id === 'checkers')!.table;
    expect(table.filter((r) => r.played === 1)).toHaveLength(2);
  });
});
