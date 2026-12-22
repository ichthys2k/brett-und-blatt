import { describe, expect, it } from 'vitest';
import { Tournament, pairKey, parseTournamentMessage, parseTournamentSettings, type TournamentSettings } from '../src';

/** Späteinstieg: Schweizer System, Bundesliga-Modus (mit Nachholen) und Spieleabend. */

const token = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
const LEADER = 'kennung-der-leitung-01';

function setup(players: number, settings: Partial<TournamentSettings> = {}) {
  const clock = { now: 1_000_000 };
  const t = Tournament.create('ABCD2345', 'seed-1', { name: 'Cup', gameId: 'chess', format: 'swiss', time: 'fast', days: 3, thirdPlace: false, lateJoin: true, ...settings }, { token: LEADER, name: 'Leitung' }, { now: () => clock.now, randomClaim: () => 'NEUCODE1' });
  for (let i = 0; i < players; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
  expect(t.start(LEADER)).toBeNull();
  return { t, clock };
}

/** Alle gerade offenen Partien eines Spieltags von der Leitung entscheiden. */
function playStage(t: Tournament, stage: number) {
  for (const m of t.snapshot().matches.filter((x) => x.stage === stage && !x.outcome)) expect(t.setResult(LEADER, m.id, 0)).toBeNull();
}

const playAll = (t: Tournament) => {
  for (let i = 0; i < t.snapshot().stages.length; i++) playStage(t, i);
};

const pairsOf = (t: Tournament) => t.snapshot().matches.flatMap((m) => (m.slots[0].player && m.slots[1].player ? [pairKey(m.slots[0].player, m.slots[1].player)] : []));
const idOf = (t: Tournament, i: number) => t.snapshot().players.find((p) => p.token === token(i))!.id;
const gamesIn = (t: Tournament, id: string, stage: number) => t.snapshot().matches.filter((m) => m.stage === stage && m.slots.some((s) => s.player === id)).length;

describe('Späteinstieg', () => {
  it('ohne Schalter bleibt es bei „Einschreibung beendet“', () => {
    const { t } = setup(4, { lateJoin: false });
    expect(t.join(token(9), 'Spät', '🦊')).toBe('Die Einschreibung ist beendet.');
    expect(t.maySee(token(9))).toBe(false);
    expect(t.setLateJoin(token(0), true)).toBe('Das darf nur die Leitung.');
    expect(t.setLateJoin(LEADER, true)).toBeNull();
    expect(t.join(token(9), 'Spät', '🦊')).toBeNull();
  });

  it('im Baum gibt es keinen Späteinstieg', () => {
    const { t } = setup(4, { format: 'knockout', lateJoin: false });
    expect(t.setLateJoin(LEADER, true)).toContain('Schweizer System');
    expect(t.join(token(9), 'Spät', '🦊')).toBe('Die Einschreibung ist beendet.');
  });

  it('Schweizer System: ab der nächsten Runde dabei, Verpasstes zählt nichts, kein Freilos zum Einstieg', () => {
    const { t } = setup(6);
    const before = t.snapshot().matches.length;
    expect(t.join(token(9), 'Spät', '🦊')).toBeNull();
    const late = idOf(t, 9);
    expect(t.snapshot().matches).toHaveLength(before);
    expect(t.view(token(9)).table.find((r) => r.player === late)).toMatchObject({ played: 0, points: 0 });
    playStage(t, 0);
    const next = t.snapshot().matches.filter((m) => m.stage === 1);
    const mine = next.find((m) => m.slots.some((s) => s.player === late))!;
    expect(mine.outcome).toBeNull();
    // Sieben Spieler: Jemand anders hat frei.
    expect(next.some((m) => m.outcome?.bye)).toBe(true);
  });

  it('Schweizer System: nach der letzten Auslosung geht nichts mehr', () => {
    const { t } = setup(4);
    const rounds = t.snapshot().stages.length;
    for (let i = 0; i < rounds - 1; i++) playStage(t, i);
    expect(t.view(null).lateJoinOpen).toBe(false);
    expect(t.join(token(9), 'Spät', '🦊')).toBe('Die Einschreibung ist beendet.');
  });

  it.each([4, 5])('Bundesliga mit %i Spielern: der Neue spielt gegen alle genau einmal', (n) => {
    const { t } = setup(n, { format: 'league' });
    playStage(t, 0);
    const played = t.snapshot().matches.filter((m) => m.outcome).length;
    expect(t.join(token(9), 'Spät', '🦊')).toBeNull();
    const late = idOf(t, 9);
    const pairs = pairsOf(t);
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(pairs).toHaveLength(((n + 1) * n) / 2);
    expect(t.snapshot().matches.filter((m) => m.outcome)).toHaveLength(played);
    // Der gespielte Spieltag bleibt, wie er war; jeder kommende höchstens eine Partie des Neuen.
    expect(gamesIn(t, late, 0)).toBe(0);
    const normal = t.snapshot().stages.findIndex((s) => s.catchUp);
    for (let i = 1; i < normal; i++) expect(gamesIn(t, late, i)).toBe(1);
    expect(t.view(null).currentStage).toBe(1);
    playAll(t);
    expect(t.phase).toBe('finished');
    expect(t.view(LEADER).table.find((r) => r.player === late)!.played).toBe(n);
  });

  it('Bundesliga: zwei Nachzügler teilen sich den Nachholspieltag, mit Rückrunde', () => {
    const { t } = setup(3, { format: 'league', returnRound: true });
    playStage(t, 0);
    expect(t.join(token(8), 'Spät', '🦊')).toBeNull();
    expect(t.join(token(9), 'Später', '🦊')).toBeNull();
    expect(t.snapshot().stages.filter((s) => s.catchUp)).toHaveLength(1);
    // Fünf Spieler, Hin- und Rückrunde: 20 Partien, jedes Heimrecht einmal.
    const home = t.snapshot().matches.map((m) => `${m.slots[0].player}>${m.slots[1].player}`);
    expect(home).toHaveLength(20);
    expect(new Set(home).size).toBe(20);
    expect(new Set(t.snapshot().matches.map((m) => m.id)).size).toBe(20);
    playAll(t);
    expect(t.phase).toBe('finished');
  });

  it('Turnierabend: der Neue spielt schon in der nächsten Runde, nicht in der laufenden', () => {
    const { t } = setup(4, { format: 'league', minutes: 10, days: 1 });
    expect(t.startRound(LEADER)).toBeNull();
    expect(t.join(token(9), 'Spät', '🦊')).toBeNull();
    const late = idOf(t, 9);
    expect(gamesIn(t, late, 0)).toBe(0);
    expect(gamesIn(t, late, 1)).toBe(1);
    expect(t.pendingRooms()).toHaveLength(2);
    const last = t.snapshot().stages.at(-1)!;
    expect(last).toMatchObject({ catchUp: true, deadline: 0 });
  });

  it.each([4, 5])('Spieleabend mit %i Spielern: nur kommende Runden, ohne Wiederholung von Gespieltem', (n) => {
    const { t } = setup(n, { format: 'league', disciplines: ['chess', 'nine-mens-morris'], minutes: 10, days: 1 });
    expect(t.startRound(LEADER)).toBeNull();
    const rounds = t.snapshot().stages.length;
    const running = t.snapshot().matches.filter((m) => m.stage === 0).map((m) => m.id);
    expect(t.join(token(9), 'Spät', '🦊')).toBeNull();
    const late = idOf(t, 9);
    expect(t.snapshot().stages).toHaveLength(rounds);
    expect(t.snapshot().matches.filter((m) => m.stage === 0).map((m) => m.id)).toEqual(running);
    let mine = 0;
    for (let i = 1; i < rounds; i++) {
      for (const p of t.snapshot().players) expect(gamesIn(t, p.id, i)).toBeLessThanOrEqual(1);
      expect(t.snapshot().matches.filter((m) => m.stage === i)).toHaveLength(Math.floor((n + 1) / 2));
      mine += gamesIn(t, late, i);
    }
    expect(mine).toBeGreaterThanOrEqual(rounds - 2);
    // Keine Partie aus der laufenden Runde kommt noch einmal vor.
    const later = t.snapshot().matches.filter((m) => m.stage > 0).map((m) => pairKey(m.slots[0].player!, m.slots[1].player!));
    for (const m of t.snapshot().matches.filter((x) => x.stage === 0)) expect(later).not.toContain(pairKey(m.slots[0].player!, m.slots[1].player!));
  });

  it('mit Freigabe: erst nach dem Zulassen in Spielplan und Tabelle', () => {
    const { t } = setup(0 + 4, { format: 'league' });
    t.snapshot().settings.approval = true;
    expect(t.join(token(9), 'Spät', '🦊')).toBeNull();
    const own = t.view(token(9));
    expect(own.players.find((p) => p.id === own.you)).toMatchObject({ pending: true });
    expect(own.table).toHaveLength(4);
    expect(t.view(token(0)).players).toHaveLength(4);
    expect(t.approve(LEADER, own.you!, true)).toBeNull();
    expect(t.view(LEADER).table).toHaveLength(5);
    expect(t.view(token(9)).players.find((p) => p.id === own.you)!.pending).toBeUndefined();
  });

  it('Fremde sehen beim offenen Späteinstieg die Seite, aber keine Raumcodes', () => {
    const { t } = setup(4, { format: 'league' });
    const m = t.snapshot().matches[0]!;
    const tokens = m.slots.map((s) => t.snapshot().players.find((p) => p.id === s.player)!.token);
    expect(t.ready(tokens[0]!, m.id, true)).toBeNull();
    expect(t.ready(tokens[1]!, m.id, true)).toBeNull();
    t.roomCreated(m.id, 'RAUM');
    expect(t.maySee(token(9))).toBe(true);
    expect(t.view(token(9)).matches.some((x) => x.roomCode !== null)).toBe(false);
    expect(t.view(token(3)).matches.some((x) => x.roomCode === 'RAUM')).toBe(true);
  });

  it('vor Ort: die Leitung meldet in der Bundesliga nach', () => {
    const clock = { now: 1_000_000 };
    const t = Tournament.create('ABCD2345', 's', { name: 'Kicker', gameId: '', format: 'league', time: 'normal', days: 1, thirdPlace: false, mode: 'local', sport: 'Kicker' }, { token: LEADER, name: 'Leitung' }, { now: () => clock.now, randomClaim: () => 'X' });
    expect(t.addEntrants(LEADER, ['A', 'B', 'C'])).toBeNull();
    expect(t.start(LEADER)).toBeNull();
    expect(t.addEntrants(LEADER, ['D'])).toBe('Die Einschreibung ist beendet.');
    expect(t.setLateJoin(LEADER, true)).toBeNull();
    expect(t.addEntrants(LEADER, ['D'])).toBeNull();
    expect(t.snapshot().matches).toHaveLength(6);
  });

  it('Einstellungen und Nachricht', () => {
    const find = () => ({ info: { id: 'chess', name: 'Schach', players: { min: 2, max: 2 } } as never, options: [] });
    const base = { name: 'Abend', gameId: 'chess', time: 'fast', days: 3, lateJoin: true };
    expect(parseTournamentSettings({ ...base, format: 'swiss' }, find)?.lateJoin).toBe(true);
    expect(parseTournamentSettings({ ...base, format: 'league' }, find)?.lateJoin).toBe(true);
    expect(parseTournamentSettings({ ...base, format: 'knockout' }, find)?.lateJoin).toBeUndefined();
    expect(parseTournamentMessage(JSON.stringify({ type: 'lateJoin', on: true }))).toEqual({ type: 'lateJoin', on: true });
  });
});
