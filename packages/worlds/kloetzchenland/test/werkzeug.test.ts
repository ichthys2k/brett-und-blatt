import { BLOCK_AIR, BLOCK_BRICK, BLOCK_DIRT, BLOCK_GLASS, BLOCK_LEAF, BLOCK_ORE, BLOCK_PLANKS, BLOCK_STONE, BLOCK_WERKBANK, BLOCK_WOOD, VOXEL_BLOCK_DEFS } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { KLOETZCHEN_HUD, KLOETZCHEN_ITEMS, KLOETZCHEN_RECIPES } from '../src/hud';
import {
  RECIPES,
  SWING_POWER,
  canCraft,
  collectDrops,
  craft,
  createKreislaufState,
  dropsOf,
  hardnessOf,
  miningPower,
  missingOf,
  parseKreislauf,
  repairTools,
  serializeKreislauf,
  stepMining,
  swingsNeeded,
  wearToolSwing,
  type KreislaufState,
  type MiningState,
} from '../src/kreislauf';
import {
  STATION_WERKBANK,
  TOOL_FACTOR,
  TOOL_KEYS,
  WEAR_LABELS,
  WEAR_MAX,
  autoTool,
  autoToolEnabled,
  needsRepair,
  stationsAround,
  toolFactor,
  toolGroupOf,
  toolLabel,
  wearStageOf,
  type ToolKey,
} from '../src/werkzeug';

const idle = createKreislaufState().mining;

function swingsWith(blockId: number, tool: ToolKey | null): number {
  let m: MiningState = idle;
  let swings = 0;
  for (let i = 0; i < 800; i += 1) {
    const r = stepMining(m, { target: { key: '1,2,3', blockId }, tool, held: true, tap: false }, 0.05);
    m = r.mining;
    if (r.swung) swings += 1;
    if (r.broken) return swings;
  }
  return -1;
}

describe('Werkzeuge: Gruppen und Faktoren (#1841)', () => {
  it('ordnet Blöcke ihrer Gruppe zu, der Rest geht mit der Hand', () => {
    expect(toolGroupOf(BLOCK_STONE)).toBe('spitzhacke');
    expect(toolGroupOf(BLOCK_ORE)).toBe('spitzhacke');
    expect(toolGroupOf(BLOCK_BRICK)).toBe('spitzhacke');
    expect(toolGroupOf(BLOCK_WOOD)).toBe('axt');
    expect(toolGroupOf(BLOCK_PLANKS)).toBe('axt');
    expect(toolGroupOf(BLOCK_DIRT)).toBe('schaufel');
    expect(toolGroupOf(BLOCK_LEAF)).toBeNull();
    expect(toolGroupOf(BLOCK_GLASS)).toBeNull();
    expect(toolGroupOf(BLOCK_AIR)).toBeNull();
  });

  it('Faktor nur für die passende Gruppe, sonst wie Hand', () => {
    expect(miningPower(null, BLOCK_STONE)).toBeCloseTo(SWING_POWER * 0.6);
    expect(miningPower('spitzhacke-holz', BLOCK_STONE)).toBeCloseTo(SWING_POWER * 1.6);
    expect(miningPower('spitzhacke-stein', BLOCK_STONE)).toBeCloseTo(SWING_POWER * 2.5);
    expect(miningPower('spitzhacke-erz', BLOCK_ORE)).toBeCloseTo(SWING_POWER * 4);
    // falsches Werkzeug = Hand
    expect(miningPower('axt-erz', BLOCK_STONE)).toBeCloseTo(SWING_POWER * 0.6);
    expect(miningPower('schaufel-erz', BLOCK_WOOD)).toBe(SWING_POWER);
    expect(toolFactor('spitzhacke-erz', BLOCK_LEAF)).toBe(1);
    expect(TOOL_FACTOR).toEqual({ holz: 1.5, stein: 2, erz: 3 });
  });

  it('stepMining schürft mit dem passenden Werkzeug in weniger Schlägen', () => {
    const hand = swingsWith(BLOCK_STONE, null);
    const holz = swingsWith(BLOCK_STONE, 'spitzhacke-holz');
    const stein = swingsWith(BLOCK_STONE, 'spitzhacke-stein');
    const erz = swingsWith(BLOCK_STONE, 'spitzhacke-erz');
    expect(hand).toBe(swingsNeeded(BLOCK_STONE));
    expect(holz).toBe(swingsNeeded(BLOCK_STONE, 'spitzhacke-holz'));
    expect(hand).toBeGreaterThan(holz);
    expect(holz).toBeGreaterThan(stein);
    expect(stein).toBeGreaterThanOrEqual(erz);
    expect(erz).toBeGreaterThanOrEqual(1);
    // Falsches Werkzeug ändert nichts; Laub bleibt mit jedem Werkzeug ein Schlag.
    expect(swingsWith(BLOCK_STONE, 'axt-erz')).toBe(hand);
    expect(swingsWith(BLOCK_LEAF, 'spitzhacke-erz')).toBe(swingsNeeded(BLOCK_LEAF));
  });

  it('meldet das helfende Werkzeug nur bei passender Gruppe', () => {
    const t = { key: 'a', blockId: BLOCK_STONE };
    expect(stepMining(idle, { target: t, tool: 'spitzhacke-holz', held: true, tap: false }, 0.05).toolUsed).toBe('spitzhacke-holz');
    expect(stepMining(idle, { target: t, tool: 'axt-holz', held: true, tap: false }, 0.05).toolUsed).toBeNull();
    expect(stepMining(idle, { target: t, held: true, tap: false }, 0.05).toolUsed).toBeNull();
  });

  it('wählt das beste passende Werkzeug im Beutel selbst', () => {
    expect(autoTool({}, BLOCK_STONE)).toBeNull();
    expect(autoTool({ 'spitzhacke-holz': 1 }, BLOCK_STONE)).toBe('spitzhacke-holz');
    expect(autoTool({ 'spitzhacke-holz': 1, 'spitzhacke-erz': 1, 'axt-erz': 1 }, BLOCK_STONE)).toBe('spitzhacke-erz');
    expect(autoTool({ 'axt-stein': 1 }, BLOCK_STONE)).toBeNull();
    expect(autoTool({ 'axt-stein': 1 }, BLOCK_LEAF)).toBeNull();
  });

  it('Auto-Werkzeug ist an, außer ?werkzeug=0 oder gespeichert 0', () => {
    expect(autoToolEnabled(undefined, null)).toBe(true);
    expect(autoToolEnabled({ search: '?werkzeug=0', hash: '' })).toBe(false);
    expect(autoToolEnabled({ search: '', hash: '#/x?werkzeug=aus' })).toBe(false);
    expect(autoToolEnabled({ search: '', hash: '' }, '0')).toBe(false);
    expect(autoToolEnabled({ search: '?werkzeug=1', hash: '' }, '0')).toBe(true);
  });
});

describe('Werkbank und Rezepte (#1841)', () => {
  const stocked = (beutel: Record<string, number>) => ({ ...createKreislaufState(), beutel });

  it('Werkbank ist ein angehängter, baubarer und abbaubarer Block', () => {
    expect(BLOCK_WERKBANK).toBe(39);
    expect(VOXEL_BLOCK_DEFS.length).toBeGreaterThan(BLOCK_WERKBANK);
    expect(VOXEL_BLOCK_DEFS[BLOCK_WERKBANK]).toMatchObject({ key: 'werkbank', solid: true, placeable: true });
    expect(Number.isFinite(hardnessOf(BLOCK_WERKBANK))).toBe(true);
    expect(dropsOf(BLOCK_WERKBANK, [0, 0, 0])).toEqual([{ item: 'werkbank', count: 1 }]);
  });

  it('jedes Werkzeug hat genau ein Rezept mit Station Werkbank, die Werkbank selbst geht überall', () => {
    for (const key of TOOL_KEYS) {
      const r = KLOETZCHEN_RECIPES.filter((x) => x.makes[0]!.item === key);
      expect(r, key).toHaveLength(1);
      expect(r[0]!.station).toBe(STATION_WERKBANK);
    }
    expect(KLOETZCHEN_RECIPES.find((r) => r.id === 'werkbank')!.station).toBeUndefined();
    for (const i of KLOETZCHEN_ITEMS.filter((x) => TOOL_KEYS.includes(x.id as ToolKey))) {
      expect(i.maxStack).toBe(1);
      expect(i.tags).toContain('werkzeug');
    }
    expect(KLOETZCHEN_HUD.items).toBe(KLOETZCHEN_ITEMS);
  });

  it('Werkzeug basteln geht nur mit Werkbank in der Nähe, alles oder nichts', () => {
    const state = stocked({ planken: 3, zweig: 2 });
    const recipe = RECIPES.find((r) => r.id === 'spitzhacke-holz')!;
    expect(canCraft(state, recipe)).toBe(false);
    expect(canCraft(state, recipe, [STATION_WERKBANK])).toBe(true);
    expect(craft(state, 'spitzhacke-holz')).toBeNull();
    const made = craft(state, 'spitzhacke-holz', [STATION_WERKBANK])!;
    expect(made.beutel['spitzhacke-holz']).toBe(1);
    expect(made.beutel.planken ?? 0).toBe(0);
    expect(made.beutel.zweig ?? 0).toBe(0);
    // ein zweites derselben Art bringt nichts
    expect(canCraft({ ...made, beutel: { ...made.beutel, planken: 3, zweig: 2 } }, recipe, [STATION_WERKBANK])).toBe(false);
  });

  it('Werkbank basteln geht überall aus 4 Planken', () => {
    const made = craft(stocked({ planken: 4 }), 'werkbank')!;
    expect(made.beutel.werkbank).toBe(1);
  });

  it('Bastelbuch: „Du brauchst“ nennt fehlende Zutaten und die Werkbank', () => {
    const recipe = RECIPES.find((r) => r.id === 'axt-stein')!;
    expect(missingOf(stocked({}), recipe)).toEqual(['3 Pflaster', '2 Zweig', 'eine Werkbank in der Nähe']);
    expect(missingOf(stocked({ pflaster: 1, zweig: 2 }), recipe, [STATION_WERKBANK])).toEqual(['2 Pflaster']);
    expect(missingOf(stocked({ pflaster: 3, zweig: 2 }), recipe, [STATION_WERKBANK])).toEqual([]);
  });

  it('findet eine Werkbank nur im Umkreis von 3 Blöcken', () => {
    const at = (bx: number, by: number, bz: number) => (x: number, y: number, z: number) => (x === bx && y === by && z === bz ? BLOCK_WERKBANK : BLOCK_AIR);
    expect(stationsAround(at(10, 5, 10), [10.5, 5, 12.5])).toEqual([STATION_WERKBANK]);
    expect(stationsAround(at(10, 5, 10), [10.5, 5, 14.5])).toEqual([]);
    expect(stationsAround(() => BLOCK_AIR, [0, 0, 0])).toEqual([]);
  });

  it('Rezepte ohne Station und Fundstücke verhalten sich wie vorher', () => {
    const s = collectDrops(createKreislaufState(), [{ item: 'holz', count: 1 }]);
    expect(craft(s, 'planken')!.beutel.planken).toBe(2);
  });
});

describe('Abnutzung und Reparatur: nie Verlust (#1841)', () => {
  it('zeigt vier Stufen und bleibt bei „braucht Pflege“ stehen', () => {
    expect(WEAR_LABELS).toEqual(['wie neu', 'gebraucht', 'abgenutzt', 'braucht Pflege']);
    expect([0, 149, 150, 399, 400, 799, 800, 5000].map(wearStageOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    let s: KreislaufState = { ...createKreislaufState(), beutel: { 'axt-holz': 1 } };
    for (let i = 0; i < WEAR_MAX + 100; i += 1) s = wearToolSwing(s, 'axt-holz');
    expect(s.abnutzung['axt-holz']).toBe(WEAR_MAX);
    expect(toolLabel('axt-holz', s.abnutzung)).toBe('Holz-Axt (braucht Pflege)');
  });

  it('abgenutzt schürft genauso schnell, das Werkzeug bleibt im Beutel', () => {
    const fresh = swingsWith(BLOCK_WOOD, 'axt-stein');
    let s: KreislaufState = { ...createKreislaufState(), beutel: { 'axt-stein': 1 } };
    for (let i = 0; i < WEAR_MAX; i += 1) s = wearToolSwing(s, 'axt-stein');
    expect(s.beutel['axt-stein']).toBe(1);
    expect(swingsWith(BLOCK_WOOD, autoTool(s.beutel, BLOCK_WOOD))).toBe(fresh);
  });

  it('Reparatur kostet nichts, geht nur an der Werkbank und nur wenn etwas zu pflegen ist', () => {
    let s: KreislaufState = { ...createKreislaufState(), beutel: { 'spitzhacke-erz': 1, planken: 5 } };
    expect(repairTools(s, [STATION_WERKBANK])).toBeNull(); // nichts abgenutzt
    for (let i = 0; i < 200; i += 1) s = wearToolSwing(s, 'spitzhacke-erz');
    expect(needsRepair(s.abnutzung, s.beutel)).toBe(true);
    expect(repairTools(s, [])).toBeNull();
    const fixed = repairTools(s, [STATION_WERKBANK])!;
    expect(fixed.abnutzung).toEqual({});
    expect(fixed.beutel).toEqual(s.beutel);
    expect(needsRepair(fixed.abnutzung, fixed.beutel)).toBe(false);
  });

  it('speichert die Abnutzung und liest Kaputtes tolerant', () => {
    let s = createKreislaufState();
    s = wearToolSwing(s, 'schaufel-holz');
    s = wearToolSwing(s, 'schaufel-holz');
    expect(parseKreislauf(serializeKreislauf(s)).abnutzung).toEqual({ 'schaufel-holz': 2 });
    expect(parseKreislauf(JSON.stringify({ v: 1, abnutzung: { 'schaufel-holz': 'x', unbekannt: 3, 'axt-erz': 99999 } })).abnutzung).toEqual({ 'axt-erz': WEAR_MAX });
    // Stand ohne Feld (vor #1841) lädt unverändert
    expect(parseKreislauf(JSON.stringify({ v: 1, beutel: { holz: 2 } })).abnutzung).toEqual({});
  });
});
