/// <reference types="vite/client" />
/*
 * Der Tipp-Knopf erscheint nur bei `hints: true` im Steckbrief und reicht den Zug als `hint` an die Oberfläche.
 * Liest diese `hint` nicht, zeigt der Knopf nichts; liest sie ihn ohne `hints: true`, kommt nie ein Tipp an.
 * Geprüft wird der Quelltext der Spieloberfläche (`src/ui`); der 3D-Tisch zählt nicht.
 */
import type { GameInfo } from '../packages/engine/src/types';
import { describe, expect, it } from 'vitest';

const metas = import.meta.glob<GameInfo>('../packages/games/*/src/meta.ts', { eager: true, import: 'meta' });
const sources = import.meta.glob<string>('../packages/games/*/src/ui/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });

/** Ordnername des Spiels aus einem Pfad wie „../packages/games/<ordner>/…“. */
const folderOf = (path: string) => path.split('/')[3]!;

/** Nimmt eine Komponente `hint` aus den `BoardProps` (zerlegt oder als `props.hint`)? Andere Variablen namens `hint` zählen nicht. */
function readsHint(source: string): boolean {
  // Auch Kurznamen wie `type Props = BoardProps<…>` zählen.
  const names = ['BoardProps', ...[...source.matchAll(/\btype (\w+) = BoardProps\b/g)].map((match) => match[1]!)].join('|');
  const destructured = [...source.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*:\\s*(?:${names})\\b`, 'g'))].some((match) => /(^|,)\s*hint\b/.test(match[1]!));
  return destructured || /\bprops\.hint\b/.test(source);
}

/**
 * Spiele, deren Oberfläche `hint` schon auswertet, die aber kein `hints: true` setzen: Der Code dafür läuft nie.
 * Bestand beim Anlegen dieser Prüfung. Wird bei einem Spiel der Tipp eingeschaltet oder der Code entfernt,
 * hier streichen (der Test meldet überflüssige Einträge); neue Spiele kommen nicht dazu.
 */
const HINT_UNUSED = new Set<string>([
  'black-peter',
  'checkers',
  'dragon-towers',
  'factor-grid',
  'four-player-chess',
  'knowledge-wheel',
  'low-flight',
  'maexle',
  'mill',
  'number-wall',
  'pairs',
  'president',
  'quartett',
  'reversi',
  'six-player-chess',
  'target-number',
  'ultimate-tic-tac-toe',
]);

const games = Object.entries(metas).map(([path, info]) => {
  const folder = folderOf(path);
  const reads = Object.entries(sources).some(([file, source]) => folderOf(file) === folder && readsHint(source));
  return { folder, hints: Boolean(info.hints), reads };
});

describe('Tipp-Anzeige', () => {
  it('jedes Spiel mit `hints: true` zeigt den Tipp in seiner Oberfläche', () => {
    expect(games.filter((game) => game.hints && !game.reads).map((game) => game.folder)).toEqual([]);
  });

  it('kein Spiel wertet `hint` aus, ohne `hints: true` zu setzen', () => {
    const unused = games.filter((game) => !game.hints && game.reads).map((game) => game.folder);
    expect(unused.filter((folder) => !HINT_UNUSED.has(folder))).toEqual([]);
    expect([...HINT_UNUSED].filter((folder) => !unused.includes(folder))).toEqual([]);
  });
});
