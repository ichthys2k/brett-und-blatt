import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickInitialFocus } from '../src/console/consoleFocus';
import { CONSOLE_TABS, ROUTES_WITHOUT_PLACE, neighborTab, placeForRoute, tabForRoute } from '../src/console/consoleTabs';
import { parseRoute } from '../src/lib/router';

describe('Navigation der Konsole (#614, #638)', () => {
  it('ordnet Routen Haupt- und Unterreitern zu', () => {
    expect(placeForRoute('menu')).toEqual({ tab: 'start', sub: null });
    expect(placeForRoute('home')).toEqual({ tab: 'play', sub: 'games' });
    expect(placeForRoute('home', 'worlds')).toEqual({ tab: 'play', sub: 'worlds' });
    expect(placeForRoute('home', 'card')).toEqual({ tab: 'play', sub: 'games' });
    expect(placeForRoute('setup')).toEqual({ tab: 'play', sub: 'games' });
    expect(placeForRoute('helpers')).toEqual({ tab: 'play', sub: 'helpers' });
    expect(placeForRoute('learning')).toEqual({ tab: 'learn', sub: 'learn' });
    expect(placeForRoute('quests')).toEqual({ tab: 'learn', sub: 'quests' });
    expect(placeForRoute('class')).toEqual({ tab: 'learn', sub: 'classes' });
    expect(placeForRoute('online')).toEqual({ tab: 'together', sub: 'now' });
    expect(placeForRoute('room')).toEqual({ tab: 'together', sub: 'now' });
    expect(placeForRoute('board')).toEqual({ tab: 'together', sub: 'now' });
    expect(placeForRoute('party')).toEqual({ tab: 'together', sub: 'people' });
    expect(placeForRoute('friends')).toEqual({ tab: 'together', sub: 'people' });
    expect(placeForRoute('series')).toEqual({ tab: 'together', sub: 'tournaments' });
    expect(placeForRoute('org')).toEqual({ tab: 'learn', sub: 'classes' });
    expect(placeForRoute('passView')).toEqual({ tab: 'me', sub: 'pass' });
    expect(placeForRoute('account')).toEqual({ tab: 'me', sub: 'account' });
    expect(placeForRoute('redeem')).toEqual({ tab: 'me', sub: 'account' });
    expect(placeForRoute('sound')).toEqual({ tab: 'me', sub: 'options' });
    expect(placeForRoute('apps')).toEqual({ tab: 'me', sub: 'about' });
    expect(placeForRoute('imprint')).toEqual({ tab: 'me', sub: 'about' });
    expect(placeForRoute('play')).toBeNull();
    expect(tabForRoute('tournament')).toBe('together');
    expect(tabForRoute('display')).toBeNull();
  });

  it('jede Route hat einen Platz oder steht ausdrücklich ohne Rahmen da', () => {
    const source = readFileSync(new URL('../src/lib/router.ts', import.meta.url), 'utf8');
    const block = source.slice(source.indexOf('export type Route ='), source.indexOf('function parseQuery'));
    const names = [...block.matchAll(/\{ name: '(\w+)'/g)].map((match) => match[1]!);
    expect(names.length).toBeGreaterThan(30);
    for (const name of names) {
      const placed = placeForRoute(name) !== null;
      const without = ROUTES_WITHOUT_PLACE.includes(name);
      expect(placed !== without, `Route ${name}: ${placed ? 'Platz und ohne Rahmen zugleich' : 'weder Platz noch ohne Rahmen'}`).toBe(true);
    }
  });

  it('keine Route steht in zwei Unterreitern', () => {
    const all = CONSOLE_TABS.flatMap((tab) => [...tab.routes, ...tab.sub.flatMap((sub) => sub.routes)]);
    expect(new Set(all).size).toBe(all.length);
  });

  it('fünf Hauptreiter nach Absicht mit ihren Pfaden, je höchstens fünf Unterreiter', () => {
    expect(CONSOLE_TABS.map((tab) => tab.id)).toEqual(['start', 'play', 'learn', 'together', 'me']);
    expect(CONSOLE_TABS.map((tab) => tab.path)).toEqual(['#/', '#/einzelspieler', '#/lernen', '#/online', '#/pass']);
    for (const tab of CONSOLE_TABS) expect(tab.sub.length, tab.id).toBeLessThanOrEqual(5);
  });

  it('Gemeinsam hat drei Unterreiter, alte Adressen bleiben gültig', () => {
    expect(CONSOLE_TABS.find((tab) => tab.id === 'together')!.sub.map((sub) => sub.id)).toEqual(['now', 'people', 'tournaments']);
    for (const [hash, sub] of [['#/online', 'now'], ['#/brett', 'now'], ['#/party', 'people'], ['#/party/abc', 'people'], ['#/freunde', 'people'], ['#/freunde/abc', 'people']] as const) {
      expect(placeForRoute(parseRoute(hash).name), hash).toEqual({ tab: 'together', sub });
    }
  });

  it('Nachbarn ohne Umlauf, von null aus Start', () => {
    expect(neighborTab('start', 1)).toBe('play');
    expect(neighborTab('play', -1)).toBe('start');
    expect(neighborTab('start', -1)).toBe('start');
    expect(neighborTab('together', 1)).toBe('me');
    expect(neighborTab('me', 1)).toBe('me');
    expect(neighborTab(null, 1)).toBe('start');
    expect(neighborTab(null, -1)).toBe('start');
  });
});

describe('Anfangsfokus (#614)', () => {
  it('gemerkt vor Hauptaktion vor erstem', () => {
    expect(pickInitialFocus(['a', 'b', 'c'], 'c', 'b')).toBe('c');
    expect(pickInitialFocus(['a', 'b', 'c'], 'x', 'b')).toBe('b');
    expect(pickInitialFocus(['a', 'b', 'c'], null, null)).toBe('a');
    expect(pickInitialFocus([], null, null)).toBeNull();
    expect(pickInitialFocus(['a', 'b', 'c'], 'c', 'b', true)).toBe('b');
    expect(pickInitialFocus(['a', 'c'], 'c', 'b', true)).toBe('c');
  });
});
