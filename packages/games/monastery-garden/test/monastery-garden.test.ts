import pflanzenText from '../../../../content/klostergarten/pflanzen.txt';
import { gardenCatalogFromText } from '@brett-und-blatt/engine';
import { gardenCatalog } from '../src/steckbriefe';
import { computeBotMove, type BotLevel } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import {
  WELL,
  crossMoves,
  finalScore,
  gameModule,
  harvestGarden,
  neighborScore,
  orderDone,
  remainingTiles,
  type Cell,
  type GardenMove,
  type GardenState,
  type Tile,
} from '../src';

const t = (plant: Tile['plant'], season: 0 | 1 | 2 = 0, grown = true): Tile => ({ plant, season, grown });
function garden(cells: Record<number, Tile>): Cell[] {
  return Array.from({ length: 25 }, (_, i) => (i === WELL ? 'well' : (cells[i] ?? null)));
}

function botGame(seats: number, levels: BotLevel[], seed: string, options = {}) {
  let state = gameModule.setup(seats, options, seed);
  for (let step = 0; !gameModule.result(state); step++) {
    const seat = state.turn;
    const move = computeBotMove(gameModule, { gameId: 'monastery-garden', botId: 'monastery-garden', level: levels[seat]!, seat, view: gameModule.playerView(state, seat), seed: `${seed}/${step}`, timeBudgetMs: 200 }) as GardenMove;
    state = gameModule.applyMove(state, seat, move).state;
    if (step > 400) throw new Error('Partie endet nicht');
  }
  return state;
}

describe('Klostergarten', () => {
  for (const check of gameContractChecks(gameModule)) it(check.name, check.run);

  it('beginnt mit leerem Garten, Brunnen, Markt und Aufträgen', () => {
    const s = gameModule.setup(2, {}, 'a');
    expect(s.gardens[0]![WELL]).toBe('well');
    expect(s.market).toHaveLength(4);
    expect(s.orders).toHaveLength(3);
    expect(s.deck.length + s.market.length).toBe(80);
  });

  it('legt Plättchen, wechselt Spieler und wertet die Jahreszeiten', () => {
    let s = gameModule.setup(2, { short: 'yes' }, 'b');
    const moves = gameModule.legalMoves(s, 0).filter((m) => m.type === 'place');
    s = gameModule.applyMove(s, 0, moves[0]!).state;
    expect(s.turn).toBe(1);
    expect(s.market).toHaveLength(4);
    const end = botGame(2, ['medium', 'medium'], 'b2', { short: 'yes' });
    expect(end.finished).toBe(true);
    expect(end.final).toHaveLength(2);
    expect(end.gardens[0]!.filter((c) => c && c !== 'well').length).toBeGreaterThanOrEqual(12);
  });

  it('kümmerlich außerhalb der Saatzeit: keine Ernte', () => {
    const g = garden({ 0: t('kuerbis', 1, false), 1: t('kuerbis', 0, true) });
    expect(harvestGarden(g, 2).points).toBe(3);
  });

  it('Honigblume wächst noch im Sommer an und blüht sofort; Apfelbaum im Herbst trägt erst nächstes Jahr', () => {
    expect(harvestGarden(garden({ 0: t('honig', 1) }), 1).points).toBe(1);
    expect(harvestGarden(garden({ 0: t('aepfel', 2) }), 2).points).toBe(0);
    const s = { ...gameModule.setup(1, {}, 'x'), gardens: [garden({ 0: t('aepfel', 2) })] } as GardenState;
    expect(finalScore(s, 0).trees).toBe(1);
  });

  it('Nachbarn: Bienen, Acker, Brunnen, Kürbis und Schatten', () => {
    expect(neighborScore(garden({ 5: t('honig'), 6: t('aepfel') }))).toBe(1);
    expect(neighborScore(garden({ 0: t('weizen'), 1: t('weizen'), 2: t('weizen') }))).toBe(2);
    expect(neighborScore(garden({ 0: t('kuerbis'), 1: t('kuerbis') }))).toBe(-1);
    expect(neighborScore(garden({ 0: t('salz'), 1: t('aepfel') }))).toBe(-1);
    expect(neighborScore(garden({ 7: t('salz') }))).toBe(1);
  });

  it('kreuzt nur auf freiem Feld zwischen zwei angewachsenen verschiedenen Grundpflanzen', () => {
    const s = { ...gameModule.setup(1, {}, 'c'), gardens: [garden({ 0: t('weizen'), 6: t('honig'), 2: t('honig', 1, false) })] } as GardenState;
    const crosses = crossMoves(s, 0);
    expect(crosses).toEqual([
      { type: 'cross', cell: 1, a: 0, b: 6 },
      { type: 'cross', cell: 5, a: 0, b: 6 },
    ]);
    const next = gameModule.applyMove(s, 0, crosses[0]!).state;
    expect((next.gardens[0]![1] as Tile).plant).toBe('honigweizen');
    expect(next.turn).toBe(0);
    expect(crossMoves(next, 0)).toEqual([]);
    expect(next.hybrids.honigweizen).toBe(1);
  });

  it('Aufträge werden erkannt', () => {
    expect(orderDone('obstwiese', garden({ 0: t('aepfel'), 1: t('aepfel'), 2: t('aepfel') }))).toBe(true);
    expect(orderDone('kraeuterecke', garden({ 0: t('aepfel'), 1: t('weizen'), 5: t('salz'), 6: t('honig') }))).toBe(true);
    expect(orderDone('kreuzungsbeet', garden({ 0: t('honigweizen'), 4: t('salzapfel') }))).toBe(true);
    expect(orderDone('hoch', garden({ 0: t('weizen'), 1: t('aepfel'), 2: t('apfelweizen'), 3: t('weizen') }))).toBe(true);
  });

  it('Stapel in der Sicht verdeckt, sampleHidden ergänzt passend', () => {
    const s = botGame(2, ['easy', 'easy'], 'd', { short: 'yes' });
    const view = gameModule.playerView(gameModule.setup(3, {}, 'e'), 0);
    expect(view.deck.every((d) => d === '?')).toBe(true);
    expect(remainingTiles(view)).toHaveLength(view.deck.length);
    expect(s.finished).toBe(true);
  });

  it('allein: Rang nach Punkten, Markt dreht sich', () => {
    const s = botGame(1, ['hard'], 'f');
    expect(s.discard.length).toBe(18);
    const r = gameModule.result(s)!;
    expect(r.kind).toBe('win');
    expect(r.reason).toMatch(/Punkte/);
  });

  it('Meistergärtner schlägt den Novizen meist', () => {
    let wins = 0;
    for (let i = 0; i < 10; i++) {
      const s = botGame(2, ['hard', 'easy'], `g${i}`);
      if (s.final![0]!.total > s.final![1]!.total) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(7);
  });
});

describe('Steckbriefe', () => {
  it('stimmen mit content/klostergarten/pflanzen.txt überein', () => {
    expect(gardenCatalogFromText(pflanzenText)).toEqual(gardenCatalog());
  });
});
