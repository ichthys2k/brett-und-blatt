import { Tournament } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { t as text } from '../src/i18n';
import { tournamentHonors } from '../src/lib/tournamentHonors';

const token = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
const LEADER = 'kennung-der-leitung-01';

/** Bundesliga-Turnier wie beim Familienturnier; `play` Partien werden gespielt, dann beendet die Leitung. */
function league(players: number, play: number, draw = false) {
  const clock = { now: 1_000_000 };
  const t = Tournament.create('ABCD2345', 'seed-1', { name: 'Familie', gameId: 'chess', format: 'league', time: 'relaxed', days: 7, thirdPlace: false }, { token: LEADER, name: 'Leitung' }, { now: () => clock.now, randomClaim: () => 'NEUCODE1' });
  for (let i = 0; i < players; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
  t.start(LEADER);
  const view = t.view(LEADER).players;
  for (const m of t.view(LEADER).matches.filter((x) => x.slots[0].player && x.slots[1].player && !x.outcome).slice(0, play)) {
    clock.now += 1000;
    for (const side of m.slots) expect(t.ready(token(view.findIndex((p) => p.id === side.player)), m.id, true)).toBeNull();
    t.roomCreated(m.id, `raum-${m.id}`);
    expect(t.report(m.id, `raum-${m.id}`, draw ? { kind: 'played', winner: null } : { kind: 'played', winner: 0 })).toBe(true);
  }
  t.endTournament(LEADER);
  return t.view(LEADER);
}

function check(players: number, play: number, draw = false) {
  const view = league(players, play, draw);
  expect(view.phase).toBe('finished');
  const result = tournamentHonors(view);
  const honored = [...result.podium, ...result.others.map((h) => h.player)];
  // Alle genau einmal.
  expect([...honored].sort()).toEqual(view.players.map((p) => p.id).sort());
  // Jede übrige Person hat eine eigene Auszeichnung mit auflösbarem Text.
  expect(new Set(result.others.map((h) => h.award)).size).toBe(result.others.length);
  for (const h of result.others) {
    expect(text(`tournament.honor.${h.award}` as never)).not.toContain('tournament.');
    expect(text(h.reason.key, h.reason.params)).not.toMatch(/tournament\.|\{/);
  }
  return result;
}

describe('Siegerehrung im Turnier', () => {
  it('ehrt 18 Personen mit eigenen Auszeichnungen', () => {
    check(18, 60);
  });

  it('passt auch ohne jede Partie und bei lauter Unentschieden', () => {
    expect(check(18, 0).others.every((h) => h.reason.key === 'tournament.honor.none')).toBe(true);
    check(6, 15, true);
  });

  it('nennt ohne Partie keine erfundenen Ergebnisse', () => {
    const result = check(8, 1);
    for (const h of result.others) {
      if (result.stats.get(h.player)!.played === 0) expect(h.reason.key).toBe('tournament.honor.none');
    }
  });

  it('klappt mit drei Personen', () => {
    expect(check(3, 3).others).toEqual([]);
  });
});
