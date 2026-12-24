import { afterEach, describe, expect, it, vi } from 'vitest';
import { nameToKey, SYNCED_KEYS } from '../apps/web/src/lib/settingsBlock';

/** #325: Figurensätze je Spiel; Standard „classic“, eigene Wahl vor allem, bei Kontrast oder „Schlicht“ klassisch. */
const KEY = 'brett-und-blatt:figuren';
type Fs = { existsSync(path: URL): boolean };
const { existsSync } = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');

let attributes: Record<string, string> = {};

async function lade(store: Record<string, string>, opts: { contrast?: boolean; look?: string } = {}) {
  vi.resetModules();
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: Boolean(opts.contrast) }),
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) },
  });
  const attrs: Record<string, string> = {};
  attributes = attrs;
  vi.stubGlobal('document', {
    documentElement: {
      dataset: { look: opts.look ?? 'sticker' },
      setAttribute: (k: string, v: string) => void (attrs[k] = v),
      removeAttribute: (k: string) => void delete attrs[k],
    },
  });
  return import('../packages/ui/src/pieces/pieceSets');
}

afterEach(() => vi.unstubAllGlobals());

describe('Figurensätze (#325)', () => {
  it('ohne Wahl gilt der Standard des Spiels: überall Papier, unbekannte Spiele klassisch', async () => {
    const p = await lade({});
    expect(p.resolvePieceSet('chess')).toBe('paper');
    expect(p.resolvePieceSet('battleship')).toBe('paper');
    expect(p.resolvePieceSet('unbekannt')).toBe('classic');
    expect(p.chosenPieceSet('chess')).toBeNull();
  });

  it('speichert die Wahl je Spiel und gibt sie zurück', async () => {
    const store: Record<string, string> = {};
    const p = await lade(store);
    p.setPieceSet('chess', 'wood');
    expect(p.resolvePieceSet('chess')).toBe('wood');
    p.setPieceSet('chess', 'metal');
    expect(p.resolvePieceSet('chess')).toBe('metal');
    expect(p.resolvePieceSet('checkers')).toBe('paper');
    expect(JSON.parse(store[KEY]!)).toEqual({ chess: 'metal' });
    expect(attributes['data-pieces-chess']).toBe('metal');
    p.setPieceSet('chess', 'classic');
    expect(p.resolvePieceSet('chess')).toBe('classic');
    expect(attributes['data-pieces-chess']).toBeUndefined();
    p.setPieceSet('chess', null);
    expect(p.resolvePieceSet('chess')).toBe('paper');
    expect(attributes['data-pieces-chess']).toBe('paper');
  });

  it('ignoriert ungültige gespeicherte Werte', async () => {
    const p = await lade({ [KEY]: JSON.stringify({ chess: 'gold', go: 'metal', ludo: 5 }) });
    expect(p.resolvePieceSet('chess')).toBe('paper');
    expect(p.resolvePieceSet('go')).toBe('metal');
    expect(p.resolvePieceSet('ludo')).toBe('paper');
  });

  it('bei erhöhtem Kontrast und im Aussehen „Schlicht“ bleibt es klassisch, eine eigene Wahl gewinnt', async () => {
    const a = await lade({ [KEY]: JSON.stringify({ chess: 'fable' }) }, { contrast: true });
    expect(a.resolvePieceSet('chess')).toBe('fable');
    const b = await lade({}, { look: 'plain' });
    expect(b.resolvePieceSet('chess')).toBe('classic');
  });

  it('zu jeder Schachfigur gibt es in allen drei Sätzen ein Bild', () => {
    const dir = new URL('../packages/games/chess/src/ui/figuren/', import.meta.url);
    const fehlt: string[] = [];
    for (const set of ['wood', 'metal', 'fable']) for (const t of 'kqrbnp') for (const c of 'wb') if (!existsSync(new URL(`${set}-${t}-${c}.webp`, dir))) fehlt.push(`${set}-${t}-${c}`);
    expect(fehlt).toEqual([]);
  });

  it('für Schach und Vierer-Schach gibt es klassische SVG-Figuren (classic)', () => {
    const chessDir = new URL('../packages/games/chess/src/ui/figuren/', import.meta.url);
    const fcDir = new URL('../packages/games/four-player-chess/src/ui/figuren/', import.meta.url);
    const fehlt: string[] = [];
    for (const t of 'kqrbnp') {
      for (const c of 'wb') if (!existsSync(new URL(`classic-${t}-${c}.svg`, chessDir))) fehlt.push(`chess/classic-${t}-${c}.svg`);
      if (!existsSync(new URL(`classic-${t}-n.svg`, fcDir))) fehlt.push(`four-player-chess/classic-${t}-n.svg`);
    }
    expect(fehlt).toEqual([]);
  });

  it('„Papier“ schaltet bei Schach und Dame auf das flache Brett', async () => {
    const store: Record<string, string> = {};
    const p = await lade(store);
    p.setPieceSet('checkers', 'paper');
    expect(p.resolvePieceSet('checkers')).toBe('paper');
    expect(store['brett-und-blatt:brett-3d:checkers']).toBe('0');
    p.setPieceSet('ludo', 'paper');
    expect(store['brett-und-blatt:brett-3d:ludo']).toBeUndefined();
  });

  it('den Satz „Papier“ gibt es vollständig für jedes Spiel mit Figurensätzen', () => {
    const fehlt: string[] = [];
    const braucht = {
      chess: [...'kqrbnp'].flatMap((t) => [`${t}-w`, `${t}-b`]),
      checkers: ['man-w', 'man-b', 'king-w', 'king-b'],
      mill: ['stone-w', 'stone-b'],
      reversi: ['disc-w', 'disc-b'],
      go: ['stone-w', 'stone-b'],
      'four-in-a-row': ['disc-w', 'disc-b'],
      'tic-tac-toe': ['x', 'o'],
      battleship: ['hit', 'miss', 'ship-2', 'ship-3', 'ship-4', 'ship-5'],
      'four-player-chess': ['q-n'],
      ludo: ['pawn-n'],
      'chinese-checkers': ['marble-n'],
    };
    for (const [game, namen] of Object.entries(braucht))
      for (const name of namen) if (!existsSync(new URL(`../packages/games/${game}/src/ui/figuren/paper-${name}.svg`, import.meta.url))) fehlt.push(`${game}/${name}`);
    expect(fehlt).toEqual([]);
  });

  it('die Figurenwahl reist im Einstellungsblock des Passes mit', () => {
    expect(SYNCED_KEYS.figuren).toBe(KEY);
    expect(nameToKey('figuren')).toBe(KEY);
  });

  it('jedes Spiel mit Standardsatz hat Bilder für Holz, Metall und Märchen', async () => {
    const p = await lade({});
    type FsDir = { readdirSync(path: URL): string[] };
    const { readdirSync } = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): FsDir } }).process.getBuiltinModule('node:fs');
    const fehlt: string[] = [];
    for (const game of Object.keys(p.PIECE_SET_DEFAULTS)) {
      const files = readdirSync(new URL(`../packages/games/${game}/src/ui/figuren/`, import.meta.url));
      for (const set of ['wood', 'metal', 'fable']) if (!files.some((f) => f.startsWith(`${set}-`))) fehlt.push(`${game}/${set}`);
    }
    expect(fehlt).toEqual([]);
  });
});
