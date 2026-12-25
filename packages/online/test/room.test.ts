import { EXTRA_TIME_MS, encodeLearnOption, encodePairsOption, inlineBotRunner, learnOptionSpec, ownWordsOptionSpec, teamOption, teamsFromOptions, type AnyGameModule, type GameModule } from '@brett-und-blatt/engine';
import { gameModule as blackPeter } from '@brett-und-blatt/game-black-peter';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { encodeBoard, gameModule as grosserPreis } from '../../games/grosser-preis/src';
import { ENCOUNTER_COOLDOWN_MS, ENCOUNTER_TTL_MS } from '@brett-und-blatt/engine';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  TAVERN_REPORTER_MIN_MS,
  AWAY_AFTER_DISCONNECT_MS,
  CLOCK_GRACE_MS,
  CORRESPONDENCE_ROOM_TTL_MS,
  LONELY_TABLE_TTL_MS,
  COUNTDOWN_MS,
  DISPLAY_MEMBER,
  HOST_HANDOVER_MS,
  KNOCK_TTL_MS,
  MAX_KNOCKS,
  MAX_DISPLAYS,
  MAX_CONNECTIONS_PER_MEMBER,
  MAX_MEMBERS,
  MAX_WORLD_MEMBERS,
  PROTOCOL_VERSION,
  Room,
  SIGNAL_INTERVAL_MS,
  SIGNAL_MAX_PER_WINDOW,
  SIGNAL_WINDOW_MS,
  WORLD_EVENTS_PER_SECOND,
  WORLD_EVENT_MAX,
  WORLD_FAR_POSE_INTERVAL_MS,
  WORLD_INTEREST_RADIUS,
  WORLD_POSE_INTERVAL_MS,
  WORLD_POSE_MAX,
  WORLD_STATE_BATCH,
  WORLD_STATE_MAX_DELTAS,
  decodeWorldChunk,
  parseClientMessage,
  worldPosePosition,
  type ClientMessage,
  type GameMessage,
  type RoomDeps,
  type RoomMessage,
  type ServerMessage,
} from '../src';

const SEED = 'GEHEIMER-STARTWERT-4711';

/** Kleinstes Spiel mit gleichzeitigem Zug: Beide wählen verdeckt eine Zahl, die höhere gewinnt. */
type PickState = { picks: (number | null)[] };
const together: GameModule<PickState, number> = {
  info: { ...ticTacToe.info, id: 'zugleich', name: 'Zugleich', patterns: ['simultaneous'], hiddenInformation: true },
  options: [],
  timePresets: ticTacToe.timePresets,
  setup: (seats) => ({ picks: Array.from({ length: seats }, () => null) }),
  currentPlayers: (state) => state.picks.flatMap((p, seat) => (p === null ? [seat] : [])),
  legalMoves: (state, actor) => (typeof actor === 'number' && state.picks[actor] === null ? [1, 2, 3] : []),
  applyMove: (state, actor, move) => ({ state: { picks: state.picks.map((p, s) => (s === actor ? move : p)) }, events: [] }),
  playerView: (state, seat) => ({ picks: state.picks.map((p, s) => (s === seat || state.picks.every((x) => x !== null) ? p : null)) }),
  result: (state) => (state.picks.every((p) => p !== null) ? { kind: 'win', winners: [state.picks[0]! >= state.picks[1]! ? 0 : 1] } : null),
  sampleHidden: (view) => ({ picks: view.picks.map((p) => p ?? 1) }),
  bots: ticTacToe.bots as unknown as GameModule<PickState, number>['bots'],
};

/** Reihum weitergeben; wer aufgibt, scheidet aus, der Letzte gewinnt. */
type RoundState = { turn: number; out: boolean[] };
type RoundMove = 'pass' | { resign: number };
const nextIn = (state: RoundState, from: number) => {
  for (let i = 1; i <= state.out.length; i++) {
    const seat = (from + i) % state.out.length;
    if (!state.out[seat]) return seat;
  }
  return from;
};
const round: GameModule<RoundState, RoundMove> = {
  info: { ...ticTacToe.info, id: 'reihum', name: 'Reihum', players: { min: 3, max: 3 } },
  options: [],
  timePresets: ticTacToe.timePresets,
  setup: (seats) => ({ turn: 0, out: Array.from({ length: seats }, () => false) }),
  currentPlayers: (state) => (state.out.filter((o) => !o).length > 1 ? [state.turn] : []),
  legalMoves: (state, actor) => (actor === state.turn && state.out.filter((o) => !o).length > 1 ? ['pass'] : []),
  applyMove: (state, actor, move) => {
    if (move === 'pass') return { state: { ...state, turn: nextIn(state, state.turn) }, events: [] };
    const out = state.out.map((o, s) => o || s === move.resign);
    const next = { turn: state.turn, out };
    return { state: { ...next, turn: out[state.turn] ? nextIn(next, state.turn) : state.turn }, events: [{ type: 'resigned', seat: actor }] };
  },
  playerView: (state) => state,
  result: (state) => (state.out.filter((o) => !o).length === 1 ? { kind: 'win', winners: [state.out.indexOf(false)] } : null),
  resignMove: (state, seat) => (state.out[seat] ? null : { resign: seat }),
  bots: ticTacToe.bots as unknown as GameModule<RoundState, RoundMove>['bots'],
};

const correspondenceGame: AnyGameModule = {
  ...ticTacToe,
  info: { ...ticTacToe.info, id: 'corr-game', name: 'Corr Game' },
  options: [{ id: 'correspondence', label: 'Fernpartie', choices: [{ value: 'no', label: 'Nein' }, { value: 'yes', label: 'Ja' }], default: 'no' }],
  timePresetsFor: (opts) =>
    opts.correspondence === 'yes'
      ? {
          relaxed: { kind: 'perMove', moveMs: 2 * 86_400_000 },
          normal: { kind: 'perMove', moveMs: 86_400_000 },
          fast: { kind: 'perMove', moveMs: 12 * 60 * 60 * 1000 },
        }
      : ticTacToe.timePresets,
};

const joinableGame: GameModule<RoundState, RoundMove | { join: number }> = {
  ...round,
  info: { ...round.info, id: 'offener-tisch', name: 'Offener Tisch', players: { min: 2, max: 6 }, joinMidGame: true },
  options: [{ id: 'emptySeats', label: 'Frei', hidden: true, pattern: '^[0-9,]*$', choices: [{ value: '', label: 'Keine' }], default: '' }],
  setup: (seats, opts) => {
    const empty = new Set((opts.emptySeats ?? '').split(',').filter(Boolean).map(Number));
    return { turn: 0, out: Array.from({ length: seats }, (_, i) => empty.has(i)) };
  },
  applyMove: (state, actor, move) => {
    if (move === 'pass') return { state: { ...state, turn: nextIn(state, state.turn) }, events: [] };
    if ('join' in move) {
      const out = state.out.map((o, s) => (s === move.join ? false : o));
      return { state: { ...state, out }, events: [{ type: 'joined', seat: move.join }] };
    }
    const out = state.out.map((o, s) => o || s === move.resign);
    const next = { turn: state.turn, out };
    return { state: { ...next, turn: out[state.turn] ? nextIn(next, state.turn) : state.turn }, events: [{ type: 'resigned', seat: actor }] };
  },
  seatChangeMove: (state, seat, active) => {
    if (active) return state.out[seat] ? { join: seat } : null;
    return !state.out[seat] ? { resign: seat } : null;
  },
};

/** Teamspiel: merkt sich die Teamzuordnung aus der verborgenen Option. */
type TeamState = RoundState & { teams: number[] };
const teamGame: GameModule<TeamState, RoundMove> = {
  ...(round as unknown as GameModule<TeamState, RoundMove>),
  info: { ...round.info, id: 'teamspiel', name: 'Teamspiel', players: { min: 3, max: 6 }, teams: { count: 2, names: ['Sonne', 'Mond'] } },
  options: [teamOption()],
  setup: (seats, opts) => ({ ...round.setup(seats, opts, ''), teams: teamsFromOptions(opts, seats) }),
};

/** Teams nur mit Option und vier Plätzen (wie Kreuzbinokel, #204). */
const conditionalTeamGame: GameModule<TeamState, RoundMove> = {
  ...(teamGame as GameModule<TeamState, RoundMove>),
  info: { ...teamGame.info, id: 'kreuzspiel', name: 'Kreuzspiel', players: { min: 3, max: 4 }, teams: { count: 2, names: ['A', 'B'], minPerTeam: 2, when: { option: 'zuViert', value: 'kreuz', seats: 4 } } },
  options: [{ id: 'zuViert', label: 'Zu viert', choices: [{ value: 'aussetzen', label: 'Aussetzen' }, { value: 'kreuz', label: 'Kreuz' }], default: 'aussetzen' }, teamOption()],
};

/** Spiel mit Leitungsplatz (#2297). */
const hostSeatGame: GameModule<TeamState, RoundMove> = {
  ...(teamGame as GameModule<TeamState, RoundMove>),
  info: { ...teamGame.info, id: 'leitspiel', name: 'Leitspiel', players: { min: 1, max: 6 }, hostSeat: true, noReplay: true },
  waitsForHuman: () => true,
};

/** Ein Spiel mit geheimer Lern-Option (#793): Tic-Tac-Toe mit Lernstoff, den nur der Server kennen darf. */
const learnGame = { ...ticTacToe, info: { ...ticTacToe.info, id: 'lernspiel' }, options: [...ticTacToe.options, learnOptionSpec(['pair'], 2)] } as AnyGameModule;

/** Tic-Tac-Toe mit einem wählbaren Bot (Figur des Märchenstammtischs, #1069). */
const figureGame = {
  ...ticTacToe,
  info: { ...ticTacToe.info, id: 'figurenspiel' },
  bots: [...ticTacToe.bots, { ...ticTacToe.bots[0]!, id: 'mst-wolf', name: 'Der Wolf', selectable: true }],
} as AnyGameModule;

/** Ein Spiel mit Schnelleingabe (#2346). */
const wordsGame = { ...ticTacToe, info: { ...ticTacToe.info, id: 'wortspiel' }, options: [...ticTacToe.options, ownWordsOptionSpec({ min: 2, hint: 'x' })] } as AnyGameModule;

const modules = new Map<string, AnyGameModule>([
  [wordsGame.info.id, wordsGame],
  [figureGame.info.id, figureGame],
  [learnGame.info.id, learnGame],
  [teamGame.info.id, teamGame],
  [hostSeatGame.info.id, hostSeatGame],
  [conditionalTeamGame.info.id, conditionalTeamGame],
  ['menschen', { ...together, info: { ...together.info, id: 'menschen', minHumans: 2 } } as AnyGameModule],
  [round.info.id, round],
  [ticTacToe.info.id, ticTacToe],
  [blackPeter.info.id, blackPeter],
  [together.info.id, together],
  [correspondenceGame.info.id, correspondenceGame],
  [joinableGame.info.id, joinableGame],
]);

/** Ein Raum mit nachgebauten Verbindungen und einer Uhr, die man vorstellen kann. */
function setup() {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const closed = new Set<string>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: (id) => modules.get(id),
    botRunner: inlineBotRunner([...modules.values()], { timeBudgetMs: 5 }),
    randomSeed: () => SEED,
    send: (connection, message) => {
      // Wie über das Netz: als JSON, damit nichts geteilt wird.
      inbox.set(connection, [...(inbox.get(connection) ?? []), JSON.parse(JSON.stringify(message)) as ServerMessage]);
    },
    close: (connection) => closed.add(connection),
  };
  let room = new Room('🦊🍎🚀🎈', deps);

  const client = (connection: string, token = `token-${connection}-0123456789`, name = connection) => {
    room.connect(connection);
    const c = {
      send: (message: ClientMessage | Record<string, unknown>) => room.receive(connection, JSON.stringify(message)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token, name, avatar: '🦊', invite: room.inviteKey ?? undefined }),
      all: () => inbox.get(connection) ?? [],
      last: <T extends ServerMessage['type']>(type: T) => [...c.all()].reverse().find((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined,
      game: () => c.last('game') as GameMessage,
      room: () => c.last('room') as RoomMessage,
      clear: () => inbox.set(connection, []),
      token,
    };
    return c;
  };

  return {
    deps,
    get room() {
      return room;
    },
    replaceRoom: (next: Room) => (room = next),
    client,
    closed,
    inbox,
    advance: (ms: number) => {
      time += ms;
    },
    get now() {
      return time;
    },
  };
}

/** Lässt ausstehende Bot-Antworten (Promises) durchlaufen. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

type Env = ReturnType<typeof setup>;
type Client = ReturnType<Env['client']>;

/** Zwei Menschen am Tic-Tac-Toe-Tisch, Partie läuft. */
function twoPlayers(env: Env, time: 'relaxed' | 'normal' = 'relaxed'): [Client, Client] {
  const anna = env.client('anna');
  const ben = env.client('ben');
  anna.hello();
  ben.hello();
  anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
  anna.send({ type: 'setTime', time });
  anna.send({ type: 'takeSeat', index: 0 });
  ben.send({ type: 'takeSeat', index: 1 });
  anna.send({ type: 'start' });
  return [anna, ben];
}

describe('Nachrichten vom Browser', () => {
  it('nimmt gültige Nachrichten an und lehnt Unsinn ab', () => {
    expect(parseClientMessage('{"type":"takeSeat","index":1}')).toEqual({ type: 'takeSeat', index: 1 });
    expect(parseClientMessage('{"type":"takeSeat","index":-1}')).toBeNull();
    expect(parseClientMessage('{"type":"setSeat","index":0,"seat":{"bot":"hard"}}')).toEqual({ type: 'setSeat', index: 0, seat: { bot: 'hard' } });
    expect(parseClientMessage('{"type":"setSeat","index":0,"seat":{"bot":"god"}}')).toBeNull();
    expect(parseClientMessage('{"type":"setSeat","index":0,"seat":{"bot":"easy","botId":"mst-wolf"}}')).toEqual({ type: 'setSeat', index: 0, seat: { bot: 'easy', botId: 'mst-wolf' } });
    expect(parseClientMessage('{"type":"setSeat","index":0,"seat":{"bot":"easy","botId":"<script>"}}')).toBeNull();
    expect(parseClientMessage('{"type":"hello","protocol":1,"token":"kurz","name":"A","avatar":"🦊"}')).toBeNull();
    expect(parseClientMessage('kein json')).toBeNull();
    expect(parseClientMessage('[1,2]')).toBeNull();
    expect(parseClientMessage('{"type":"selfDestruct"}')).toBeNull();
    expect(parseClientMessage(`{"type":"say","phrase":"${'x'.repeat(20_000)}"}`)).toBeNull();
  });

  it('verwirft aufgeblähte Züge, normale Züge bleiben (SRV-B-06)', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'move', version: 3, move: { from: 'e2', to: 'e4' } }))).toEqual({ type: 'move', version: 3, move: { from: 'e2', to: 'e4' } });
    expect(parseClientMessage(JSON.stringify({ type: 'move', version: 3, move: { from: 'e2', to: 'e4', junk: 'x'.repeat(15_500) } }))).toBeNull();
  });
});

describe('Speichern nur bei Änderungen (SRV-B-02)', () => {
  it('abgewiesene Nachrichten lösen kein Speichern aus, angenommene schon', () => {
    const env = setup();
    let saves = 0;
    env.deps.changed = () => void saves++;
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    saves = 0;
    // Ben leitet nicht: Spiel wählen, Starten, Plätze umstellen werden abgewiesen.
    for (let i = 0; i < 20; i++) {
      ben.send({ type: 'setGame', gameId: 'tic-tac-toe' });
      ben.send({ type: 'start' });
      ben.send({ type: 'setSeat', index: 0, seat: 'open' });
      ben.send({ type: 'setName', name: '', avatar: '🦊' });
    }
    expect(ben.last('error')).toBeTruthy();
    expect(saves).toBe(0);
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(saves).toBe(1);
  });
});

describe('Obergrenzen für Verbindungen (SRV-B-14)', () => {
  it('je Mitglied höchstens MAX_CONNECTIONS_PER_MEMBER, je Raum begrenzt', () => {
    const env = setup();
    const tabs = Array.from({ length: MAX_CONNECTIONS_PER_MEMBER + 1 }, (_, i) => env.client(`tab${i}`, 'gleiche-kennung-0123456789', 'anna'));
    for (const tab of tabs) tab.hello();
    expect(tabs[MAX_CONNECTIONS_PER_MEMBER - 1]!.last('welcome')).toBeTruthy();
    const extra = tabs[MAX_CONNECTIONS_PER_MEMBER]!;
    expect(extra.last('welcome')).toBeUndefined();
    expect(extra.last('error')?.code).toBe('roomFull');
    expect(env.closed.has(`tab${MAX_CONNECTIONS_PER_MEMBER}`)).toBe(true);
    // Ein erneutes hello auf einer schon angemeldeten Verbindung zählt nicht doppelt.
    tabs[0]!.hello();
    expect(tabs[0]!.all().filter((m) => m.type === 'welcome')).toHaveLength(2);
    let n = 0;
    while (env.room.acceptsConnection()) env.room.connect(`leer${n++}`);
    expect(n).toBeGreaterThan(MAX_MEMBERS);
    expect(n).toBeLessThan(MAX_MEMBERS * 3 + 20);
  });
});

describe('Teams in der Lobby', () => {
  it('zeigt Teams im Wechsel, lässt sie wechseln und mischen und gibt sie dem Spiel mit', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    const cara = env.client('cara');
    for (const c of [anna, ben, cara]) c.hello();
    anna.send({ type: 'setGame', gameId: 'teamspiel' });
    anna.send({ type: 'setSeatCount', count: 5 });
    expect(anna.room().lobby.seats.map((s) => s.team)).toEqual([0, 1, 0, 1, 0]);
    anna.send({ type: 'takeSeat', index: 0 });
    // Alle sitzen schon seit der Spielwahl: Cara macht zuerst Platz 3 frei.
    cara.send({ type: 'leaveSeat' });
    ben.send({ type: 'takeSeat', index: 2 });
    cara.send({ type: 'takeSeat', index: 4 });
    // Mitglieder wechseln nur das eigene Team, die Raumleitung jedes.
    ben.send({ type: 'setTeam', index: 2, team: 1 });
    expect(ben.room().lobby.seats[2]!.team).toBe(1);
    ben.send({ type: 'setTeam', index: 4, team: 1 });
    expect(ben.last('error')?.code).toBe('notAllowed');
    ben.send({ type: 'shuffleTeams' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'setTeam', index: 4, team: 1 });
    anna.send({ type: 'setTeam', index: 0, team: 2 });
    expect(anna.last('error')?.code).toBe('notAllowed');
    // Platz 3 (frei) wird ein Bot und behält sein Team.
    anna.send({ type: 'setSeat', index: 3, seat: { bot: 'easy' } });
    expect(anna.room().lobby.seats[3]).toEqual({ kind: 'bot', level: 'easy', team: 1 });
    anna.send({ type: 'start' });
    // Freie Plätze fallen weg: Anna (0), Ben (1), Bot (1), Cara (1).
    expect((env.room as unknown as { game: { session: { state: TeamState } } }).game.session.state.teams).toEqual([0, 1, 1, 1]);
  });

  it('wählbare Bots (Figuren) mit Namen und Kennung; unbekannte werden zum Standard-Bot (#1069)', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'figurenspiel' });
    anna.send({ type: 'takeSeat', index: 0 });
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'medium', botId: 'gibt-es-nicht' } });
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'bot', level: 'medium' });
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'medium', botId: 'mst-wolf' } });
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'bot', level: 'medium', botId: 'mst-wolf' });
    anna.send({ type: 'start' });
    expect(anna.last('error')).toBeUndefined();
    expect(anna.game().seats[1]).toMatchObject({ kind: 'bot', name: 'Der Wolf', botId: 'mst-wolf' });
    expect((env.room as unknown as { game: { session: { config: { seats: unknown[] } } } }).game.session.config.seats[1]).toMatchObject({ kind: 'bot', botId: 'mst-wolf' });
  });

  it('Teams nur dort, wo Option und Platzzahl passen (Kreuzbinokel, #204)', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'kreuzspiel' });
    // drei Plätze, Standardoption: keine Teams, Mischen geht nicht
    expect(anna.room().lobby.seats.every((s) => s.team === undefined)).toBe(true);
    anna.send({ type: 'shuffleTeams' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    // vier Plätze reichen allein nicht
    anna.send({ type: 'setSeatCount', count: 4 });
    expect(anna.room().lobby.seats.every((s) => s.team === undefined)).toBe(true);
    // mit der Option gibt es Teams im Wechsel
    anna.send({ type: 'setOption', id: 'zuViert', value: 'kreuz' });
    expect(anna.room().lobby.seats.map((s) => s.team)).toEqual([0, 1, 0, 1]);
    anna.send({ type: 'setTeam', index: 1, team: 0 });
    anna.send({ type: 'setTeam', index: 2, team: 1 });
    expect(anna.room().lobby.seats.map((s) => s.team)).toEqual([0, 0, 1, 1]);
    for (let i = 0; i < 4; i++) anna.send({ type: 'setSeat', index: i, seat: { bot: 'easy' } });
    anna.send({ type: 'shuffleTeams' });
    const teams = anna.room().lobby.seats.map((s) => s.team);
    expect(teams.filter((x) => x === 0)).toHaveLength(2);
    // zurück auf drei Plätze: Teams weg
    anna.send({ type: 'setOption', id: 'zuViert', value: 'aussetzen' });
    expect(anna.room().lobby.seats.every((s) => s.team === undefined)).toBe(true);
  });

  it('mischt besetzte Plätze gleichmäßig', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'teamspiel' });
    anna.send({ type: 'setSeatCount', count: 6 });
    for (let i = 0; i < 6; i++) anna.send({ type: 'setSeat', index: i, seat: { bot: 'easy' } });
    anna.send({ type: 'shuffleTeams' });
    const teams = anna.room().lobby.seats.map((s) => s.team);
    expect(teams.filter((t) => t === 0)).toHaveLength(3);
    expect(teams.filter((t) => t === 1)).toHaveLength(3);
    // Andere Spiele kennen keine Teams.
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(anna.room().lobby.seats.every((s) => s.team === undefined)).toBe(true);
  });
});

describe('Leitungsplatz (#2297)', () => {
  function classRoom() {
    const env = setup();
    const lehrer = env.client('lehrer');
    lehrer.hello();
    lehrer.send({ type: 'setGame', gameId: 'leitspiel' });
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    return { env, lehrer, anna, ben };
  }
  const seatIds = (c: Client) => c.room().lobby.seats.map((s) => (s.kind === 'human' ? s.memberId : 'bot'));

  it('setzt die Raumleitung auf Platz 1 und Beitretende auf die folgenden, ohne dass jemand den Platz wegnehmen kann', () => {
    const { lehrer, anna, ben } = classRoom();
    expect(seatIds(lehrer)).toEqual(['m1', 'm2', 'm3']);
    expect(lehrer.room().lobby.seats[0]!.team).toBeUndefined();
    anna.send({ type: 'takeSeat', index: 0 });
    expect(anna.last('error')?.code).toBe('notAllowed');
    lehrer.send({ type: 'leaveSeat' });
    lehrer.send({ type: 'shuffleTeams' });
    expect(seatIds(lehrer)[0]).toBe('m1');
    lehrer.send({ type: 'setSeat', index: 2, seat: { bot: 'easy' } });
    expect(lehrer.last('error')?.code).toBe('notAllowed');
    lehrer.send({ type: 'setPublic', isPublic: true });
    expect(lehrer.room().lobby.isPublic).toBe(false);
    lehrer.send({ type: 'start' });
    expect(lehrer.game().yourSeat).toBe(0);
    expect(anna.game().yourSeat).toBe(1);
    expect(ben.game().yourSeat).toBe(2);
  });

  it('auch wer vor der Wahl des Spiels beigetreten ist, verdrängt die Raumleitung nicht', () => {
    const env = setup();
    const lehrer = env.client('lehrer');
    const anna = env.client('anna');
    lehrer.hello();
    anna.hello();
    anna.send({ type: 'takeSeat', index: 0 });
    lehrer.send({ type: 'setGame', gameId: 'leitspiel' });
    expect(seatIds(lehrer)[0]).toBe('m1');
    expect(seatIds(lehrer)).toContain('m2');
  });

  it('wartet auf die abwesende Raumleitung: keine Übergabe, kein Computer, der Platz bleibt ihrer', () => {
    const { env, lehrer, anna } = classRoom();
    lehrer.send({ type: 'start' });
    env.room.disconnect('lehrer');
    env.advance(10 * 60_000);
    env.room.tick();
    expect(anna.room().hostId).toBe('m1');
    expect(anna.game().current).toEqual([0]);
    anna.send({ type: 'unseat', index: 0 });
    anna.send({ type: 'takeSeat', index: 0 });
    expect(anna.last('error')?.code).toBe('notAllowed');
    const wieder = env.client('lehrer2', lehrer.token, 'lehrer');
    wieder.hello();
    expect(wieder.game().yourSeat).toBe(0);
  });
});

describe('Raum und Lobby', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  it('begrüßt neue Mitglieder; das erste leitet den Raum', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    expect(anna.last('welcome')?.you).toBe('m1');
    expect(ben.last('welcome')?.you).toBe('m2');
    expect(ben.room().hostId).toBe('m1');
    expect(ben.room().members.map((m) => m.name)).toEqual(['anna', 'ben']);
  });

  it('verrät die geheime Kennung nie anderen Mitgliedern', () => {
    const [anna, ben] = twoPlayers(env);
    expect(JSON.stringify(ben.all())).not.toContain(anna.token);
  });

  it('ohne Anmeldung geht nichts, ein altes Protokoll wird abgewiesen', () => {
    const anna = env.client('anna');
    anna.send({ type: 'takeSeat', index: 0 });
    expect(anna.last('error')?.code).toBe('notReady');
    anna.send({ type: 'hello', protocol: 999, token: anna.token, name: 'Anna', avatar: '🦊' });
    expect(anna.last('error')?.code).toBe('protocol');
    expect(env.closed.has('anna')).toBe(true);
  });

  it('unpassende Spitznamen werden abgelehnt', () => {
    const anna = env.client('anna', undefined, 'F1ck');
    anna.hello();
    expect(anna.last('error')?.code).toBe('badName');
    expect(anna.last('welcome')).toBeUndefined();
  });

  it('nur die Raumleitung stellt das Spiel ein', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    ben.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(ben.room().lobby.gameId).toBe('tic-tac-toe');
    expect(ben.room().lobby.seats).toHaveLength(2);
    anna.send({ type: 'setGame', gameId: 'gibt-es-nicht' });
    expect(anna.last('error')?.code).toBe('notAllowed');
  });

  it('startet erst, wenn alle Plätze besetzt sind – Bots zählen als besetzt', () => {
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'takeSeat', index: 0 });
    anna.send({ type: 'start' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    anna.send({ type: 'start' });
    expect(anna.room().phase).toBe('playing');
    expect(anna.game().yourSeat).toBe(0);
  });

  it('freie Plätze fallen beim Start weg, solange genug Spieler übrig sind', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'black-peter' });
    anna.send({ type: 'setSeatCount', count: 4 });
    anna.send({ type: 'takeSeat', index: 1 });
    ben.send({ type: 'takeSeat', index: 3 });
    anna.send({ type: 'start' });
    expect(anna.room().phase).toBe('playing');
    expect(anna.game().seats.map((s) => s.memberId)).toEqual(['m1', 'm2']);
    expect(anna.game().yourSeat).toBe(0);
    expect(ben.game().yourSeat).toBe(1);
  });

  it('eigenes Paket als verborgene Option: die Raumleitung setzt es, die Partie nutzt es (#218)', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'black-peter' });
    // Am öffentlichen Tisch bleibt es beim mitgelieferten Kartenset.
    anna.send({ type: 'setOption', id: 'pack', value: encodePairsOption({ name: 'X', rows: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ a: `${id}1`, b: `${id}2`, id })) }, () => 0) });
    expect(anna.room().lobby.options.pack ?? '').toBe('');
    anna.send({ type: 'setPublic', isPublic: false });
    const pack = encodePairsOption({ name: 'Hauptstädte', rows: [{ a: 'Frankreich', b: 'Paris', id: 'r1' }, { a: 'Italien', b: 'Rom', id: 'r2' }, { a: 'Spanien', b: 'Madrid', id: 'r3' }, { a: 'Polen', b: 'Warschau', id: 'r4' }, { a: 'Ungarn', b: 'Budapest', id: 'r5' }, { a: 'Irland', b: 'Dublin', id: 'r6' }] }, () => 0);
    anna.send({ type: 'setOption', id: 'pack', value: pack });
    expect(anna.room().lobby.options.pack).toBe(pack);
    // Andere Optionen bleiben auf ihre Auswahl beschränkt, und nur die Raumleitung darf setzen.
    anna.send({ type: 'setOption', id: 'set', value: 'gibt-es-nicht' });
    expect(anna.room().lobby.options.set).not.toBe('gibt-es-nicht');
    ben.send({ type: 'setOption', id: 'pack', value: '' });
    expect(anna.room().lobby.options.pack).toBe(pack);
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    expect(anna.room().phase).toBe('playing');
    expect(JSON.stringify(anna.game().view)).toMatch(/"set":"eigen"|Hauptst|Paris|Rom/);
  });

  it('eigene Wörter gehen nur in private Räume und nie an die Clients (#2346)', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'wortspiel' });
    // Öffentlich gelistet (Standard): abgelehnt.
    anna.send({ type: 'setOption', id: 'ownWords', value: 'GEHEIM-eins\nGEHEIM-zwei' });
    expect(anna.room().lobby.options.ownWords ?? '').toBe('');
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send({ type: 'setOption', id: 'ownWords', value: 'GEHEIM-eins\nGEHEIM-zwei' });
    expect(anna.room().lobby.options.ownWords).toBe('{"c":2}');
    for (const c of [anna, ben]) expect(JSON.stringify(c.all())).not.toContain('GEHEIM');
    // Nachträglich öffentlich stellen geht nicht.
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(false);
    anna.send({ type: 'setOption', id: 'ownWords', value: '' });
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(true);
  });

  it('Lernstoff in der geheimen Option geht nicht an die Clients, nur Name und Anzahl (#793)', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'lernspiel' });
    anna.send({ type: 'setOption', id: 'lern', value: encodeLearnOption({ name: 'X', kind: 'pair', items: [{ kind: 'pair', id: 'n-1', a: 'A', b: 'B' }, { kind: 'pair', id: 'n-2', a: 'C', b: 'D' }] }) });
    expect(anna.room().lobby.options.lern ?? '').toBe('');
    anna.send({ type: 'setPublic', isPublic: false });
    const value = encodeLearnOption({ name: 'Hauptstädte', kind: 'pair', items: [{ kind: 'pair', id: 'n-1', a: 'Frankreich', b: 'GEHEIM-Paris' }, { kind: 'pair', id: 'n-2', a: 'Italien', b: 'GEHEIM-Rom' }] });
    anna.send({ type: 'setOption', id: 'lern', value });
    for (const c of [anna, ben]) {
      expect(c.room().lobby.options.lern).toBe(JSON.stringify({ n: 'Hauptstädte', k: 'pair', c: 2 }));
      expect(JSON.stringify(c.room())).not.toContain('GEHEIM');
    }
    // Unbrauchbarer Stoff wird nicht angenommen.
    anna.send({ type: 'setOption', id: 'lern', value: '{"n":"x","k":"pair","e":[]}' });
    expect(anna.room().lobby.options.lern).toBe(JSON.stringify({ n: 'Hauptstädte', k: 'pair', c: 2 }));
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    expect(anna.room().phase).toBe('playing');
    expect(JSON.stringify(anna.game())).not.toContain('GEHEIM');
    expect(anna.game().options.lern).toBe(JSON.stringify({ n: 'Hauptstädte', k: 'pair', c: 2 }));
    // Auch nach Partieende nicht (SRV-B-01): kein Nachspielen mit dem ganzen Stoff.
    anna.send({ type: 'resign' });
    expect(ben.game().result).not.toBeNull();
    for (const c of [anna, ben]) {
      expect(c.game().replay ?? null).toBeNull();
      expect(JSON.stringify(c.all())).not.toContain('GEHEIM');
    }
  });

  it('wer einen Platz wechselt, gibt den alten frei', () => {
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'takeSeat', index: 0 });
    anna.send({ type: 'takeSeat', index: 1 });
    expect(anna.room().lobby.seats).toEqual([
      { kind: 'human', memberId: null },
      { kind: 'human', memberId: 'm1' },
    ]);
  });

  it('fillSeats verteilt alle verbundenen Mitglieder ohne Platz und erweitert bei Bedarf die Platzzahl', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    const cleo = env.client('cleo');
    [anna, ben, cleo].forEach((c) => c.hello());
    anna.send({ type: 'setGame', gameId: 'black-peter' });
    // Standardmäßig hat Schwarzer Peter 2 Plätze (min = 2, max = 6)
    expect(anna.room().lobby.seats).toHaveLength(2);
    // Nicht-Raumleitung darf fillSeats nicht aufrufen
    ben.send({ type: 'fillSeats' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    // Raumleitung verteilt alle 3 Mitglieder -> Plätze wachsen auf 3
    anna.send({ type: 'fillSeats' });
    expect(anna.room().lobby.seats).toEqual([
      { kind: 'human', memberId: 'm1' },
      { kind: 'human', memberId: 'm2' },
      { kind: 'human', memberId: 'm3' },
    ]);
  });
});

describe('Partie', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  it('jeder bekommt nur seine eigenen Züge; ein Zug geht an alle', () => {
    const [anna, ben] = twoPlayers(env);
    const first = anna.game();
    expect(first.current).toEqual([0]);
    expect(first.legalMoves.length).toBeGreaterThan(0);
    expect(ben.game().legalMoves).toEqual([]);
    anna.send({ type: 'move', version: first.version, move: first.legalMoves[0] });
    expect(ben.game().version).toBeGreaterThan(first.version);
    expect(ben.game().current).toEqual([1]);
    expect(ben.game().legalMoves.length).toBeGreaterThan(0);
  });

  it('schickt Zugtexte passend zu den eigenen Zügen mit (#335)', () => {
    const [anna, ben] = twoPlayers(env);
    const first = anna.game();
    expect(first.moveLabels).toHaveLength(first.legalMoves.length);
    expect(first.moveLabels?.[0]).toBe('Kreuz auf oben links');
    // Wer nicht am Zug ist, hat keine Züge und bekommt keine Texte.
    expect(ben.game().moveLabels).toBeUndefined();
  });

  it('veraltete und unerlaubte Züge werden abgelehnt', () => {
    const [anna, ben] = twoPlayers(env);
    const first = anna.game();
    anna.send({ type: 'move', version: first.version + 5, move: first.legalMoves[0] });
    expect(anna.last('error')?.code).toBe('staleMove');
    ben.send({ type: 'move', version: first.version, move: first.legalMoves[0] });
    expect(ben.last('error')?.code).toBe('illegalMove');
    anna.send({ type: 'move', version: first.version, move: { cell: 99 } });
    expect(anna.last('error')?.code).toBe('illegalMove');
  });

  it('minHumans: Mit zu wenigen Menschen startet die Partie nicht, Bots zählen nicht mit', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'menschen' });
    anna.send({ type: 'takeSeat', index: 0 });
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    anna.send({ type: 'start' });
    expect(anna.last('error')?.message).toContain('mindestens 2 Menschen');
    anna.send({ type: 'setSeat', index: 1, seat: 'open' });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    expect(anna.game().current).toEqual([0, 1]);
  });

  it('gleichzeitige Züge: Ein Zug mit älterer Version gilt, wenn der Platz seitdem nicht gezogen hat', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'zugleich' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    const seen = ben.game().version;
    expect(anna.game().current).toEqual([0, 1]);
    // Solange die Partie läuft, bleibt der Seed beim Server.
    expect(anna.game().replay ?? null).toBeNull();
    expect(JSON.stringify(ben.game())).not.toContain('"seed"');
    anna.send({ type: 'move', version: anna.game().version, move: 3 });
    expect(ben.game().version).toBeGreaterThan(seen);
    // Passt ein Zug mit älterer Version nicht mehr, war jemand schneller – kein „nicht erlaubt“.
    ben.send({ type: 'move', version: seen, move: 99 });
    expect(ben.last('error')?.code).toBe('tooLate');
    ben.clear();
    // Ben hat den Stand vor Annas Zug gesehen – sein Zug zählt trotzdem.
    ben.send({ type: 'move', version: seen, move: 2 });
    expect(ben.last('error')).toBeUndefined();
    expect(ben.game().result).toEqual({ kind: 'win', winners: [0] });
    // Ein zweiter Zug mit derselben alten Version wäre doppelt: abgelehnt.
    anna.send({ type: 'move', version: seen, move: 1 });
    expect(anna.last('error')?.code).toBe('staleMove');
    // Nach Partieende dürfen alle Seed und Zugliste zum Nachspielen sehen (#99).
    expect(ben.game().replay?.seed).toEqual(expect.any(String));
    expect(ben.game().replay?.log).toHaveLength(2);
    expect(anna.game().replay?.seed).toBe(ben.game().replay?.seed);
  });

  it('der Startwert verlässt nie den Server', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'move', version: anna.game().version, move: anna.game().legalMoves[0] });
    for (const message of [...anna.all(), ...ben.all()]) expect(JSON.stringify(message)).not.toContain(SEED);
  });

  it('Geheimnisse: Beim Schwarzen Peter sieht keiner die Karten des anderen', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    const zoe = env.client('zoe');
    [anna, ben, zoe].forEach((c) => c.hello());
    anna.send({ type: 'setGame', gameId: 'black-peter' });
    anna.send({ type: 'setSeatCount', count: 2 });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    const views = [anna, ben, zoe].map((c) => JSON.stringify(c.game().view));
    // Drei verschiedene Sichten: Anna, Ben und die Zuschauerin Zoe.
    expect(new Set(views).size).toBe(3);
    expect(zoe.game().yourSeat).toBeNull();
    expect(zoe.game().legalMoves).toEqual([]);
  });

  it('ein Bot am Tisch zieht von selbst', async () => {
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'takeSeat', index: 0 });
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    anna.send({ type: 'start' });
    anna.send({ type: 'move', version: anna.game().version, move: anna.game().legalMoves[0] });
    await flush();
    expect(anna.game().current).toEqual([0]);
    expect(anna.game().legalMoves.length).toBeGreaterThan(0);
  });

  it('Aufgeben beendet die Partie; danach führt die Raumleitung zurück in die Lobby', () => {
    const [anna, ben] = twoPlayers(env);
    ben.send({ type: 'resign' });
    expect(anna.game().result).toEqual({ kind: 'win', winners: [0], reason: 'resign' });
    expect(anna.room().phase).toBe('finished');
    anna.send({ type: 'toLobby' });
    expect(ben.room().phase).toBe('lobby');
    // Die Plätze bleiben besetzt – eine Revanche ist ein Klick.
    anna.send({ type: 'start' });
    expect(ben.room().phase).toBe('playing');
  });

  it('Raumleitung kann direkt nach Spielende eine Revanche starten (ohne Lobby) mit Platzwechsel', () => {
    const [anna, ben] = twoPlayers(env);
    expect(anna.room().lobby.seats[0]).toEqual({ kind: 'human', memberId: 'm1' });
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: 'm2' });
    ben.send({ type: 'resign' });
    expect(anna.room().phase).toBe('finished');

    // Direkt Revanche starten mit rotate: true
    anna.send({ type: 'start', rotate: true });
    expect(anna.room().phase).toBe('playing');
    expect(anna.game().round).toBe(2);
    // Plätze wurden getauscht (Ben beginnt, Anna auf Platz 1)
    expect(anna.room().lobby.seats[0]).toEqual({ kind: 'human', memberId: 'm2' });
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: 'm1' });
    expect(anna.game().yourSeat).toBe(1);
    expect(ben.game().yourSeat).toBe(0);
  });

  it('zählt eine Rundenserie über drei Runden je Person und beendet sie mit der Lobby (#2358)', () => {
    const [anna, ben] = twoPlayers(env);
    // Während der Partie und von anderen als der Raumleitung nicht umstellbar.
    anna.send({ type: 'setRounds', rounds: 3 });
    expect(anna.room().lobby.rounds).toBeUndefined();
    anna.send({ type: 'toLobby' });
    ben.send({ type: 'setRounds', rounds: 3 });
    anna.send({ type: 'setRounds', rounds: 3 });
    expect(ben.room().lobby.rounds).toBe(3);
    anna.send({ type: 'start' });
    expect(anna.game().tally).toEqual({ rounds: 3, round: 1, wins: [0, 0], done: false, champions: [] });

    // Ben gibt auf: Anna (Platz 0) hat einen Punkt.
    ben.send({ type: 'resign' });
    expect(anna.game().tally?.wins).toEqual([1, 0]);
    // Ein Neustart des Servers behält den Stand.
    env.replaceRoom(Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps));
    env.room.reattach('anna', 'm1');
    env.room.reattach('ben', 'm2');
    anna.send({ type: 'start', rotate: true });
    expect(anna.game().yourSeat).toBe(1);
    expect(anna.game().tally).toMatchObject({ round: 2, wins: [0, 1], done: false });
    // Neustart mitten in der Runde zählt nicht weiter.
    anna.send({ type: 'start', rotate: false });
    expect(anna.game().tally).toMatchObject({ round: 2, wins: [0, 1] });

    anna.send({ type: 'resign' });
    anna.send({ type: 'start', rotate: true });
    ben.send({ type: 'resign' });
    expect(anna.game().tally).toEqual({ rounds: 3, round: 3, wins: [2, 1], done: true, champions: [0] });
    // Danach beginnt eine neue Serie.
    anna.send({ type: 'start', rotate: true });
    expect(anna.game().tally).toMatchObject({ round: 1, wins: [0, 0] });
    anna.send({ type: 'toLobby' });
    anna.send({ type: 'start' });
    expect(anna.game().tally).toMatchObject({ round: 1, wins: [0, 0] });
  });

  it('Raumleitung kann während laufender Partie direkt neu starten (ohne Platzwechsel)', () => {
    const [anna, ben] = twoPlayers(env);
    expect(anna.room().phase).toBe('playing');
    expect(anna.game().round).toBe(1);
    anna.send({ type: 'start', rotate: false });
    expect(anna.room().phase).toBe('playing');
    expect(anna.game().round).toBe(2);
    expect(anna.room().lobby.seats[0]).toEqual({ kind: 'human', memberId: 'm1' });
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: 'm2' });
  });

  it('Nicht-Raumleitung darf keine Partie starten', () => {
    const [anna, ben] = twoPlayers(env);
    ben.send({ type: 'resign' });
    expect(anna.room().phase).toBe('finished');
    ben.send({ type: 'start' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    expect(anna.room().phase).toBe('finished');
  });

  it('Aufgeben im Spiel mit resignMove: nur dieser Platz scheidet aus', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    const cleo = env.client('cleo');
    for (const c of [anna, ben, cleo]) c.hello();
    anna.send({ type: 'setGame', gameId: 'reihum' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    cleo.send({ type: 'takeSeat', index: 2 });
    anna.send({ type: 'start' });
    expect(ben.game().canResign).toBe(true);
    // Ben gibt auf, während Anna am Zug ist.
    ben.send({ type: 'resign' });
    expect(anna.game().result).toBeNull();
    expect(anna.room().phase).toBe('playing');
    expect(ben.game().canResign).toBe(false);
    expect(cleo.game().events).toContainEqual({ type: 'resigned', seat: 1 });
    anna.send({ type: 'move', version: anna.game().version, move: 'pass' });
    expect(cleo.game().current).toEqual([2]);
    cleo.send({ type: 'resign' });
    expect(anna.game().result).toEqual({ kind: 'win', winners: [0] });
  });

  it('wer später kommt, schaut zu', () => {
    twoPlayers(env);
    const zoe = env.client('zoe');
    zoe.hello();
    expect(zoe.game().yourSeat).toBeNull();
  });
});

describe('Uhr, Verbindungsabbruch und Wiedereinstieg', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  it('Zeitablauf erst nach der Kulanz; dann zieht der Bot', async () => {
    const [anna, ben] = twoPlayers(env, 'normal');
    const wake = env.room.nextWakeup()!;
    expect(wake).toBe(env.now + 10_000 + CLOCK_GRACE_MS + 1);
    env.advance(10_000 + CLOCK_GRACE_MS);
    env.room.tick();
    await flush();
    expect(anna.game().current).toEqual([0]);
    env.advance(1);
    env.room.tick();
    await flush();
    // Einmal je Partie Extrazeit (#2212): Der Wecker stellt sich darauf ein, erst danach zieht der Bot.
    expect(anna.game().current).toEqual([0]);
    expect(anna.game().events).toEqual([{ type: 'extraTime', seat: 0 }]);
    expect(anna.game().clocks[0]).toMatchObject({ leftMs: EXTRA_TIME_MS, extra: true });
    expect(env.room.nextWakeup()).toBe(env.now + EXTRA_TIME_MS + CLOCK_GRACE_MS + 1);
    env.advance(EXTRA_TIME_MS + CLOCK_GRACE_MS + 1);
    env.room.tick();
    await flush();
    expect(anna.game().current).toEqual([1]);
    // Was der Computer gezogen hat, erfährt nur der Platz selbst.
    const own = anna.game().events.find((e) => e.type === 'timeoutMove');
    expect(own?.label).toEqual(expect.any(String));
    expect(ben.game().events.find((e) => e.type === 'timeoutMove')).toEqual({ type: 'timeoutMove', seat: 0 });
  });

  it('ein Zug knapp nach Ablauf der Zugzeit zählt noch (Kulanz)', () => {
    const [anna, ben] = twoPlayers(env, 'normal');
    env.advance(10_500);
    anna.send({ type: 'move', version: anna.game().version, move: anna.game().legalMoves[0] });
    expect(ben.game().current).toEqual([1]);
  });

  it('ohne Verbindung übernimmt nach einer Weile ein Bot, bei Rückkehr gibt er den Platz ab', async () => {
    const [anna, ben] = twoPlayers(env);
    env.room.disconnect('anna');
    expect(ben.room().members.find((m) => m.id === 'm1')?.connected).toBe(false);
    expect(env.room.nextWakeup()).toBe(env.now + AWAY_AFTER_DISCONNECT_MS);
    env.advance(AWAY_AFTER_DISCONNECT_MS);
    env.room.tick();
    await flush();
    expect(ben.game().away).toEqual([0]);
    // Der Bot hat für Anna gezogen, jetzt ist Ben dran.
    expect(ben.game().current).toEqual([1]);

    // Anna kommt mit derselben Kennung zurück – auf neuer Verbindung.
    const again = env.client('anna-2', anna.token, 'anna');
    again.hello();
    expect(again.last('welcome')?.you).toBe('m1');
    expect(again.game().yourSeat).toBe(0);
    expect(ben.game().away).toEqual([]);
  });

  it('die Raumleitung geht nach längerer Abwesenheit an ein anderes Mitglied', () => {
    const [, ben] = twoPlayers(env);
    env.room.disconnect('anna');
    env.advance(HOST_HANDOVER_MS);
    env.room.tick();
    expect(ben.room().hostId).toBe('m2');
  });

  it('ein verlassener Raum weckt nicht im Dauertakt', () => {
    const anna = env.client('anna');
    anna.hello();
    env.room.disconnect('anna');
    // Niemand da, der die Leitung übernehmen könnte: erst zum Löschen wieder wecken.
    expect(env.room.nextWakeup()).toBe(env.room.expiresAt());
    env.advance(HOST_HANDOVER_MS);
    env.room.tick();
    expect(env.room.nextWakeup()!).toBeGreaterThan(env.now);
    // Kommt jemand Neues, zählt die Frist für den Wechsel wieder.
    env.client('ben').hello();
    expect(env.room.nextWakeup()).toBeLessThanOrEqual(env.now);
    env.room.tick();
    expect(env.room.nextWakeup()!).toBeGreaterThan(env.now);
  });

  it('ein abgelaufener Raum mit Verbindung wird nicht sofort wieder geweckt', () => {
    const anna = env.client('anna');
    anna.hello();
    env.advance(env.room.expiresAt() - env.now + 1);
    expect(env.room.nextWakeup()!).toBeGreaterThan(env.now);
  });

  it('Fernpartien: 30 Tage Lebensdauer und kein Bot-Ersatz nach kurzem Verbindungsabbruch', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'corr-game' });
    anna.send({ type: 'setOption', id: 'correspondence', value: 'yes' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    expect(env.room.isCorrespondence()).toBe(true);
    expect(env.room.expiresAt()).toBe(env.now + CORRESPONDENCE_ROOM_TTL_MS);

    anna.send({ type: 'start' });

    // Anna trennt die Verbindung (schließt den Tab)
    env.room.disconnect('anna');
    // Nach 25 Sekunden (mehr als die üblichen 20s AWAY_AFTER_DISCONNECT_MS)
    env.advance(25_000);
    env.room.tick();
    // Anna darf nicht als abwesend markiert werden
    expect(env.room.snapshot().members.find((m) => m.name === 'anna')?.awayByDisconnect).toBe(false);
  });

  it('Speichern und Wiederherstellen: die Partie geht genau dort weiter', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'move', version: anna.game().version, move: anna.game().legalMoves[0] });
    const before = ben.game();
    const snapshot = JSON.parse(JSON.stringify(env.room.snapshot()));
    const restored = Room.restore(snapshot, env.deps);
    env.replaceRoom(restored);
    restored.reattach('anna', 'm1');
    restored.reattach('ben', 'm2');
    ben.clear();
    ben.send({ type: 'move', version: before.version, move: before.legalMoves[0] });
    expect(ben.game().current).toEqual([0]);
  });
});

describe('Signale und Raumleitung', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  it('Emoji-Reaktionen gehen an alle, aber nur erlaubte und nicht im Dauerfeuer', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'react', emoji: '👏' });
    expect(ben.last('signal')).toEqual({ type: 'signal', from: 'm1', kind: 'react', value: '👏' });
    ben.clear();
    anna.send({ type: 'react', emoji: '🎉' });
    expect(ben.last('signal')).toBeUndefined();
    env.advance(SIGNAL_INTERVAL_MS);
    anna.send({ type: 'react', emoji: '💩' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'say', phrase: 'goodGame' });
    expect(ben.last('signal')?.value).toBe('goodGame');
  });

  it('react reicht eine gültige Figuren-Kennung (clip) weiter und verwirft ungültige', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'react', emoji: '👋', clip: 'winken' });
    expect(ben.last('signal')).toEqual({ type: 'signal', from: 'm1', kind: 'react', value: '👋', clip: 'winken' });
    for (const clip of ['<b>Hallo</b>', 'a'.repeat(25), 'Winken', '', 42]) {
      env.advance(SIGNAL_INTERVAL_MS);
      ben.clear();
      anna.send({ type: 'react', emoji: '👍', clip } as never);
      expect(ben.last('signal')).toEqual({ type: 'signal', from: 'm1', kind: 'react', value: '👍' });
    }
  });

  it('Begegnung: Anfrage geht nur an den Empfänger, Zustimmung startet sie bei beiden', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    expect(ben.last('encounter')).toEqual({ type: 'encounter', event: 'request', from: 'm1', kind: 'high_five' });
    expect(anna.last('encounter')).toBeUndefined();
    ben.send({ type: 'encounter', op: 'yes', peer: 'm1', kind: 'high_five' });
    const start = { type: 'encounter', event: 'start', from: 'm1', with: 'm2', kind: 'high_five', atMs: expect.any(Number) };
    expect(anna.last('encounter')).toEqual(start);
    expect(ben.last('encounter')).toEqual(start);
  });

  it('Begegnung: Ablehnung geht nur an den Absender und nennt niemanden', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'verbeugen' });
    ben.send({ type: 'encounter', op: 'no', peer: 'm1', kind: 'verbeugen' });
    expect(anna.last('encounter')).toEqual({ type: 'encounter', event: 'declined', kind: 'verbeugen' });
    expect(ben.all().filter((m) => m.type === 'encounter')).toHaveLength(1);
    // Die Anfrage ist erledigt: eine zweite Antwort geht nicht mehr.
    ben.send({ type: 'encounter', op: 'yes', peer: 'm1', kind: 'verbeugen' });
    expect(ben.last('error')?.code).toBe('notAllowed');
  });

  it('Begegnung: nur der Empfänger darf antworten, Unbekanntes und Selbstanfragen werden abgewiesen', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    // Der Absender kann sich nicht selbst zustimmen.
    anna.send({ type: 'encounter', op: 'yes', peer: 'm2', kind: 'high_five' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    expect(anna.last('encounter')).toBeUndefined();
    // Falsche Art oder falscher Partner.
    ben.send({ type: 'encounter', op: 'yes', peer: 'm1', kind: 'verbeugen' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    ben.send({ type: 'encounter', op: 'yes', peer: 'nobody', kind: 'high_five' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.clear();
    anna.send({ type: 'encounter', op: 'ask', peer: 'm1', kind: 'high_five' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    anna.clear();
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'unbekannt' });
    expect(anna.last('error')?.code).toBe('notAllowed');
  });

  it('Begegnung: nach der Frist ist Zustimmen zu spät und der Absender erfährt es', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    env.advance(ENCOUNTER_TTL_MS);
    ben.send({ type: 'encounter', op: 'yes', peer: 'm1', kind: 'high_five' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    expect(anna.last('encounter')).toEqual({ type: 'encounter', event: 'expired', kind: 'high_five' });
    expect(ben.all().filter((m) => m.type === 'encounter')).toHaveLength(1);
  });

  it('Begegnung: zu schnelle zweite Anfrage wird still verworfen, danach geht es wieder', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    ben.send({ type: 'encounter', op: 'no', peer: 'm1', kind: 'high_five' });
    ben.clear();
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    expect(ben.last('encounter')).toBeUndefined();
    env.advance(ENCOUNTER_COOLDOWN_MS);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    expect(ben.last('encounter')?.event).toBe('request');
  });

  it('Begegnung: eine Anfrage fällt weg, wenn der Empfänger den Raum verlässt', () => {
    const [anna, ben] = twoPlayers(env);
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    ben.send({ type: 'leave' });
    anna.clear();
    anna.send({ type: 'encounter', op: 'ask', peer: 'm2', kind: 'high_five' });
    expect(anna.last('error')?.code).toBe('notAllowed');
  });

  it('Signale sind pro Zeitfenster begrenzt (Spam-Schutz)', () => {
    const [anna, ben] = twoPlayers(env);
    for (let i = 0; i < SIGNAL_MAX_PER_WINDOW; i++) {
      if (i > 0) env.advance(SIGNAL_INTERVAL_MS);
      ben.clear();
      anna.send({ type: 'react', emoji: '👍' });
      expect(ben.last('signal')?.value).toBe('👍');
    }
    // Das nächste Signal im selben Fenster wird verworfen
    env.advance(SIGNAL_INTERVAL_MS);
    ben.clear();
    anna.send({ type: 'react', emoji: '🎉' });
    expect(ben.last('signal')).toBeUndefined();

    // Sobald das älteste Signal aus dem 60-Sekunden-Fenster fällt, ist wieder eins erlaubt
    env.advance(SIGNAL_WINDOW_MS);
    anna.send({ type: 'react', emoji: '🎉' });
    expect(ben.last('signal')?.value).toBe('🎉');
  });

  it('wer entfernt wurde, kommt nicht wieder herein', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'kick', memberId: 'm2' });
    expect(ben.last('kicked')).toBeDefined();
    expect(env.closed.has('ben')).toBe(true);
    expect(anna.room().members).toHaveLength(1);
    const again = env.client('ben-2', ben.token, 'ben');
    again.hello();
    expect(again.last('kicked')).toBeDefined();
    expect(again.last('welcome')).toBeUndefined();
  });

  it('wer geht, gibt seinen Platz frei – im Spiel übernimmt der Bot', async () => {
    const [anna, ben] = twoPlayers(env);
    ben.send({ type: 'leave' });
    await flush();
    expect(anna.room().members.map((m) => m.id)).toEqual(['m1']);
    expect(anna.game().away).toEqual([1]);
  });
});

describe('Schlafen und Aufwachen', () => {
  it('die Uhr des laufenden Zugs läuft nach dem Wiederherstellen weiter statt neu zu beginnen', () => {
    const env = setup();
    twoPlayers(env, 'normal');
    const wake = env.room.nextWakeup();
    env.advance(4000);
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps);
    restored.reattach('anna', 'm1');
    restored.reattach('ben', 'm2');
    expect(restored.nextWakeup()).toBe(wake);
  });
});

describe('Neustart des Servers', () => {
  it('wer nach dem Neustart nicht zurückkommt, wird vom Bot vertreten', async () => {
    const env = setup();
    const [anna] = twoPlayers(env);
    anna.send({ type: 'move', version: anna.game().version, move: anna.game().legalMoves[0] });
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps);
    env.replaceRoom(restored);
    // Nur Anna verbindet sich neu (neue Verbindung, gleiche Kennung).
    const again = env.client('anna-neu', anna.token, 'anna');
    again.hello();
    expect(restored.nextWakeup()).toBe(env.now + AWAY_AFTER_DISCONNECT_MS);
    // Zwischendurch schläft der Server und wacht wieder auf: Die Frist läuft trotzdem weiter.
    env.advance(AWAY_AFTER_DISCONNECT_MS / 2);
    const woken = Room.restore(JSON.parse(JSON.stringify(restored.snapshot())), env.deps);
    env.replaceRoom(woken);
    woken.reattach('anna-neu', 'm1');
    env.advance(AWAY_AFTER_DISCONNECT_MS / 2);
    woken.tick();
    await flush();
    expect(again.game().away).toEqual([1]);
    expect(again.game().current).toEqual([0]);
  });
});

describe('Offene Spiele (publicListing)', () => {
  it('liefert null ohne gewähltes Spiel oder wenn niemand verbunden ist', () => {
    const env = setup();
    expect(env.room.publicListing()).toBeNull();
    const anna = env.client('anna');
    anna.hello();
    // Noch kein Spiel gewählt
    expect(env.room.publicListing()).toBeNull();
  });

  it('liefert ein Listing, sobald ein Spiel gewählt ist und freie Plätze existieren', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    const listing = env.room.publicListing();
    expect(listing).not.toBeNull();
    expect(listing?.gameId).toBe('tic-tac-toe');
    expect(listing?.gameName).toBe(ticTacToe.info.name);
    expect(listing?.hostName).toBe('anna');
    expect(listing?.totalSeats).toBe(2);
    // Die Raumleitung sitzt mit der Spielwahl; steht sie auf, ist niemand mehr gesetzt.
    expect(listing?.filledSeats).toBe(1);
    anna.send({ type: 'leaveSeat' });
    expect(env.room.publicListing()?.filledSeats).toBe(0);
  });

  it('liefert null, wenn der Raum privat geschaltet wird', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(env.room.publicListing()).not.toBeNull();

    anna.send({ type: 'setPublic', isPublic: false });
    expect(env.room.publicListing()).toBeNull();

    anna.send({ type: 'setPublic', isPublic: true });
    expect(env.room.publicListing()).not.toBeNull();
  });

  it('meldet Abweichungen vom Standard als „custom“', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(env.room.publicListing()?.custom).toBeUndefined();
    anna.send({ type: 'setTime', time: 'fast' });
    expect(env.room.publicListing()?.custom).toBe(true);
  });

  it('eigene Kartensets gehen nur an private Tische und stehen in keiner Liste', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'setCustomCardCatalog', catalog: { checksum: 'a1b2c3d4', cards: [] } });
    expect(anna.room().lobby.options.cardCatalogChecksum).toBeUndefined();
    expect(env.room.publicListing()).not.toBeNull();
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send({ type: 'setCustomCardCatalog', catalog: { checksum: 'a1b2c3d4', cards: [] } });
    expect(anna.room().lobby.options.cardCatalogChecksum).toBe('a1b2c3d4');
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(false);
    // Ohne das Set darf der Tisch wieder öffentlich werden.
    anna.send({ type: 'setCustomCardCatalog', catalog: null });
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(true);
  });

  it('liefert null, sobald das Spiel gestartet wurde oder alle Plätze belegt sind', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    // Alle Plätze belegt
    expect(env.room.publicListing()).toBeNull();

    // Platz wieder frei
    ben.send({ type: 'leaveSeat' });
    expect(env.room.publicListing()).not.toBeNull();

    // Ben nimmt wieder Platz und Spiel startet
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    expect(env.room.publicListing()).toBeNull();
  });

  it('liefert null, wenn alle Mitglieder die Verbindung trennen', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    expect(env.room.publicListing()).not.toBeNull();

    env.room.disconnect('anna');
    expect(env.room.publicListing()).toBeNull();

    env.room.reattach('anna', 'm1');
    expect(env.room.publicListing()).not.toBeNull();
  });

  it('erlaubt bei Spielen mit joinMidGame (z. B. Poker) das Hinsetzen und Aufstehen im laufenden Betrieb', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    const clara = env.client('clara');
    anna.hello();
    ben.hello();

    anna.send({ type: 'setGame', gameId: 'offener-tisch' });
    // Standardmäßig werden 6 Plätze geöffnet
    expect(anna.room().lobby.seats).toHaveLength(6);

    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });

    expect(anna.room().phase).toBe('playing');
    // Freie Plätze 2..5 sind weiterhin offen; der Raum bleibt im publicListing sichtbar!
    const listing = env.room.publicListing();
    expect(listing).not.toBeNull();
    expect(listing?.totalSeats).toBe(6);
    expect(listing?.filledSeats).toBe(2);

    // Clara kommt während der laufenden Partie in den Raum und setzt sich auf Platz 2.
    clara.hello();
    expect(clara.game().yourSeat).toBeNull();
    clara.send({ type: 'takeSeat', index: 2 });
    expect(clara.game().yourSeat).toBe(2);
    expect(env.room.publicListing()?.filledSeats).toBe(3);

    // Clara steht wieder vom Tisch auf -> Platz 2 wird wieder frei.
    clara.send({ type: 'leaveSeat' });
    expect(clara.game().yourSeat).toBeNull();
    expect(env.room.publicListing()?.filledSeats).toBe(2);
  });
});


describe('Plätze und Namen durch die Raumleitung (W-029 bis W-031)', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  it('nimmt in der Lobby jemanden vom Platz; nur die Raumleitung darf das', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    ben.send({ type: 'unseat', index: 0 });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'unseat', index: 1 });
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: null });
    expect(anna.room().members).toHaveLength(2);
  });

  it('während der Partie: der Bot spielt weiter, ein Zuschauer übernimmt den Platz', async () => {
    const [anna, ben] = twoPlayers(env);
    const cara = env.client('cara');
    cara.hello();
    anna.send({ type: 'unseat', index: 1 });
    await flush();
    expect(anna.game().away).toEqual([1]);
    expect(anna.game().seats[1]).toMatchObject({ kind: 'human', memberId: null, name: 'Frei' });
    expect(ben.game().yourSeat).toBeNull();
    expect(anna.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: null });

    cara.send({ type: 'takeSeat', index: 1 });
    await flush();
    expect(cara.game().yourSeat).toBe(1);
    expect(cara.game().away).toEqual([]);
    expect(cara.game().seats[1]).toMatchObject({ name: 'cara', memberId: 'm3' });
    expect(cara.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: 'm3' });
    // Wer schon sitzt, kann keinen zweiten Platz nehmen
    anna.send({ type: 'unseat', index: 1 });
    anna.send({ type: 'takeSeat', index: 1 });
    expect(anna.last('error')?.code).toBe('notAllowed');
  });

  it('entfernte Mitglieder geben ihren Platz zum Übernehmen frei', async () => {
    const [anna] = twoPlayers(env);
    const cara = env.client('cara');
    cara.hello();
    anna.send({ type: 'kick', memberId: 'm2' });
    await flush();
    expect(anna.game().seats[1]?.memberId).toBeNull();
    cara.send({ type: 'takeSeat', index: 1 });
    expect(cara.game().yourSeat).toBe(1);
  });

  it('Name in der Lobby ändern – auch am Platz der laufenden Partie', () => {
    const [anna, ben] = twoPlayers(env);
    ben.send({ type: 'setName', name: 'Benno', avatar: '🐻' });
    expect(anna.room().members.find((m) => m.id === 'm2')).toMatchObject({ name: 'Benno', avatar: '🐻' });
    expect(anna.game().seats[1]).toMatchObject({ name: 'Benno', avatar: '🐻' });
  });

  it('gesperrte Namen: nur die Raumleitung ändert sie, auch beim Wiederkommen bleibt der festgelegte Name', () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    ben.send({ type: 'setNamesLocked', locked: true });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'setNamesLocked', locked: true });
    expect(anna.room().lobby.namesLocked).toBe(true);
    ben.send({ type: 'setName', name: 'Quatsch', avatar: '🐻' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'setName', name: 'Frau Lehrer', avatar: '🦉' });
    expect(anna.room().members[0]?.name).toBe('Frau Lehrer');

    anna.send({ type: 'renameMember', memberId: 'm2', name: 'Ben M', avatar: '🐢' });
    expect(anna.room().members[1]).toMatchObject({ name: 'Ben M', avatar: '🐢', nameFixed: true });
    // Auch ohne Sperre bleibt ein festgelegter Name fest, selbst nach erneuter Anmeldung
    anna.send({ type: 'setNamesLocked', locked: false });
    ben.send({ type: 'setName', name: 'Quatsch', avatar: '🐻' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    const again = env.client('ben-2', ben.token, 'Quatsch');
    again.hello();
    expect(again.room().members[1]).toMatchObject({ name: 'Ben M', avatar: '🐢' });
    // Nur die Raumleitung legt Namen fest, und auch für sie gilt der Filter
    ben.send({ type: 'renameMember', memberId: 'm1', name: 'Boss', avatar: '🐢' });
    expect(ben.last('error')?.code).toBe('notAllowed');
    anna.send({ type: 'renameMember', memberId: 'm2', name: 'F1ck', avatar: '🐢' });
    expect(anna.last('error')?.code).toBe('badName');
  });

  it('festgelegte Namen und Platz-Zuordnung überstehen Speichern und Wiederherstellen', async () => {
    const [anna] = twoPlayers(env);
    anna.send({ type: 'renameMember', memberId: 'm2', name: 'Ben M', avatar: '🐢' });
    anna.send({ type: 'unseat', index: 1 });
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps);
    env.replaceRoom(restored);
    const cara = env.client('cara');
    cara.hello();
    cara.send({ type: 'takeSeat', index: 1 });
    expect(cara.game().yourSeat).toBe(1);
    expect(cara.room().members.find((m) => m.id === 'm2')).toMatchObject({ name: 'Ben M', nameFixed: true });
    expect(cara.room().lobby.seats[1]).toEqual({ kind: 'human', memberId: cara.last('welcome')?.you });
  });
});

describe('Tisch-Bildschirm (#100)', () => {
  const display = (env: Env, connection = 'tisch') => {
    const screen = env.client(connection);
    screen.send({ type: 'display', protocol: PROTOCOL_VERSION });
    return screen;
  };

  it('ist kein Mitglied: Er taucht nicht in der Mitgliederliste auf, wird aber gezählt', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    const screen = display(env);
    expect(screen.last('welcome')?.you).toBe(DISPLAY_MEMBER);
    expect(screen.room().members.map((m) => m.name)).toEqual(['anna']);
    expect(anna.room().members).toHaveLength(1);
    expect(anna.room().displays).toBe(1);
    // Die Raumleitung bleibt bei den Menschen.
    expect(anna.room().hostId).toBe(anna.last('welcome')?.you);
  });

  it('sieht die Partie wie ein Zuschauer, ohne Platz und ohne Züge, und keine Geheimnisse', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'zugleich' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    const screen = display(env);
    expect(screen.game().yourSeat).toBeNull();
    expect(screen.game().legalMoves).toEqual([]);
    anna.send({ type: 'move', version: anna.game().version, move: 3 });
    expect(screen.game().view).toEqual({ picks: [null, null] });
    expect(anna.game().view).toEqual({ picks: [3, null] });
  });

  it('darf nichts außer Lebenszeichen: Züge, Einstellungen und Namen werden abgelehnt', () => {
    const env = setup();
    const [anna] = twoPlayers(env);
    const screen = display(env);
    const version = screen.game().version;
    for (const message of [{ type: 'move', version, move: { cell: 0 } }, { type: 'setGame', gameId: 'tic-tac-toe' }, { type: 'resign' }, { type: 'toLobby' }, { type: 'react', emoji: '👍' }]) {
      screen.clear();
      screen.send(message);
      expect(screen.last('error')?.code, JSON.stringify(message)).toBe('notAllowed');
    }
    expect(anna.game().version).toBe(version);
    screen.clear();
    screen.send({ type: 'ping' });
    expect(screen.last('pong')).toBeDefined();
  });

  it('kann sich nicht zusätzlich als Mitglied anmelden und umgekehrt', () => {
    const env = setup();
    const screen = display(env);
    screen.hello();
    expect(screen.last('error')?.code).toBe('notAllowed');
    expect(screen.room().members).toHaveLength(0);
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'display', protocol: PROTOCOL_VERSION });
    expect(anna.last('error')?.code).toBe('notAllowed');
  });

  it('ist auf wenige Bildschirme je Raum begrenzt', () => {
    const env = setup();
    for (let i = 0; i < MAX_DISPLAYS; i++) display(env, `tisch-${i}`);
    const extra = display(env, 'zu-viel');
    expect(extra.last('error')?.code).toBe('roomFull');
    expect(env.closed.has('zu-viel')).toBe(true);
  });

  it('Fremde Bildschirme sperren das Beamer-Fenster der Leitung nicht aus, Entfernte kommen nicht als Bildschirm zurück (SRV-B-04)', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    for (let i = 0; i < MAX_DISPLAYS; i++) display(env, `fremd-${i}`);
    const own = env.client('beamer');
    own.send({ type: 'display', protocol: PROTOCOL_VERSION, token: anna.token });
    expect(own.last('welcome')?.leader).toBe(anna.last('welcome')?.you);
    expect(env.closed.has('fremd-0')).toBe(true);
    expect(anna.room().displays).toBe(MAX_DISPLAYS);
    // Ben mit Beamer-Fenster wird entfernt: beides ist weg, und auch als Bildschirm kommt er nicht wieder.
    const bensScreen = env.client('ben-tisch');
    env.closed.delete('fremd-1');
    bensScreen.send({ type: 'display', protocol: PROTOCOL_VERSION, token: ben.token });
    anna.send({ type: 'kick', memberId: ben.last('welcome')!.you });
    expect(env.closed.has('ben-tisch')).toBe(true);
    const again = env.client('ben-tisch-2');
    again.send({ type: 'display', protocol: PROTOCOL_VERSION, token: ben.token });
    expect(again.last('kicked')).toBeDefined();
    expect(again.last('welcome')).toBeUndefined();
  });

  it('zählt nicht für die Mindestzahl an Menschen', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setGame', gameId: 'menschen' });
    anna.send({ type: 'takeSeat', index: 0 });
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    display(env);
    anna.clear();
    anna.send({ type: 'start' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    expect(anna.last('game')).toBeUndefined();
  });

  it('meldet sich ab und wird nach einem Neustart des Servers wieder zugeordnet', () => {
    const env = setup();
    const [anna] = twoPlayers(env);
    const screen = display(env);
    expect(anna.room().displays).toBe(1);
    env.room.disconnect('tisch');
    expect(anna.room().displays).toBeUndefined();
    // Neustart: Der Raum wird aus dem Schnappschuss gebaut, offene Verbindungen kommen per Anhang zurück.
    const restored = Room.restore(env.room.snapshot(), env.deps);
    env.replaceRoom(restored);
    restored.reattach('tisch', DISPLAY_MEMBER);
    screen.clear();
    restored.receive('tisch', JSON.stringify({ type: 'ping' }));
    expect(screen.last('pong')).toBeDefined();
    restored.receive('anna', JSON.stringify({ type: 'ping' }));
  });
});

describe('Beamer-Fenster der Raumleitung (#1399)', () => {
  const beamer = (env: Env, token: string, connection = 'beamer') => {
    const screen = env.client(connection);
    screen.send({ type: 'display', protocol: PROTOCOL_VERSION, token });
    return screen;
  };
  const lobby = (env: Env) => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    const cara = env.client('cara');
    [anna, ben, cara].forEach((c) => c.hello());
    anna.send({ type: 'setGame', gameId: 'zugleich' });
    return { anna, ben, cara, id: (c: typeof anna) => c.last('welcome')!.you };
  };

  it('handelt mit dem Token der Leitung in der Lobby, bleibt aber Nicht-Mitglied', () => {
    const env = setup();
    const { anna, ben, cara, id } = lobby(env);
    const screen = beamer(env, anna.token);
    expect(screen.last('welcome')?.you).toBe(DISPLAY_MEMBER);
    expect(screen.last('welcome')?.leader).toBe(id(anna));
    expect(screen.room().members).toHaveLength(3);
    screen.send({ type: 'placeMember', memberId: id(ben), index: 0 });
    screen.send({ type: 'placeMember', memberId: id(cara), index: 1 });
    expect(anna.room().lobby.seats.map((s) => (s.kind === 'human' ? s.memberId : 'bot'))).toEqual([id(ben), id(cara)]);
    // Tauschen: Cara auf Platz 0, Ben rückt auf Platz 1.
    screen.send({ type: 'placeMember', memberId: id(cara), index: 0 });
    expect(anna.room().lobby.seats.map((s) => (s.kind === 'human' ? s.memberId : 'bot'))).toEqual([id(cara), id(ben)]);
    // Wer ohne Platz ist, verdrängt den Sitzenden in den Wartebereich.
    screen.send({ type: 'placeMember', memberId: id(anna), index: 1 });
    expect(anna.room().lobby.seats.map((s) => (s.kind === 'human' ? s.memberId : 'bot'))).toEqual([id(cara), id(anna)]);
    screen.send({ type: 'start' });
    expect(screen.game().yourSeat).toBeNull();
    expect(screen.game().legalMoves).toEqual([]);
    // In der Partie sieht der Beamer nie die Hand der Leitung und darf nicht ziehen.
    anna.send({ type: 'move', version: anna.game().version, move: 4 });
    expect(screen.game().view).toEqual({ picks: [null, null] });
    const version = screen.game().version;
    screen.clear();
    screen.send({ type: 'move', version, move: 5 });
    expect(screen.last('error')?.code).toBe('notAllowed');
  });

  it('darf nur Lobby-Arbeit und nur, solange das Mitglied leitet', () => {
    const env = setup();
    const { anna, ben, id } = lobby(env);
    const fremd = beamer(env, ben.token, 'fremd');
    fremd.send({ type: 'placeMember', memberId: id(anna), index: 0 });
    expect(fremd.last('error')?.code).toBe('notAllowed');
    const screen = beamer(env, anna.token);
    for (const message of [{ type: 'setGame', gameId: 'tic-tac-toe' }, { type: 'kick', memberId: id(ben) }, { type: 'react', emoji: '👍' }, { type: 'takeSeat', index: 0 }]) {
      screen.clear();
      screen.send(message);
      expect(screen.last('error')?.code, JSON.stringify(message)).toBe('notAllowed');
    }
    expect(anna.room().members).toHaveLength(3);
  });

  it('ein unbekannter Token ergibt einen reinen Tisch-Bildschirm', () => {
    const env = setup();
    const { anna, id } = lobby(env);
    const screen = beamer(env, 'token-unbekannt-0123456789');
    expect(screen.last('welcome')?.leader).toBeUndefined();
    screen.send({ type: 'placeMember', memberId: id(anna), index: 0 });
    expect(screen.last('error')?.code).toBe('notAllowed');
  });

  it('Countdown: alle sehen den geplanten Start, der Start räumt ihn weg', () => {
    const env = setup();
    const { anna, ben } = lobby(env);
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    ben.clear();
    ben.send({ type: 'countdown', on: true });
    expect(ben.last('error')?.code).toBe('notAllowed');
    const screen = beamer(env, anna.token);
    screen.send({ type: 'countdown', on: true });
    const at = ben.room().startsAt;
    expect(at).toBe(env.deps.now() + COUNTDOWN_MS);
    screen.send({ type: 'countdown', on: false });
    expect(ben.room().startsAt).toBeUndefined();
    screen.send({ type: 'countdown', on: true });
    screen.send({ type: 'start' });
    expect(ben.room().startsAt).toBeUndefined();
    expect(ben.room().phase).toBe('playing');
  });

  it('kommt nach einem Neustart des Servers mit seinen Rechten zurück', () => {
    const env = setup();
    const { anna, ben, id } = lobby(env);
    beamer(env, anna.token);
    const restored = Room.restore(env.room.snapshot(), env.deps);
    env.replaceRoom(restored);
    restored.reattach('beamer', `${DISPLAY_MEMBER}:${id(anna)}`);
    restored.reattach('ben', id(ben));
    restored.receive('beamer', JSON.stringify({ type: 'placeMember', memberId: id(ben), index: 1 }));
    expect(ben.room().lobby.seats[1]).toMatchObject({ kind: 'human', memberId: id(ben) });
  });
});

describe('VR-Treffpunkt (#351)', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  const three = () => {
    const anna = env.client('anna');
    const ben = env.client('ben');
    const handy = env.client('handy');
    [anna, ben, handy].forEach((c) => c.hello());
    anna.send({ type: 'xr', on: true });
    ben.send({ type: 'xr', on: true });
    return { anna, ben, handy };
  };

  it('zeigt Brillen in der Mitgliederliste', () => {
    const { anna, handy } = three();
    const members = handy.room().members;
    expect(members.find((m) => m.id === anna.room().members[0]!.id)?.xr).toBe(true);
    expect(members.find((m) => m.name === 'handy')?.xr).toBeUndefined();
    anna.send({ type: 'xr', on: false });
    expect(handy.room().members.find((m) => m.name === 'anna')?.xr).toBeUndefined();
  });

  it('reicht Vermittlungsdaten nur von Brille zu Brille weiter', () => {
    const { anna, ben, handy } = three();
    const benId = ben.room().members.find((m) => m.name === 'ben')!.id;
    const handyId = handy.room().members.find((m) => m.name === 'handy')!.id;
    anna.send({ type: 'rtc', to: benId, signal: { kind: 'offer', sdp: 'v=0' } });
    expect(ben.last('rtc')?.signal).toEqual({ kind: 'offer', sdp: 'v=0' });
    expect(ben.last('rtc')?.from).toBe(anna.room().members.find((m) => m.name === 'anna')!.id);
    // An ein Handy geht nichts, und ein Handy kann nichts schicken.
    anna.send({ type: 'rtc', to: handyId, signal: { kind: 'bye' } });
    expect(handy.last('rtc')).toBeUndefined();
    handy.send({ type: 'rtc', to: benId, signal: { kind: 'bye' } });
    expect(ben.all().filter((m) => m.type === 'rtc')).toHaveLength(1);
  });

  it('reicht Rückfall-Köpfe gedrosselt nur an Brillen weiter', () => {
    const { anna, ben, handy } = three();
    const head = [0, 1.2, 0.3, 0, 0, 0, 1];
    anna.send({ type: 'pose', head });
    anna.send({ type: 'pose', head });
    expect(ben.all().filter((m) => m.type === 'pose')).toHaveLength(1);
    expect(handy.last('pose')).toBeUndefined();
    env.advance(600);
    anna.send({ type: 'pose', head });
    expect(ben.all().filter((m) => m.type === 'pose')).toHaveLength(2);
    // Unsinn wird abgelehnt.
    anna.send({ type: 'pose', head: [1, 2, 3] });
    expect(anna.last('error')?.code).toBe('badMessage');
  });
});

describe('Sprachchat (#352)', () => {
  let env: Env;
  beforeEach(() => {
    env = setup();
  });

  const privateRoom = () => {
    const anna = env.client('anna');
    const handy = env.client('handy');
    [anna, handy].forEach((c) => c.hello());
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send({ type: 'setVoice', allowed: true });
    return { anna, handy };
  };
  const idOf = (c: ReturnType<Env['client']>, name: string) => c.room().members.find((m) => m.name === name)!.id;

  it('ist aus, bis die Raumleitung ihn erlaubt – und nur sie darf das', () => {
    const anna = env.client('anna');
    const handy = env.client('handy');
    [anna, handy].forEach((c) => c.hello());
    anna.send({ type: 'setPublic', isPublic: false });
    expect(anna.room().voiceOff).toBe('closed');
    handy.send({ type: 'voice', on: true });
    expect(handy.last('error')?.code).toBe('notAllowed');
    handy.send({ type: 'setVoice', allowed: true });
    expect(handy.room().voiceOff).toBe('closed');
    anna.send({ type: 'setVoice', allowed: true });
    expect(handy.room().voiceOff).toBeUndefined();
    expect(handy.room().lobby.voice).toBe(true);
    handy.send({ type: 'voice', on: true });
    expect(anna.room().members.some((m) => m.voice)).toBe(true);
    // Abschalten beendet den Sprachchat für alle.
    anna.send({ type: 'setVoice', allowed: false });
    expect(anna.room().voiceOff).toBe('closed');
    expect(anna.room().members.some((m) => m.voice)).toBe(false);
  });

  it('lässt sich in öffentlichen Räumen nicht erlauben', () => {
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setPublic', isPublic: true });
    anna.send({ type: 'setVoice', allowed: true });
    expect(anna.last('error')?.code).toBe('notAllowed');
    expect(anna.room().lobby.voice).toBeUndefined();
  });

  it('Melden schaltet nur die gemeldete Person stumm, bis die Raumleitung sie freigibt', () => {
    const { anna, handy } = privateRoom();
    const carl = env.client('carl');
    carl.hello();
    [anna, handy, carl].forEach((c) => c.send({ type: 'voice', on: true }));
    const handyId = idOf(anna, 'handy');
    carl.send({ type: 'reportVoice', member: handyId });
    const members = anna.room().members;
    expect(members.find((m) => m.id === handyId)).toMatchObject({ voiceMuted: true });
    expect(members.find((m) => m.id === handyId)?.voice).toBeUndefined();
    expect(members.filter((m) => m.voice).map((m) => m.name).sort()).toEqual(['anna', 'carl']);
    expect(anna.room().voiceOff).toBeUndefined();
    // Die gemeldete Person kommt nicht wieder hinein, auch nicht nach dem Schlafen des Raums.
    handy.send({ type: 'voice', on: true });
    expect(handy.last('error')?.code).toBe('notAllowed');
    expect(env.room.snapshot().voiceMuted).toEqual([handyId]);
    // Freigeben darf nur die Raumleitung.
    carl.send({ type: 'releaseVoice', member: handyId });
    expect(anna.room().members.find((m) => m.id === handyId)?.voiceMuted).toBe(true);
    anna.send({ type: 'releaseVoice', member: handyId });
    expect(anna.room().members.find((m) => m.id === handyId)?.voiceMuted).toBeUndefined();
    handy.send({ type: 'voice', on: true });
    expect(anna.room().members.find((m) => m.id === handyId)?.voice).toBe(true);
  });

  it('melden kann nur, wer selbst mitspricht, und nur jemanden im Sprachchat', () => {
    const { anna, handy } = privateRoom();
    anna.send({ type: 'voice', on: true });
    const annaId = idOf(anna, 'anna');
    const handyId = idOf(anna, 'handy');
    handy.send({ type: 'reportVoice', member: annaId });
    anna.send({ type: 'reportVoice', member: handyId });
    anna.send({ type: 'reportVoice', member: annaId });
    expect(anna.room().members.some((m) => m.voiceMuted)).toBe(false);
  });

  it('gibt es nur in privaten Räumen', () => {
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().voiceOff).toBe('public');
    anna.send({ type: 'voice', on: true });
    expect(anna.last('error')?.code).toBe('notAllowed');
  });

  it('vermittelt zwischen allen, die mitsprechen – auch Web und Handy', () => {
    const { anna, handy } = privateRoom();
    expect(anna.room().voiceOff).toBeUndefined();
    anna.send({ type: 'voice', on: true });
    handy.send({ type: 'voice', on: true });
    expect(handy.room().members.every((m) => m.voice)).toBe(true);
    const handyId = handy.room().members.find((m) => m.name === 'handy')!.id;
    anna.send({ type: 'rtc', to: handyId, signal: { kind: 'offer', sdp: 'v=0' } });
    expect(handy.last('rtc')?.signal).toEqual({ kind: 'offer', sdp: 'v=0' });
    // Rückfall-Köpfe bleiben den Brillen vorbehalten.
    anna.send({ type: 'pose', head: [0, 1, 0, 0, 0, 0, 1] });
    expect(handy.last('pose')).toBeUndefined();
  });

  it('Melden ohne Person (ältere Clients) schaltet den Sprachchat bis zur nächsten Partie ab', () => {
    const { anna, handy } = privateRoom();
    anna.send({ type: 'voice', on: true });
    handy.send({ type: 'voice', on: true });
    handy.send({ type: 'reportVoice' });
    expect(anna.room().voiceOff).toBe('reported');
    expect(anna.room().members.some((m) => m.voice)).toBe(false);
    anna.send({ type: 'voice', on: true });
    expect(anna.last('error')?.code).toBe('notAllowed');
    // Neue Partie: wieder frei.
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    anna.send({ type: 'takeSeat', index: 0 });
    handy.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    expect(anna.room().voiceOff).toBeUndefined();
  });

  it('übersteht das Schlafen des Raums', () => {
    const flags = new Map<string, unknown>();
    env.deps.flagsChanged = (id, f) => flags.set(id, f);
    const { anna } = privateRoom();
    anna.send({ type: 'voice', on: true });
    anna.send({ type: 'xr', on: true });
    expect(flags.get('anna')).toEqual({ xr: true, voice: true });
    const restored = Room.restore(env.room.snapshot(), env.deps);
    restored.reattach('anna', anna.room().members.find((m) => m.name === 'anna')!.id);
    restored.restoreFlags('anna', { xr: true, voice: true });
    env.replaceRoom(restored);
    anna.send({ type: 'ping' });
    restored.receive('anna', JSON.stringify({ type: 'setName', name: 'anna', avatar: '🦊' }));
    const member = anna.room().members.find((m) => m.name === 'anna')!;
    expect(member.xr).toBe(true);
    expect(member.voice).toBe(true);
  });
});

describe('Anklopfen (#1120)', () => {
  const knocker = (env: Env, name: string) => {
    const c = env.client(name);
    const hello = () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: c.token, name, avatar: '🐻', knock: true });
    return { ...c, knock: hello };
  };

  it('in privaten Räumen wartet, wer anklopft, bis die Raumleitung hereinlässt', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    // Räume sind anfangs öffentlich; Anklopfen gilt nur in privaten.
    anna.send({ type: 'setPublic', isPublic: false });
    const ben = knocker(env, 'ben');
    ben.knock();
    expect(ben.last('knock')?.state).toBe('waiting');
    expect(ben.last('welcome')).toBeUndefined();
    expect(ben.last('room')).toBeUndefined();
    const knocks = anna.room().knocks;
    expect(knocks).toEqual([{ id: expect.any(String), name: 'ben', avatar: '🐻' }]);
    // Nur die Raumleitung darf antworten; Wartende dürfen nichts anderes.
    ben.send({ type: 'answerKnock', id: knocks![0]!.id, ok: true });
    expect(ben.last('welcome')).toBeUndefined();
    anna.send({ type: 'answerKnock', id: knocks![0]!.id, ok: true });
    expect(ben.last('welcome')).toBeDefined();
    expect(anna.room().members.map((m) => m.name)).toEqual(['anna', 'ben']);
    expect(anna.room().knocks).toBeUndefined();
  });

  it('abgelehnt: Bescheid und Verbindung zu; ohne Antwort läuft das Anklopfen ab', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    // Räume sind anfangs öffentlich; Anklopfen gilt nur in privaten.
    anna.send({ type: 'setPublic', isPublic: false });
    const ben = knocker(env, 'ben');
    ben.knock();
    anna.send({ type: 'answerKnock', id: anna.room().knocks![0]!.id, ok: false });
    expect(ben.last('knock')?.state).toBe('denied');
    expect(env.closed.has('ben')).toBe(true);
    const cara = knocker(env, 'cara');
    cara.knock();
    expect(env.room.nextWakeup()).toBeLessThanOrEqual(env.now + KNOCK_TTL_MS);
    env.advance(KNOCK_TTL_MS);
    env.room.tick();
    expect(cara.last('knock')?.state).toBe('timeout');
    expect(env.closed.has('cara')).toBe(true);
    expect(anna.room().knocks).toBeUndefined();
  });

  it('öffentliche Räume, Bekannte und leere Räume: direkt hinein', () => {
    const env = setup();
    const first = knocker(env, 'anna');
    first.knock();
    expect(first.last('welcome')).toBeDefined();
    first.send({ type: 'setPublic', isPublic: true });
    const ben = knocker(env, 'ben');
    ben.knock();
    expect(ben.last('welcome')).toBeDefined();
    first.send({ type: 'setPublic', isPublic: false });
    // Wer schon Mitglied war, kommt auch im privaten Raum direkt wieder.
    const again = env.client('ben2', ben.token, 'ben');
    again.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: ben.token, name: 'ben', avatar: '🐻', knock: true });
    expect(again.last('welcome')).toBeDefined();
  });

  it('wer beim Warten geht, verschwindet aus der Liste; höchstens fünf gleichzeitig', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    // Räume sind anfangs öffentlich; Anklopfen gilt nur in privaten.
    anna.send({ type: 'setPublic', isPublic: false });
    const ben = knocker(env, 'ben');
    ben.knock();
    env.room.disconnect('ben');
    expect(anna.room().knocks).toBeUndefined();
    for (let i = 0; i < MAX_KNOCKS; i++) knocker(env, `k${i}`).knock();
    const extra = knocker(env, 'extra');
    extra.knock();
    expect(extra.last('knock')?.state).toBe('denied');
    expect(anna.room().knocks).toHaveLength(MAX_KNOCKS);
  });

  it('das Protokoll liest knock und answerKnock', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 't'.repeat(20), name: 'x', avatar: '🐻', knock: true }))).toMatchObject({ knock: true });
    expect(parseClientMessage(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 't'.repeat(20), name: 'x', avatar: '🐻', knock: 'ja' }))).not.toHaveProperty('knock');
    expect(parseClientMessage(JSON.stringify({ type: 'answerKnock', id: 'k1', ok: true }))).toEqual({ type: 'answerKnock', id: 'k1', ok: true });
    expect(parseClientMessage(JSON.stringify({ type: 'answerKnock', id: 'k1' }))).toBeNull();
  });
});

describe('Welt-Räume für bis zu 64 Spieler (#1669)', () => {
  const fill = (env: Env, count: number) => {
    for (let i = 0; i < count; i += 1) env.client(`c${i}`, `token-${i}-0123456789abcdef`, `Spieler ${i}`).hello();
  };

  it('normale Räume fassen weiter nur 40 Mitglieder', () => {
    const env = setup();
    fill(env, MAX_MEMBERS);
    const extra = env.client('zu-viel');
    extra.hello();
    expect(extra.last('error')?.code).toBe('roomFull');
    expect(env.closed.has('zu-viel')).toBe(true);
  });

  it('als Welt angelegte Räume fassen 64, der 65. kommt nicht hinein', () => {
    const env = setup();
    env.room.makeWorld();
    fill(env, MAX_WORLD_MEMBERS);
    expect(env.room.presentCount()).toBe(MAX_WORLD_MEMBERS);
    const extra = env.client('zu-viel');
    extra.hello();
    expect(extra.last('error')?.code).toBe('roomFull');
  });

  it('merkt sich das Welt-Kennzeichen beim Speichern und Wiederherstellen', () => {
    const env = setup();
    env.room.makeWorld();
    const snap = env.room.snapshot();
    expect(snap.world).toBe(true);
    const restored = Room.restore(JSON.parse(JSON.stringify(snap)), env.deps);
    expect(restored.snapshot().world).toBe(true);
    const plain = setup();
    expect(plain.room.snapshot().world).toBeUndefined();
  });

  it('listet öffentliche 3D-Runden mit Kennung und wächst mit den Mitgliedern', () => {
    const env = setup();
    env.room.makeWorld();
    env.room.makeHub('gipfelhuepfer');
    expect(env.room.publicListing()).toBeNull();
    env.client('a').hello();
    const listing = env.room.publicListing();
    expect(listing?.hub).toBe('gipfelhuepfer');
    expect(listing?.filledSeats).toBe(1);
    expect(listing?.totalSeats).toBe(MAX_WORLD_MEMBERS);
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps);
    expect(restored.snapshot().hub).toBe('gipfelhuepfer');
  });

  it('zeigt eine volle 3D-Runde nicht mehr in der Liste', () => {
    const env = setup();
    env.room.makeWorld();
    env.room.makeHub('rumpelpfad');
    fill(env, MAX_WORLD_MEMBERS);
    expect(env.room.publicListing()).toBeNull();
  });
});

describe('Posen nur an Nahe in Welt-Räumen (#1670)', () => {
  const pose = (x: number, z: number) => `[0,${x},1,${z},0,0,0,0,0,1,1]`;
  const worldRoom = (names: string[]) => {
    const env = setup();
    env.room.makeWorld();
    const clients = names.map((n) => env.client(n));
    clients.forEach((c) => c.hello());
    clients.forEach((c) => c.send({ type: 'world', on: true }));
    return { env, clients };
  };
  const count = (c: Client) => c.all().filter((m) => m.type === 'worldPose').length;

  it('liest die Lage aus dem Posenpaket', () => {
    expect(worldPosePosition(pose(3.5, -7))).toEqual([3.5, -7]);
    expect(worldPosePosition('kaputt')).toBeNull();
    expect(worldPosePosition('[1,"a",3]')).toBeNull();
  });

  it('schickt Nahen jede Pose, Fernen höchstens alle 2 Sekunden', () => {
    const { env, clients } = worldRoom(['anna', 'ben', 'cara']);
    const [anna, ben, cara] = clients as [Client, Client, Client];
    // Ben und Cara melden ihre Lage; Cara steht weit weg.
    ben.send({ type: 'worldPose', packet: pose(2, 2) });
    cara.send({ type: 'worldPose', packet: pose(WORLD_INTEREST_RADIUS * 3, 0) });
    anna.clear();
    ben.clear();
    cara.clear();
    env.advance(WORLD_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: pose(0, 0) });
    expect(count(ben)).toBe(1);
    expect(count(cara)).toBe(1); // erste Fern-Pose geht durch
    for (let i = 0; i < 5; i += 1) {
      env.advance(WORLD_POSE_INTERVAL_MS);
      anna.send({ type: 'worldPose', packet: pose(0, 0) });
    }
    expect(count(ben)).toBe(6);
    expect(count(cara)).toBe(1); // 500 ms später: Fern noch gedrosselt
    env.advance(WORLD_FAR_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: pose(0, 0) });
    expect(count(cara)).toBe(2);
  });

  it('normale Räume reichen weiter jede Pose an alle weiter', () => {
    const env = setup();
    const [anna, ben, cara] = ['anna', 'ben', 'cara'].map((n) => env.client(n)) as [Client, Client, Client];
    [anna, ben, cara].forEach((c) => c.hello());
    [anna, ben, cara].forEach((c) => c.send({ type: 'world', on: true }));
    cara.send({ type: 'worldPose', packet: pose(WORLD_INTEREST_RADIUS * 3, 0) });
    env.advance(WORLD_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: pose(0, 0) });
    expect(count(cara)).toBe(1);
    expect(count(ben)).toBe(2);
  });

  it('dünnt im Gedränge die Posen eines Spielers aus (#1673)', () => {
    const names = Array.from({ length: 40 }, (_, i) => `s${i}`);
    const { env, clients } = worldRoom(names);
    const [anna, ben] = clients as [Client, Client];
    for (const c of clients) c.send({ type: 'worldPose', packet: pose(1, 1) });
    env.advance(WORLD_POSE_INTERVAL_MS * 10);
    ben.clear();
    let sent = 0;
    for (let i = 0; i < 12; i += 1) {
      anna.send({ type: 'worldPose', packet: pose(0, 0) });
      env.advance(WORLD_POSE_INTERVAL_MS);
    }
    sent = count(ben);
    // 39 nahe Empfänger: nur jede dritte Pose geht durch (statt aller 12).
    expect(sent).toBeLessThanOrEqual(5);
    expect(sent).toBeGreaterThanOrEqual(3);
  });

  it('verwirft unlesbare oder zu kurze Pakete (SRV-B-13)', () => {
    const { clients } = worldRoom(['anna', 'ben']);
    const [anna, ben] = clients as [Client, Client];
    anna.send({ type: 'worldPose', packet: 'kein-json-paket' });
    expect(count(ben)).toBe(0);
  });
});

describe('Bauprüfung in Welt-Räumen (#1671)', () => {
  const delta = (by: string, d: unknown = [0, 1, 0, 5, 3]) => JSON.stringify({ k: 'e', s: 1, p: { type: 'delta', by, delta: d } });
  const setup2 = (worldChecks?: boolean, isPublic = false) => {
    const env = setup();
    if (worldChecks !== undefined) env.deps.worldChecks = worldChecks;
    env.room.makeWorld();
    const [anna, ben] = ['anna', 'ben'].map((n) => env.client(n)) as [Client, Client];
    [anna, ben].forEach((c) => c.hello());
    if (!isPublic) anna.send({ type: 'setPublic', isPublic: false });
    [anna, ben].forEach((c) => c.send({ type: 'world', on: true }));
    const id = (c: Client, n: string) => c.room().members.find((m) => m.name === n)!.id;
    const count = (c: Client) => c.all().filter((m) => m.type === 'worldEvent').length;
    return { env, anna, ben, annaId: id(anna, 'anna'), benId: id(ben, 'ben'), count };
  };

  it('lässt gültige Änderungen durch', () => {
    const { anna, ben, annaId, count } = setup2();
    anna.send({ type: 'worldEvent', payload: delta(annaId) });
    expect(count(ben)).toBe(1);
  });

  it('verwirft falschen Absender, ungültige Koordinaten und Unlesbares', () => {
    const { anna, ben, annaId, benId, count } = setup2();
    anna.send({ type: 'worldEvent', payload: delta(benId) });
    anna.send({ type: 'worldEvent', payload: delta(annaId, [999, 1, 0, 5, 3]) });
    anna.send({ type: 'worldEvent', payload: delta(annaId, [0, 1, 0, 5000, 3]) });
    anna.send({ type: 'worldEvent', payload: 'kein json' });
    expect(count(ben)).toBe(0);
  });

  it('lässt Rechte und Neustart nur vom Raumleiter zu, Gäste bauen nur mit Erlaubnis', () => {
    const { env, anna, ben, annaId, benId, count } = setup2();
    const rights = (by: string, allow: boolean) => JSON.stringify({ k: 'e', s: 1, p: { type: 'setRights', by, allowGuestsBuild: allow } });
    ben.send({ type: 'worldEvent', payload: rights(benId, true) });
    expect(count(anna)).toBe(0);
    anna.send({ type: 'worldEvent', payload: rights(annaId, false) });
    expect(count(ben)).toBe(1);
    env.advance(1000);
    ben.send({ type: 'worldEvent', payload: delta(benId) });
    expect(count(anna)).toBe(0);
    env.advance(1000);
    anna.send({ type: 'worldEvent', payload: rights(annaId, true) });
    env.advance(1000);
    ben.send({ type: 'worldEvent', payload: delta(benId) });
    expect(count(anna)).toBe(1);
  });

  it('lässt feste Emotes durch und verwirft falschen Absender und Freitext (#1689)', () => {
    const { env, anna, ben, annaId, benId, count } = setup2();
    const emote = (by: string, id: unknown) => JSON.stringify({ k: 'e', s: 1, p: { type: 'emote', by, id } });
    anna.send({ type: 'worldEvent', payload: emote(annaId, 'winken') });
    expect(count(ben)).toBe(1);
    env.advance(1000);
    anna.send({ type: 'worldEvent', payload: emote(benId, 'winken') });
    anna.send({ type: 'worldEvent', payload: emote(annaId, 'Hallo, wie geht es euch?') });
    anna.send({ type: 'worldEvent', payload: emote(annaId, 7) });
    expect(count(ben)).toBe(1);
  });

  it('lässt sich abschalten', () => {
    const { anna, ben, benId, count } = setup2(false);
    anna.send({ type: 'worldEvent', payload: delta(benId) });
    expect(count(ben)).toBe(1);
  });
});

describe('Weltstand im Raum (#1672)', () => {
  const delta = (by: string, i: number, block = 3) => JSON.stringify({ k: 'e', s: i + 1, p: { type: 'delta', by, delta: [0, 1, 0, i, block] } });
  const setup3 = () => {
    const env = setup();
    env.room.makeWorld();
    const anna = env.client('anna');
    anna.hello();
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send({ type: 'world', on: true });
    const id = (c: Client, n: string) => c.room().members.find((m) => m.name === n)!.id;
    const events = (c: Client) => c.all().filter((m) => m.type === 'worldEvent') as { type: 'worldEvent'; from: string; payload: string }[];
    return { env, anna, annaId: id(anna, 'anna'), events, id };
  };

  it('liefert Nachzüglern den Stand in Stapeln, wenn die Raumleitung fehlt', () => {
    const { env, anna, annaId, events } = setup3();
    for (let i = 0; i < 300; i += 1) {
      env.advance(100);
      anna.send({ type: 'worldEvent', payload: delta(annaId, i) });
    }
    anna.send({ type: 'world', on: false });
    const ben = env.client('ben');
    ben.hello();
    ben.send({ type: 'world', on: true });
    const got = events(ben).map((e) => ({ from: e.from, p: (JSON.parse(e.payload) as { p: { type: string; deltas: unknown[] } }).p }));
    expect(got.every((g) => g.from === annaId)).toBe(true);
    expect(got.map((g) => g.p.type)).toEqual(['deltas', 'deltas']);
    expect(got[0]!.p.deltas.length).toBe(WORLD_STATE_BATCH);
    expect(got[0]!.p.deltas.length + got[1]!.p.deltas.length).toBe(300);
    expect(events(ben).every((e) => e.payload.length < 8000)).toBe(true);
  });

  it('schickt nichts, solange die Raumleitung selbst in der Welt ist', () => {
    const { env, anna, annaId, events } = setup3();
    anna.send({ type: 'worldEvent', payload: delta(annaId, 1) });
    const ben = env.client('ben');
    ben.hello();
    ben.send({ type: 'world', on: true });
    expect(events(ben).length).toBe(0);
  });

  it('merkt sich Neustart und Rechte, hält alle Änderungen je Chunk und überlebt die Wiederherstellung', () => {
    const { env, anna, annaId, events } = setup3();
    anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'reset', by: annaId, seed: 'neu' } }) });
    anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 2, p: { type: 'setRights', by: annaId, allowGuestsBuild: false } }) });
    for (let i = 0; i < WORLD_STATE_MAX_DELTAS + 20; i += 1) {
      env.advance(100);
      anna.send({ type: 'worldEvent', payload: delta(annaId, i % 4096) });
    }
    const snap = JSON.parse(JSON.stringify(env.room.snapshot()));
    expect(snap.worldState.seed).toBe('neu');
    expect(snap.worldState.allowGuests).toBe(false);
    // Seit WA-I1 (#1844) geht nichts mehr verloren: alle Zellen stehen im Chunk-Abbild.
    const cells = (st: { chunks?: Record<string, number[]> } | undefined) => Object.values(st?.chunks ?? {}).reduce((n, r) => n + (decodeWorldChunk(r)?.size ?? 0), 0);
    expect(snap.worldState.deltas).toBeUndefined();
    // (Eine Änderung fällt der Rate von 10 Ereignissen je Sekunde neben Neustart und Rechten zum Opfer.)
    expect(cells(snap.worldState)).toBe(WORLD_STATE_MAX_DELTAS + 19);
    const restored = Room.restore(snap, env.deps);
    expect(cells(restored.snapshot().worldState)).toBe(WORLD_STATE_MAX_DELTAS + 19);
    void events;
  });

  it('lässt Stapel-Nachrichten von Clients nicht durch und lässt sich abschalten', () => {
    const { env, anna, annaId, events } = setup3();
    const ben = env.client('ben');
    ben.hello();
    ben.send({ type: 'world', on: true });
    anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'deltas', by: annaId, deltas: [[0, 1, 0, 5, 3]] } }) });
    expect(events(ben).length).toBe(0);
    env.deps.worldState = false;
    anna.send({ type: 'worldEvent', payload: delta(annaId, 7) });
    expect(env.room.snapshot().worldState).toBeUndefined();
  });
});

describe('Echtzeit-Welten / WorldNet (#1616)', () => {
  it('zeigt world-Mitglieder, reicht rtc weiter und speichert Flag beim Wiederherstellen', () => {
    const flagsSeen = new Map<string, { xr?: boolean; voice?: boolean; world?: boolean }>();
    const env = setup();
    const origChanged = env.deps.flagsChanged;
    env.deps.flagsChanged = (id, flags) => {
      flagsSeen.set(id, flags);
      origChanged?.(id, flags);
    };

    const anna = env.client('anna');
    const ben = env.client('ben');
    const zuschauer = env.client('zuschauer');
    [anna, ben, zuschauer].forEach((c) => c.hello());

    anna.send({ type: 'world', on: true });
    ben.send({ type: 'world', on: true });

    const benId = ben.room().members.find((m) => m.name === 'ben')!.id;
    const annaId = anna.room().members.find((m) => m.name === 'anna')!.id;
    const zuschauerId = zuschauer.room().members.find((m) => m.name === 'zuschauer')!.id;

    expect(anna.room().members.find((m) => m.id === annaId)?.world).toBe(true);
    expect(anna.room().members.find((m) => m.id === zuschauerId)?.world).toBeUndefined();
    expect(flagsSeen.get('anna')?.world).toBe(true);

    // rtc läuft zwischen world-Mitgliedern, nicht an Nicht-world-Mitglieder.
    anna.send({ type: 'rtc', to: benId, signal: { kind: 'offer', sdp: 'v=0' } });
    expect(ben.last('rtc')).toEqual({ type: 'rtc', from: annaId, signal: { kind: 'offer', sdp: 'v=0' } });
    anna.send({ type: 'rtc', to: zuschauerId, signal: { kind: 'offer', sdp: 'v=0' } });
    expect(zuschauer.last('rtc')).toBeUndefined();

    // Hibernation-Wiederherstellung per restoreFlags.
    const snap = env.room.snapshot();
    const restored = Room.restore(snap, env.deps);
    env.replaceRoom(restored);
    restored.reattach('anna', annaId);
    restored.reattach('ben', benId);
    restored.restoreFlags('anna', { world: true });
    restored.restoreFlags('ben', { world: true });

    anna.send({ type: 'worldPose', packet: '[0,1,2,3,0,0,0,0,0,1,1]' });
    expect(ben.last('worldPose')).toEqual({
      type: 'worldPose',
      from: annaId,
      packet: '[0,1,2,3,0,0,0,0,0,1,1]',
    });

    anna.send({ type: 'world', on: false });
    expect(flagsSeen.get('anna')?.world).toBeFalsy();
    expect(ben.room().members.find((m) => m.id === annaId)?.world).toBeUndefined();
  });

  it('drosselt worldPose auf max. 10 Hz und worldEvent auf max. 10/s (Broadcast und to)', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    const cara = env.client('cara');
    const draussen = env.client('draussen');
    [anna, ben, cara, draussen].forEach((c) => c.hello());
    [anna, ben, cara].forEach((c) => c.send({ type: 'world', on: true }));

    const benId = ben.room().members.find((m) => m.name === 'ben')!.id;
    const caraId = cara.room().members.find((m) => m.name === 'cara')!.id;

    // Zwei worldPose direkt hintereinander -> nur die erste geht durch.
    anna.send({ type: 'worldPose', packet: 'p1' });
    anna.send({ type: 'worldPose', packet: 'p2' });
    expect(ben.all().filter((m) => m.type === 'worldPose')).toHaveLength(1);
    expect(draussen.last('worldPose')).toBeUndefined();

    env.advance(WORLD_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: 'p3' });
    expect(ben.all().filter((m) => m.type === 'worldPose').map((m) => m.packet)).toEqual(['p1', 'p3']);

    // worldEvent: gezielt vs. Broadcast und Limit pro Sekunde.
    anna.send({ type: 'worldEvent', payload: '{"k":"m","n":"nur-cara"}', to: caraId });
    expect(cara.all().filter((m) => m.type === 'worldEvent').map((m) => m.payload)).toEqual(['{"k":"m","n":"nur-cara"}']);
    expect(ben.all().filter((m) => m.type === 'worldEvent')).toEqual([]);

    for (let i = 0; i < WORLD_EVENTS_PER_SECOND + 3; i += 1) {
      anna.send({ type: 'worldEvent', payload: `{"k":"m","n":${i}}`, to: benId });
    }
    // 1 Event an Cara + (WORLD_EVENTS_PER_SECOND - 1) Events an Ben im selben 1-s-Fenster.
    expect(ben.all().filter((m) => m.type === 'worldEvent')).toHaveLength(WORLD_EVENTS_PER_SECOND - 1);

    env.advance(1000);
    anna.send({ type: 'worldEvent', payload: '{"k":"m","n":"nach-pause"}' });
    expect(ben.last('worldEvent')?.payload).toBe('{"k":"m","n":"nach-pause"}');
    expect(cara.last('worldEvent')?.payload).toBe('{"k":"m","n":"nach-pause"}');
  });

  it('prüft Ereignisse auch in gewöhnlichen Räumen mit Welt (SRV-B-19)', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    [anna, ben].forEach((c) => c.hello());
    [anna, ben].forEach((c) => c.send({ type: 'world', on: true }));
    anna.send({ type: 'worldEvent', payload: 'kein-json' });
    anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'c', p: [0, 0, 0] }) });
    expect(ben.all().filter((m) => m.type === 'worldEvent')).toHaveLength(0);
    anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'm', n: 1 }) });
    expect(ben.all().filter((m) => m.type === 'worldEvent')).toHaveLength(1);
  });

  it('lehnt ungültige worldPose/worldEvent-Nachrichten ab und schützt in der Taverne vor Gemeldeten', () => {
    const env = setup();
    env.room.makeTavern();
    const a = env.client('a');
    const b = env.client('b');
    const c = env.client('c');
    [a, b, c].forEach((cl) => cl.hello());
    [a, b, c].forEach((cl) => cl.send({ type: 'world', on: true }));

    // In der Taverne vergibt der Raum Fantasienamen -> Mitglieds-ID direkt aus welcome lesen.
    const cId = c.last('welcome')!.you;
    expect(parseClientMessage(JSON.stringify({ type: 'worldPose', packet: '' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'worldPose', packet: 'x'.repeat(WORLD_POSE_MAX + 1) }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'worldEvent', payload: 'x'.repeat(WORLD_EVENT_MAX + 1) }))).toBeNull();

    // Zwei Meldungen blenden c in der Taverne aus -> danach keine Relay-Nachrichten mehr.
    env.advance(TAVERN_REPORTER_MIN_MS);
    a.send({ type: 'reportMember', member: cId });
    b.send({ type: 'reportMember', member: cId });
    c.send({ type: 'worldPose', packet: 'verdeckt' });
    c.send({ type: 'worldEvent', payload: 'verdeckt' });
    expect(a.last('worldPose')).toBeUndefined();
    expect(a.last('worldEvent')).toBeUndefined();
  });
});


describe('Sprachchat in privaten 3D-Räumen', () => {
  it('allowVoice schaltet den Sprachchat nur in privaten Räumen frei', () => {
    const env = setup();
    const priv = new Room('🦊🍎🚀🎉', env.deps, false);
    priv.allowVoice();
    expect(priv.snapshot().lobby.voice).toBe(true);
    const pub = new Room('🦊🍎🚀🎈', env.deps, true);
    pub.allowVoice();
    expect(pub.snapshot().lobby.voice).toBeUndefined();
  });
});

describe('Fernreisen in Welt-Räumen (#2251)', () => {
  const pose = (x: number, z: number, flags = 1) => `[0,${x},0,${z},0,0,0,0,0,${flags},1]`;
  const sprung = 1 | (1 << 5);
  const welt = () => {
    const env = setup();
    env.room.makeWorld();
    const [anna, ben] = ['anna', 'ben'].map((n) => env.client(n)) as [Client, Client];
    anna.hello();
    ben.hello();
    anna.send({ type: 'world', on: true });
    return { env, anna, ben };
  };
  const posen = (c: Client) => c.all().filter((m) => m.type === 'worldPose').length;
  const sende = (env: { advance(ms: number): void }, c: Client, packet: string) => {
    env.advance(WORLD_FAR_POSE_INTERVAL_MS);
    c.send({ type: 'worldPose', packet });
  };

  it('lässt Sprünge zu den Reisezielen der Stadt durch, sonst nirgendwohin', () => {
    const { env, anna, ben } = welt();
    ben.send({ type: 'world', on: true });
    sende(env, anna, pose(2000, 2000));
    ben.clear();
    env.advance(WORLD_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: pose(500, 500, sprung) });
    expect(posen(ben)).toBe(0);
    env.advance(WORLD_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: pose(-17, -27.6, sprung) });
    env.advance(WORLD_POSE_INTERVAL_MS);
    anna.send({ type: 'worldPose', packet: pose(-17, -27.6) });
    expect(posen(ben)).toBeGreaterThan(0);
  });

  it('nimmt nach dem Alleinsein die erste Pose als neuen Ausgangspunkt', () => {
    const { env, anna, ben } = welt();
    sende(env, anna, pose(0, 0));
    // Allein sendet der Client nichts; inzwischen ist Anna weit gegangen.
    ben.send({ type: 'world', on: true });
    ben.clear();
    sende(env, anna, pose(2500, -800));
    expect(posen(ben)).toBe(1);
  });
});

describe('Freigabe-Optionen (GameModule.featureOptions)', () => {
  const run = (featureOn?: RoomDeps['featureOn']) => {
    const seen: string[] = [];
    const game = {
      ...ticTacToe,
      info: { ...ticTacToe.info, id: 'freigabespiel' },
      options: [...ticTacToe.options, { id: 'frei', label: 'Frei', hidden: true, choices: [{ value: 'aus', label: 'aus' }, { value: 'an', label: 'an' }], default: 'aus' }],
      featureOptions: { frei: 'grosser-preis-freitext' },
      setup: (seats: number, options: Record<string, string>, seed: string) => {
        seen.push(options.frei!);
        return ticTacToe.setup(seats, options, seed);
      },
    } as AnyGameModule;
    modules.set(game.info.id, game);
    const env = setup();
    if (featureOn) env.deps.featureOn = featureOn;
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: game.info.id });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    // Auch die Raumleitung kann die Option nicht selbst setzen.
    anna.send({ type: 'setOption', id: 'frei', value: 'an' });
    const refused = anna.last('error') !== undefined;
    anna.send({ type: 'start' });
    modules.delete(game.info.id);
    return { seen: seen.at(-1), refused };
  };

  it('setzt nur der Server nach dem Schalter', () => {
    expect(run()).toEqual({ seen: 'aus', refused: true });
    expect(run(() => false)).toEqual({ seen: 'aus', refused: true });
    expect(run((feature) => feature === 'grosser-preis-freitext')).toEqual({ seen: 'an', refused: true });
  });
});

describe('Geheime eigene Tafel („Der große Preis“, #2297)', () => {
  it('die Raumleitung wählt sie; an die Clients gehen nur Titel und Größe, an die Kinder keine Lösung', () => {
    modules.set(grosserPreis.info.id, grosserPreis as AnyGameModule);
    const env = setup();
    const lead = env.client('anna');
    const child = env.client('ben');
    lead.hello();
    child.hello();
    lead.send({ type: 'setGame', gameId: 'grosser-preis' });
    const value = encodeBoard({ title: 'Probe', tags: [], categories: [{ name: 'Tiere', entries: [{ points: 20, question: 'Wer bellt?', answer: 'Dackel', wrong: [], info: '' }] }] });
    lead.send({ type: 'setOption', id: 'tafel', value });
    expect(child.room().lobby.options.tafel).toBe('{"n":"Probe","k":1,"q":1}');
    lead.send({ type: 'start' });
    lead.send({ type: 'move', move: { type: 'pick', column: 0, row: 0 }, version: lead.game().version });
    expect(JSON.stringify(lead.game())).toContain('Dackel');
    expect(JSON.stringify(child.all())).not.toContain('Dackel');
    modules.delete(grosserPreis.info.id);
  });
});

describe('Verwaister Tisch', () => {
  it('ohne zweite Person läuft er nach 24 Stunden ab, auch wenn die erste verbunden bleibt', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.hello();
    env.advance(LONELY_TABLE_TTL_MS - 1000);
    anna.send({ type: 'ping' });
    expect(env.room.abandoned()).toBe(false);
    env.advance(1000);
    expect(env.room.abandoned()).toBe(true);
    expect(env.room.expiresAt()).toBeLessThanOrEqual(env.now);
  });

  it('wer dazukommt, hält den Tisch; die Frist überlebt das Speichern', () => {
    const env = setup();
    env.client('anna').hello();
    env.advance(LONELY_TABLE_TTL_MS - 1000);
    env.client('ben').hello();
    env.advance(2000);
    expect(env.room.abandoned()).toBe(false);
    expect(env.room.snapshot().joinedLastAt).toBe(env.now - 2000);
  });
});
