import { describe, expect, it } from 'vitest';
import { BADGE_MAX, MENU_TOP_LIMIT, badgeFor, badgeText, buildMenu, joinableRooms, menuTarget, newNotices, parsePageMessage, sanitizeRooms, siteFor, SITES, tooltipFor, type RoomInfo } from '../src/core';
import { BRIDGE_FROM_PAGE, passFingerprint } from '../src/names';

const room = (code: string, extra: Partial<RoomInfo> = {}): RoomInfo => ({ code, gameId: 'skat', gameName: 'Skat', gameEmoji: '🃏', totalSeats: 3, filledSeats: 1, ...extra });

describe('Plakette', () => {
  it('passt immer in vier Zeichen', () => {
    for (let e = 0; e < 40; e++) for (const m of [1, 1.23, 4.99, 9.99, 12.3, 99.9, 123, 999]) expect(badgeText(m * 10 ** e).length).toBeLessThanOrEqual(BADGE_MAX);
  });
  it('kürzt verständlich', () => {
    expect(badgeText(0)).toBe('0');
    expect(badgeText(842.7)).toBe('842');
    expect(badgeText(1234)).toBe('1,2k');
    expect(badgeText(1000)).toBe('1k');
    expect(badgeText(12_345)).toBe('12k');
    expect(badgeText(345_678)).toBe('345k');
    expect(badgeText(1_234_567)).toBe('1,2M');
    expect(badgeText(12_000_000_000)).toBe('12Md');
  });
  it('zeigt Neuigkeiten statt Vorrat und Zustände ohne Verbindung', () => {
    expect(badgeFor('ready', 5000, 0)).toBe('5k');
    expect(badgeFor('ready', 5000, 2)).toBe('2');
    expect(badgeFor('unconnected', 5000, 2)).toBe('?');
    expect(badgeFor('blocked', 5000, 0)).toBe('–');
  });
  it('Tooltip nennt die genaue Zahl und die Bedienung', () => {
    const text = tooltipFor('ready', 12_345, 1.5, { board: 2, rooms: 1 });
    expect(text).toContain('12.345 Mutscheln');
    expect(text).toContain('Rechtsklick');
    expect(text).toContain('2 Zettel');
  });
});

describe('Offene Runden und Menü', () => {
  it('prüft die Antwort des Servers', () => {
    expect(sanitizeRooms([room('ABCD'), room('🐻🦊🌈🚀'), { code: 'x' }, room('a b'), null, 'Quatsch']).map((r) => r.code)).toEqual(['ABCD', '🐻🦊🌈🚀']);
    expect(sanitizeRooms({})).toEqual([]);
  });
  it('lässt volle Runden weg', () => {
    expect(joinableRooms([room('ABCD'), room('EFGH', { filledSeats: 3 })]).map((r) => r.code)).toEqual(['ABCD']);
  });
  it('hat höchstens sechs Einträge oben, Runden im Untermenü', () => {
    const many = Array.from({ length: 20 }, (_, i) => room(`R${String(i).padStart(3, '0')}`));
    const menu = buildMenu({ board: 3, rooms: many, notify: true, connected: true });
    expect(menu.filter((m) => !m.parentId).length).toBeLessThanOrEqual(MENU_TOP_LIMIT);
    expect(menu.find((m) => m.id === 'brett')?.title).toContain('3 Zettel');
    expect(menu.some((m) => m.id === 'runden-alle')).toBe(true);
    const ids = menu.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('jeder Eintrag führt irgendwohin', () => {
    const menu = buildMenu({ board: null, rooms: [room('ABCD'), room('TURN', { tournament: true })], notify: false, connected: false });
    for (const item of menu) if (item.enabled !== false) expect(menuTarget(item.id), item.id).not.toBeNull();
    expect(menuTarget('raum:r:ABCD')).toEqual({ path: '/#/raum/ABCD' });
    expect(menuTarget('raum:t:TURN')).toEqual({ path: '/#/turnier/TURN' });
    expect(menuTarget('raum:r:../x')).toBeNull();
    expect(menuTarget('raum:r:🐻🦊🌈🚀')).toEqual({ path: `/#/raum/${encodeURIComponent('🐻🦊🌈🚀')}` });
  });
});

describe('Meldungen', () => {
  const base = { favorites: [] as string[], board: 0, previousBoard: 0, lastBoardNotice: 0, now: 1_000_000_000 };
  it('meldet beim ersten Blick nichts, danach nur Neues', () => {
    const first = newNotices({ ...base, rooms: [room('ABCD')], seen: null, previousBoard: null });
    expect(first.notices).toEqual([]);
    const second = newNotices({ ...base, rooms: [room('ABCD'), room('EFGH')], seen: first.seen });
    expect(second.notices.map((n) => n.id)).toEqual(['raum:r:EFGH']);
    expect(second.notices[0]?.join).toBe(true);
  });
  it('mit Lieblingsspielen nur deren Runden', () => {
    const result = newNotices({ ...base, favorites: ['uno'], rooms: [room('ABCD'), room('EFGH', { gameId: 'uno', gameName: 'Eins!' })], seen: [] });
    expect(result.notices.map((n) => n.id)).toEqual(['raum:r:EFGH']);
  });
  it('Schwarzes Brett höchstens alle zehn Minuten', () => {
    const one = newNotices({ ...base, rooms: [], seen: [], board: 2, previousBoard: 1 });
    expect(one.notices.map((n) => n.id)).toEqual(['brett']);
    const again = newNotices({ ...base, rooms: [], seen: [], board: 3, previousBoard: 2, lastBoardNotice: one.boardNoticeAt, now: base.now + 60_000 });
    expect(again.notices).toEqual([]);
  });
});

describe('Brücke', () => {
  const passKey = 'A'.repeat(43);
  it('nimmt nur wohlgeformte Nachrichten der Seite an', () => {
    expect(parsePageMessage({ source: BRIDGE_FROM_PAGE, type: 'connect', passKey, allowed: true, favorites: ['skat', 'BÖSE', 5] })).toEqual({ type: 'connect', passKey, allowed: true, favorites: ['skat'] });
    expect(parsePageMessage({ source: BRIDGE_FROM_PAGE, type: 'connect', passKey: 'kurz' })).toBeNull();
    expect(parsePageMessage({ source: 'fremd', type: 'disconnect' })).toBeNull();
    expect(parsePageMessage({ source: BRIDGE_FROM_PAGE, type: 'update', allowed: false })).toEqual({ type: 'update', allowed: false, favorites: [] });
  });
  it('kennt nur eingetragene Seiten', () => {
    expect(siteFor('https://spiele.lipponer.de', SITES)?.server).toMatch(/^https:\/\//);
    expect(siteFor('https://boese.example', SITES)).toBeNull();
  });
  it('Fingerabdruck ist stabil und verrät den Schlüssel nicht', async () => {
    const a = await passFingerprint(passKey);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(await passFingerprint(passKey)).toBe(a);
    expect(await passFingerprint('B'.repeat(43))).not.toBe(a);
  });
});
