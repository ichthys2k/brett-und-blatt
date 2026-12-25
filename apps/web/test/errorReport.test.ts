import type { ErrorReport } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { ERROR_REPORTS_PER_HOUR, collectNames, createErrorReporter, deviceKind, reportsFrom, stackUrl } from '../src/lib/errorReport';

const HOUR = 60 * 60 * 1000;

function setup(start = Date.parse('2026-12-25T10:00:00Z'), saved: string | null = null) {
  const sent: ErrorReport[] = [];
  const state = { now: start, saved };
  const make = () =>
    createErrorReporter({
      now: () => state.now,
      read: () => state.saved,
      write: (value) => void (state.saved = value),
      names: () => ['Anna'],
      hash: () => '#/raum/%F0%9F%90%B6?x=1',
      origin: 'https://spiele.lipponer.de',
      version: '1a2b3c4',
      device: 'handy',
      send: (report) => void sent.push(report),
    });
  return { sent, state, make };
}

/** Ein Fehler ohne Stack (in Node zeigte er auf die Testdatei). */
const failure = (message: string) => ({ name: 'Error', message });
const words = ['eins', 'zwei', 'drei', 'vier', 'acht', 'neun', 'zehn'];

describe('Fehlermeldungen der App', () => {
  it('schickt genau die vereinbarten Felder, bereinigt', () => {
    const { sent, make } = setup();
    const error = new TypeError('Anna fehlt in Raum 🐶🐱🦊🐻');
    error.stack = 'TypeError: Anna fehlt https://x.example/geheim.js:1:1\n    at f (https://spiele.lipponer.de/assets/index-AbC12_-x.js?t=5:10:20)';
    expect(make()(error)).toBe(true);
    expect(sent).toEqual([{ name: 'TypeError', text: '[Name] fehlt in Raum […]', file: 'index-AbC12_-x.js', route: 'raum', version: '1a2b3c4', device: 'handy' }]);
  });

  it('derselbe Fehler nur einmal am Tag, auch nach einem Neuladen', () => {
    const { sent, state, make } = setup();
    const report = make();
    report(failure('kaputt'));
    report(failure('kaputt'));
    make()(failure('kaputt'));
    expect(sent).toHaveLength(1);
    state.now += 24 * HOUR;
    make()(failure('kaputt'));
    expect(sent).toHaveLength(2);
  });

  it('höchstens fünf je Stunde', () => {
    const { sent, state, make } = setup();
    const report = make();
    for (const word of words) report(failure(word));
    expect(sent).toHaveLength(ERROR_REPORTS_PER_HOUR);
    state.now += HOUR;
    report(failure('spaeter'));
    expect(sent).toHaveLength(ERROR_REPORTS_PER_HOUR + 1);
  });

  it('meldet nichts aus fremden Skripten und nichts Belangloses und wirft nie', () => {
    const { sent, make } = setup();
    const report = make();
    const foreign = new Error('x');
    foreign.stack = 'Error: x\n    at chrome-extension://abc/content.js:1:2';
    for (const error of [foreign, { message: 'Script error.' }, { message: 'ResizeObserver loop limit exceeded' }, Object.assign(new Error('weg'), { name: 'AbortError' }), undefined, null, 5]) expect(report(error)).toBe(false);
    expect(sent).toEqual([]);
    const { make: broken } = setup(0, '{"times":5}');
    expect(() => broken()(new Error('x'))).not.toThrow();
    expect(createErrorReporter({ now: () => 0, read: () => null, write: () => { throw failure('voll'); }, names: () => [], hash: () => '', origin: '', version: '', device: 'tv', send: () => { throw failure('offline'); } })(failure('y'))).toBe(false);
  });

  it('liest die oberste Adresse aus dem Stack (Chrome, Firefox, Safari)', () => {
    expect(stackUrl('TypeError: x\n    at https://a.example/assets/b.js:1:2')).toBe('https://a.example/assets/b.js');
    expect(stackUrl('f@https://a.example/assets/b.js:1:2\ng@https://a.example/c.js:1:2')).toBe('https://a.example/assets/b.js');
    expect(stackUrl('TypeError: Failed to fetch https://a.example/x.js')).toBe('');
    expect(stackUrl(undefined)).toBe('');
  });

  it('kennt nur grobe Gerätearten', () => {
    expect(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', 5)).toBe('handy');
    expect(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5)).toBe('tablet');
    expect(deviceKind('Mozilla/5.0 (Linux; Android 14; SM-X200) Chrome', 5)).toBe('tablet');
    expect(deviceKind('Mozilla/5.0 (X11; Linux x86_64) Chrome', 0)).toBe('rechner');
    expect(deviceKind('Mozilla/5.0 (Linux; Android 12; Quest 3) OculusBrowser/33 Mobile VR', 5)).toBe('vr');
    expect(deviceKind('Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0)', 0)).toBe('tv');
  });

  it('findet Namen in gespeicherten Ständen', () => {
    expect([...collectNames({ profile: { name: 'Lena' }, list: [{ playerName: 'Tom', id: 'x' }], names: ['Mia', 3] })]).toEqual(['Lena', 'Tom', 'Mia']);
  });

  it('sendet nur aus der veröffentlichten App', () => {
    expect(reportsFrom('https://server.example', false, 'spiele.lipponer.de')).toBe(true);
    expect(reportsFrom(null, false, 'spiele.lipponer.de')).toBe(false);
    expect(reportsFrom('https://server.example', true, 'spiele.lipponer.de')).toBe(false);
    expect(reportsFrom('https://server.example', false, 'localhost')).toBe(false);
  });
});
