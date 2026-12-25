import { describe, expect, it } from 'vitest';
import { ERROR_ROUTES, ERROR_TEXT_MAX, cleanErrorFile, cleanErrorText, errorRoute, makeErrorReport, parseErrorReport, type ErrorReport } from '../src/errorReport';

const names = ['Anna', 'Jörg-Peter Maier', 'Mia'];

/** Rohtext → was gesendet werden darf. */
const CASES: [string, string][] = [
  // Übliche Fehlertexte bleiben lesbar.
  ["Cannot read properties of undefined (reading 'seats')", "Cannot read properties of undefined (reading 'seats')"],
  ["Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.", "Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node."],
  ["undefined is not an object (evaluating 'e.view.board')", "undefined is not an object (evaluating 'e.view.board')"],
  ["Can't find variable: foo", 'Can t find variable: foo'.replace(' t ', "'t ")],
  ["can't access property \"board\", t is undefined", "can't access property 'board', t is undefined"],
  ['Invalid typed array length: Uint8Array', 'Invalid typed array length: Uint8Array'],
  ['Minified React error 185', 'Minified React error 185'],
  // Adressen: höchstens der Name einer gebauten Datei.
  ['Failed to fetch dynamically imported module: https://spiele.lipponer.de/assets/skat-Ab12_dEf.js?v=1', 'Failed to fetch dynamically imported module: skat.js'],
  ['GET https://server.example/klassen/%F0%9F%A6%8A%F0%9F%8D%80?token=abc failed', 'GET [Adresse] failed'],
  ['bad path /raum/abcdef/xyz here', 'bad path […] here'],
  ['Route #/raum/%F0%9F%90%B6 fehlt', 'Route […] fehlt'],
  ['x ?token=geheim y', 'x […] y'],
  ['blob:https://spiele.lipponer.de/3f0e-aa', '[Adresse]'],
  // Mail und Telefon.
  ['Konto anna.schmidt@schule.example fehlt', 'Konto [Mail] fehlt'],
  ['Nummer 0176 555 0199 falsch', 'Nummer […] falsch'],
  ['Zeit 1766620800000 falsch', 'Zeit […] falsch'],
  // Codes.
  ['Raum 🐶🐱🦊🐻 fehlt', 'Raum […] fehlt'],
  ['Klasse ⭐️ 🍀 fehlt', 'Klasse […] fehlt'],
  ['Turnier 7KXM2PQR fehlt', 'Turnier […] fehlt'],
  ['Kopplung ABCDEF fehlt', 'Kopplung […] fehlt'],
  ['Ausweis K-ABCD fehlt', 'Ausweis […] fehlt'],
  ['Kennung 9f86d081884c7d65 fehlt', 'Kennung […] fehlt'],
  ['Schluessel q8Zk_3v-Lr0TnB7yWx2dPc9mHf4sJ1aGe6uVoXiKtQl fehlt', 'Schluessel […] fehlt'],
  ['Quest 1q~eyJ0IjoiQW5uYSJ9 kaputt', 'Quest […] kaputt'],
  ['b1.15.0123456789abcdef.0123456789abcdef0123456789abcdef', 'b1.15.[…]'],
  // Zitierte Daten.
  ['Unexpected token \'L\', "Lena and "Tom"" is not valid JSON', 'Unexpected token […] is not valid JSON'],
  ['JSON Parse error: Unexpected identifier "Lena"', 'JSON Parse error: Unexpected identifier […]'],
  ['Unbekannter Platz „Lena“ am Tisch', 'Unbekannter Platz […] am Tisch'],
  ["Cannot read properties of undefined (reading 'Lena')", 'Cannot read properties of undefined (reading […])'],
  // Bekannte Namen, auch ohne Zitat, in anderer Schreibung und in Teilen.
  ['Anna ist nicht dran', '[Name] ist nicht dran'],
  ['ANNA und mia', '[Name] und [Name]'],
  ['Platz von Maier', 'Platz von [Name]'],
  ['Miami bleibt', 'Miami bleibt'],
];

describe('Bereinigung der Fehlertexte', () => {
  it.each(CASES)('%s', (input, expected) => {
    expect(cleanErrorText(input, names)).toBe(expected);
  });

  it('ändert beim zweiten Mal nichts mehr (der Server bereinigt noch einmal)', () => {
    for (const [input] of CASES) {
      const once = cleanErrorText(input, names);
      expect(cleanErrorText(once), input).toBe(once);
    }
  });

  it('kürzt, lässt abgeschnittene Zitate weg und nur einfache Zeichen durch', () => {
    expect(cleanErrorText('wort '.repeat(100)).length).toBeLessThanOrEqual(ERROR_TEXT_MAX);
    expect(cleanErrorText(`Fehler bei "Lena ${'und Tom '.repeat(400)}`)).toBe('Fehler bei […]');
    expect(cleanErrorText(`Fehler bei 'Lena ${'und Tom '.repeat(400)}`)).toBe('Fehler bei […]');
    expect(cleanErrorText('a\nb\u0000 <img src=x> `c` 名前 @alle')).not.toMatch(/[\n\u0000<>`@名]/);
  });

  it('Seite nur als Muster, Datei nur ohne Pfad und Query', () => {
    expect(errorRoute('#/raum/%F0%9F%90%B6?anklopfen=1')).toBe('raum');
    expect(errorRoute('#/neu/skat?name=Anna')).toBe('neu');
    expect(errorRoute('')).toBe('start');
    expect(errorRoute('#/')).toBe('start');
    expect(errorRoute('#/Anna')).toBe('andere');
    expect(cleanErrorFile('https://spiele.lipponer.de/assets/index-B1x_yz12.js?t=5')).toBe('index-B1x_yz12.js');
    expect(cleanErrorFile('https://spiele.lipponer.de/klasse/abc')).toBe('');
  });
});

describe('Form der Meldung', () => {
  const good: ErrorReport = makeErrorReport({ name: 'TypeError', text: 'x is not a function', file: 'https://a.example/assets/index-abc.js', hash: '#/partie', version: '1a2b3c4', device: 'handy' });

  it('nimmt eine gültige Meldung an', () => {
    expect(good).toEqual({ name: 'TypeError', text: 'x is not a function', file: 'index-abc.js', route: 'partie', version: '1a2b3c4', device: 'handy' });
    expect(parseErrorReport(JSON.parse(JSON.stringify(good)))).toEqual(good);
  });

  it('lehnt alles andere ab', () => {
    for (const bad of [null, [], 'x', {}, { ...good, token: 'x' }, { ...good, text: 'x'.repeat(ERROR_TEXT_MAX + 1) }, { ...good, text: '' }, { ...good, route: 'raum/abc' }, { ...good, device: 'iPhone 15' }, { ...good, version: 'Anna' }, { ...good, file: '/etc/passwd' }, { ...good, name: 'Type Error' }, { ...good, name: 5 }]) {
      expect(parseErrorReport(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('bereinigt auf dem Server noch einmal', () => {
    expect(parseErrorReport({ ...good, text: 'Raum 🐶🐱🦊🐻 von anna@example.org' })?.text).toBe('Raum […] von [Mail]');
  });

  it('meldet keinen Namen als Fehlerart', () => {
    expect(makeErrorReport({ name: 'Anna', text: 'x', file: '', hash: '', version: '?', device: 'tv' }, ['Anna'])).toMatchObject({ name: 'Error', version: 'dev', route: 'start' });
  });

  it('die Positivliste der Seiten hat keine Doppelten', () => {
    expect(new Set(ERROR_ROUTES).size).toBe(ERROR_ROUTES.length);
  });
});
