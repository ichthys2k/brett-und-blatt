import { describe, expect, it } from 'vitest';
import { Tournament, swissPairing, swissRoundsFor, type TournamentFormat, type TournamentSettings } from '../src';

const LEADER = 'kennung-der-leitung-01';

function local(n: number, format: TournamentFormat, extra: Partial<TournamentSettings> = {}) {
  const clock = { now: 1_000_000 };
  const t = Tournament.create('ABCD2345', 'seed-x', { name: 'T', gameId: '', format, time: 'normal', days: 7, thirdPlace: false, mode: 'local', ...extra } as TournamentSettings, { token: LEADER, name: 'L' }, { now: () => clock.now, randomClaim: () => 'NEUCODE1' });
  expect(t.addEntrants(LEADER, Array.from({ length: n }, (_, i) => `S${i}`))).toBeNull();
  return t;
}

const roundOf = (t: Tournament, stage: number) => t.snapshot().matches.filter((m) => m.stage === stage);
const finish = (t: Tournament, matches: { id: string }[]) => matches.forEach((m) => expect(t.enterResult(LEADER, m.id, { winner: 0 })).toBeNull());

describe('Turnier-Audit Runde 4', () => {
  it('TUR-1: Gruppenergebnis bleibt berichtigbar, solange die Baumpartie nicht begonnen hat', () => {
    const t = local(6, 'world');
    expect(t.start(LEADER)).toBeNull();
    const group = t.snapshot().matches.filter((m) => m.group === 0);
    finish(t, group);
    const before = t.snapshot().matches.find((m) => m.group === null && m.slots.some((s) => s.player))!;
    expect(before.status).toBe('waiting');
    const first = t.snapshot().matches.filter((m) => m.group === 0)[0]!;
    expect(t.enterResult(LEADER, first.id, { winner: 1 })).toBeNull();
    expect(t.setResult(LEADER, group[group.length - 1]!.id, 1)).toBeNull();
    // Beginnt die Baumpartie (andere Gruppe auch fertig), ist die Gruppe gesperrt.
    finish(t, t.snapshot().matches.filter((m) => m.group === 1));
    expect(t.snapshot().matches.some((m) => m.group === null && m.status === 'open')).toBe(true);
    expect(t.enterResult(LEADER, first.id, { winner: 0 })).toBe('Daran hängen schon weitere Partien.');
  });

  for (const format of ['swiss', 'lives', 'dyp'] as const) {
    it(`TUR-2: ${format}: letzte Partie der Runde berichtigen, Folgerunde wird neu ausgelost`, () => {
      const t = local(8, format);
      expect(t.start(LEADER)).toBeNull();
      const r0 = roundOf(t, 0).filter((m) => !m.outcome?.bye);
      finish(t, r0);
      expect(roundOf(t, 1).length).toBeGreaterThan(0);
      expect(t.enterResult(LEADER, r0[0]!.id, { winner: 1 })).toBeNull();
      const snap = t.snapshot();
      expect(snap.matches.find((m) => m.id === r0[0]!.id)!.outcome!.winner).toBe(1);
      expect(Math.max(...snap.matches.map((m) => m.stage))).toBe(1);
      if (format === 'dyp') {
        // Teams der verworfenen Runde bleiben nicht liegen.
        const used = new Set(snap.matches.flatMap((m) => m.slots.map((s) => s.player)));
        expect(snap.players.filter((p) => p.pair && !used.has(p.id))).toEqual([]);
      }
      // Beginnt in der Folgerunde eine Partie, ist die Runde davor gesperrt.
      const next = roundOf(t, 1).find((m) => m.slots.every((s) => s.player) && !m.outcome?.bye)!;
      expect(t.enterResult(LEADER, next.id, { winner: 0 })).toBeNull();
      expect(t.enterResult(LEADER, r0[0]!.id, { winner: 0 })).toBe('Daran hängen schon weitere Partien.');
    });
  }

  it('TUR-3: vorzeitiges Ende zählt bei Leben, Zufallspartner und Tischrunden nur volle Runden', () => {
    for (const format of ['lives', 'dyp'] as const) {
      const t = local(8, format);
      t.start(LEADER);
      finish(t, roundOf(t, 0).filter((m) => !m.outcome?.bye));
      const next = roundOf(t, 1).find((m) => m.slots.every((s) => s.player) && !m.outcome?.bye)!;
      finish(t, [next]);
      expect(t.endTournament(LEADER)).toBeNull();
      const view = t.view(LEADER);
      expect(view.ended?.stages).toBe(1);
      const maxPlayed = Math.max(...(view.table ?? []).map((r) => r.played));
      expect(maxPlayed).toBeLessThanOrEqual(1);
    }
  });

  it('TUR-4: fehlgeschlagener Start verliert keine Anmeldungen', () => {
    const t = Tournament.create('ABCD2345', 's', { name: 'T', gameId: 'skat', format: 'tables', time: 'normal', days: 7, thirdPlace: false, checkin: true, tableSize: 4, tableMin: 4, tableMax: 4, rounds: 2 } as TournamentSettings, { token: LEADER, name: 'L' }, { now: () => 1, randomClaim: () => 'X' });
    for (let i = 0; i < 9; i++) t.join(`tok-${i}-xxxxxxxxxxxxx`, `S${i}`, '🦊');
    for (let i = 0; i < 5; i++) t.setPresent(`tok-${i}-xxxxxxxxxxxxx`, undefined, true);
    expect(t.start(LEADER)).not.toBeNull();
    expect(t.snapshot().players).toHaveLength(9);
    expect(t.snapshot().phase).toBe('signup');
  });

  it('TUR-5: Schweizer System 5 und 6 Spieler: keine Wiederholungspaarung', () => {
    expect(swissRoundsFor(5)).toBe(3);
    expect(swissRoundsFor(6)).toBe(4);
    // Freilos so wählen, dass der Rest ohne Wiederholung paarbar bleibt: a-b, c-d gespielt, e hatte Freilos.
    const played = new Set(['a|b', 'c|d', 'a|c']);
    const { pairs, bye } = swissPairing(['a', 'b', 'c', 'd', 'e'], played, new Set());
    for (const [x, y] of pairs) expect(played.has(x < y ? `${x}|${y}` : `${y}|${x}`)).toBe(false);
    expect(bye).not.toBeNull();
  });

  it('TUR-6: Zurückgezogene stehen nicht im Podium', () => {
    const t = local(5, 'league');
    t.start(LEADER);
    const first = roundOf(t, 0);
    finish(t, first.filter((m) => !m.outcome));
    const winnerId = t.view(LEADER).table![0]!.player;
    expect(t.withdraw(LEADER, winnerId)).toBeNull();
    for (let i = 0; i < 40 && t.snapshot().phase === 'running'; i++) {
      const m = t.snapshot().matches.find((x) => x.status === 'open' && x.slots[0].player && x.slots[1].player);
      if (!m) break;
      t.enterResult(LEADER, m.id, { winner: 0 });
    }
    const view = t.view(LEADER);
    expect(view.phase).toBe('finished');
    expect(view.podium).not.toContain(winnerId);
    expect(view.ranking[view.ranking.length - 1]).toBe(winnerId);
  });

  it('TUR-7: Verlierer derselben K.-o.-Runde teilen sich den Serienplatz', () => {
    const t = local(8, 'knockout');
    t.start(LEADER);
    for (let i = 0; i < 20 && t.snapshot().phase === 'running'; i++) {
      const m = t.snapshot().matches.find((x) => x.status === 'open' && x.slots[0].player && x.slots[1].player)!;
      t.enterResult(LEADER, m.id, { winner: 0 });
    }
    const source = t.seriesSource()!.entry;
    expect(source.ties).toHaveLength(source.ranking.length);
    // Platz 5–8 (Viertelfinale-Verlierer) haben dieselbe Gruppe.
    expect(new Set(source.ties!.slice(4)).size).toBe(1);
  });
});
