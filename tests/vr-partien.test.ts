/** Belohnungen aus der VR-Brille (Weg A): Format, Sammeln in der Brille, Übernehmen in den Spielerpass. */
import { ROOM_EMOJIS } from '../packages/online/src/codes';
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import type { GameMessage } from '../packages/online/src/index';
import { randomVrLink, sanitizeVrGames, sanitizeVrGamesPayload, VR_GAMES_MAX, VR_GAMES_TTL_MS, type VrGame } from '../packages/online/src/vr-games';

const data = new Map<string, string>();
const tab = new Map<string, string>();
const storageOf = (map: Map<string, string>) => ({
  getItem: (k: string) => map.get(k) ?? null,
  setItem: (k: string, v: string) => void map.set(k, v),
  removeItem: (k: string) => void map.delete(k),
  key: (i: number) => [...map.keys()][i] ?? null,
  get length() {
    return map.size;
  },
});
vi.stubGlobal('localStorage', storageOf(data));
vi.stubGlobal('window', { localStorage: storageOf(data), sessionStorage: storageOf(tab), dispatchEvent: () => true, addEventListener: () => undefined });
vi.mock('../apps/web/src/lib/playerPass', () => ({ passSyncSoon: () => undefined, offerAccountAfterProgress: () => undefined }));
vi.mock('../apps/web/src/lib/chronikStore', async (original) => ({ ...(await original<object>()), rememberReplay: () => undefined }));

const { bookVrGames, reviewVrGames } = await import('../apps/web/src/lib/vrGames');
const { ensureVrLink, currentVrLink, VR_LINK_KEY } = await import('../apps/web/src/lib/vrLink');
const { mergeVrBooked, loadVrBooked, saveVrBooked } = await import('../apps/web/src/lib/vrBooked');
const { BOOK_KEY } = await import('../apps/web/src/lib/passRecorder');
const { sanitizeBook, totals } = await import('../apps/web/src/lib/partiebuch');
const { DEVICE_ONLY_KEYS, SCOPED_KEYS, passBook } = await import('../apps/web/src/lib/passes');
const { BREZELBACH_KEY } = await import('../apps/web/src/lib/brezelbachStore');
const xr = await import('../apps/xr/src/vr-games');

const NOW = Date.UTC(2026, 11, 25, 12);
const CODE = '🐶🐱🦊⭐';
const game = (over: Partial<VrGame> = {}): VrGame => ({
  sessionId: `${CODE}/1`,
  gameId: 'chess',
  endedAt: NOW - 60_000,
  durationMs: 10 * 60_000,
  seat: 0,
  seats: [
    { kind: 'human', name: 'Mia' },
    { kind: 'human', name: 'Ben' },
  ],
  result: { kind: 'win', winners: [0] },
  ...over,
});
const payload = (games: VrGame[], link = currentVrLink()!) => ({ kind: 'vr-games', v: 1, link, games });
const book = () => sanitizeBook(JSON.parse(data.get(BOOK_KEY) ?? 'null'));
const played = () => totals(book()).played;
const bake = () => data.get(BREZELBACH_KEY);
const take = (games: VrGame[]) => bookVrGames(reviewVrGames(payload(games), NOW), currentVrLink(), NOW);

beforeEach(() => {
  data.clear();
  tab.clear();
  // Die Uhr steht auf NOW: Funktionen, die selbst Date.now() fragen, ließen die Einträge sonst nach sieben Tagen ablaufen.
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Format', () => {
  it('nimmt nur saubere, frische Einträge an', () => {
    expect(sanitizeVrGames([game()], NOW)).toEqual([game()]);
    for (const bad of [
      game({ gameId: 'Chess<x>' }),
      game({ sessionId: 'ABCD/1' }),
      game({ sessionId: CODE }),
      game({ endedAt: NOW - VR_GAMES_TTL_MS - 1 }),
      game({ endedAt: NOW + 2 * 60 * 60_000 }),
      game({ durationMs: -1 }),
      game({ durationMs: Number.NaN }),
      game({ seat: 2 }),
      game({ seats: [{ kind: 'bot', name: 'C' }] }),
      game({ result: { kind: 'win', winners: [7] } }),
    ])
      expect(sanitizeVrGames([bad], NOW), JSON.stringify(bad)).toEqual([]);
    expect(sanitizeVrGames([game({ seats: [{ kind: 'human', name: '<b>'.repeat(40) }, { kind: 'human', name: 'B' }] })], NOW)[0]!.seats[0]!.name.length).toBeLessThanOrEqual(40);
  });

  it('hält höchstens 50 Einträge, je Sitzung einen', () => {
    const many = Array.from({ length: 70 }, (_, i) => game({ sessionId: `${CODE}/${i}`, endedAt: NOW - i }));
    expect(sanitizeVrGames(many, NOW)).toHaveLength(VR_GAMES_MAX);
    expect(sanitizeVrGames([game(), game()], NOW)).toHaveLength(1);
    expect(sanitizeVrGamesPayload({ kind: 'vr-games', v: 1, link: 'kurz', games: [] }, NOW)).toBeNull();
    expect(randomVrLink()).toHaveLength(22);
  });
});

describe('Übernehmen', () => {
  it('gehört zum Pass: die Verbindungsnummer bleibt auf dem Gerät und je Pass getrennt', () => {
    expect(SCOPED_KEYS).toContain(VR_LINK_KEY);
    expect(DEVICE_ONLY_KEYS).toContain(VR_LINK_KEY);
    const link = ensureVrLink()!;
    expect(ensureVrLink()).toBe(link);
    expect(() => reviewVrGames(payload([game()], randomVrLink()), NOW)).toThrow(/nicht zu diesem Pass/);
    const offers = reviewVrGames(payload([game()]), NOW);
    data.delete(VR_LINK_KEY); // anderer Pass aktiv
    expect(bookVrGames(offers, link, NOW)).toBe(0);
    expect(played()).toBe(0);
  });

  it('bucht Partiebuch und Backzeit einmal; zweimal übernehmen ändert nichts', () => {
    ensureVrLink();
    expect(take([game()])).toBe(1);
    expect(played()).toBe(1);
    expect(book().recent[0]).toMatchObject({ id: `${CODE}/1`, mode: 'online', outcome: 'win' });
    expect(bake()).toBeDefined();
    const before = [...data];
    expect(reviewVrGames(payload([game()]), NOW)[0]!.booked).toBe(true);
    expect(take([game()])).toBe(0);
    expect([...data]).toEqual(before);
  });

  it('bucht nach dem Abgleich zweier Geräte nicht noch einmal', () => {
    ensureVrLink();
    saveVrBooked(mergeVrBooked(loadVrBooked(), [{ id: `${CODE}/1`, at: NOW }]));
    expect(take([game()])).toBe(0);
    expect(played()).toBe(0);
    expect(mergeVrBooked([{ id: 'a', at: 5 }], [{ id: 'a', at: 3 }, { id: 'b', at: 4 }])).toEqual([{ id: 'b', at: 4 }, { id: 'a', at: 3 }]);
  });

  it('erkennt schon im Partiebuch stehende Partien (Kennung mit Emojis)', () => {
    ensureVrLink();
    // Stand wie nach einem früheren Besuch: Die Partie steht nur im Partiebuch.
    const earlier = `${CODE}/31`;
    data.set(BOOK_KEY, JSON.stringify({ recent: [{ id: earlier, gameId: 'chess', endedAt: NOW, mode: 'online', outcome: 'win', seats: [] }] }));
    expect(sanitizeBook(JSON.parse(data.get(BOOK_KEY)!)).recent).toHaveLength(1);
    expect(reviewVrGames(payload([game({ sessionId: earlier })]), NOW)[0]!.booked).toBe(true);
  });

  it('gibt nach dem Aufgeben nichts und zählt abgebrochene Serien nicht', () => {
    ensureVrLink();
    expect(take([game({ sessionId: `${CODE}/21`, resigned: true, result: { kind: 'win', winners: [1], reason: 'resign' } })])).toBe(1);
    expect(book().recent[0]!.outcome).toBe('loss');
    expect(bake()).toBeUndefined();
    expect(take([game({ sessionId: `${CODE}/22`, gameId: 'skat', roundsDone: 0, result: { kind: 'win', winners: [1], reason: 'resign' } })])).toBe(0);
    expect(played()).toBe(1);
  });

  it('gibt Gästen nichts', () => {
    expect(passBook.createNew({ name: 'Mia', avatar: '🙂', hasCode: false }, { guest: true })).not.toBeNull();
    expect(passBook.activeIsGuest()).toBe(true);
    ensureVrLink();
    expect(() => reviewVrGames(payload([game()]), NOW)).toThrow(/Gäste/);
    expect(bookVrGames([{ game: game(), booked: false }], currentVrLink(), NOW)).toBe(0);
    expect(played()).toBe(0);
  });
});

describe('Sammeln in der Brille', () => {
  const message = (over: Partial<GameMessage> = {}) => ({ type: 'game', gameId: 'tic-tac-toe', round: 1, yourSeat: 0, seats: [{ kind: 'human', name: 'Mia', memberId: 'a' }, { kind: 'bot', name: 'C', level: 'easy', memberId: null }], result: null, view: {}, ...over }) as unknown as GameMessage;
  const over = { result: { kind: 'draw' as const } };
  const link = 'A'.repeat(22);

  it('legt nur ab, was hier lief und dann endete', () => {
    const running = xr.watchGame(null, CODE, message(), false, NOW - 5000);
    const done = xr.watchGame(running.watch, CODE, message(over), false, NOW);
    expect(done.entry).toMatchObject({ sessionId: `${CODE}/1`, seat: 0, durationMs: 5000 });
    expect(xr.watchGame(done.watch, CODE, message(over), false, NOW).entry).toBeNull();
    // Neu geladen in einem beendeten Raum: kein Eintrag.
    expect(xr.watchGame(null, CODE, message(over), false, NOW).entry).toBeNull();
    // Zuschauer.
    const watching = xr.watchGame(null, CODE, message({ yourSeat: null }), false, NOW);
    expect(xr.watchGame(watching.watch, CODE, message({ yourSeat: null, ...over }), false, NOW).entry).toBeNull();
  });

  it('merkt Aufgeben, Obergrenze, Ablauf und die Nummer', () => {
    xr.markVrResigned(`${CODE}/1`);
    const running = xr.watchGame(null, CODE, message(), false, NOW);
    const entry = xr.watchGame(running.watch, CODE, message(over), false, NOW).entry!;
    xr.recordVrGame(link, entry, NOW);
    xr.recordVrGame(link, entry, NOW);
    expect(xr.loadVrGames(NOW)).toEqual([{ ...entry, resigned: true }]);
    expect(xr.loadVrGames(NOW + VR_GAMES_TTL_MS + 1)).toEqual([]);
    for (let i = 2; i < 70; i++) xr.recordVrGame(link, { ...entry, sessionId: `${CODE}/${i}`, endedAt: NOW + i }, NOW + 100);
    expect(xr.loadVrGames(NOW + 100)).toHaveLength(VR_GAMES_MAX);
    // `otherLinkCount` liest die echte Uhr: Ohne sie zu stellen, wären die Einträge sieben Tage nach `NOW` abgelaufen.
    vi.useFakeTimers({ toFake: ['Date'], now: NOW + 100 });
    expect(xr.otherLinkCount('B'.repeat(22))).toBeGreaterThan(0);
    expect(xr.otherLinkCount(link)).toBe(0);
    vi.useRealTimers();
  });
});

it('Online-Kennungen mit jedem Emoji des Raumcodes bleiben in der Chronik erhalten', () => {
  for (const emoji of ROOM_EMOJIS) expect(/^[\w.:/\p{Extended_Pictographic}-]{1,80}$/u.test(`${emoji}/1`), emoji).toBe(true);
});
