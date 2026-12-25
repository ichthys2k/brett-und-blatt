import { inlineBotRunner, learnOptionSpec, encodeLearnOption, needsPrivateTable, type AnyGameModule } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseTournamentSettings, PROTOCOL_VERSION, Room, type GameMessage, type RoomDeps, type RoomMessage, type RoomSnapshot, type ServerMessage } from '../src';

/*
 * Spiele mit Freitext, getippte Antworten und eigener Lernstoff gibt es nur an privaten Tischen (docs/jugendschutz.md).
 */

const freeText = { ...ticTacToe, info: { ...ticTacToe.info, id: 'freitext', freeText: true } } as AnyGameModule;
const typing = {
  ...ticTacToe,
  info: { ...ticTacToe.info, id: 'tippspiel' },
  options: [...ticTacToe.options, { id: 'antworten', label: 'Antworten', choices: [{ value: 'auswahl', label: 'Auswahl' }, { value: 'tippen', label: 'Tippen' }], default: 'auswahl', privateOnly: true }, learnOptionSpec(['pair'], 2)],
} as AnyGameModule;
const modules = new Map<string, AnyGameModule>([freeText, typing, ticTacToe as AnyGameModule].map((m) => [m.info.id, m]));
const LERN = encodeLearnOption({ name: 'Eigenes', kind: 'pair', items: [{ kind: 'pair', id: 'n-1', a: 'A', b: 'B' }, { kind: 'pair', id: 'n-2', a: 'C', b: 'D' }] });

const inbox = new Map<string, ServerMessage[]>();
beforeEach(() => inbox.clear());
const deps: RoomDeps = {
  now: () => 1_000_000,
  findGame: (id) => modules.get(id),
  botRunner: inlineBotRunner([...modules.values()], { timeBudgetMs: 5 }),
  randomSeed: () => 'STARTWERT',
  send: (c, m) => void inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
  close: () => undefined,
};
const open = (isPublic = true) => new Room('🦊🍎🚀🎈', deps, isPublic);
function join(room: Room, id: string) {
  room.connect(id);
  const send = (m: Record<string, unknown>) => room.receive(id, JSON.stringify(m));
  const last = <T extends ServerMessage['type']>(type: T) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined;
  send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789`, name: id, avatar: '🦊' });
  return { send, last, room: () => last('room') as RoomMessage, game: () => last('game') as GameMessage };
}

describe('Spiele mit Freitext', () => {
  it('machen den Tisch privat; öffentlich stellen, listen und zur Wahl stellen gehen nicht', () => {
    const room = open();
    const anna = join(room, 'anna');
    expect(anna.room().noOwnTexts).toBe('public');
    anna.send({ type: 'setGame', gameId: 'freitext' });
    expect(anna.room().lobby).toMatchObject({ gameId: 'freitext', isPublic: false });
    expect(anna.room().noOwnTexts).toBeUndefined();
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.last('error')).toMatchObject({ code: 'notAllowed' });
    expect(anna.room().lobby.isPublic).toBe(false);
    expect(room.publicListing()).toBeNull();
    // Mit einem anderen Spiel darf der Tisch wieder öffentlich werden.
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(true);
    expect(room.publicListing()).not.toBeNull();
  });

  it('laufen am privaten Tisch, stehen am öffentlichen nach der Partie aber nicht zur Wahl', () => {
    const room = open();
    const anna = join(room, 'anna');
    const ben = join(room, 'ben');
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'start' });
    anna.send({ type: 'resign' });
    expect(ben.game().result).not.toBeNull();
    ben.send({ type: 'afterVote', choice: 'other' });
    ben.send({ type: 'afterPropose', gameId: 'freitext' });
    expect(ben.last('error')).toBeDefined();

    const own = open(false);
    const cara = join(own, 'cara');
    cara.send({ type: 'setGame', gameId: 'freitext' });
    cara.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    cara.send({ type: 'start' });
    expect(cara.room().phase).toBe('playing');
  });

  it('gibt es weder am Tisch der Stadt noch in einer Gruppe vom Schwarzen Brett', () => {
    const table = open();
    table.makeTable();
    const anna = join(table, 'anna');
    expect(anna.room().noOwnTexts).toBe('always');
    anna.send({ type: 'setGame', gameId: 'freitext' });
    expect(anna.last('error')).toMatchObject({ code: 'notAllowed' });
    expect(anna.room().lobby).toMatchObject({ gameId: null, isPublic: true });

    for (const gameId of ['freitext', 'tippspiel']) {
      const group = open(false);
      expect(group.preset(gameId, null)).toBe(true);
      const ben = join(group, `ben-${gameId}`);
      expect(ben.room().noOwnTexts).toBe('always');
      expect(ben.room().lobby.gameId).toBe(gameId === 'freitext' ? null : gameId);
      ben.send({ type: 'setGame', gameId: 'freitext' });
      expect(ben.room().lobby.gameId).not.toBe('freitext');
      ben.send({ type: 'setGame', gameId: 'tippspiel' });
      ben.send({ type: 'setOption', id: 'antworten', value: 'tippen' });
      expect(ben.room().lobby.options.antworten).toBe('auswahl');
      // Übersteht das Speichern.
      expect(Room.restore(group.snapshot(), deps).snapshot().openGroup).toBe(true);
    }
  });
});

describe('Getippte Antworten und eigener Lernstoff', () => {
  it('gehen nur an privaten Tischen, und der Tisch bleibt damit privat', () => {
    const anna = join(open(), 'anna');
    anna.send({ type: 'setGame', gameId: 'tippspiel' });
    for (const [id, value, none] of [['antworten', 'tippen', 'auswahl'], ['lern', LERN, '']] as const) {
      anna.send({ type: 'setOption', id, value });
      expect(anna.last('error')?.message).toContain('nur an privaten Tischen');
      expect(anna.room().lobby.options[id] ?? '').toBe(none);
      anna.send({ type: 'setPublic', isPublic: false });
      anna.send({ type: 'setOption', id, value });
      expect(anna.room().lobby.options[id]).not.toBe(none);
      anna.send({ type: 'setPublic', isPublic: true });
      expect(anna.room().lobby.isPublic).toBe(false);
      anna.send({ type: 'setOption', id, value: none });
      anna.send({ type: 'setPublic', isPublic: true });
      expect(anna.room().lobby.isPublic).toBe(true);
    }
  });

  it('needsPrivateTable: Freitext immer, sonst nur bei abweichender Einstellung', () => {
    expect(needsPrivateTable(freeText, {})).toBe(true);
    expect(needsPrivateTable(typing, { antworten: 'auswahl' })).toBe(false);
    expect(needsPrivateTable(typing, { antworten: 'tippen' })).toBe(true);
    expect(needsPrivateTable(typing, { lern: LERN })).toBe(true);
    expect(needsPrivateTable(undefined, {})).toBe(false);
  });
});

describe('Räume aus älteren Ständen', () => {
  /** Ein Stand, wie ihn ältere Fassungen speichern konnten: öffentlich mit Einstellung nur für private Tische. */
  const old = (gameId: string, options: Record<string, string>, playing: boolean): RoomSnapshot => {
    const room = open(false);
    const anna = join(room, 'anna');
    anna.send({ type: 'setGame', gameId });
    for (const [id, value] of Object.entries(options)) anna.send({ type: 'setOption', id, value });
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    if (playing) anna.send({ type: 'start' });
    const snapshot = JSON.parse(JSON.stringify(room.snapshot())) as RoomSnapshot;
    snapshot.lobby.isPublic = true;
    return snapshot;
  };

  it('eine offene Lobby wird privat', () => {
    for (const snapshot of [old('freitext', {}, false), old('tippspiel', { antworten: 'tippen' }, false)]) {
      const room = Room.restore(snapshot, deps);
      expect(room.snapshot().lobby).toMatchObject({ gameId: snapshot.lobby.gameId, isPublic: false });
      expect(room.publicListing()).toBeNull();
    }
  });

  it('am Tisch der Stadt fällt weg, was nicht geht', () => {
    const free = Room.restore({ ...old('freitext', {}, false), table: true }, deps).snapshot().lobby;
    expect(free).toMatchObject({ gameId: null, isPublic: true });
    const typed = Room.restore({ ...old('tippspiel', { antworten: 'tippen', lern: LERN }, false), table: true }, deps).snapshot().lobby;
    expect(typed).toMatchObject({ gameId: 'tippspiel', isPublic: true });
    expect(typed.options.antworten).toBe('auswahl');
    expect(typed.options.lern ?? '').toBe('');
  });

  it('eine laufende Partie geht zu Ende; danach wird der Tisch privat', () => {
    const room = Room.restore(old('freitext', {}, true), deps);
    expect(room.snapshot()).toMatchObject({ phase: 'playing', lobby: { gameId: 'freitext', isPublic: true } });
    expect(room.publicListing()).toBeNull();
    const anna = join(room, 'anna');
    anna.send({ type: 'resign' });
    expect(anna.game().result).not.toBeNull();
    anna.send({ type: 'toLobby' });
    expect(anna.room()).toMatchObject({ phase: 'lobby', lobby: { gameId: 'freitext', isPublic: false } });
  });
});

describe('Turniere', () => {
  const body = (extra: object) => ({ name: 'Cup', gameId: 'tic-tac-toe', format: 'league', time: 'normal', days: 7, thirdPlace: false, ...extra });
  const parse = (extra: object) => parseTournamentSettings(body(extra), (id) => modules.get(id));

  it('öffentlich ausgeschrieben ohne Freitext und getippte Antworten, mit Code weiterhin', () => {
    expect(parse({})).toMatchObject({ isPublic: true });
    expect(parse({ gameId: 'tippspiel' })).toMatchObject({ isPublic: true });
    for (const extra of [{ gameId: 'freitext' }, { gameId: 'tippspiel', options: { antworten: 'tippen' } }]) {
      expect(parse(extra)).toBeNull();
      expect(parse({ ...extra, isPublic: false })).toMatchObject({ isPublic: false, ...extra });
    }
  });

  it('die Partie eines Turniers mit Code behält die Einstellung', () => {
    const config = { tournament: 'T', match: 'm', gameId: 'tippspiel', time: 'normal' as const, options: { antworten: 'tippen' }, tokens: ['token-a-0123456789', 'token-b-0123456789'], label: 'Cup' };
    for (const [flag, expected] of [[{}, 'auswahl'], [{ privateTournament: true as const }, 'tippen']] as const) {
      const room = open(false);
      expect(room.setupMatch({ ...config, ...flag })).toBe(true);
      expect(room.snapshot().lobby.options.antworten).toBe(expected);
    }
  });
});
