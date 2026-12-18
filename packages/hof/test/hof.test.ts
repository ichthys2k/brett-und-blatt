import { describe, expect, it } from 'vitest';
import { STATION_HELPERS, stationMs, STATIONS, collectStation, productStock, spendProduct, startStation, stationStatus, HOF_MARKS, HYBRIDS, PLANTS, RECIPES, hofMarks, canCook, cookRecipe, hofBoosts, isCooked, recipeById, PLOTS_START, WATER_PER_DAY, WATER_PER_GAME, albumCount, albumHas, createHof, cross, crossPreview, crossResult, dayKey, earnWater, harvest, isUnlocked, plotsAdjacent, unlockedPlants, mergeHof, plantById, plotStatus, sanitizeHof, sow, spendStock, stock, water, waterBalance, type HofState } from '../src';

const NOW = new Date(2027, 4, 10, 12).getTime();
const MIN = 60_000;

/** Ein Hof mit genug Wasser für alles. */
function wet(): HofState {
  let s = createHof();
  for (let i = 0; i < 4; i++) s = earnWater(s, 'a', NOW + i * 24 * 3600_000, WATER_PER_DAY).state;
  return s;
}

describe('Wasser aus Partien', () => {
  it('eine Partie bringt Wasser, höchstens die Tagesration', () => {
    let s = createHof();
    expect(earnWater(s, 'a', NOW).gained).toBe(WATER_PER_GAME);
    for (let i = 0; i < 20; i++) s = earnWater(s, 'a', NOW + i).state;
    expect(waterBalance(s)).toBe(WATER_PER_DAY);
    expect(earnWater(s, 'a', NOW).gained).toBe(0);
  });

  it('am nächsten Tag gibt es wieder Wasser; die Tagesration gilt über alle Geräte', () => {
    let s = earnWater(createHof(), 'a', NOW, WATER_PER_DAY).state;
    expect(earnWater(s, 'b', NOW).gained).toBe(0);
    s = earnWater(s, 'b', NOW + 24 * 3600_000).state;
    expect(waterBalance(s)).toBe(WATER_PER_DAY + WATER_PER_GAME);
    expect(dayKey(NOW)).toBe('2027-05-10');
  });

  it('ungültige Mengen bringen nichts', () => {
    for (const bad of [0, -3, Number.NaN]) expect(earnWater(createHof(), 'a', NOW, bad).gained).toBe(0);
  });
});

describe('Säen, Gießen, Ernten', () => {
  it('der Kreislauf: säen, gießen, warten, ernten', () => {
    const weizen = plantById('weizen')!;
    let s = sow(wet(), 'a', 0, 'weizen', NOW);
    expect(plotStatus(s, 0, NOW)).toBe('growing');
    for (let i = 0; i < weizen.water; i++) s = water(s, 'a', 0, NOW);
    expect(plotStatus(s, 0, NOW + weizen.growMs - 1)).toBe('growing');
    expect(plotStatus(s, 0, NOW + weizen.growMs)).toBe('ready');
    s = harvest(s, 'a', 0, NOW + weizen.growMs);
    expect(stock(s).weizen).toBe(weizen.yield);
    expect(plotStatus(s, 0, NOW + weizen.growMs)).toBe('empty');
  });

  it('Zeit allein reicht nicht, Gießen allein auch nicht', () => {
    const weizen = plantById('weizen')!;
    const s = sow(wet(), 'a', 0, 'weizen', NOW);
    expect(plotStatus(s, 0, NOW + 10 * weizen.growMs)).toBe('thirsty');
    expect(harvest(s, 'a', 0, NOW + 10 * weizen.growMs)).toBe(s);
    let w = s;
    for (let i = 0; i < weizen.water; i++) w = water(w, 'a', 0, NOW);
    expect(harvest(w, 'a', 0, NOW + MIN)).toBe(w);
  });

  it('nichts verwelkt: auch nach Tagen ist das Beet noch reif', () => {
    const weizen = plantById('weizen')!;
    let s = sow(wet(), 'a', 1, 'weizen', NOW);
    for (let i = 0; i < weizen.water; i++) s = water(s, 'a', 1, NOW);
    expect(plotStatus(s, 1, NOW + 30 * 24 * 3600_000)).toBe('ready');
  });

  it('gegossen wird nur, was Wasser braucht, und nur mit Wasser im Vorrat', () => {
    const dry = sow(createHof(), 'a', 0, 'weizen', NOW);
    expect(water(dry, 'a', 0, NOW)).toBe(dry);
    let s = sow(wet(), 'a', 0, 'weizen', NOW);
    const before = waterBalance(s);
    s = water(water(water(s, 'a', 0, NOW), 'a', 0, NOW), 'a', 0, NOW);
    expect(waterBalance(s)).toBe(before - plantById('weizen')!.water);
  });

  it('gesät wird nur auf ein leeres, vorhandenes Beet', () => {
    const s = sow(createHof(), 'a', 0, 'weizen', NOW);
    expect(sow(s, 'a', 0, 'honig', NOW)).toBe(s);
    expect(sow(createHof(), 'a', PLOTS_START, 'weizen', NOW).plots).toEqual({});
    expect(sow(createHof(), 'a', -1, 'weizen', NOW).plots).toEqual({});
    expect(sow(createHof(), 'a', 0, 'unkraut' as never, NOW).plots).toEqual({});
  });

  it('alle fünf Pflanzen wachsen und geben Ernte', () => {
    let s = wet();
    PLANTS.forEach((p, i) => {
      if (i >= PLOTS_START) return;
      s = sow(s, 'a', i, p.id, NOW);
      for (let k = 0; k < p.water; k++) s = water(s, 'a', i, NOW);
      s = harvest(s, 'a', i, NOW + p.growMs);
      expect(stock(s)[p.id]).toBe(p.yield);
    });
  });

  it('Ernte lässt sich als Zutat verbrauchen, aber nie mehr als da ist', () => {
    let s = sow(wet(), 'a', 0, 'weizen', NOW);
    const weizen = plantById('weizen')!;
    for (let i = 0; i < weizen.water; i++) s = water(s, 'a', 0, NOW);
    s = harvest(s, 'a', 0, NOW + weizen.growMs);
    expect(spendStock(s, 'a', 'weizen', weizen.yield + 1)).toBe(s);
    s = spendStock(s, 'a', 'weizen', 2);
    expect(stock(s).weizen).toBe(weizen.yield - 2);
  });
});

describe('Abgleich und Bereinigung', () => {
  it('Wasser und Ernte: je Gerät der größere Wert, kommutativ und idempotent', () => {
    const a = earnWater(createHof(), 'a', NOW).state;
    const b = earnWater(createHof(), 'b', NOW + 1).state;
    const ab = mergeHof(a, b);
    expect(waterBalance(ab)).toBe(waterBalance(mergeHof(b, a)));
    expect(mergeHof(ab, ab)).toEqual(ab);
    expect(mergeHof(a, a)).toEqual(a);
  });

  it('Beete mit gleichem Zeitstempel: dasselbe Ergebnis in beiden Richtungen (PKG-9)', () => {
    const base = createHof();
    const a: HofState = { ...base, plots: { '0': { plant: 'weizen', at: 5 } } };
    const b: HofState = { ...base, plots: { '0': { plant: 'moehre', at: 5 } } } as HofState;
    expect(mergeHof(a, b)).toEqual(mergeHof(b, a));
    expect(mergeHof(mergeHof(a, b), a)).toEqual(mergeHof(a, b));
  });

  it('Beete: die jüngste Änderung gewinnt, in beiden Richtungen', () => {
    const base = sow(wet(), 'a', 0, 'weizen', NOW);
    const later = sow(water(base, 'a', 0, NOW + MIN), 'a', 1, 'honig', NOW + 2 * MIN);
    const merged = mergeHof(base, later);
    expect(merged.plots['0']!.watered).toBe(1);
    expect(merged.plots['1']!.plant).toBe('honig');
    expect(mergeHof(later, base).plots).toEqual(merged.plots);
    expect(mergeHof(merged, later)).toEqual(merged);
  });

  it('Bereinigung wirft nicht und verwirft Kaputtes', () => {
    expect(sanitizeHof(null)).toEqual(createHof());
    expect(sanitizeHof('x')).toEqual(createHof());
    const dirty = sanitizeHof({ version: 1, devices: { a: { waterEarned: -5, harvested: { weizen: 'x', honig: 4, unkraut: 9 }, waterDays: { kaputt: 3, '2027-01-01': 2 } } }, plots: { '0': { plant: 'weizen', sownAt: NOW, watered: 1, at: 5 }, '99': { plant: 'weizen', sownAt: NOW, at: 1 }, '1': { plant: 'unkraut', sownAt: NOW, at: 2 } } });
    expect(dirty.devices.a).toEqual({ waterEarned: 0, waterUsed: 0, waterDays: { '2027-01-01': 2 }, harvested: { honig: 4 }, spent: {}, crossed: 0, album: 0 });
    expect(Object.keys(dirty.plots).sort()).toEqual(['0', '1']);
    expect(dirty.plots['1']).toEqual({ at: 2 });
    expect(JSON.parse(JSON.stringify(dirty))).toEqual(dirty);
  });
});

/** Zwei reife Beete mit zwei Grundpflanzen nebeneinander (Beet 0 und 1). */
function ripe(a: 'weizen' | 'honig' | 'salz' | 'aepfel' | 'kuerbis', b: 'weizen' | 'honig' | 'salz' | 'aepfel' | 'kuerbis'): { state: HofState; at: number } {
  let s = wet();
  const at = NOW + 20 * 3600_000;
  [a, b].forEach((id, i) => {
    s = sow(s, 'a', i, id, NOW);
    for (let k = 0; k < plantById(id)!.water; k++) s = water(s, 'a', i, NOW);
  });
  return { state: s, at };
}

describe('Kreuzen und Album (H3)', () => {
  it('jedes Paar aus zwei Grundpflanzen hat genau eine Kreuzung, in beiden Richtungen gleich', () => {
    const base = PLANTS.filter((p) => !p.parents);
    let pairs = 0;
    for (const x of base) for (const y of base) {
      if (x.id === y.id) expect(crossResult(x.id, y.id)).toBeUndefined();
      else {
        expect(crossResult(x.id, y.id)).toBeDefined();
        expect(crossResult(x.id, y.id)).toBe(crossResult(y.id, x.id));
        pairs += 1;
      }
    }
    expect(pairs / 2).toBe(HYBRIDS.length);
    expect(new Set(HYBRIDS.map((h) => h.id)).size).toBe(HYBRIDS.length);
  });

  it('Kreuzungen wachsen länger und bringen mehr als der Durchschnitt der Eltern', () => {
    for (const h of HYBRIDS) {
      const [a, b] = h.parents!.map((id) => plantById(id)!);
      expect(h.growMs).toBeGreaterThan((a!.growMs + b!.growMs) / 2);
      expect(h.yield).toBeGreaterThan((a!.yield + b!.yield) / 2 - 0.5);
      expect(h.water).toBe(Math.max(a!.water, b!.water));
    }
  });

  it('Beete liegen nebeneinander, nicht schräg', () => {
    expect(plotsAdjacent(0, 1)).toBe(true);
    expect(plotsAdjacent(0, 2)).toBe(true);
    expect(plotsAdjacent(1, 2)).toBe(false);
    expect(plotsAdjacent(0, 3)).toBe(false);
    expect(plotsAdjacent(2, 2)).toBe(false);
  });

  it('Kreuzen: reif, nebeneinander, verschieden; die Kreuzung wird freigeschaltet, beide Beete sind leer', () => {
    const { state, at } = ripe('weizen', 'honig');
    const honigkorn = crossResult('weizen', 'honig')!;
    expect(crossPreview(state, 0, 1, at)!.id).toBe(honigkorn.id);
    expect(isUnlocked(state, honigkorn.id)).toBe(false);
    const done = cross(state, 'a', 0, 1, at);
    expect(isUnlocked(done, honigkorn.id)).toBe(true);
    expect(plotStatus(done, 0, at)).toBe('empty');
    expect(plotStatus(done, 1, at)).toBe('empty');
    expect(stock(done).weizen).toBe(0);
    expect(unlockedPlants(done).map((p) => p.id)).toContain(honigkorn.id);
  });

  it('Kreuzen klappt nicht bei gleichen Pflanzen, nicht reifen oder nicht benachbarten Beeten', () => {
    const same = ripe('weizen', 'weizen');
    expect(cross(same.state, 'a', 0, 1, same.at)).toBe(same.state);
    const young = ripe('weizen', 'honig');
    expect(cross(young.state, 'a', 0, 1, NOW)).toBe(young.state);
    expect(cross(young.state, 'a', 0, 3, young.at)).toBe(young.state);
  });

  it('eine Kreuzung lässt sich erst nach dem Freischalten säen, danach ernten und ins Album bringen', () => {
    const { state, at } = ripe('weizen', 'honig');
    const h = crossResult('weizen', 'honig')!;
    expect(sow(state, 'a', 2, h.id, at)).toBe(state);
    let s = cross(state, 'a', 0, 1, at);
    s = sow(s, 'a', 0, h.id, at);
    expect(plotStatus(s, 0, at)).toBe('growing');
    for (let i = 0; i < h.water; i++) s = water(s, 'a', 0, at);
    expect(albumHas(s, h.id)).toBe(false);
    s = harvest(s, 'a', 0, at + h.growMs);
    expect(albumHas(s, h.id)).toBe(true);
    expect(stock(s)[h.id]).toBe(h.yield);
    expect(albumCount(s)).toBeGreaterThanOrEqual(1);
  });

  it('Album und Freischaltungen: ODER beim Abgleich, kommutativ und idempotent; Bereinigung hält die Masken im Rahmen', () => {
    const { state, at } = ripe('weizen', 'honig');
    const crossed = cross(state, 'a', 0, 1, at);
    const other = earnWater(createHof(), 'b', NOW).state;
    const m = mergeHof(crossed, other);
    expect(mergeHof(other, crossed)).toEqual(m);
    expect(mergeHof(m, m)).toEqual(m);
    expect(isUnlocked(m, crossResult('weizen', 'honig')!.id)).toBe(true);
    const dirty = sanitizeHof({ version: 1, devices: { a: { crossed: 2 ** 40 + 1, album: -5 } }, plots: {} });
    expect(dirty.devices.a!.crossed).toBeLessThan(2 ** PLANTS.length);
    expect(dirty.devices.a!.album).toBe(0);
  });
});

/** Ein Hof mit so viel Ernte einer Pflanze (über zwei Ernten pro Beet nach Bedarf). */
function withStock(plant: 'weizen' | 'honig' | 'salz' | 'aepfel' | 'kuerbis', amount: number): HofState {
  let s = wet();
  const p = plantById(plant)!;
  const at = NOW;
  let guard = 0;
  while (stock(s)[plant] < amount && guard++ < 20) {
    s = earnWater(s, 'a', at + guard * 24 * 3600_000, WATER_PER_DAY).state;
    s = sow(s, 'a', 0, plant, at);
    for (let k = 0; k < p.water; k++) s = water(s, 'a', 0, at);
    s = harvest(s, 'a', 0, at + p.growMs);
  }
  return s;
}

describe('Zutaten und Rezepte (H4)', () => {
  it('jedes Rezept hat eine bekannte Pflanze, eine Gebäudeart und eine eindeutige Kennung', () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const r of RECIPES) {
      expect(PLANTS.some((p) => p.id === r.plant)).toBe(true);
      expect(r.percent).toBeGreaterThan(0);
      expect(r.amount).toBeGreaterThan(0);
    }
    // jede der 15 Pflanzen hat ein Rezept
    expect(new Set(RECIPES.map((r) => r.plant)).size).toBe(PLANTS.length);
  });

  it('Kochen verbraucht die Ernte, merkt das Rezept dauerhaft und gilt nur einmal', () => {
    const rezept = recipeById('mehlsack')!;
    let s = withStock('weizen', rezept.amount);
    const before = stock(s).weizen;
    expect(canCook(s, 'mehlsack')).toBe(true);
    s = cookRecipe(s, 'a', 'mehlsack');
    expect(isCooked(s, 'mehlsack')).toBe(true);
    expect(stock(s).weizen).toBe(before - rezept.amount);
    expect(canCook(s, 'mehlsack')).toBe(false);
    expect(cookRecipe(s, 'a', 'mehlsack')).toBe(s);
    expect(hofBoosts(s)).toEqual({ mill: 5 });
  });

  it('ohne genug Ernte geht nichts, unbekannte Rezepte auch nicht', () => {
    const s = createHof();
    expect(cookRecipe(s, 'a', 'mehlsack')).toBe(s);
    expect(cookRecipe(s, 'a', 'gibt-es-nicht')).toBe(s);
    expect(canCook(s, 'mehlsack')).toBe(false);
  });

  it('Abgleich vereinigt gekochte Rezepte; Bereinigung wirft Unbekanntes raus', () => {
    const a = cookRecipe(withStock('weizen', 6), 'a', 'mehlsack');
    const b = cookRecipe(withStock('salz', 4), 'b', 'salzsud');
    const m = mergeHof(a, b);
    expect(mergeHof(b, a)).toEqual(m);
    expect(mergeHof(m, m)).toEqual(m);
    expect(hofBoosts(m)).toEqual({ mill: 5, saltworks: 5 });
    const dirty = sanitizeHof({ version: 1, devices: { a: { cooked: { mehlsack: 1, unfug: 1 } } }, plots: {} });
    expect(dirty.devices.a!.cooked).toEqual({ mehlsack: 1 });
  });
});

describe('Marken für die Stempel', () => {
  it('ein leerer Hof hat keine Marke; die erste Ernte setzt die erste', () => {
    expect(hofMarks(createHof(), RECIPES.length)).toBe(0);
    const s = withStock('weizen', 3);
    expect(hofMarks(s, RECIPES.length) & 1).toBe(1);
  });

  it('Rezepte setzen die Koch-Marken, das erste und – nach allen – die letzte', () => {
    let s = withStock('weizen', 6);
    s = cookRecipe(s, 'a', 'mehlsack');
    expect((hofMarks(s, RECIPES.length) >> 4) & 1).toBe(1);
    expect((hofMarks(s, RECIPES.length) >> 5) & 1).toBe(0);
    // mit nur einem Rezept im Spiel wäre „alle“ schon erreicht
    expect((hofMarks(s, 1) >> 5) & 1).toBe(1);
  });

  it('es gibt genau so viele Marken wie Bits, und alle Namen sind eindeutig', () => {
    expect(HOF_MARKS.length).toBe(6);
    expect(new Set(HOF_MARKS).size).toBe(HOF_MARKS.length);
  });
});

describe('Stationen: Mühle, Bienenhaus, Hühnerstall (H5)', () => {
  const muehle = STATIONS.find((s) => s.id === 'muehle')!;

  it('ein Auftrag verbraucht die Ernte, dauert seine Zeit und liefert dann mehr, als hineinkam', () => {
    let s = withStock('weizen', muehle.amount);
    const before = stock(s).weizen;
    expect(stationStatus(s, 'muehle', NOW)).toBe('idle');
    s = startStation(s, 'a', 'muehle', NOW);
    expect(stock(s).weizen).toBe(before - muehle.amount);
    expect(stationStatus(s, 'muehle', NOW + muehle.ms - 1)).toBe('working');
    expect(stationStatus(s, 'muehle', NOW + muehle.ms)).toBe('done');
    expect(collectStation(s, 'a', 'muehle', NOW + muehle.ms - 1)).toBe(s);
    s = collectStation(s, 'a', 'muehle', NOW + muehle.ms);
    expect(productStock(s).mehl).toBe(muehle.out);
    expect(muehle.out * 3).toBeGreaterThan(muehle.amount);
    expect(stationStatus(s, 'muehle', NOW + muehle.ms)).toBe('idle');
  });

  it('nichts verfällt: ein fertiger Auftrag wartet beliebig lange', () => {
    let s = startStation(withStock('weizen', muehle.amount), 'a', 'muehle', NOW);
    expect(stationStatus(s, 'muehle', NOW + 90 * 24 * 3600_000)).toBe('done');
    s = collectStation(s, 'a', 'muehle', NOW + 90 * 24 * 3600_000);
    expect(productStock(s).mehl).toBeGreaterThan(0);
  });

  it('ohne Ernte oder bei besetzter Station startet nichts', () => {
    const empty = createHof();
    expect(startStation(empty, 'a', 'muehle', NOW)).toBe(empty);
    const busy = startStation(withStock('weizen', 4), 'a', 'muehle', NOW);
    expect(startStation(busy, 'a', 'muehle', NOW + 1)).toBe(busy);
    expect(startStation(createHof(), 'a', 'gibt-es-nicht' as never, NOW)).toEqual(createHof());
  });

  it('Mehl ersetzt beim Kochen drei Weizen, aber keine anderen Pflanzen; Eier ersetzen je eine beliebige', () => {
    let s = withStock('weizen', 2);
    s = startStation(s, 'a', 'muehle', NOW);
    s = collectStation(s, 'a', 'muehle', NOW + muehle.ms);
    // Mehlsack braucht 6 Weizen; 3 durch ein Mehl gedeckt, der Rest aus dem Vorrat
    const need = recipeById('mehlsack')!.amount;
    expect(canCook(s, 'mehlsack')).toBe(stock(s).weizen + 3 >= need);
    const salz = recipeById('salzsud')!;
    expect(canCook(s, 'salzsud')).toBe(false);
    expect(salz.plant).toBe('salz');
  });

  it('Kochen nimmt erst die Ernte, dann Produkte; ein Rezept ohne genug Deckung geht nicht', () => {
    let s = withStock('weizen', 8);
    s = startStation(s, 'a', 'muehle', NOW);
    s = collectStation(s, 'a', 'muehle', NOW + muehle.ms);
    const mehl = productStock(s).mehl;
    const weizen = stock(s).weizen;
    const need = recipeById('mehlsack')!.amount;
    s = cookRecipe(s, 'a', 'mehlsack');
    expect(isCooked(s, 'mehlsack')).toBe(true);
    if (weizen >= need) expect(productStock(s).mehl).toBe(mehl);
    else expect(productStock(s).mehl).toBeLessThan(mehl);
    expect(spendProduct(createHof(), 'a', 'mehl', 1)).toEqual(createHof());
  });

  it('Abgleich: Zähler je Gerät der größere Wert, Aufträge die jüngste Änderung; Bereinigung', () => {
    const a = startStation(withStock('weizen', 2), 'a', 'muehle', NOW);
    const b = collectStation(a, 'a', 'muehle', NOW + muehle.ms);
    const m = mergeHof(a, b);
    expect(mergeHof(b, a)).toEqual(m);
    expect(mergeHof(m, m)).toEqual(m);
    expect(productStock(m).mehl).toBe(muehle.out);
    expect(m.stations!.muehle!.startedAt).toBeUndefined();
    const dirty = sanitizeHof({ version: 1, devices: { a: { produced: { mehl: 2, unfug: 4 }, usedProducts: { mehl: -1 } } }, plots: {}, stations: { muehle: { startedAt: NOW, at: 3 }, unfug: { at: 1 } } });
    expect(dirty.devices.a!.produced).toEqual({ mehl: 2 });
    expect(Object.keys(dirty.stations!)).toEqual(['muehle']);
  });
});

describe('Bewohner helfen auf dem Hof (H5b)', () => {
  it('der eingezogene Helfer halbiert die Zeit seiner Station, die anderen nicht', () => {
    for (const st of STATIONS) {
      expect(stationMs(st.id)).toBe(st.ms);
      expect(stationMs(st.id, [STATION_HELPERS[st.id].resident])).toBe(Math.round(st.ms / 2));
      const others = Object.values(STATION_HELPERS).filter((h) => h.resident !== STATION_HELPERS[st.id].resident).map((h) => h.resident);
      expect(stationMs(st.id, others)).toBe(st.ms);
    }
  });

  it('mit Helfer ist ein Auftrag früher fertig, ohne Helfer nicht', () => {
    const muehle = STATIONS.find((s) => s.id === 'muehle')!;
    const s = startStation(withStock('weizen', 2), 'a', 'muehle', NOW, ['dachs']);
    expect(stationStatus(s, 'muehle', NOW + muehle.ms / 2, ['dachs'])).toBe('done');
    expect(stationStatus(s, 'muehle', NOW + muehle.ms / 2)).toBe('working');
    expect(collectStation(s, 'a', 'muehle', NOW + muehle.ms / 2)).toBe(s);
    expect(productStock(collectStation(s, 'a', 'muehle', NOW + muehle.ms / 2, ['dachs'])).mehl).toBe(muehle.out);
  });

  it('jeder Helfer ist ein Bewohner aus Brezelbach', () => {
    const ids = ['dachs', 'igel', 'gans'];
    for (const h of Object.values(STATION_HELPERS)) expect(ids).toContain(h.resident);
  });
});

describe('Abstimmung: wie lange dauert der ganze Hof?', () => {
  /** Wasser für alle Rezepte (nur über Beete, ohne Stationen) und für alle Kreuzungen. */
  const waterFor = (): number => {
    let total = 0;
    for (const r of RECIPES) {
      const plant = plantById(r.plant)!;
      total += Math.ceil(r.amount / plant.yield) * plant.water;
    }
    for (const h of HYBRIDS) {
      const [a, b] = h.parents!.map((id) => plantById(id)!);
      total += a!.water + b!.water;
    }
    return total;
  };

  it('alle Rezepte und Kreuzungen brauchen zusammen etwa 100 bis 200 Wasser, also gut zwei Wochen Spielzeit', () => {
    const total = waterFor();
    expect(total).toBeGreaterThanOrEqual(100);
    expect(total).toBeLessThanOrEqual(200);
    // Mit voller Tagesration dauert es zwischen 8 und 17 Tagen.
    expect(total / WATER_PER_DAY).toBeGreaterThan(8);
    expect(total / WATER_PER_DAY).toBeLessThan(17);
  });

  it('die längste Wachszeit bleibt unter einem Tag (nichts wartet länger als die Tagesration)', () => {
    for (const p of PLANTS) expect(p.growMs).toBeLessThanOrEqual(12 * 3600_000);
  });

  it('kein Rezept gibt mehr als 8 %, eine Gebäudeart zusammen höchstens 16 %', () => {
    for (const r of RECIPES) expect(r.percent).toBeLessThanOrEqual(8);
    const sum: Record<string, number> = {};
    for (const r of RECIPES) sum[r.building] = (sum[r.building] ?? 0) + r.percent;
    expect(Math.max(...Object.values(sum))).toBeLessThanOrEqual(16);
  });
});
