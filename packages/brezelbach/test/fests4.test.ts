import { describe, expect, it } from 'vitest';
import {
  CROWN_BANDS,
  CROWN_PERCENT,
  FESTIVALS,
  FEST_GUILDS,
  HARVEST_FACTS,
  HARVEST_NEEDS,
  MAIBAUM_PERCENT,
  SHARE_NEEDED,
  awardFestItem,
  balance,
  bindBand,
  bringHarvest,
  buildingRate,
  canBindBand,
  canBringHarvest,
  canFindSpitze,
  canShareHarvest,
  createBrezelbach,
  crownBands,
  crownFactor,
  findSpitze,
  hasFestItem,
  harvestBrought,
  harvestRoom,
  harvestStock,
  GARLANDS,
  GARLAND_PERCENT_CAP,
  canHangGarland,
  garlandCount,
  garlandPercent,
  hangGarland,
  maibaumDone,
  maibaumFactor,
  maibaumWreath,
  mergeBrezelbach,
  sanitizeBrezelbach,
  shareHarvest,
  type BrezelbachState,
} from '../src';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const day = at(2027, 10, 1);

/** Ein Dorf mit vielen Gebäuden: 25 Mühlen, 25 Bienenhäuser usw. */
const farm = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 1, bought: { mill: 25, beehive: 25, saltworks: 25, monastery: 15, 'market-stall': 25, oven: 3 }, lastTick: 0, days: {} };
  return s;
};

describe('Erntedank: Gaben, Erntekrone, Teilen (#956)', () => {
  it('Gaben mehrfach einbringen: je 5 Gebäude eine, im ganzen Fest', () => {
    let s = farm();
    expect(harvestRoom(s, 'weizen', day)).toBe(5);
    expect(harvestRoom(s, 'aepfel', day)).toBe(5);
    expect(harvestRoom(s, 'weizen', at(2027, 7, 1))).toBe(0);
    for (let i = 0; i < 5; i++) {
      expect(canBringHarvest(s, 'weizen', day)).toBe(true);
      s = bringHarvest(s, 'a', 'weizen', day);
    }
    expect(harvestBrought(s, 'weizen', day)).toBe(5);
    expect(harvestStock(s, 'weizen', day)).toBe(5);
    expect(canBringHarvest(s, 'weizen', day)).toBe(false);
    expect(bringHarvest(s, 'a', 'weizen', day)).toBe(s);
    expect(hasFestItem(s, 'erntedank', 0)).toBe(true);
    // nur mit genug Gebäuden
    const poor = createBrezelbach();
    poor.devices.a = { earned: 0, spent: 0, clicks: 0, bought: { mill: 4 }, lastTick: 0, days: {} };
    expect(canBringHarvest(poor, 'weizen', day)).toBe(false);
    expect(canBringHarvest(s, 'gibt-es-nicht', day)).toBe(false);
  });

  it('Erntekrone: fünf Bänder mit Rezepten, die Gaben werden verbraucht, jedes Band einmal', () => {
    expect(CROWN_BANDS).toHaveLength(5);
    for (const b of CROWN_BANDS) {
      expect(FEST_GUILDS).toContain(b.guild);
      for (const item of Object.keys(b.recipe)) expect(HARVEST_NEEDS.some((n) => n.item === item)).toBe(true);
    }
    let s = farm();
    expect(canBindBand(s, 'krone-1', day)).toBe(false);
    for (let i = 0; i < 3; i++) s = bringHarvest(s, 'a', 'weizen', day);
    s = bringHarvest(s, 'a', 'honig', day);
    expect(canBindBand(s, 'krone-1', day)).toBe(true);
    expect(canBindBand(s, 'krone-1', at(2027, 7, 1))).toBe(false);
    s = bindBand(s, 'a', 'krone-1', day);
    expect(hasFestItem(s, 'erntedank', 5)).toBe(true);
    expect(harvestStock(s, 'weizen', day)).toBe(0);
    expect(harvestStock(s, 'honig', day)).toBe(0);
    expect(canBindBand(s, 'krone-1', day)).toBe(false);
    expect(bindBand(s, 'a', 'krone-1', day)).toBe(s);
    expect(bindBand(s, 'a', 'krone-9', day)).toBe(s);
  });

  it('jedes Band gibt der Zunft dauerhaft +5 %', () => {
    let s = farm();
    expect(crownFactor(s, 'miller')).toBe(1);
    const before = buildingRate(s, 'mill', 1);
    for (let i = 0; i < 3; i++) s = bringHarvest(s, 'a', 'weizen', day);
    s = bringHarvest(s, 'a', 'honig', day);
    s = bindBand(s, 'a', 'krone-1', day);
    expect(crownBands(s, 'miller')).toBe(1);
    expect(crownFactor(s, 'miller')).toBeCloseTo(1 + CROWN_PERCENT / 100, 8);
    expect(crownFactor(s, 'baker')).toBe(1);
    // +5 % Zunft und +1 % je Fund (Weizen, Honig, Band)
    expect(buildingRate(s, 'mill', 1) / before).toBeCloseTo(1.05 * 1.03, 6);
  });

  it('Teilen: Gabe in den Erntetisch, nach fünf der Stempel „Teilen macht reich“', () => {
    let s = farm();
    expect(canShareHarvest(s, 'weizen', day)).toBe(false);
    for (let i = 0; i < 5; i++) s = bringHarvest(s, 'a', 'weizen', day);
    for (let i = 0; i < SHARE_NEEDED - 1; i++) s = shareHarvest(s, 'a', 'weizen', day);
    expect(hasFestItem(s, 'erntedank', 10)).toBe(false);
    s = shareHarvest(s, 'a', 'weizen', day);
    expect(hasFestItem(s, 'erntedank', 10)).toBe(true);
    expect(harvestStock(s, 'weizen', day)).toBe(0);
    expect(shareHarvest(s, 'a', 'weizen', day)).toBe(s);
    expect(canShareHarvest(s, 'weizen', at(2027, 7, 1))).toBe(false);
  });

  it('Lerntexte zu jeder Gabe; Abgleich und Bereinigung tragen die Zähler', () => {
    for (const n of HARVEST_NEEDS) expect(HARVEST_FACTS[n.item]!.length).toBeGreaterThan(20);
    let s = farm();
    s = bringHarvest(s, 'a', 'weizen', day);
    const merged = mergeBrezelbach(s, farm());
    expect(harvestBrought(merged, 'weizen', day)).toBe(1);
    expect(harvestBrought(sanitizeBrezelbach(JSON.parse(JSON.stringify(merged))), 'weizen', day)).toBe(1);
    expect(FESTIVALS.erntedank.items[5]!.id).toBe('krone-1');
    expect(FESTIVALS.erntedank.items[10]!.id).toBe('teilen');
  });
});

describe('Maibaum: fertiger Baum und versteckte Spitze (#956)', () => {
  const may = at(2027, 4, 30);

  it('fertig mit allen sechs Schildern: +3 % auf alle Gebäude, Kranz mit allen sechs vergoldeten', () => {
    let s = farm();
    expect(maibaumDone(s)).toBe(false);
    expect(maibaumFactor(s)).toBe(1);
    for (let i = 0; i < 5; i++) s = awardFestItem(s, 'a', 'mai', i);
    expect(maibaumDone(s)).toBe(false);
    s = awardFestItem(s, 'a', 'mai', 5);
    expect(maibaumDone(s)).toBe(true);
    expect(maibaumFactor(s)).toBeCloseTo(1 + MAIBAUM_PERCENT / 100, 8);
    expect(maibaumWreath(s)).toBe(false);
    for (let i = 6; i < 12; i++) s = awardFestItem(s, 'a', 'mai', i);
    expect(maibaumWreath(s)).toBe(true);
    const plain = farm();
    const many = farm();
    // 6 Funde (+6 %) und der fertige Baum (+3 %) gegenüber einem Dorf ohne Funde
    const six = [0, 1, 2, 3, 4, 5].reduce((st, i) => awardFestItem(st, 'a', 'mai', i), many);
    expect(buildingRate(six, 'oven', 1) / buildingRate(plain, 'oven', 1)).toBeCloseTo(1.06 * 1.03, 6);
  });

  it('Maibaumklau: die Spitze ist am 30. April versteckt, einmal im Jahr, gibt Festmutscheln', () => {
    const s = farm();
    expect(canFindSpitze(s, may)).toBe(true);
    expect(canFindSpitze(s, at(2027, 4, 29))).toBe(false);
    expect(canFindSpitze(s, at(2027, 5, 1))).toBe(false);
    expect(canFindSpitze(s, at(2027, 7, 1))).toBe(false);
    const r = findSpitze(s, 'a', may);
    expect(r.pretzels).toBeGreaterThanOrEqual(100);
    expect(balance(r.state)).toBeCloseTo(balance(s) + r.pretzels, 3);
    expect(canFindSpitze(r.state, may)).toBe(false);
    expect(findSpitze(r.state, 'a', may).pretzels).toBe(0);
    expect(findSpitze(s, 'a', at(2027, 5, 1)).pretzels).toBe(0);
    // im nächsten Jahr wieder
    expect(canFindSpitze(r.state, at(2028, 4, 30))).toBe(true);
  });
});

describe('Girlanden vom Hof am Maibaum', () => {
  const mai = at(2027, 4, 28);
  const done = (): BrezelbachState => {
    let s = farm();
    for (let i = 0; i < 6; i++) s = awardFestItem(s, 'a', 'mai', i, mai);
    return s;
  };

  it('hängen nur bei fertigem Baum in der Maibaum-Zeit, jede Art einmal im Jahr', () => {
    expect(canHangGarland(farm(), 'honig', mai)).toBe(false);
    let s = done();
    expect(canHangGarland(s, 'honig', at(2027, 8, 1))).toBe(false);
    expect(canHangGarland(s, 'honig', mai)).toBe(true);
    s = hangGarland(s, 'a', 'honig', mai);
    expect(canHangGarland(s, 'honig', mai)).toBe(false);
    expect(hangGarland(s, 'a', 'honig', mai)).toEqual(s);
    expect(garlandCount(s)).toBe(1);
  });

  it('jede Girlande erhöht den Maibaum um 1 %, höchstens 6 %', () => {
    let s = done();
    const base = maibaumFactor(s);
    for (const g of GARLANDS) s = hangGarland(s, 'a', g.id, mai);
    expect(garlandPercent(s)).toBe(3);
    expect(maibaumFactor(s)).toBeCloseTo(1 + (MAIBAUM_PERCENT + 3) / 100);
    expect(maibaumFactor(s)).toBeGreaterThan(base);
    expect(GARLAND_PERCENT_CAP).toBe(6);
  });

  it('wirken nur mit fertigem Baum und überstehen das Zusammenführen', () => {
    const s = hangGarland(done(), 'a', 'weizen', mai);
    expect(garlandCount(mergeBrezelbach(s, s))).toBe(1);
    expect(maibaumFactor(sanitizeBrezelbach(s))).toBe(maibaumFactor(s));
  });
});
