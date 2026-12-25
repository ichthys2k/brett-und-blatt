import { describe, expect, it } from 'vitest';
import { Tournament, parseTournamentMessage, parseTournamentSettings } from '../src';

/** Turnierabend: Endzeit und „Turnier beenden“ (#1643). */

const token = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
const LEADER = 'kennung-der-leitung-01';
const MIN = 60_000;

function setup(endMinutes: number | undefined, players = 4) {
  const clock = { now: 1_000_000 };
  const t = Tournament.create('ABCD2345', 'seed-1', { name: 'Abend', gameId: 'chess', format: 'league', time: 'fast', days: 1, minutes: 10, ...(endMinutes ? { endMinutes } : {}), thirdPlace: false }, { token: LEADER, name: 'Leitung' }, { now: () => clock.now, randomClaim: () => 'NEUCODE1' });
  for (let i = 0; i < players; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
  return { t, clock };
}

function finish(t: Tournament, m: { id: string }) {
  t.roomCreated(m.id, `raum-${m.id}`);
  expect(t.report(m.id, `raum-${m.id}`, { kind: 'played', winner: 0 })).toBe(true);
}

const stageMatches = (t: Tournament, stage: number) => t.view(LEADER).matches.filter((m) => m.stage === stage);

describe('Zeitgrenze fürs ganze Turnier', () => {
  it('Einstellung nur zusammen mit Minuten und nur aus der Liste', () => {
    const find = () => ({ info: { id: 'chess', name: 'Schach', players: { min: 2, max: 2 } } as never, options: [] });
    const base = { name: 'Abend', gameId: 'chess', format: 'league', time: 'fast' };
    expect(parseTournamentSettings({ ...base, minutes: 10, endMinutes: 60 }, find)).toMatchObject({ minutes: 10, endMinutes: 60 });
    expect(parseTournamentSettings({ ...base, minutes: 10, endMinutes: 61 }, find)?.endMinutes).toBeUndefined();
    expect(parseTournamentSettings({ ...base, days: 3, endMinutes: 60 }, find)?.endMinutes).toBeUndefined();
    expect(parseTournamentMessage(JSON.stringify({ type: 'endTournament' }))).toEqual({ type: 'endTournament' });
  });

  it('ohne Endzeit bleibt alles wie vorher', () => {
    const { t } = setup(undefined);
    t.start(LEADER);
    expect(t.view(LEADER).endsAt).toBeNull();
    expect(t.view(LEADER).ended).toBeNull();
  });

  it('nach der Endzeit beginnt keine neue Runde; die laufende wird zu Ende gespielt', () => {
    const { t, clock } = setup(30);
    t.start(LEADER);
    expect(t.view(LEADER).endsAt).toBe(clock.now + 30 * MIN);
    expect(t.nextWakeup()).toBeLessThanOrEqual(clock.now + 30 * MIN);
    t.startRound(LEADER);
    for (const m of stageMatches(t, 0)) finish(t, m);
    clock.now += 29 * MIN;
    expect(t.startRound(LEADER)).toBeNull();
    // Endzeit erreicht, während Runde 2 läuft: Das Turnier läuft weiter, bis sie fertig ist.
    clock.now += 2 * MIN;
    t.tick();
    expect(t.view(LEADER).phase).toBe('running');
    expect(t.startRound(LEADER)).toBe('Die Endzeit ist erreicht, es beginnt keine neue Runde mehr.');
    const [a, b] = stageMatches(t, 1);
    finish(t, a!);
    expect(t.view(LEADER).phase).toBe('running');
    finish(t, b!);
    const view = t.view(LEADER);
    expect(view.phase).toBe('finished');
    expect(view.ended).toMatchObject({ byLeader: false, stages: 2 });
    // Runde 3 ist nicht gespielt und zählt nicht.
    expect(view.table.every((r) => r.played === 2)).toBe(true);
    expect(view.matches.filter((m) => m.stage === 2).every((m) => m.outcome === null)).toBe(true);
  });

  it('Endzeit zwischen zwei Runden beendet das Turnier von selbst', () => {
    const { t, clock } = setup(30);
    t.start(LEADER);
    t.startRound(LEADER);
    for (const m of stageMatches(t, 0)) finish(t, m);
    clock.now += 31 * MIN;
    expect(t.tick()).toBe(true);
    expect(t.view(LEADER).phase).toBe('finished');
    expect(t.view(LEADER).ended?.stages).toBe(1);
  });
});

describe('Turnier beenden', () => {
  it('nur die Leitung, nur während es läuft', () => {
    const { t } = setup(undefined);
    expect(t.endTournament(LEADER)).toBe('Das Turnier läuft nicht.');
    t.start(LEADER);
    expect(t.endTournament(token(0))).toBe('Das darf nur die Leitung.');
    expect(t.endTournament(LEADER)).toBeNull();
    expect(t.endTournament(LEADER)).toBe('Das Turnier läuft nicht.');
  });

  it('die Tabelle zählt nur vollständige Runden; eine angefangene Runde nicht', () => {
    const { t } = setup(undefined);
    t.start(LEADER);
    t.startRound(LEADER);
    for (const m of stageMatches(t, 0)) finish(t, m);
    t.startRound(LEADER);
    const [a, b] = stageMatches(t, 1);
    finish(t, a!);
    t.roomCreated(b!.id, 'raum-b');
    expect(t.endTournament(LEADER)).toBeNull();
    const view = t.view(LEADER);
    expect(view.phase).toBe('finished');
    expect(view.ended).toMatchObject({ byLeader: true, stages: 1 });
    expect(view.table.every((r) => r.played === 1)).toBe(true);
    expect(view.podium).toHaveLength(3);
    // Ein später gemeldetes Ergebnis ändert nichts mehr.
    expect(t.report(b!.id, 'raum-b', { kind: 'played', winner: 0 })).toBe(false);
  });

  it('nach dem Ende entscheidet die Leitung keine offenen Partien mehr (SRV-C-7)', () => {
    const { t } = setup(undefined);
    t.start(LEADER);
    t.startRound(LEADER);
    for (const m of stageMatches(t, 0)) finish(t, m);
    t.startRound(LEADER);
    const [a, b] = stageMatches(t, 1);
    finish(t, a!);
    expect(t.endTournament(LEADER)).toBeNull();
    expect(t.setResult(LEADER, b!.id, 0)).toMatch(/beendet/);
    expect(t.view(LEADER).matches.find((m) => m.id === b!.id)?.outcome).toBeNull();
  });
});

describe('Turnier beenden im Bundesliga-Modus ohne Turnierabend', () => {
  it('zählt alle gespielten Partien, auch wenn kein Spieltag vollständig ist', () => {
    const clock = { now: 1_000_000 };
    const t = Tournament.create('ABCD2345', 'seed-1', { name: 'Familie', gameId: 'chess', format: 'league', time: 'relaxed', days: 7, thirdPlace: false }, { token: LEADER, name: 'Leitung' }, { now: () => clock.now, randomClaim: () => 'NEUCODE1' });
    for (let i = 0; i < 6; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
    expect(t.start(LEADER)).toBeNull();
    // Freie Reihenfolge: eine Partie vom letzten und eine vom dritten Spieltag.
    for (const m of [stageMatches(t, 4)[0]!, stageMatches(t, 2)[0]!]) {
      const [a, b] = m.slots.map((slot) => Number(slot.player!.slice(1)) - 1);
      expect(t.ready(token(a!), m.id, true)).toBeNull();
      expect(t.ready(token(b!), m.id, true)).toBeNull();
      finish(t, m);
    }
    expect(t.endTournament(LEADER)).toBeNull();
    const view = t.view(LEADER);
    expect(view.ended).toMatchObject({ byLeader: true, all: true });
    expect(view.table.reduce((sum, row) => sum + row.played, 0)).toBe(4);
    expect(view.table.reduce((sum, row) => sum + row.wins, 0)).toBe(2);
  });
});
