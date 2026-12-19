import { describe, expect, it } from 'vitest';
import { makeRedeemCode, parseRedeemCode } from '@brett-und-blatt/online';
import { askMailbox, cardLink, CARD_SEARCH_MS, mergeNotes, newMailboxKey, NOTES_KEEP_MAX, reportDue, REPORT_MAX_MS, REPORT_MIN_FIGURE_MS, REPORT_MIN_MS, sanitizeCardSearch, sanitizeLastReport, sanitizeLink, sanitizeNotes, shouldSearchCard } from '../src/lib/mailboxCore';
import { addMissionReward, markMissionRewardsSeen, MISSION_REWARDS_MAX, sanitizeMissionRewards, unseenSummary, type MissionReward } from '../src/lib/missionRewards';
import { addPending, sanitizePending } from '../src/lib/voucherCore';
import { parseRoute, paths } from '../src/lib/router';
import { connectMessage } from '../src/console/brezelbach/ConsoleConnect';

// Nur ein Testschlüssel – kein echter Schlüssel gehört ins Repo.
const TEST_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const BOX = '0123456789abcdef0123456789abcdef';
const DEVICE = 'd'.repeat(32);

function fakeFetch(answer: { status: number; json: unknown } | 'offline', seen: { url?: string; body?: unknown } = {}) {
  return (async (url: string, init: RequestInit) => {
    seen.url = url;
    seen.body = JSON.parse(String(init.body));
    if (answer === 'offline') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(answer.json), { status: answer.status });
  }) as typeof fetch;
}

describe('Briefkasten: Route', () => {
  it('liest den Verbinde-Link', () => {
    expect(parseRoute(paths.connect(BOX).slice(1))).toEqual({ name: 'connect', id: BOX });
    expect(parseRoute('/verbinden')).toEqual({ name: 'connect', id: '' });
  });
});

describe('Briefkasten: Verbindung und Server', () => {
  it('liest gespeicherte Verbindungen', () => {
    expect(sanitizeLink({ id: BOX, key: DEVICE, since: 5 })).toEqual({ id: BOX, key: DEVICE, since: 5 });
    expect(sanitizeLink({ id: 'kurz', key: DEVICE })).toBeNull();
    expect(sanitizeLink({ id: BOX, key: 'x' })).toBeNull();
    expect(sanitizeLink(null)).toBeNull();
    expect(newMailboxKey()).toMatch(/^[0-9a-f]{32}$/);
  });

  it('schickt den Geräte-Schlüssel und nimmt nur Codes in der richtigen Form an', async () => {
    const code = await makeRedeemCode(TEST_KEY, 15, '0123456789abcdef');
    const seen: { url?: string; body?: unknown } = {};
    const answer = await askMailbox('https://server.invalid/', BOX, 'abholen', DEVICE, fakeFetch({ status: 200, json: { ok: true, codes: [code, 'Müll', 42] } }, seen));
    expect(answer).toEqual({ kind: 'ok', again: false, codes: [code], notes: [], quests: [], confirmed: [], settings: {} });
    expect(seen).toEqual({ url: `https://server.invalid/briefkasten/${BOX}/abholen`, body: { schluessel: DEVICE } });
  });

  it('deutet Fehler', async () => {
    const cases: [unknown, string][] = [
      [{ ok: false, error: 'bound' }, 'bound'],
      [{ ok: false, error: 'key' }, 'key'],
      [{ ok: false, error: 'none' }, 'none'],
      [{ ok: false, error: 'aus' }, 'off'],
      [{ ok: false, error: 'rate' }, 'rate'],
      [{ ok: false, error: 'origin' }, 'offline'],
      ['kaputt', 'offline'],
    ];
    for (const [json, kind] of cases) expect((await askMailbox('https://s.invalid', BOX, 'binden', DEVICE, fakeFetch({ status: 400, json }))).kind).toBe(kind);
    expect((await askMailbox('https://s.invalid', BOX, 'binden', DEVICE, fakeFetch('offline'))).kind).toBe('offline');
    expect((await askMailbox(null, BOX, 'binden', DEVICE, fakeFetch('offline'))).kind).toBe('offline');
  });

  it('merkt sich, dass ein Gutschein aus dem Briefkasten kam', async () => {
    const code = parseRedeemCode(await makeRedeemCode(TEST_KEY, 15, '0123456789abcdef'))!;
    const { list } = addPending([], code, 'c'.repeat(32), 1, true);
    expect(list[0]?.box).toBe(true);
    expect(sanitizePending(JSON.parse(JSON.stringify(list)))[0]?.box).toBe(true);
    expect(addPending([], code, 'c'.repeat(32), 1).entry.box).toBeUndefined();
  });

  it('hat für jedes Ergebnis eine kindgerechte Meldung', () => {
    for (const kind of ['connected', 'already', 'bound', 'other', 'offline', 'off', 'rate', 'guest', 'class'] as const) {
      expect(connectMessage({ kind }).title.length).toBeGreaterThan(3);
    }
  });
});

describe('Belohnungen für Missionen', () => {
  const entry = (n: number, seen = false): MissionReward => ({ id: n.toString(16).padStart(16, '0'), minutes: 15, pretzels: 100 * n, at: n, seen });

  it('nimmt jede Kennung einmal auf und behält die letzten', () => {
    let list: MissionReward[] = [];
    for (let i = 1; i <= MISSION_REWARDS_MAX + 3; i++) list = addMissionReward(list, entry(i));
    expect(list).toHaveLength(MISSION_REWARDS_MAX);
    expect(list[0]?.id).toBe(entry(4).id);
    expect(addMissionReward(list, entry(10))).toHaveLength(MISSION_REWARDS_MAX);
  });

  it('zählt Ungesehenes zusammen und markiert es als gesehen', () => {
    const list = [entry(1, true), entry(2), entry(3)];
    expect(unseenSummary(list)).toEqual({ ids: [entry(2).id, entry(3).id], minutes: 30, pretzels: 500, count: 2 });
    expect(unseenSummary(markMissionRewardsSeen(list, [entry(2).id])).count).toBe(1);
  });

  it('liest Gespeichertes robust', () => {
    expect(sanitizeMissionRewards([entry(1), { id: 'x' }, entry(1), { ...entry(2), box: true }, null])).toEqual([entry(1), { ...entry(2), box: true }]);
    expect(sanitizeMissionRewards('kaputt')).toEqual([]);
  });
});

describe('Briefkasten aus der Rettungskarte', () => {
  const CARD = '431f9e3c41b543bdbaaffbdbe5475bdd4a73579b';

  it('rechnet aus dem Rettungscode dieselbe Verbindung wie Familienrat und Server', async () => {
    expect(await cardLink('ABCD2345EFGH6789', 7)).toEqual({ id: CARD, key: '7547a7b87c88e067fe0d0ce7a81dd076', since: 7 });
    expect(sanitizeLink({ id: CARD, key: DEVICE, since: 1 })).toEqual({ id: CARD, key: DEVICE, since: 1 });
    expect(sanitizeLink({ id: `${CARD}0`, key: DEVICE })).toBeNull();
  });

  it('sieht höchstens alle 30 Minuten nach, bei neuer Karte sofort, nach „lösen“ nie', () => {
    const search = sanitizeCardSearch({ id: CARD, checked: 1000, off: 'kaputt' });
    expect(search).toEqual({ id: CARD, checked: 1000 });
    expect(shouldSearchCard(search, CARD, 1000 + CARD_SEARCH_MS - 1)).toBe(false);
    expect(shouldSearchCard(search, CARD, 1000 + CARD_SEARCH_MS)).toBe(true);
    expect(shouldSearchCard(search, 'b'.repeat(40), 1001)).toBe(true);
    expect(shouldSearchCard({ ...search, off: CARD }, CARD, 1e12)).toBe(false);
    expect(shouldSearchCard(sanitizeCardSearch(null), CARD, 5)).toBe(true);
  });
});

describe('Lob, Passbild und Dorfstand in der App (#1575–#1578)', () => {
  const note = (id: string, at: number, extra: Record<string, unknown> = {}) => ({ id: id.repeat(16).slice(0, 16), text: 'Toll!', stempel: 'stern', at, ...extra });

  it('liest Lobe aus der Antwort und lässt Unbrauchbares weg', async () => {
    const answer = await askMailbox('https://s.invalid', BOX, 'abholen', DEVICE, fakeFetch({ status: 200, json: { ok: true, codes: [], lob: [note('a', 5), note('b', 6, { stempel: 'totenkopf' }), { id: 'x' }, note('a', 7)] } }));
    expect(answer).toEqual({ kind: 'ok', again: false, codes: [], notes: [{ id: 'a'.repeat(16), text: 'Toll!', stamp: 'stern', at: 5 }], quests: [], confirmed: [], settings: {} });
    expect(sanitizeNotes([note('c', 1, { text: '', stempel: '' })])).toEqual([]);
  });

  it('vereint Lobe nach Kennung, die neuesten zuerst, höchstens 200', () => {
    const one = sanitizeNotes([note('a', 1)]);
    const { list, fresh } = mergeNotes(one, sanitizeNotes([note('a', 1), note('b', 9)]));
    expect(fresh.map((n) => n.id[0])).toEqual(['b']);
    expect(list.map((n) => n.id[0])).toEqual(['b', 'a']);
    const many = Array.from({ length: NOTES_KEEP_MAX + 5 }, (_, i) => ({ id: i.toString(16).padStart(16, '0'), text: 'x', stamp: '', at: i }));
    expect(mergeNotes([], many).list).toHaveLength(NOTES_KEEP_MAX);
  });

  it('meldet ein neues Passbild sofort, einen geänderten Dorfstand höchstens alle 5 Minuten, sonst alle 30', () => {
    const now = { avatar: '🦒', pretzels: 100.7, perMinute: 2.04 };
    expect(reportDue(null, BOX, now, 1000)).toEqual({ bild: '🦒', dorf: { brezeln: 100, proMinute: 2 } });
    const last = sanitizeLastReport({ box: BOX, avatar: '🦒', pretzels: 100, perMinute: 2, at: 1000 });
    expect(reportDue(last, BOX, now, 2000)).toBeNull();
    expect(reportDue(last, BOX, { ...now, avatar: '🦁' }, 2000)).not.toBeNull();
    expect(reportDue(last, BOX, { ...now, pretzels: 500 }, 1000 + REPORT_MIN_MS - 1)).toBeNull();
    expect(reportDue(last, BOX, { ...now, pretzels: 500 }, 1000 + REPORT_MIN_MS)).not.toBeNull();
    expect(reportDue(last, BOX, now, 1000 + REPORT_MAX_MS)).not.toBeNull();
    expect(reportDue(last, 'cd'.repeat(16), now, 2000)).not.toBeNull();
    expect(reportDue(null, BOX, { avatar: null, pretzels: null, perMinute: null }, 1)).toBeNull();
    expect(reportDue(null, BOX, { avatar: null, figure: 'kaputt', pretzels: null, perMinute: null }, 1)).toBeNull();
    expect(sanitizeLastReport({ box: BOX })).toBeNull();
  });

  it('meldet ein geändertes Tieraussehen frühestens nach einer Minute, ein neues Passbild sofort', () => {
    const figure = 'tier:fuchs;fell:3;hut:krone-2';
    const now = { avatar: '🦒', figure, pretzels: 100, perMinute: 2 };
    expect(reportDue(null, BOX, now, 1000)).toEqual({ bild: '🦒', figur: figure, dorf: { brezeln: 100, proMinute: 2 } });
    const last = sanitizeLastReport({ box: BOX, avatar: '🦒', figure, pretzels: 100, perMinute: 2, at: 1000 });
    expect(last?.figure).toBe(figure);
    expect(reportDue(last, BOX, now, 2000)).toBeNull();
    const neu = { ...now, figure: 'tier:fuchs;fell:4' };
    expect(reportDue(last, BOX, neu, 1000 + REPORT_MIN_FIGURE_MS - 1)).toBeNull();
    expect(reportDue(last, BOX, neu, 1000 + REPORT_MIN_FIGURE_MS)).toMatchObject({ figur: 'tier:fuchs;fell:4' });
    expect(reportDue(last, BOX, { ...neu, avatar: '🦁' }, 2000)).not.toBeNull();
    expect(sanitizeLastReport({ box: BOX, at: 1, figure: '<b>' })).toEqual({ box: BOX, at: 1 });
  });
});
