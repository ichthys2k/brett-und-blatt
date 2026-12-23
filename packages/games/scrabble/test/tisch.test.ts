/** Tischbeschreibung (Tisch-Baukasten S3e, #966). */
import { resolveOptions } from '@brett-und-blatt/engine';
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const { min, max } = gameModule.info.players;

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [...new Set([min, max])], randomGames: 4 })) it(check.name, check.run);
});

describe('Tisch: letzter Zug', () => {
  it('markiert die Plättchen des zuletzt gelegten Worts, nach Passen keine', () => {
    const view = gameModule.playerView(gameModule.setup(2, resolveOptions(gameModule, {}), 'letzter-zug'), 0);
    view.board[112] = { letter: 'A', blank: false, by: 0 };
    view.board[113] = { letter: 'B', blank: false, by: 1 };
    view.lastMove = { seat: 1, kind: 'play', cells: [113], words: [], score: 1, count: 1 };
    const marked = () => table(view, [], 0).objects.filter((o) => o.mark === 'last').map((o) => o.id);
    expect(marked()).toEqual(['buchstabe-113']);
    view.lastMove = { seat: 0, kind: 'pass', cells: [], words: [], score: 0, count: 0 };
    expect(marked()).toEqual([]);
  });
});
