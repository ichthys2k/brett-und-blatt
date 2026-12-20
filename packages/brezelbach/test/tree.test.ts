import { describe, expect, it } from 'vitest';
import {
  BRANCHES,
  DISCOVERIES,
  GLOW_FACTOR,
  GUILD_DAY_MS,
  KNOWLEDGE_PER_SEAL,
  REPEAT_GROWTH,
  applyReward,
  boostUntil,
  buildingRate,
  buy,
  canDiscover,
  clickValue,
  createBrezelbach,
  discover,
  discoveryCost,
  discoveryById,
  discoveryLevel,
  discoveryStatus,
  guildDayLength,
  guildDayUntil,
  hasDiscovery,
  jarSize,
  knowledgeBalance,
  knowledgeEarned,
  knowledgeSpent,
  mergeBrezelbach,
  owned,
  production,
  rise,
  sanitizeBrezelbach,
  staffLevel,
  startBoost,
  startGuildDay,
  tick,
  type BrezelbachState,
} from '../src';
import { COST_FACTOR } from '../src/tree';

const cost = (id: string): number => discoveryCost(discoveryById(id)!);

/** Brezeln, die der Abschnitt Nr. `rank` braucht, damit ein Aufstieg Siegel bringt (jeder Abschnitt hundertmal so viel). */
const needFor = (rank: number): number => 1e9 * 100 ** (rank - 1);

const NOW = new Date(2026, 10, 28, 12).getTime();
const MIN = 60_000;
const HOUR = 60 * MIN;

/** Ein Stand mit so viel Wissen (über die Zählung des Geräts). */
function withKnowledge(amount: number, extra: Partial<BrezelbachState['devices'][string]> = {}): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {}, knowledge: amount, ...extra };
  return s;
}

/** Entdeckt alles in der angegebenen Reihenfolge, ohne auf Wissen oder Tore zu achten (für Wirkungstests). */
function grant(state: BrezelbachState, ...ids: string[]): BrezelbachState {
  const ledger = { ...state.devices.a!, privileges: { ...(state.devices.a!.privileges ?? {}), ...Object.fromEntries(ids.map((id) => [id, 1])) } };
  return { ...state, devices: { ...state.devices, a: ledger as typeof state.devices.a & object } };
}

describe('Der Entdeckungsbaum (#941): Daten', () => {
  it('drei Äste, eindeutige Kennungen, Voraussetzungen zeigen auf Vorhandenes, keine Kreise', () => {
    expect(BRANCHES.map((b) => b.id)).toEqual(['bakery', 'village', 'guilds']);
    expect(new Set(DISCOVERIES.map((d) => d.id)).size).toBe(DISCOVERIES.length);
    expect(DISCOVERIES.length).toBeGreaterThanOrEqual(25);
    for (const d of DISCOVERIES) {
      expect(BRANCHES.some((b) => b.id === d.branch)).toBe(true);
      expect(d.name && d.text).toBeTruthy();
      expect(d.cost).toBeGreaterThan(0);
      for (const r of d.requires) {
        const dep = discoveryById(r);
        expect(dep, `${d.id} braucht ${r}`).toBeDefined();
        // Eine Voraussetzung steht höher im Baum (kleinere Ebene) oder im selben Ast auf derselben Ebene davor.
        expect(dep!.tier).toBeLessThanOrEqual(d.tier);
        expect(DISCOVERIES.indexOf(dep!)).toBeLessThan(DISCOVERIES.indexOf(d));
      }
    }
    // jeder Ast endet mit einer wiederholbaren Entdeckung
    for (const b of BRANCHES) expect(DISCOVERIES.some((d) => d.branch === b.id && d.repeatable)).toBe(true);
  });

  it('die sechs früheren Privilegien sind im Baum, Preis = Siegel × 50', () => {
    const legacy: [string, number][] = [['long-guild-day', 2], ['starter-kit', 2], ['royal-hand', 3], ['guild-league', 3], ['apprentices', 4], ['long-fest', 5]];
    for (const [id, seals] of legacy) expect(discoveryById(id)!.cost).toBe(seals * KNOWLEDGE_PER_SEAL);
  });

  it('die Kette „Holz für die Öfen“ hat acht Stufen, späte hinter dem Stadtrecht', () => {
    const chain = DISCOVERIES.filter((d) => d.id.startsWith('oven-'));
    expect(chain).toHaveLength(8);
    expect(chain[0]!.requires).toEqual([]);
    expect(chain[7]!.requires).toEqual(['oven-7']);
    expect(chain.filter((d) => d.gate).map((d) => d.id)).toEqual(['oven-5', 'oven-6', 'oven-7', 'oven-8']);
  });
});

describe('Wissen und Entdecken (#941)', () => {
  it('eine Minute Backzeit bringt eine Einheit Wissen', () => {
    let s = createBrezelbach();
    s = applyReward(s, 'a', { sessionId: 'p1', gameId: 'skat', outcome: 'win', durationMs: 20 * 60_000, opponent: 'medium' }, NOW).state;
    // Sieg gegen mittel, Dauer ≥ 20 Minuten: 20 Minuten Backzeit
    expect(knowledgeEarned(s)).toBeCloseTo(20, 6);
  });

  it('jedes Siegel ist 50 Wissen wert; die Schreibstube forscht mit dem Kloster', () => {
    let s = createBrezelbach();
    s.devices.a = { earned: needFor(1), spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {} };
    s = rise(s, 'a', NOW);
    expect(knowledgeEarned(s)).toBe(KNOWLEDGE_PER_SEAL);
    const t = { ...withKnowledge(0), devices: { a: { ...withKnowledge(0).devices.a!, bought: { monastery: 2 } } } };
    const r = tick(t, 'a', NOW + HOUR);
    expect(knowledgeEarned(r.state)).toBeCloseTo(0.5, 6);
    // mit „Fleißige Schreibstube“ doppelt
    const fast = grant(t, 'scriptorium-plus');
    expect(knowledgeEarned(tick(fast, 'a', NOW + HOUR).state)).toBeCloseTo(1, 6);
  });

  it('entdecken: Voraussetzung, Tor und Wissen müssen stimmen; das Wissen sinkt', () => {
    let s = withKnowledge(1000);
    expect(canDiscover(s, 'apprentices')).toBe(false);
    expect(discoveryStatus(s, 'apprentices')!.missingRequires).toEqual(['Königliche Hand']);
    s = discover(s, 'a', 'royal-hand');
    expect(hasDiscovery(s, 'royal-hand')).toBe(true);
    expect(knowledgeBalance(s)).toBe(1000 - cost('royal-hand'));
    expect(discover(s, 'a', 'royal-hand')).toBe(s);
    s = discover(s, 'a', 'apprentices');
    expect(knowledgeSpent(s)).toBe(cost('royal-hand') + cost('apprentices'));
    // Tor: Stadtrecht
    const gated = grant(withKnowledge(5000), 'oven-1', 'oven-2', 'oven-3', 'oven-4');
    expect(discoveryStatus(gated, 'oven-5')!.gate).toBe('Stadtrecht: Städtchen');
    expect(canDiscover(gated, 'oven-5')).toBe(false);
    // zu wenig Wissen
    expect(discoveryStatus(withKnowledge(10), 'long-guild-day')!.short).toBe(true);
    expect(discover(withKnowledge(10), 'a', 'long-guild-day')).toEqual(withKnowledge(10));
    expect(discover(s, 'a', 'gibt-es-nicht')).toBe(s);
  });

  it('wiederholbar: jede Stufe kostet ×1,4, die Stufe bleibt, kein Ende ohne Grenze', () => {
    const d = discoveryById('meister-bakery')!;
    expect(discoveryCost(d, 1)).toBe(Math.round(d.cost * COST_FACTOR));
    expect(discoveryCost(d, 2)).toBe(Math.round(d.cost * COST_FACTOR * REPEAT_GROWTH));
    let s = grant(withKnowledge(100_000), 'golden-long', 'click-master');
    // Tor „10.000 Klicks“ der Klickmeisterin betrifft nur sie, nicht den Meisterbrief
    s = discover(s, 'a', 'meister-bakery');
    s = discover(s, 'a', 'meister-bakery');
    s = discover(s, 'a', 'meister-bakery');
    expect(discoveryLevel(s, 'meister-bakery')).toBe(3);
    // dazu die beiden freigeschalteten einmaligen Entdeckungen (180 + 300)
    expect(knowledgeSpent(s)).toBe(cost('golden-long') + cost('click-master') + discoveryCost(d, 1) + discoveryCost(d, 2) + discoveryCost(d, 3));
    const base = buildingRate(grant(withKnowledge(0, { bought: { oven: 1 } }), 'x'), 'oven', 1);
    const meister = buildingRate({ ...s, devices: { a: { ...s.devices.a!, bought: { oven: 1 } } } }, 'oven', 1);
    expect(meister / base).toBeCloseTo(1.03, 6);
  });

  it('Abgleich: Entdeckungen vereinigt, Stufen und Wissen größerer Wert, kommutativ; Bereinigung', () => {
    const a = grant(withKnowledge(300), 'royal-hand');
    const b = { ...withKnowledge(500, { discoveryLevels: { 'meister-bakery': 2 } }), devices: { b: { ...withKnowledge(500, { discoveryLevels: { 'meister-bakery': 2 } }).devices.a!, privileges: { 'long-guild-day': 1 as const } } } };
    const ab = mergeBrezelbach(a, b);
    expect(JSON.stringify(mergeBrezelbach(b, a))).toBe(JSON.stringify(ab));
    expect(hasDiscovery(ab, 'royal-hand') && hasDiscovery(ab, 'long-guild-day')).toBe(true);
    expect(discoveryLevel(ab, 'meister-bakery')).toBe(2);
    expect(knowledgeEarned(ab)).toBe(800);
    const clean = sanitizeBrezelbach(JSON.parse(JSON.stringify(ab)));
    expect(JSON.stringify(clean)).toBe(JSON.stringify(ab));
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { knowledge: -1, privileges: { 'oven-3': 1, foo: 1, 'meister-bakery': 1 }, discoveryLevels: { 'oven-1': 4, 'meister-bakery': 99999 } } }, credited: [] });
    expect(hasDiscovery(dirty, 'oven-3')).toBe(true);
    expect(hasDiscovery(dirty, 'foo')).toBe(false);
    expect(discoveryLevel(dirty, 'oven-1')).toBe(0);
    expect(discoveryLevel(dirty, 'meister-bakery')).toBe(100);
    expect(dirty.devices.a!.knowledge).toBeUndefined();
  });

  it('Entdeckungen, Stufen und Wissen bleiben beim Aufstieg', () => {
    let s = grant(withKnowledge(400, { discoveryLevels: { 'meister-guilds': 1 } }), 'oven-1', 'royal-hand');
    s = { ...s, devices: { a: { ...s.devices.a!, earned: needFor(1) } } };
    const risen = rise(s, 'a', NOW);
    expect(hasDiscovery(risen, 'oven-1')).toBe(true);
    expect(discoveryLevel(risen, 'meister-guilds')).toBe(1);
    expect(knowledgeEarned(risen)).toBe(400 + KNOWLEDGE_PER_SEAL);
  });
});

describe('Wirkungen der Entdeckungen (#941)', () => {
  it('Holz für die Öfen: Stufe n stellt die Angestellten der Stufe n ein', () => {
    expect(staffLevel(withKnowledge(0))).toBe(0);
    expect(staffLevel(grant(withKnowledge(0), 'oven-1', 'oven-2', 'oven-3'))).toBe(3);
  });

  it('Größerer Steinguttopf: fünf statt drei', () => {
    expect(jarSize(withKnowledge(0))).toBe(3);
    expect(jarSize(grant(withKnowledge(0), 'sourdough-jar'))).toBe(5);
  });

  it('Zunfttage: Langer Zunfttag, Zunftmeisterin, Meisterbrief; Zunftkasse bucht weiter voraus', () => {
    expect(guildDayLength(withKnowledge(0))).toBe(GUILD_DAY_MS);
    const s = grant(withKnowledge(0, { discoveryLevels: { 'meister-guilds': 3 } }), 'long-guild-day', 'guild-day-plus');
    expect(guildDayLength(s)).toBe(45 * MIN + 15 * MIN + 6 * MIN);
    let cap = grant(withKnowledge(0), 'guild-day-plus');
    for (let i = 0; i < 12; i++) cap = startGuildDay(cap, 'a', 'baker', NOW);
    expect(guildDayUntil(cap, 'baker')).toBe(NOW + 2 * HOUR);
    let wide = grant(withKnowledge(0), 'guild-day-plus', 'guild-cap');
    for (let i = 0; i < 12; i++) wide = startGuildDay(wide, 'a', 'baker', NOW);
    expect(guildDayUntil(wide, 'baker')).toBe(NOW + 3 * HOUR);
  });

  it('Klickmeisterin: +3 % Klick; Glühende Teller: Schübe der goldenen Mutschel 50 % länger', () => {
    const base = withKnowledge(0, { bought: { oven: 5 } });
    const click0 = clickValue(base);
    const click1 = clickValue(grant(base, 'click-master'));
    expect(click1 - click0).toBeCloseTo(production(base) * 0.03, 6);
    const normal = boostUntil(startBoost(base, 'a', 'glow', NOW), 'glow');
    const long = boostUntil(startBoost(grant(base, 'golden-long'), 'a', 'glow', NOW), 'glow');
    expect(normal - NOW).toBe(60_000);
    expect(long - NOW).toBe(90_000);
  });

  it('Grundausstattung II: 5 Mutschelstuben und 5 Mühlen am Start', () => {
    const s = grant(withKnowledge(0), 'starter-kit-2');
    expect(owned(s, 'pretzel-shop')).toBe(5);
    expect(owned(s, 'mill')).toBe(5);
  });

  it('Warme Öfen: nach einer Stunde Pause eine Minute Ofenglut', () => {
    const s = withKnowledge(0, { bought: { oven: 2 } });
    expect(boostUntil(tick(s, 'a', NOW + 2 * HOUR).state, 'glow')).toBe(0);
    const warm = tick(grant(s, 'warm-ovens'), 'a', NOW + 2 * HOUR).state;
    expect(boostUntil(warm, 'glow')).toBe(NOW + 2 * HOUR + 60_000);
    expect(production(warm, NOW + 2 * HOUR + 1000) / production(warm, NOW + 2 * HOUR + 61_000)).toBeCloseTo(GLOW_FACTOR, 6);
    // eine kurze Pause reicht nicht
    expect(boostUntil(tick(grant(s, 'warm-ovens'), 'a', NOW + 30 * MIN).state, 'glow')).toBe(0);
  });

  it('Nachtwächter: Der Mehrertrag eines Zunfttags kühlt nicht ab', () => {
    const base = startGuildDay(withKnowledge(0, { bought: { oven: 2 } }), 'a', 'baker', NOW);
    const plain = tick(base, 'a', NOW + 30 * MIN).gained;
    const watch = tick(grant(base, 'night-watch'), 'a', NOW + 30 * MIN).gained;
    expect(watch).toBeGreaterThan(plain);
    // Zunfttag läuft 30 Minuten: Grundertrag 15 min ×1 und 15 min ×0,75, der Mehrertrag (gleich dem Grundertrag) immer ×1
    const rate = production(base);
    expect(watch).toBeCloseTo(rate * 60 * (15 * (1 + 1) + 15 * (0.75 + 1)), 4);
  });
});
