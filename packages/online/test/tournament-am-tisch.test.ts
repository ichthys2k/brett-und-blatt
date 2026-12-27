import { describe, expect, it } from 'vitest';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { Tournament, parseTournamentMessage, parseTournamentSettings } from '../src';

/** „Am Tisch gespielt“ im Bundesliga-Modus: melden, bestätigen, ablehnen. */

const token = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
const LEADER = 'kennung-der-leitung-01';

function setup(extra: Record<string, unknown> = {}) {
  const t = Tournament.create('ABCD2345', 'seed-1', { name: 'Familie', gameId: 'chess', format: 'league', time: 'fast', days: 1, thirdPlace: false, ...extra }, { token: LEADER, name: 'Leitung' }, { now: () => 1_000_000, randomClaim: () => 'NEUCODE1' });
  for (let i = 0; i < 4; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
  expect(t.start(LEADER)).toBeNull();
  return t;
}

/** Eine offene Partie und die Kennungen ihrer beiden Seiten. */
function first(t: Tournament) {
  const view = t.view(token(0));
  const match = view.matches.find((m) => m.status === 'open' && m.slots.some((s) => s.player === view.you))!;
  const sides = match.slots.map((slot) => [0, 1, 2, 3].find((i) => t.view(token(i)).you === slot.player)!);
  return { id: match.id, a: token(sides[0]!), b: token(sides[1]!) };
}

const match = (t: Tournament, id: string) => t.view(LEADER).matches.find((m) => m.id === id)!;

describe('Am Tisch gespielt', () => {
  it('ist ohne die Einstellung gesperrt; nur die Leitung schaltet sie ein, auch im laufenden Turnier', () => {
    const t = setup();
    const { id, a } = first(t);
    expect(t.reportTable(a, id, 0)).toBe('In diesem Turnier wird nur in der App gespielt.');
    expect(t.setTablePlay(token(0), true)).toBe('Das darf nur die Leitung.');
    expect(t.setTablePlay(LEADER, true)).toBeNull();
    expect(t.reportTable(a, id, 0)).toBeNull();
  });

  it('zählt erst mit der Bestätigung der anderen Seite und gilt als gespielt', () => {
    const t = setup();
    t.setTablePlay(LEADER, true);
    const { id, a, b } = first(t);
    expect(t.reportTable(a, id, 0)).toBeNull();
    expect(match(t, id).outcome).toBeNull();
    expect(t.answerTable(a, id, true)).toBe('Hier gibt es nichts zu bestätigen.');
    expect(t.reportTable(b, id, 1)).toContain('schon gemeldet');
    expect(t.answerTable(b, id, true)).toBeNull();
    expect(match(t, id)).toMatchObject({ status: 'done', outcome: { winner: 0, draw: false, walkover: false } });
    expect(match(t, id).tableReport).toBeUndefined();
    expect(t.view(LEADER).table[0]).toMatchObject({ points: 3 });
  });

  it('Ablehnen und Zurücknehmen lassen die Partie offen; ein laufender Raum zählt nach der Bestätigung nicht mehr', () => {
    const t = setup();
    t.setTablePlay(LEADER, true);
    const { id, a, b } = first(t);
    t.reportTable(a, id, 0);
    expect(t.answerTable(b, id, false)).toBeNull();
    expect(match(t, id).status).toBe('open');
    t.reportTable(a, id, 0);
    expect(t.reportTable(a, id, null)).toBeNull();
    expect(match(t, id).tableReport).toBeUndefined();
    t.ready(a, id, true);
    t.ready(b, id, true);
    t.roomCreated(id, 'raum-x');
    t.reportTable(a, id, 'draw');
    expect(t.answerTable(b, id, true)).toBeNull();
    expect(match(t, id).outcome).toMatchObject({ draw: true });
    expect(t.report(id, 'raum-x', { kind: 'played', winner: 0 })).toBe(false);
  });

  it('bei freier Spielwahl nennt die Meldung das Spiel, es zählt in seiner Tabelle', () => {
    const t = setup({ disciplines: ['chess', 'checkers'], pairChoice: true, tablePlay: true });
    const { id, a, b } = first(t);
    expect(t.reportTable(a, id, 0)).toBe('Bitte wähle, was ihr gespielt habt.');
    expect(t.reportTable(a, id, 0, 'checkers')).toBeNull();
    expect(t.answerTable(b, id, true)).toBeNull();
    expect(t.view(LEADER).disciplineTables.find((d) => d.id === 'checkers')!.table[0]).toMatchObject({ played: 1 });
  });

  it('Fremde dürfen weder melden noch bestätigen; die Nachrichten werden geprüft', () => {
    const t = setup({ tablePlay: true });
    const { id } = first(t);
    expect(t.reportTable(LEADER, id, 0)).toBe('Das ist nicht deine Partie.');
    expect(parseTournamentMessage(JSON.stringify({ type: 'reportTable', match: id, winner: 'draw', game: 'chess' }))).toEqual({ type: 'reportTable', match: id, winner: 'draw', game: 'chess' });
    expect(parseTournamentMessage(JSON.stringify({ type: 'reportTable', match: id, winner: 2 }))).toBeNull();
    expect(parseTournamentMessage(JSON.stringify({ type: 'answerTable', match: id, ok: true }))).toEqual({ type: 'answerTable', match: id, ok: true });
    expect(parseTournamentMessage(JSON.stringify({ type: 'tablePlay', on: true }))).toEqual({ type: 'tablePlay', on: true });
  });

  it('bleibt beim Kopieren und in Vorlagen erhalten, außerhalb der Bundesliga nicht', () => {
    const body = { name: 'Kopie', gameId: 'tic-tac-toe', format: 'league', time: 'fast', days: 1, thirdPlace: false, isPublic: false, tablePlay: true };
    const find = () => ticTacToe;
    expect(parseTournamentSettings(body, find)).toMatchObject({ tablePlay: true });
    expect(parseTournamentSettings({ ...body, format: 'knockout' }, find)).not.toHaveProperty('tablePlay');
  });
});
