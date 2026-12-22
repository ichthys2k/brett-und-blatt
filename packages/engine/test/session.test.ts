import { describe, expect, it } from 'vitest';
import { AWAY_AFTER_TIMEOUTS, EXTRA_TIME_MS, LocalSession, inlineBotRunner, replayFrames, type BotRunner, type GameModule, type SessionChange, type SessionConfig } from '../src';
import { nim, type NimMove, type NimState } from './nim';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function makeSession(overrides: Partial<SessionConfig> = {}, runner: BotRunner = inlineBotRunner([nim])) {
  let time = 0;
  const config: SessionConfig = {
    gameId: 'nim',
    seats: [
      { kind: 'human', name: 'Anna' },
      { kind: 'human', name: 'Ben' },
    ],
    options: {},
    seed: 'test',
    time: { kind: 'none' },
    ...overrides,
  };
  const session = new LocalSession(nim, config, { botRunner: runner, now: () => time });
  return { session, advanceTime: (ms: number) => (time += ms) };
}

describe('Nachspielen (#99)', () => {
  it('gibt Seed und Zugliste erst nach Partieende heraus', () => {
    const { session } = makeSession();
    expect(session.replayData()).toBeNull();
    let seat = 0;
    while (!session.result) {
      session.submit(seat, session.legalMoves(seat)[0]!);
      seat = session.currentSeats()[0] ?? 0;
    }
    const data = session.replayData();
    expect(data).not.toBeNull();
    expect(data!.log).toHaveLength(session.log.length);
    expect(data!.seed).toBe('test');
  });

  it('rechnet jeden Zug nach und endet im Endstand', () => {
    const { session } = makeSession();
    let seat = 0;
    while (!session.result) {
      session.submit(seat, session.legalMoves(seat)[0]!);
      seat = session.currentSeats()[0] ?? 0;
    }
    const frames = replayFrames(nim, session.replayData()!);
    expect(frames).toHaveLength(session.log.length + 1);
    expect(frames[0]!.events).toEqual([]);
    expect(frames[frames.length - 1]!.state).toEqual(session.state);
  });
});

describe('LocalSession', () => {
  it('nimmt erlaubte Züge an und lehnt unerlaubte ab', () => {
    const { session } = makeSession();
    expect(session.submit(1, { take: 1 })).toBe(false);
    expect(session.submit(0, { take: 4 })).toBe(false);
    expect(session.submit(0, { take: 3 })).toBe(true);
    expect(session.state).toMatchObject({ left: 7, turn: 1 });
    expect(session.log).toHaveLength(1);
  });

  it('lässt den Bot ziehen, wenn er dran ist', async () => {
    const { session } = makeSession({
      seats: [
        { kind: 'human', name: 'Anna' },
        { kind: 'bot', name: 'Bot', level: 'hard' },
      ],
    });
    session.submit(0, { take: 1 });
    expect(session.isThinking(1)).toBe(true);
    await flush();
    // Perfektes Spiel: auf 9 lässt der Bot 8 übrig.
    expect(session.state.left).toBe(8);
    expect(session.log.at(-1)?.cause).toBe('bot');
  });

  it('nimmt mit „Zug zurück“ den letzten Menschenzug samt Bot-Antwort zurück', async () => {
    const { session } = makeSession({
      seats: [
        { kind: 'human', name: 'Anna' },
        { kind: 'bot', name: 'Bot', level: 'easy' },
      ],
    });
    session.submit(0, { take: 2 });
    await flush();
    expect(session.log).toHaveLength(2);
    expect(session.undo()).toBe(true);
    expect(session.log).toHaveLength(0);
    expect(session.state.left).toBe(10);
    expect(session.humanSeatsToAct()).toEqual([0]);
  });

  it('lässt bei Zeitablauf den Bot ziehen und übernimmt nach drei Ablaufen den Platz', async () => {
    const { session, advanceTime } = makeSession({ time: { kind: 'perMove', moveMs: 1_000 }, options: { heap: '21' } });
    for (let i = 0; i < AWAY_AFTER_TIMEOUTS * 2; i++) {
      advanceTime(1_001);
      session.tick();
      // Beim ersten Ablauf gibt es für jeden Platz einmal Extrazeit (#2212).
      advanceTime(EXTRA_TIME_MS + 1);
      session.tick();
      await flush();
    }
    expect(session.log.slice(0, AWAY_AFTER_TIMEOUTS * 2).every((entry) => entry.cause !== 'player')).toBe(true);
    expect(session.isAway(0)).toBe(true);
    expect(session.isAway(1)).toBe(true);
    await flush();
    await flush();
    // Abwesende Plätze spielt der Bot ohne Wartezeit zu Ende.
    for (let i = 0; i < 30 && !session.result; i++) await flush();
    expect(session.result?.kind).toBe('win');
  });

  it('wer zurückkommt, übernimmt seinen Platz wieder', async () => {
    const { session, advanceTime } = makeSession({
      time: { kind: 'perMove', moveMs: 1_000 },
      options: { heap: '21' },
      seats: [
        { kind: 'human', name: 'Anna' },
        { kind: 'bot', name: 'Bot', level: 'easy' },
      ],
    });
    // Anna lässt dreimal die Zeit ablaufen.
    for (let i = 0; i < AWAY_AFTER_TIMEOUTS && !session.isAway(0); i++) {
      advanceTime(EXTRA_TIME_MS + 1);
      session.tick();
      advanceTime(EXTRA_TIME_MS + 1);
      session.tick();
      await flush();
      await flush();
    }
    expect(session.isAway(0)).toBe(true);
    session.pause();
    session.returnSeat(0);
    session.resume();
    await flush();
    if (!session.result) expect(session.humanSeatsToAct()).toEqual(session.currentSeats().includes(0) ? [0] : []);
  });

  it('gibt einmal je Partie Extrazeit, danach zieht der Computer und meldet es (#2212)', async () => {
    const seats: SessionConfig['seats'] = [
      { kind: 'human', name: 'Anna' },
      { kind: 'bot', name: 'Bot', level: 'easy' },
    ];
    const { session, advanceTime } = makeSession({ time: { kind: 'perMove', moveMs: 1_000 }, options: { heap: '21' }, seats });
    const events: SessionChange['events'] = [];
    session.subscribe((change) => events.push(...change.events));
    const version = session.version;
    advanceTime(1_001);
    session.tick();
    expect(events).toEqual([{ type: 'extraTime', seat: 0 }]);
    expect(session.version).toBe(version);
    expect(session.clock(0)).toMatchObject({ leftMs: EXTRA_TIME_MS, fraction: 1, extra: true, expired: false });
    // In der Extrazeit gilt der eigene Zug ganz normal.
    advanceTime(EXTRA_TIME_MS - 1);
    session.tick();
    expect(session.submit(0, session.legalMoves(0)[0]!)).toBe(true);
    await flush();
    expect(session.currentSeats()).toEqual([0]);
    // Beim zweiten Mal keine Extrazeit mehr – auch nicht nach dem Speichern.
    expect(session.snapshot().runtime?.clocks.seats[0]?.extra).toBe('used');
    advanceTime(1_001);
    session.tick();
    await flush();
    expect(events.filter((e) => e.type === 'extraTime')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'timeoutMove')).toEqual([expect.objectContaining({ seat: 0 })]);
  });

  it('keine Extrazeit, wenn die Zugzeit zur Regel gehört (strictTime)', async () => {
    let time = 0;
    const events: SessionChange['events'] = [];
    const session = new LocalSession(
      { ...nim, strictTime: true },
      { gameId: 'nim', seats: [{ kind: 'human', name: 'Anna' }, { kind: 'human', name: 'Ben' }], options: {}, seed: 'streng', time: { kind: 'perMove', moveMs: 1_000 } },
      { botRunner: inlineBotRunner([nim]), now: () => time },
    );
    session.subscribe((change) => events.push(...change.events));
    time = 1_001;
    session.tick();
    await flush();
    expect(session.log[0]?.cause).toBe('timeout');
    expect(events.some((e) => e.type === 'extraTime' || e.type === 'timeoutMove')).toBe(false);
  });

  it('Schachuhr: Wer die Zeit überschreitet, verliert', () => {
    const { session, advanceTime } = makeSession({ time: { kind: 'chessClock', baseMs: 5_000, incrementMs: 0 } });
    advanceTime(5_001);
    session.tick();
    expect(session.result).toEqual({ kind: 'win', winners: [1], reason: 'time' });
  });

  it('Pause hält die Uhr an', () => {
    const { session, advanceTime } = makeSession({ time: { kind: 'perMove', moveMs: 1_000 } });
    advanceTime(500);
    session.pause();
    advanceTime(10_000);
    session.tick();
    expect(session.log).toHaveLength(0);
    expect(session.submit(0, { take: 1 })).toBe(false);
    session.resume();
    expect(session.clock(0).leftMs).toBe(500);
  });

  it('Aufgeben beendet die Partie für die anderen', () => {
    const { session } = makeSession();
    session.resign(0);
    expect(session.result).toEqual({ kind: 'win', winners: [1], reason: 'resign' });
    expect(session.submit(0, { take: 1 })).toBe(false);
  });

  it('lässt sich aus einem Schnappschuss wiederherstellen', () => {
    const { session } = makeSession();
    session.submit(0, { take: 3 });
    session.submit(1, { take: 2 });
    const restored = LocalSession.restore(nim, JSON.parse(JSON.stringify(session.snapshot())), { botRunner: inlineBotRunner([nim]) });
    expect(restored.state).toEqual(session.state);
    expect(restored.log).toEqual(session.log);
  });

  it('greift auf einen Zufallszug zurück, wenn der Bot ausfällt', async () => {
    const broken: BotRunner = { requestMove: () => Promise.reject(new Error('kaputt')) };
    const { session } = makeSession({ seats: [{ kind: 'bot', name: 'A' }, { kind: 'human', name: 'B' }] }, broken);
    await flush();
    expect(session.log).toHaveLength(1);
    expect(session.humanSeatsToAct()).toEqual([1]);
  });
});

describe('LocalSession für den Server', () => {
  function serverSession(graceMs: number, botBudgetMs?: { easy: number }) {
    let time = 0;
    const requests: number[] = [];
    const runner = inlineBotRunner([nim]);
    const session = new LocalSession(
      nim,
      {
        gameId: 'nim',
        seats: [
          { kind: 'human', name: 'Anna' },
          { kind: 'bot', name: 'Bot', level: 'easy' },
        ],
        options: {},
        seed: 'test',
        time: { kind: 'perMove', moveMs: 1000, bankMs: 500 },
      },
      {
        botRunner: { requestMove: (r) => (requests.push(r.timeBudgetMs), runner.requestMove(r)) },
        now: () => time,
        graceMs,
        botBudgetMs,
      },
    );
    return { session, requests, advanceTime: (ms: number) => (time += ms) };
  }

  it('nennt den Zeitpunkt des nächsten Zeitablaufs – mit Zeitbank und Kulanz', () => {
    const { session } = serverSession(200);
    expect(session.nextDeadline()).toBe(1000 + 500 + 200 + 1);
  });

  it('Zeitablauf erst nach der Kulanz', async () => {
    const { session, advanceTime } = serverSession(200);
    advanceTime(1700);
    session.tick();
    expect(session.log).toHaveLength(0);
    advanceTime(1);
    session.tick();
    await flush();
    // Erst die einmalige Extrazeit (#2212), auch sie mit Kulanz.
    expect(session.log).toHaveLength(0);
    advanceTime(EXTRA_TIME_MS + 199);
    session.tick();
    await flush();
    expect(session.log).toHaveLength(0);
    advanceTime(1);
    session.tick();
    await flush();
    expect(session.log[0]?.cause).toBe('timeout');
  });

  it('markAway: Ein Bot übernimmt den Platz, bis der Mensch zurückkommt', async () => {
    const { session } = serverSession(0);
    session.markAway(0);
    expect(session.isAway(0)).toBe(true);
    expect(session.nextDeadline()).toBeNull();
    await flush();
    expect(session.log[0]?.cause).toBe('bot');
    session.returnSeat(0);
    expect(session.isAway(0)).toBe(false);
  });

  it('die Bedenkzeit der Bots lässt sich begrenzen', async () => {
    const { session, requests } = serverSession(0, { easy: 80 });
    session.submit(0, { take: 1 });
    await flush();
    expect(requests[0]).toBe(80);
  });
});

describe('Mindest-Bedenkzeit der Bots (botPauseMs, #367)', () => {
  function pausedSession(time: { kind: 'none' } | { kind: 'perMove'; moveMs: number } = { kind: 'none' }, botPauseMs: { minMs: number; maxMs: number } | null = { minMs: 1_200, maxMs: 2_000 }) {
    let now = 0;
    const session = new LocalSession(
      nim,
      { gameId: 'nim', seats: [{ kind: 'human', name: 'Anna' }, { kind: 'bot', name: 'Bot', level: 'hard' }], options: {}, seed: 'test', time },
      { botRunner: inlineBotRunner([nim]), now: () => now, botPauseMs: botPauseMs ?? undefined },
    );
    return { session, advance: (ms: number) => (now += ms) };
  }

  it('lässt einen Bot ohne eigenes delayMs erst nach der Mindestzeit ziehen', async () => {
    const { session, advance } = pausedSession();
    session.submit(0, { take: 1 });
    await flush();
    expect(session.log).toHaveLength(1);
    const due = session.nextDeadline();
    expect(due).not.toBeNull();
    expect(due!).toBeGreaterThanOrEqual(1_200);
    expect(due!).toBeLessThanOrEqual(2_000);
    advance(1_199);
    session.tick();
    expect(session.log).toHaveLength(1);
    advance(801);
    session.tick();
    expect(session.log).toHaveLength(2);
    session.dispose();
  });

  it('hält Bot-Züge an, solange holdBots gilt, und zieht nach dem Freigeben (#1069)', async () => {
    const { session, advance } = pausedSession({ kind: 'none' }, null);
    session.holdBots!(true);
    session.submit(0, { take: 1 });
    await flush();
    advance(5_000);
    session.tick();
    expect(session.log).toHaveLength(1);
    session.holdBots!(false);
    expect(session.log).toHaveLength(2);
    session.dispose();
  });

  it('zieht ohne Angabe sofort wie bisher', async () => {
    const { session } = pausedSession({ kind: 'none' }, null);
    session.submit(0, { take: 1 });
    await flush();
    expect(session.log).toHaveLength(2);
    session.dispose();
  });

  it('kürzt die Pause bei knapper Restzeit auf ein Zehntel', async () => {
    const { session } = pausedSession({ kind: 'perMove', moveMs: 5_000 });
    session.submit(0, { take: 1 });
    await flush();
    expect(session.nextDeadline()).toBeLessThanOrEqual(500);
    session.dispose();
  });
});

describe('Bedenkpause der Bots (delayMs)', () => {
  const slowNim = { ...nim, bots: nim.bots.map((bot) => ({ ...bot, delayMs: () => 5_000 })) };

  function slowSession() {
    let time = 0;
    let wakeups = 0;
    const session = new LocalSession(
      slowNim,
      {
        gameId: 'nim',
        seats: [
          { kind: 'human', name: 'Anna' },
          { kind: 'bot', name: 'Bot', level: 'hard' },
        ],
        options: {},
        seed: 'test',
        time: { kind: 'none' },
      },
      { botRunner: inlineBotRunner([slowNim]), now: () => time, deadlineChanged: () => wakeups++ },
    );
    return { session, advanceTime: (ms: number) => (time += ms), wakeups: () => wakeups };
  }

  it('parkt den Bot-Zug und führt ihn erst nach der Pause aus', async () => {
    const { session, advanceTime, wakeups } = slowSession();
    session.submit(0, { take: 1 });
    await flush();
    expect(session.log).toHaveLength(1);
    expect(session.isThinking(1)).toBe(true);
    expect(session.nextDeadline()).toBe(5_000);
    expect(wakeups()).toBe(1);
    advanceTime(4_999);
    session.tick();
    expect(session.log).toHaveLength(1);
    advanceTime(1);
    session.tick();
    expect(session.log).toHaveLength(2);
    expect(session.state.left).toBe(8);
    expect(session.nextDeadline()).toBeNull();
    session.dispose();
  });

  it('verwirft den geparkten Zug, wenn ein Mensch den Platz zurücknimmt', async () => {
    const { session, advanceTime } = slowSession();
    session.submit(0, { take: 1 });
    await flush();
    session.undo();
    advanceTime(5_000);
    session.tick();
    expect(session.log).toHaveLength(0);
    expect(session.nextDeadline()).toBeNull();
    session.dispose();
  });

  it('hält Referenzen für view() und legalMoves() stabil, solange der Zustand unverändert ist', () => {
    const hiddenNim: GameModule<NimState, NimMove> = {
      ...nim,
      playerView: (s) => ({ ...s }),
    };
    let time = 0;
    const session = new LocalSession(
      hiddenNim,
      {
        gameId: 'nim',
        seats: [{ kind: 'human', name: 'Anna' }, { kind: 'human', name: 'Ben' }],
        options: {},
        seed: 'test',
        time: { kind: 'perMove', moveMs: 10_000 },
      },
      { botRunner: inlineBotRunner([hiddenNim]), now: () => time },
    );

    const v1 = session.view(0);
    const m1 = session.legalMoves(0);

    // Ticks und Zeitablauf verändern den Spielzustand nicht:
    time += 200;
    session.tick();

    expect(session.view(0)).toBe(v1);
    expect(session.legalMoves(0)).toBe(m1);

    // Nach einem Zug ändern sich die Referenzen:
    session.submit(0, { take: 1 });
    expect(session.view(0)).not.toBe(v1);
    session.dispose();
  });
});

describe('Züge vom Netz (SPL-1-6, SPL-2-2)', () => {
  it('ein kaputter Zug gilt als nicht erlaubt, auch wenn isLegal dabei wirft', () => {
    const strict: GameModule<NimState, NimMove> = { ...nim, isLegal: (s, actor, move) => actor === s.turn && move.take >= 1 && move.take <= 3 };
    const session = new LocalSession(strict, { gameId: 'nim', seats: [{ kind: 'human', name: 'A' }, { kind: 'human', name: 'B' }], options: {}, seed: 's', time: { kind: 'none' } }, { botRunner: inlineBotRunner([strict]) });
    expect(session.submit(0, null as unknown as NimMove)).toBe(false);
    expect(session.submit(0, { take: 1 })).toBe(true);
  });

  it('Bot-Züge (quizBot) darf kein Mensch schicken', () => {
    type M = NimMove | { type: 'quizBot'; level: 'hard' };
    const withBotMove = { ...nim, isLegal: (s: NimState, actor: number | 'system', move: M) => actor === s.turn && ('type' in move || (move.take >= 1 && move.take <= 3)), applyMove: (s: NimState, actor: number | 'system', move: M) => nim.applyMove(s, actor, 'type' in move ? { take: 1 } : move) } as unknown as GameModule<NimState, M>;
    const session = new LocalSession(withBotMove, { gameId: 'nim', seats: [{ kind: 'human', name: 'A' }, { kind: 'human', name: 'B' }], options: {}, seed: 's', time: { kind: 'none' } }, { botRunner: inlineBotRunner([withBotMove]) });
    expect(session.submit(0, { type: 'quizBot', level: 'hard' })).toBe(false);
    expect(session.log).toHaveLength(0);
  });
});
