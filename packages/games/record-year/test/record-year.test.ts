/// <reference types="vite/client" />
import { Rng } from '@brett-und-blatt/engine';
import bridgeSource from '../../../../apps/web/public/spotify/bruecke.js?raw';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test, vi } from 'vitest';
import jsQR from '../../../../apps/web/node_modules/jsqr';
import { encode } from 'uqr';
import { CARD_MM, cardsHtml, cardsHtmlInOrder, clampOffset, shuffleForPrint, layoutSheets, MAX_OFFSET_MM, rulesAndTokensHtml, testSheetHtml, TOKEN_COUNT } from '../src/print';
import { chosenDevice, deviceChoices, saveDevice, showsTitle, type PlaybackDevice } from '../src/ui/devices';
import { cardPath, DEMO_DECK, describeGap, trackFromQr, trackIdFromPath, editionYear, fitsGap, gameModule, parseDeck, serializeDeck, songKey, startTokens, withEditionYears, type DeckSong, type RecordMove, type RecordState } from '../src';

const PLAYLIST: DeckSong[] = Array.from({ length: 30 }, (_, i) => ({ u: `spotify:track:${String(i).padStart(22, '0')}`, t: `Lied ${i}`, a: `Band ${i}`, y: 1960 + i * 2 }));

describe('record-year: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 40, seatCounts: [1, 3, 8] })) test(check.name, check.run, 120_000);
});

describe('record-year: allgemeine Prüfungen mit Spotify-Playlist', () => {
  const withPlaylist = { ...gameModule, setup: (seats: number, options: Record<string, string>, seed: string) => gameModule.setup(seats, { ...options, deck: serializeDeck(PLAYLIST) }, seed) };
  for (const check of gameContractChecks(withPlaylist, { randomGames: 24 })) test(check.name, check.run, 120_000);
});

describe('record-year: Deck', () => {
  it('nimmt ohne gültige Playlist das Probedeck', () => {
    expect(parseDeck(undefined)).toBe(DEMO_DECK);
    expect(parseDeck('probe')).toBe(DEMO_DECK);
    expect(parseDeck('kein json')).toBe(DEMO_DECK);
    expect(parseDeck(JSON.stringify([PLAYLIST[0]]))).toBe(DEMO_DECK);
    expect(parseDeck(JSON.stringify([{ u: 'https://böse', t: 'x', a: 'y', y: 1990 }, PLAYLIST[0]]))).toBe(DEMO_DECK);
    expect(parseDeck(serializeDeck(PLAYLIST))).toEqual(PLAYLIST);
  });

  it('die verborgene Option nimmt eine ganze Playlist an', () => {
    const big = serializeDeck(Array.from({ length: 500 }, (_, i) => ({ ...PLAYLIST[0]!, t: `Lied ${i} mit einem recht langen Titel`, a: 'Interpret mit Namen' })));
    const spec = gameModule.options.find((o) => o.id === 'deck')!;
    expect(spec.hidden).toBe(true);
    expect(big.length).toBeLessThan(spec.maxLength!);
    expect(new RegExp(`^(?:${spec.pattern})$`).test(big)).toBe(true);
  });
});

describe('record-year: recherchierte Jahre', () => {
  it('ersetzt nur bei bekannten Liedern das Albumjahr', () => {
    const [known, other] = [PLAYLIST[0]!, PLAYLIST[1]!];
    const years = { [songKey(known.u)]: 1951 };
    expect(withEditionYears([known, other], years).map((song) => song.y)).toEqual([1951, other.y]);
    expect(editionYear(other.u, years)).toBeNull();
    expect(editionYear(other.u)).toBeNull();
  });

  it('die Tabelle von Edition 1 enthält nur Fingerabdrücke und plausible Jahre', async () => {
    const { EDITION1_YEARS } = await import('../src/edition1-years');
    const entries = Object.entries(EDITION1_YEARS);
    expect(entries.length).toBeGreaterThanOrEqual(475);
    expect(entries.every(([key, year]) => /^[0-9a-z]{1,11}$/.test(key) && year >= 1950 && year <= 2026)).toBe(true);
  });
});

const deck = serializeDeck(PLAYLIST);
const start = (seats: number, options: Record<string, string> = {}) => gameModule.setup(seats, { deck, ...options }, 'regeln');
const apply = (state: RecordState, seat: number, move: RecordMove) => gameModule.applyMove(state, seat, move).state;
/** Eine richtige bzw. falsche Lücke in der Reihe der Partei am Zug. */
const gapFor = (state: RecordState, right: boolean) => {
  const line = state.lines[state.parties[state.turn]!]!;
  return [...Array(line.length + 1).keys()].find((gap) => fitsGap(line, gap, state.current.card!.y) === right)!;
};

describe('record-year: Regeln', () => {
  const band = [1970, 1984, 1990].map((y) => ({ y, t: String(y), a: '' }));

  it('prüft die Lücke, gleiche Jahre passen auf beide Seiten', () => {
    expect(fitsGap(band, 0, 1960)).toBe(true);
    expect(fitsGap(band, 0, 1975)).toBe(false);
    expect(fitsGap(band, 1, 1984)).toBe(true);
    expect(fitsGap(band, 2, 1984)).toBe(true);
    expect(describeGap(band, 0)).toBe('Lücke 1: vor 1970');
    expect(describeGap(band, 2)).toBe('Lücke 3: zwischen 1984 und 1990');
    expect(describeGap(band, 3)).toBe('Lücke 4: nach 1990');
  });

  it('beginnt mit einem Lied je Partei und den Marken der Stufe', () => {
    const state = start(3);
    expect(state.lines.map((line) => line.length)).toEqual([1, 1, 1]);
    expect(state.tokens).toEqual([2, 2, 2]);
    expect(start(4, { mode: 'teams' }).parties).toEqual([0, 1, 0, 1]);
    expect(start(4, { mode: 'coop' }).lines).toHaveLength(1);
    expect(startTokens('single', 'pro')).toBe(5);
    expect(startTokens('single', 'expert')).toBe(3);
    expect(startTokens('coop', 'original')).toBe(5);
  });

  it('verbirgt das laufende Lied und den Stapel', () => {
    const state = start(2);
    const view = gameModule.playerView(state, 0);
    expect(view.current.card).toBeNull();
    expect(JSON.stringify(view)).not.toContain(`"${state.current.card!.t}"`);
    expect(JSON.stringify(view)).not.toContain('spotify:track');
    expect(view).not.toHaveProperty('pile');
  });

  it('richtig gelegt bleibt liegen, die Ansage bringt eine Marke', () => {
    let state = start(2);
    const title = state.current.card!.t;
    state = apply(state, 0, { type: 'place', gap: gapFor(state, true) });
    expect(state.phase).toBe('challenge');
    state = apply(state, 1, { type: 'pass' });
    expect(state.phase).toBe('judge');
    state = apply(state, 0, { type: 'judge', named: true });
    expect(state.lines[0]!.map((card) => card.t)).toContain(title);
    expect(state.tokens).toEqual([3, 2]);
    state = apply(state, 1, { type: 'next' });
    expect(state.turn).toBe(1);
    expect(state.phase).toBe('place');
  });

  it('wer mit seinem Einwurf richtig liegt, bekommt das falsch gelegte Lied', () => {
    let state = start(3);
    const title = state.current.card!.t;
    const wrong = gapFor(state, false);
    const right = gapFor(state, true);
    state = apply(state, 0, { type: 'place', gap: wrong });
    expect(() => apply(state, 1, { type: 'call', gap: wrong })).toThrow();
    // Bei einem Startlied gibt es nur noch eine freie Lücke: Danach wird niemand mehr gefragt.
    state = apply(state, 1, { type: 'call', gap: right });
    expect(state.phase).toBe('judge');
    state = apply(state, 0, { type: 'judge', named: false });
    expect(state.lines[0]).toHaveLength(1);
    expect(state.lines[1]!.map((card) => card.t)).toContain(title);
    expect(state.tokens).toEqual([2, 1, 2]);
  });

  it('Überspringen und Kaufen kosten Marken', () => {
    let state = start(2);
    const before = state.current.song;
    state = apply(state, 0, { type: 'skip' });
    expect(state.current.song).not.toBe(before);
    expect(state.tokens[0]).toBe(1);
    expect(() => apply(state, 0, { type: 'buy' })).toThrow();
    state = apply({ ...state, tokens: [3, 2] }, 0, { type: 'buy' });
    expect(state.lines[0]).toHaveLength(2);
    expect(state.tokens[0]).toBe(0);
    expect(state.phase).toBe('place');
  });

  it('Profi: ohne richtige Ansage bleibt auch richtig Gelegtes nicht liegen', () => {
    let state = start(1, { level: 'pro' });
    state = apply(state, 0, { type: 'place', gap: gapFor(state, true) });
    state = apply(state, 0, { type: 'judge', named: false });
    expect(state.lines[0]).toHaveLength(1);
    expect(state.tokens[0]).toBe(5);
  });

  it('wer die Zielzahl erreicht, gewinnt – im Team beide Plätze', () => {
    let state = start(4, { mode: 'teams', target: '5' });
    state = { ...state, lines: [PLAYLIST.slice(0, 4).map(({ y, t, a }) => ({ y, t, a })), state.lines[1]!] };
    state = apply(state, 0, { type: 'place', gap: gapFor(state, true) });
    state = apply(state, 1, { type: 'pass' });
    state = apply(state, 0, { type: 'judge', named: false });
    expect(gameModule.result(state)).toMatchObject({ kind: 'win', winners: [0, 2] });
  });

  it('gemeinsam kostet ein Fehler eine Marke, ohne Marke ist verloren', () => {
    let state = start(2, { mode: 'coop' });
    state = apply(state, 0, { type: 'place', gap: gapFor(state, false) });
    // Mit vollen Marken gibt es nichts anzusagen: Es wird sofort verteilt.
    expect(state.phase).toBe('reveal');
    expect(state.tokens).toEqual([4]);
    state = apply(state, 1, { type: 'next' });
    state = apply({ ...state, tokens: [0] }, 1, { type: 'place', gap: gapFor(state, false) });
    expect(state.phase).toBe('judge');
    state = apply(state, 1, { type: 'judge', named: false });
    expect(gameModule.result(state)?.kind).toBe('loss');
  });

  it('im Probedeck kennt der schwere Bot die Jahre', () => {
    const state = gameModule.setup(1, {}, 'probe');
    const view = gameModule.playerView(state, 0);
    const move = gameModule.bots[0]!.chooseMove({ module: gameModule, view, seat: 0, level: 'hard', rng: Rng.fromSeed('b'), timeBudgetMs: 10, now: () => 0 });
    expect(move.type).toBe('place');
    if (move.type === 'place') expect(fitsGap(state.lines[0]!, move.gap, state.current.card!.y)).toBe(true);
  });
});

describe('record-year: Spotify-Brücke', () => {
  it('Spiel und Brücke verlangen dieselben Berechtigungen, darunter die des Web Playback SDK', async () => {
    const { SCOPES } = await import('../src/ui/spotify');
    const source = bridgeSource;
    const bridge = JSON.parse(/var SCOPES = (\[[^\]]*\])/.exec(source)![1]!.replace(/'/g, '"')) as string[];
    expect(bridge).toEqual(SCOPES);
    for (const scope of ['streaming', 'user-read-email', 'user-read-private']) expect(SCOPES).toContain(scope);
  });
});

describe('record-year: Wiedergabe auf einem Spotify-Gerät (#1112, D1)', () => {
  const speaker: PlaybackDevice = { id: 'lautsprecher-1', name: 'Wohnzimmer', type: 'Speaker' };
  const phone: PlaybackDevice = { id: 'handy-1', name: 'Pixel', type: 'Smartphone' };

  it('bietet Browser, gefundene Geräte und das gespeicherte an', () => {
    expect(deviceChoices([], null)).toEqual([{ value: '', label: 'Dieser Browser' }]);
    expect(deviceChoices([speaker], null).map((c) => c.label)).toEqual(['Dieser Browser', 'Wohnzimmer (Lautsprecher)']);
    expect(deviceChoices([speaker], phone).map((c) => c.value)).toEqual(['', 'lautsprecher-1', 'handy-1']);
    expect(deviceChoices([speaker], phone)[2]!.label).toContain('zuletzt gewählt');
    expect(deviceChoices([speaker], speaker)).toHaveLength(2);
  });

  it('warnt nur bei Handy und Tablet, dass der Titel sichtbar ist', () => {
    expect(showsTitle(phone)).toBe(true);
    expect(showsTitle({ ...phone, type: 'Tablet' })).toBe(true);
    expect(showsTitle(speaker)).toBe(false);
    expect(showsTitle(null)).toBe(false);
  });

  it('speichert die Wahl und verwirft Unsinn', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    try {
      expect(chosenDevice()).toBeNull();
      saveDevice(speaker);
      expect(chosenDevice()).toEqual(speaker);
      saveDevice(null);
      expect(chosenDevice()).toBeNull();
      store.set('bub-plattenjahr:geraet', '{"id":"","name":"x","type":"y"}');
      expect(chosenDevice()).toBeNull();
      store.set('bub-plattenjahr:geraet', 'kaputt');
      expect(chosenDevice()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  /** Führt die Brücke mit nachgebautem Browser aus und gibt einen Befehlsgeber und die Spotify-Aufrufe zurück. */
  function fakeBridge() {
    const calls: { url: string; method: string; body: unknown }[] = [];
    const replies: { id: number; ok: boolean; error: string | null }[] = [];
    const storage = new Map([['bub-spotify:client', 'a'.repeat(32)], ['bub-spotify:token', JSON.stringify({ access: 'x', refresh: 'y', scope: (JSON.parse(/var SCOPES = (\[[^\]]*\])/.exec(bridgeSource as string)![1]!.replace(/'/g, '"')) as string[]).join(' '), expires: Date.now() + 3_600_000 })]]);
    let onMessage: ((event: { origin: string; source: unknown; data: unknown }) => void) | null = null;
    let status = 204;
    const parent = { postMessage: (msg: { id?: number; ok: boolean; error: string | null }) => void (msg.id && replies.push({ id: msg.id, ok: msg.ok, error: msg.error })) };
    const win = { addEventListener: (type: string, fn: typeof onMessage) => void (type === 'message' && (onMessage = fn)) };
    const fetchFake = (url: string, init: { method?: string; body?: string }) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null });
      return Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(status < 300 ? '' : '{"error":{"message":"Device not found"}}') });
    };
    const location = { href: 'https://spiele.lipponer.de/spotify/index.html', search: '', origin: 'https://spiele.lipponer.de' };
    const localStorageFake = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) };
    new Function('window', 'parent', 'location', 'document', 'localStorage', 'fetch', bridgeSource as string)(win, parent, location, { getElementById: () => null }, localStorageFake, fetchFake);
    let id = 0;
    const send = async (cmd: string, args: Record<string, unknown>) => {
      const mine = ++id;
      onMessage!({ origin: location.origin, source: parent, data: { bub: 'spotify', id: mine, cmd, args } });
      await vi.waitFor(() => expect(replies.some((r) => r.id === mine)).toBe(true));
      return replies.find((r) => r.id === mine)!;
    };
    return { send, calls, fail: (code: number) => void (status = code) };
  }

  it('spielt, pausiert und setzt fort auf dem gewählten Gerät', async () => {
    const bridge = fakeBridge();
    const uri = `spotify:track:${'1'.repeat(22)}`;
    expect((await bridge.send('play', { uri, positionMs: 42_000, device: 'lautsprecher-1' })).ok).toBe(true);
    expect((await bridge.send('pause', { device: 'lautsprecher-1' })).ok).toBe(true);
    expect((await bridge.send('resume', { device: 'lautsprecher-1' })).ok).toBe(true);
    expect(bridge.calls).toEqual([
      { url: 'https://api.spotify.com/v1/me/player/play?device_id=lautsprecher-1', method: 'PUT', body: { uris: [uri], position_ms: 42_000 } },
      { url: 'https://api.spotify.com/v1/me/player/pause?device_id=lautsprecher-1', method: 'PUT', body: null },
      { url: 'https://api.spotify.com/v1/me/player/play?device_id=lautsprecher-1', method: 'PUT', body: null },
    ]);
  });

  it('erklärt ein unerreichbares Gerät verständlich', async () => {
    const bridge = fakeBridge();
    bridge.fail(404);
    const reply = await bridge.send('play', { uri: `spotify:track:${'2'.repeat(22)}`, positionMs: 0, device: 'weg' });
    expect(reply.ok).toBe(false);
    expect(reply.error).toContain('nicht erreichbar');
  });

  it('pausiert ohne Gerät nur den Browser-Abspieler (keine Anfrage an Spotify)', async () => {
    const bridge = fakeBridge();
    expect((await bridge.send('pause', {})).ok).toBe(true);
    expect(bridge.calls).toEqual([]);
  });
});

describe('record-year: Kartenlinks für Druck und Scanner (#1112, D2)', () => {
  const id = 'A'.repeat(11) + 'b'.repeat(11);
  const uri = `spotify:track:${id}`;

  it('baut den Pfad einer Karte nur aus gültigen URIs', () => {
    expect(cardPath(uri)).toBe(`#/plattenjahr/k/${id}`);
    expect(cardPath('spotify:album:' + id)).toBeNull();
    expect(cardPath('spotify:track:kurz')).toBeNull();
  });

  it('liest eigene Kartenlinks, Spotify-Links und URIs', () => {
    expect(trackFromQr(`https://spiele.lipponer.de/#/plattenjahr/k/${id}`)).toBe(uri);
    expect(trackFromQr(`http://127.0.0.1:5173/#/plattenjahr/k/${id}`)).toBe(uri);
    expect(trackFromQr(`https://open.spotify.com/track/${id}?si=abc`)).toBe(uri);
    expect(trackFromQr(`https://open.spotify.com/intl-de/track/${id}`)).toBe(uri);
    expect(trackFromQr(` ${uri} `)).toBe(uri);
  });

  it('übergeht fremde und kaputte Codes', () => {
    for (const raw of ['', 'https://spiele.lipponer.de/#/raum/ABCD', `https://example.org/track/${id}`, `#/plattenjahr/k/${id}x`, `https://open.spotify.com/album/${id}`, 'x'.repeat(400)]) expect(trackFromQr(raw)).toBeNull();
  });

  it('nimmt aus dem Routenpfad nur gültige Kennungen', () => {
    expect(trackIdFromPath(id)).toBe(id);
    expect(trackIdFromPath('zu-kurz')).toBeNull();
    expect(trackIdFromPath(undefined)).toBeNull();
  });
});

describe('record-year: Kartendruck (#1112, D3)', () => {
  const songs: DeckSong[] = Array.from({ length: 14 }, (_, i) => ({ u: `spotify:track:${String(i).padStart(22, 'a')}`, t: `Lied <${i}>`, a: `Band & ${i}`, y: 1970 + i }));

  it('verteilt 12 Karten je Bogen und spiegelt die Rückseite spaltenweise', () => {
    const sheets = layoutSheets(songs);
    expect(sheets.map((s) => s.front.length)).toEqual([12, 2]);
    const [first] = sheets;
    for (let i = 0; i < 12; i++) {
      const front = first!.front[i]!;
      const back = first!.back[i]!;
      expect(back.number).toBe(front.number);
      expect(back.y).toBe(front.y);
      // Spiegelung an der Blattmitte (210 mm breit): linke Kante vorne + rechte Kante hinten = 210.
      expect(front.x + back.x + CARD_MM).toBeCloseTo(210);
    }
    expect(sheets[1]!.front[0]!.number).toBe(13);
  });

  it('verschiebt nur die Rückseite und begrenzt den Versatz', () => {
    const plain = layoutSheets(songs)[0]!;
    const moved = layoutSheets(songs, { x: 1.5, y: -2 })[0]!;
    expect(moved.front).toEqual(plain.front);
    expect(moved.back[0]!.x - plain.back[0]!.x).toBeCloseTo(1.5);
    expect(moved.back[0]!.y - plain.back[0]!.y).toBeCloseTo(-2);
    expect(clampOffset(99)).toBe(MAX_OFFSET_MM);
    expect(clampOffset(Number.NaN)).toBe(0);
    expect(clampOffset(1.3)).toBe(1.5);
  });

  it('bleibt mit allen Karten auf dem A4-Blatt', () => {
    for (const card of layoutSheets(songs, { x: MAX_OFFSET_MM, y: MAX_OFFSET_MM }).flatMap((s) => [...s.front, ...s.back])) {
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.y).toBeGreaterThanOrEqual(0);
      expect(card.x + CARD_MM).toBeLessThanOrEqual(210);
      expect(card.y + CARD_MM).toBeLessThanOrEqual(297);
    }
  });

  it('schreibt QR-Codes mit Kartenlinks und maskiert Titel', () => {
    const html = cardsHtmlInOrder(songs, 'https://spiele.lipponer.de/');
    expect(html.match(/<svg/g)).toHaveLength(14);
    expect(html.match(/class="ry-page"/g)).toHaveLength(4);
    expect(html).toContain('Lied &lt;3&gt;');
    expect(html).toContain('Band &amp; 3');
    expect(html).not.toContain('Lied <3>');
    expect(html).toContain('>1973<');
  });

  it('jeder QR-Code führt zurück zu seinem Lied (mit jsQR gelesen wie im Scanner)', () => {
    const base = 'https://spiele.lipponer.de/';
    for (const song of songs.slice(0, 4)) {
      const link = base + cardPath(song.u);
      const { data, size } = encode(link, { ecc: 'M', border: 4 });
      const scale = 4;
      const width = size * scale;
      const pixels = new Uint8ClampedArray(width * width * 4);
      for (let y = 0; y < width; y++)
        for (let x = 0; x < width; x++) {
          const v = data[Math.floor(y / scale)]![Math.floor(x / scale)] ? 0 : 255;
          pixels.set([v, v, v, 255], (y * width + x) * 4);
        }
      const read = jsQR(pixels, width, width);
      expect(read?.data).toBe(link);
      expect(trackFromQr(read!.data)).toBe(song.u);
    }
  });

  it('Probeseite mit 12 Kreuzen je Seite', () => {
    const html = testSheetHtml({ x: 2, y: 0 });
    expect(html.match(/class="ry-cross"/g)).toHaveLength(24);
    expect(html).toContain('Versatz rechts 2 mm');
  });
});

describe('record-year: Anleitung und Marken (#1112, D4)', () => {
  const html = rulesAndTokensHtml('https://spiele.lipponer.de/');

  it('enthält die ganze Kurzanleitung aus dem Spiel', () => {
    for (const line of gameModule.info.howToPlay) expect(html).toContain(line.replace(/&/g, '&amp;'));
  });

  it('nennt die Startmarken je Stufe wie die Regeln', () => {
    for (const level of ['original', 'pro', 'expert'] as const) expect(html).toContain(`<td>${startTokens('single', level)}</td><td>${startTokens('coop', level)}</td>`);
  });

  it('führt per QR-Code zum Scanner und hat genug Marken für 8 Plätze', () => {
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html.match(/class="ry-token"/g)).toHaveLength(TOKEN_COUNT);
    expect(TOKEN_COUNT).toBeGreaterThanOrEqual(8 * 5);
  });
});

describe('record-year: Druck gemischt (#1112)', () => {
  const songs: DeckSong[] = Array.from({ length: 40 }, (_, i) => ({ u: `spotify:track:${String(i).padStart(22, 'a')}`, t: `Lied ${i}`, a: `Band ${i}`, y: 1960 + i }));

  it('mischt ohne Lieder zu verlieren oder zu doppeln', () => {
    let seed = 7;
    const mixed = shuffleForPrint(songs, () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646);
    expect(mixed).toHaveLength(songs.length);
    expect(new Set(mixed.map((s) => s.u))).toEqual(new Set(songs.map((s) => s.u)));
    expect(mixed.map((s) => s.y)).not.toEqual(songs.map((s) => s.y));
  });

  it('druckt die Jahre nicht in Playlist-Reihenfolge', () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const years = [...cardsHtml(songs, 'https://spiele.lipponer.de/', { x: 0, y: 0 }, random).matchAll(/class="ry-year">(\d+)</g)].map((m) => Number(m[1]));
    expect(years).toHaveLength(40);
    expect(years).not.toEqual([...years].sort((a, b) => a - b));
  });
});

describe('record-year: Druck ohne Hintergrundfarben (#1112)', () => {
  // Browser drucken Hintergründe nur mit „Hintergrundgrafiken“; Schnittmarken und Kreuze müssen Rahmen sein.
  it('zeichnet Linien nicht als Hintergrund oder Schatten', () => {
    const song: DeckSong = { u: `spotify:track:${'a'.repeat(22)}`, t: 'T', a: 'A', y: 1980 };
    for (const html of [cardsHtmlInOrder([song], 'https://x/'), testSheetHtml(), rulesAndTokensHtml('https://x/')]) {
      const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!.replace(/@media screen\{[^}]*\{[^}]*\}[^}]*\}/, '');
      expect(style).not.toMatch(/background:#000|box-shadow/);
    }
  });
});
