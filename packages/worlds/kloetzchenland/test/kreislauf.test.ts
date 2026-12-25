import { BLOCK_AIR, BLOCK_LEAF, BLOCK_SAND, BLOCK_SNOW, BLOCK_STONE, BLOCK_WATER, BLOCK_WOOD } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  RECIPES,
  SWING_INTERVAL,
  collectDrops,
  craft,
  createKreislaufState,
  crackStageOf,
  dropsOf,
  goalOf,
  kreislaufEnabled,
  parseKreislauf,
  placeFromBeutel,
  serializeKreislauf,
  stepMining,
  swingsNeeded,
  type MiningState,
} from '../src/kreislauf';

const idle = createKreislaufState().mining;
const target = (blockId: number, key = '1,2,3') => ({ key, blockId });

function mineUntilBroken(blockId: number, held = true) {
  let m: MiningState = idle;
  let swings = 0;
  for (let i = 0; i < 400; i += 1) {
    const r = stepMining(m, { target: target(blockId), held, tap: false }, 0.05);
    m = r.mining;
    if (r.swung) swings += 1;
    if (r.broken) return swings;
  }
  return -1;
}

describe('Schürf-Rhythmus', () => {
  it('braucht je nach Härte unterschiedlich viele Schläge', () => {
    expect(mineUntilBroken(BLOCK_LEAF)).toBe(swingsNeeded(BLOCK_LEAF));
    expect(mineUntilBroken(BLOCK_WOOD)).toBe(swingsNeeded(BLOCK_WOOD));
    expect(mineUntilBroken(BLOCK_STONE)).toBe(swingsNeeded(BLOCK_STONE));
    expect(swingsNeeded(BLOCK_LEAF)).toBe(1);
    expect(swingsNeeded(BLOCK_STONE)).toBeGreaterThan(swingsNeeded(BLOCK_WOOD));
  });

  it('schlägt höchstens einmal je Rhythmus-Takt zu', () => {
    let m: MiningState = idle;
    let swings = 0;
    for (let i = 0; i < 10; i += 1) {
      const r = stepMining(m, { target: target(BLOCK_STONE), held: true, tap: false }, 0.05);
      m = r.mining;
      if (r.swung) swings += 1;
    }
    // 0,5 s Halten -> Schlag bei 0 s und bei 0,35 s
    expect(swings).toBe(Math.ceil(0.5 / SWING_INTERVAL));
  });

  it('wächst im Riss und heilt nach Pause', () => {
    let r = stepMining(idle, { target: target(BLOCK_STONE), held: true, tap: false }, 0.05);
    expect(r.swung).toBe(true);
    expect(r.crackStage).toBeGreaterThan(0);
    let m = r.mining;
    for (let i = 0; i < 40; i += 1) {
      r = stepMining(m, { target: target(BLOCK_STONE), held: false, tap: false }, 0.05);
      m = r.mining;
    }
    expect(m.progress).toBe(0);
    expect(crackStageOf(m.progress)).toBe(0);
  });

  it('setzt zurück, wenn ein anderer Block anvisiert wird; Tippen schlägt einmal zu', () => {
    const a = stepMining(idle, { target: target(BLOCK_STONE, 'a'), held: true, tap: false }, 0.05);
    const b = stepMining(a.mining, { target: target(BLOCK_STONE, 'b'), held: false, tap: true }, 0.05);
    expect(b.swung).toBe(true);
    expect(b.mining.key).toBe('b');
    expect(b.mining.progress).toBeCloseTo(a.mining.progress, 5);
  });

  it('lässt Wasser und Luft in Ruhe', () => {
    for (const id of [BLOCK_WATER, BLOCK_AIR]) {
      const r = stepMining(idle, { target: target(id), held: true, tap: true }, 0.1);
      expect(r.swung).toBe(false);
      expect(r.broken).toBe(false);
    }
  });
});

describe('Funde, Basteln, Ziel', () => {
  it('Laub gibt Laub und deterministisch manchmal einen Zweig', () => {
    let zweige = 0;
    for (let x = 0; x < 200; x += 1) {
      const d = dropsOf(BLOCK_LEAF, [x, 5, 7]);
      expect(d[0]!.item).toBe('laub');
      expect(dropsOf(BLOCK_LEAF, [x, 5, 7])).toEqual(d);
      if (d.some((e) => e.item === 'zweig')) zweige += 1;
    }
    expect(zweige).toBeGreaterThan(60);
    expect(zweige).toBeLessThan(140);
    expect(dropsOf(BLOCK_WATER, [0, 0, 0])).toEqual([]);
  });

  it('Sand und Schnee liefern sich selbst', () => {
    expect(dropsOf(BLOCK_SAND, [0, 0, 0])).toEqual([{ item: 'sand', count: 1 }]);
    expect(dropsOf(BLOCK_SNOW, [0, 0, 0])).toEqual([{ item: 'schnee', count: 1 }]);
    expect(swingsNeeded(BLOCK_SAND)).toBe(2);
  });

  it('Basteln verbraucht Zutaten und scheitert ohne sie', () => {
    const s0 = createKreislaufState();
    expect(craft(s0, 'fachwerk')).toBeNull();
    const s1 = collectDrops(s0, [
      { item: 'holz', count: 1 },
      { item: 'pflaster', count: 1 },
    ]);
    const s2 = craft(s1, 'fachwerk')!;
    expect(s2.beutel).toMatchObject({ holz: 0, pflaster: 0, fachwerk: 2 });
    expect(s2.gebastelt.fachwerk).toBe(2);
    expect(craft(s2, 'unbekannt')).toBeNull();
    // 10 Bau-Rezepte, Werkbank und neun Werkzeuge (#1841), zwei Leuchtblöcke (#1842)
    // Dazu zwölf Formblöcke (#1843): je Material Halbstufe und Treppe, Zaun, Zauntor, Tür, Falltür.
    // Dazu die Kiste (3.C): 8 Planken.
    // Dazu Eimer, Kerzenblock und Schild (3.W2).
    // Dazu 15 Stücke Ausrüstung, Pfeile und Beerengebäck des Überlebensmodus (#2230).
    // Dazu 2 Öfen und 7 Rezepte der Werkbankstufen (#1802).
    // Dazu 3 geschenkte Baupläne (#1802, `bauplaene.test.ts`).
    expect(RECIPES.length).toBe(38 + 17 + 9 + 3);
  });

  it('Setzen braucht einen Fund im Beutel', () => {
    const s0 = createKreislaufState();
    expect(placeFromBeutel(s0, 'holz')).toBeNull();
    const s1 = placeFromBeutel(collectDrops(s0, [{ item: 'holz', count: 1 }]), 'holz')!;
    expect(s1.beutel.holz).toBe(0);
    expect(s1.gesetzt.holz).toBe(1);
  });

  it('führt in drei Schritten zum Häuschen', () => {
    let s = createKreislaufState();
    expect(goalOf(s).step).toBe(0);
    s = collectDrops(s, [
      { item: 'holz', count: 3 },
      { item: 'pflaster', count: 3 },
      { item: 'erde', count: 2 },
      { item: 'zweig', count: 2 },
    ]);
    expect(goalOf(s).step).toBe(1);
    s = craft(craft(craft(s, 'fachwerk')!, 'fachwerk')!, 'dach')!;
    expect(goalOf(s).step).toBe(2);
    for (let i = 0; i < 4; i += 1) s = placeFromBeutel(s, 'fachwerk')!;
    for (let i = 0; i < 2; i += 1) s = placeFromBeutel(s, 'dachziegel')!;
    expect(goalOf(s).step).toBe(3);
  });

  it('speichert und liest robust', () => {
    const s = collectDrops(createKreislaufState(), [{ item: 'holz', count: 4 }]);
    expect(parseKreislauf(serializeKreislauf(s)).beutel.holz).toBe(4);
    expect(parseKreislauf('{kaputt').beutel).toEqual({});
    expect(parseKreislauf('{"v":1,"beutel":{"holz":-3,"X 9":9,"stein":"a"}}').beutel).toEqual({});
  });

  it('Kreislauf ist an, außer ?kreislauf=0 oder gespeichert 0', () => {
    expect(kreislaufEnabled({ search: '', hash: '#/welt/kloetzchenland' })).toBe(true);
    expect(kreislaufEnabled({ search: '?kreislauf=0', hash: '' }, '1')).toBe(false);
    expect(kreislaufEnabled({ search: '', hash: '#/welt/kloetzchenland?kreislauf=aus' })).toBe(false);
    expect(kreislaufEnabled(undefined, '0')).toBe(false);
    expect(kreislaufEnabled(undefined, null)).toBe(true);
  });
});

describe('Glas und Erz', () => {
  it('Glas entsteht aus Sand, Erz und Glas lassen sich abbauen und setzen', () => {
    const s = collectDrops(createKreislaufState(), [{ item: 'sand', count: 3 }]);
    const g = craft(s, 'glas');
    expect(g?.beutel.glas).toBe(2);
    expect(dropsOf(15, [0, 0, 0])[0]).toEqual({ item: 'erz', count: 1 });
    expect(swingsNeeded(14)).toBeLessThan(swingsNeeded(15));
    expect(Number.isFinite(swingsNeeded(15))).toBe(true);
  });
});
