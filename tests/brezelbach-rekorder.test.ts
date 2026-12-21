import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ein Speicher wie localStorage, damit Rekorder, Pässe und Brezelbach echt laufen.
const data = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  },
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../apps/web/src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));

const { rowsFor } = await import('../apps/web/src/lib/passRecorder');
const { EVENING_MIN_HUMANS, LEARN_MIN_KNOWN, bakeNoteFor, creditBrezelbach, creditLearningRound, opponentFor } = await import('../apps/web/src/lib/brezelbachReward');
const { pendingContributions, settleContribution } = await import('../apps/web/src/lib/classFlags');
const { BREZELBACH_KEY, loadBrezelbach } = await import('../apps/web/src/lib/brezelbachStore');
const { createPassBook } = await import('../apps/web/src/lib/passes');
const { guildForGame } = await import('../apps/web/src/lib/brezelbachGuilds');
const bz = await import('../packages/brezelbach/src');

const NOON = new Date(2026, 10, 26, 12, 0, 0).getTime();
const MIN = 60_000;
const human = { kind: 'human' as const, name: 'Mia' };
const bot = (level: 'easy' | 'medium' | 'hard') => ({ kind: 'bot' as const, name: 'Computer', level });

function rows(seats: Parameters<typeof rowsFor>[0]['seats'], over: Partial<Parameters<typeof rowsFor>[0]> = {}) {
  return rowsFor({ gameId: 'skat', sessionId: 's1', result: { kind: 'win', winners: [0] }, seats, endedAt: NOON, durationMs: 10 * MIN, ...over });
}

const memoryBook = () =>
  createPassBook({ get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] });

describe('Backzeit am Partieende (#825)', () => {
  beforeEach(() => data.clear());

  it('Gegner: Bot-Stufe, online und Turnier zählen als Menschen, sonst keiner', () => {
    expect(opponentFor(rows([human, bot('hard')])[0]!, [human, bot('hard')])).toBe('hard');
    expect(opponentFor(rows([human, bot('easy'), bot('medium')])[0]!, [human, bot('easy'), bot('medium')])).toBe('medium');
    expect(opponentFor(rows([human])[0]!, [human])).toBe('none');
    const online = rowsFor({ gameId: 'skat', sessionId: 'o', result: { kind: 'win', winners: [0] }, seats: [human, human], endedAt: NOON, durationMs: MIN, online: { yourSeat: 0, tournament: true } });
    expect(opponentFor(online[0]!, [human, human])).toBe('online');
  });

  it('ein Sieg gegen „schwer“ bringt 10 Min. × 1,4 Backzeit, mit Mindestgutschrift am Anfang', () => {
    const seats = [human, bot('hard')];
    const reward = creditBrezelbach(rows(seats), seats, NOON)!;
    expect(reward.seconds).toBe(Math.round(600 * 1.4));
    expect(reward.pretzels).toBeCloseTo((bz.MIN_PRETZELS_PER_MINUTE * reward.seconds) / 60);
    expect(bz.balance(loadBrezelbach())).toBeCloseTo(reward.pretzels);
    expect(bakeNoteFor(reward)).toBe('+14 Min. Backzeit = 70 ✴ · Zunfttag der Wirtsleute');
  });

  it('Formel: Produktion × Backzeit × Ergebnis × Gegner', () => {
    // Dorf mit 100 Brezeln/s
    data.set(BREZELBACH_KEY, JSON.stringify({ version: 1, devices: { alt: { earned: 0, spent: 0, clicks: 0, bought: { 'pretzel-shop': 20 }, lastTick: 0, days: {} } }, credited: [] }));
    const glaze = bz.glazeFactor(bz.sanitizeBrezelbach(JSON.parse(data.get(BREZELBACH_KEY)!)));
    const seats = [human, bot('easy')];
    const reward = creditBrezelbach(rows(seats, { result: { kind: 'win', winners: [1] }, durationMs: 30 * MIN }), seats, NOON)!;
    // Niederlage 0,3 × leicht 0,7 × Obergrenze 20 Min.
    expect(reward.seconds).toBe(Math.round(1200 * 0.3 * 0.7));
    // Der Salzglanz (#881) lässt jeden Stempel 1 % mehr backen.
    expect(reward.pretzels).toBeCloseTo(100 * glaze * reward.seconds, 0);
  });

  it('jede Partie nur einmal, Wiederholungen zählen weniger', () => {
    const seats = [human, bot('medium')];
    const first = creditBrezelbach(rows(seats), seats, NOON)!;
    expect(creditBrezelbach(rows(seats), seats, NOON)!.duplicate).toBe(true);
    expect(bakeNoteFor(creditBrezelbach(rows(seats), seats, NOON))).toBeNull();
    const second = creditBrezelbach(rows(seats, { sessionId: 's2' }), seats, NOON)!;
    expect(second.seconds).toBe(Math.round(first.seconds * 0.8));
  });

  it('die Tagesration: danach ein freundlicher Hinweis statt Gutschrift', () => {
    const seats = [human, bot('hard')];
    let last = null as ReturnType<typeof creditBrezelbach>;
    for (let i = 0; i < 40; i++) last = creditBrezelbach(rows(seats, { sessionId: `t${i}`, gameId: `spiel-${i}` }), seats, NOON);
    expect(bz.secondsOn(loadBrezelbach(), bz.dayKey(NOON))).toBe(bz.DAILY_CAP_SECONDS);
    expect(last!.seconds).toBe(0);
    expect(bakeNoteFor(last)).toMatch(/für heute voll/);
  });

  it('Hot-Seat mit zwei Pässen: jeder bekommt seine Backzeit ins eigene Dorf', () => {
    const book = memoryBook();
    const mia = book.touch({ name: 'Mia', avatar: '🦊', hasCode: true })!;
    const lena = book.createNew({ name: 'Mia', avatar: '🦊', hasCode: true })!;
    book.switchTo(mia, { name: 'Lena', avatar: '🐸', hasCode: false });
    const hot = [{ ...human, passId: mia }, { kind: 'human' as const, name: 'Lena', passId: lena }];
    const mine = creditBrezelbach(rows(hot, { sessionId: 'h1', result: { kind: 'win', winners: [1] } }), hot, NOON)!;
    // Mia (aktiv) hat verloren: 0,3; Lena gewonnen: 1,0 – in ihrem beiseite gelegten Fach.
    expect(mine.seconds).toBe(Math.round(600 * 0.3));
    const stashed = bz.sanitizeBrezelbach(JSON.parse(data.get(`brett-und-blatt:pass:${lena}:${BREZELBACH_KEY}`)!));
    expect(bz.secondsOn(stashed, bz.dayKey(NOON))).toBe(600);
    expect(bz.secondsOn(loadBrezelbach(), bz.dayKey(NOON))).toBe(180);
  });

  it('ein Gast bekommt nichts, Zuschauer und abgebrochene Partien erzeugen keine Zeilen', () => {
    const book = memoryBook();
    book.createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    const seats = [human, bot('hard')];
    expect(creditBrezelbach(rows(seats), seats, NOON)).toBeNull();
    expect(data.get(BREZELBACH_KEY)).toBeUndefined();
    const spectator = rowsFor({ gameId: 'skat', sessionId: 'z', result: { kind: 'win', winners: [0] }, seats: [human, human], endedAt: NOON, durationMs: MIN, online: { yourSeat: null, tournament: false } });
    expect(creditBrezelbach(spectator, [human, human], NOON)).toBeNull();
  });

  it('Zunfttag: das Spiel startet den Zunfttag seiner Rubrik, nicht nach der Tagesration', () => {
    expect(guildForGame('chess')).toBe('miller');
    expect(guildForGame('skat')).toBe('innkeeper');
    expect(guildForGame('bible-quiz')).toBe('monastery');
    expect(guildForGame('color-sorter')).toBe('court');
    expect(guildForGame('gibt-es-nicht')).toBe('innkeeper');
    const seats = [human, bot('medium')];
    const reward = creditBrezelbach(rows(seats, { gameId: 'chess' }), seats, NOON)!;
    expect(reward.guild).toBe('miller');
    expect(bz.guildDayUntil(loadBrezelbach(), 'miller')).toBe(NOON + bz.GUILD_DAY_MS);
    expect(bz.guildDayUntil(loadBrezelbach(), 'innkeeper')).toBe(0);
  });

  it('Lernrunde (#845): ab fünf gewussten Karten, einmal je Runde, Zunft Kloster, Gast nichts', () => {
    expect(creditLearningRound('r1', LEARN_MIN_KNOWN - 1, 10 * MIN, NOON)).toBeNull();
    expect(data.get(BREZELBACH_KEY)).toBeUndefined();
    const reward = creditLearningRound('r1', LEARN_MIN_KNOWN, 10 * MIN, NOON)!;
    expect(reward.seconds).toBe(600);
    expect(reward.guild).toBe('monastery');
    expect(bz.guildDayUntil(loadBrezelbach(), 'monastery')).toBe(NOON + bz.GUILD_DAY_MS);
    // dieselbe Runde noch einmal: nichts
    expect(creditLearningRound('r1', 20, 10 * MIN, NOON)).toEqual(expect.objectContaining({ duplicate: true }));
    const before = bz.balance(loadBrezelbach());
    // eine zweite Runde am selben Tag zählt weniger (wie eine zweite Partie desselben Spiels)
    const second = creditLearningRound('r2', 8, 10 * MIN, NOON)!;
    expect(second.seconds).toBe(Math.round(600 * bz.REPEAT_FACTOR));
    expect(bz.balance(loadBrezelbach())).toBeGreaterThan(before);
    const book = memoryBook();
    book.createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    expect(creditLearningRound('r3', 10, 10 * MIN, NOON)).toBeNull();
  });

  it('Schalter der Leitung (#856): ist Mutschelbach in einer Klasse des Passes abgeschaltet, gibt es keine Backzeit', () => {
    data.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'ABC123', name: 'Klasse 6b' }]));
    const seats = [human, bot('hard')];
    // erlaubt (oder noch unbekannt): wie sonst
    expect(creditBrezelbach(rows(seats, { sessionId: 'k1' }), seats, NOON)).not.toBeNull();
    // abgeschaltet: nichts gebucht, auch keine Lernrunde
    data.set('brett-und-blatt:klassen-schalter', JSON.stringify({ ABC123: false }));
    const before = data.get(BREZELBACH_KEY);
    expect(creditBrezelbach(rows(seats, { sessionId: 'k2' }), seats, NOON)).toBeNull();
    expect(creditLearningRound('k3', 10, 10 * MIN, NOON)).toBeNull();
    expect(data.get(BREZELBACH_KEY)).toBe(before);
    // eine Klasse, die nicht zum Pass gehört, zählt nicht
    data.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'XYZ999', name: 'Andere' }]));
    expect(creditBrezelbach(rows(seats, { sessionId: 'k4' }), seats, NOON)).not.toBeNull();
    // wieder erlaubt
    data.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'ABC123', name: 'Klasse 6b' }]));
    data.set('brett-und-blatt:klassen-schalter', JSON.stringify({ ABC123: true }));
    expect(creditBrezelbach(rows(seats, { sessionId: 'k5' }), seats, NOON)).not.toBeNull();
  });

  it('Klassenziel (#857): die gutgeschriebene Backzeit wird für die Klassen des Passes gemerkt', () => {
    const seats = [human, bot('hard')];
    // ohne Klasse nichts
    creditBrezelbach(rows(seats, { sessionId: 'g1' }), seats, NOON);
    expect(pendingContributions()).toEqual({});
    data.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'ABC123', name: 'Klasse 6b' }, { code: 'GONE99', name: 'Alt', removed: true }]));
    const reward = creditBrezelbach(rows(seats, { sessionId: 'g2' }), seats, NOON)!;
    expect(pendingContributions()).toEqual({ ABC123: reward.seconds + (reward.herald?.seconds ?? 0) });
    // dieselbe Partie noch einmal: nichts dazu
    creditBrezelbach(rows(seats, { sessionId: 'g2' }), seats, NOON);
    expect(Object.values(pendingContributions())[0]).toBe(reward.seconds + (reward.herald?.seconds ?? 0));
    // gesendet: abziehen
    settleContribution('ABC123', reward.seconds + (reward.herald?.seconds ?? 0));
    expect(pendingContributions()).toEqual({});
  });

  it('Spielabend (#867): online zu dritt feiern auch die Wirtsleute, nur lokal gebucht', () => {
    expect(EVENING_MIN_HUMANS).toBe(3);
    const online = (gameId: string, sessionId: string, humans: number, tournament = false) => {
      const seats = Array.from({ length: humans }, () => human);
      return { seats, rows: rowsFor({ gameId, sessionId, result: { kind: 'win', winners: [0] }, seats, endedAt: NOON, durationMs: 10 * MIN, online: { yourSeat: 0, tournament } }) };
    };
    // zu zweit: kein Spielabend
    let o = online('chess', 'e1', 2);
    let reward = creditBrezelbach(o.rows, o.seats, NOON)!;
    expect(reward.evening).toBeUndefined();
    expect(bz.guildDayUntil(loadBrezelbach(), 'innkeeper')).toBe(0);
    // zu dritt: Zunft des Spiels (Müller) und Wirtsleute
    o = online('chess', 'e2', 3);
    reward = creditBrezelbach(o.rows, o.seats, NOON)!;
    expect(reward.guild).toBe('miller');
    expect(reward.evening).toBe(true);
    expect(bz.guildDayUntil(loadBrezelbach(), 'innkeeper')).toBe(NOON + bz.GUILD_DAY_MS);
    expect(bakeNoteFor(reward)).toContain('Zunfttag der Müller und Salzsieder und Spielabend der Wirtsleute');
    // Turnier und lokale Partie mit drei Menschen: nein
    data.clear();
    o = online('chess', 'e3', 4, true);
    expect(creditBrezelbach(o.rows, o.seats, NOON)!.evening).toBeUndefined();
    const local = [human, human, human];
    expect(creditBrezelbach(rows(local, { gameId: 'chess', sessionId: 'e4' }), local, NOON)!.evening).toBeUndefined();
    // eigene Rubrik der Wirtsleute: kein doppelter Bonus
    data.clear();
    o = online('skat', 'e5', 3);
    reward = creditBrezelbach(o.rows, o.seats, NOON)!;
    expect(reward.guild).toBe('innkeeper');
    expect(reward.evening).toBeUndefined();
  });
});

describe('Gießwasser für den Hof aus Partien (#988)', () => {
  beforeEach(() => data.clear());

  it('eine gutgeschriebene Partie füllt die Gießkanne, höchstens bis zur Tagesration', async () => {
    const { loadHof } = await import('../apps/web/src/lib/hofStore');
    const hof = await import('../packages/hof/src');
    expect(hof.waterBalance(loadHof())).toBe(0);
    const seats = [human, bot('hard')];
    creditBrezelbach(rows(seats, { sessionId: 'h1' }), seats, NOON);
    expect(hof.waterBalance(loadHof())).toBe(hof.WATER_PER_GAME);
    for (let i = 2; i < 20; i++) creditBrezelbach(rows(seats, { sessionId: `h${i}` }), seats, NOON + i);
    expect(hof.waterBalance(loadHof())).toBeLessThanOrEqual(hof.WATER_PER_DAY);
    expect(hof.waterBalance(loadHof())).toBeGreaterThan(hof.WATER_PER_GAME);
  });
});
