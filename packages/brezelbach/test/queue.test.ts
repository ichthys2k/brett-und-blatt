import { describe, expect, it } from 'vitest';
import {
  QUEUE_MAX,
  createBrezelbach,
  discover,
  hasDiscovery,
  knowledgeBalance,
  mergeBrezelbach,
  processResearch,
  queueProgress,
  researchQueue,
  sanitizeBrezelbach,
  setResearchQueue,
  toggleQueued,
  rise,
  type BrezelbachState,
} from '../src';

/** Brezeln, die der Abschnitt Nr. `rank` braucht, damit ein Aufstieg Siegel bringt (jeder Abschnitt hundertmal so viel). */
const needFor = (rank: number): number => 1e9 * 100 ** (rank - 1);

const NOW = new Date(2026, 10, 28, 12).getTime();

const withKnowledge = (amount: number, extra: Partial<BrezelbachState['devices'][string]> = {}): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {}, knowledge: amount, ...extra };
  return s;
};

describe('Warteschlange des Entdeckungsbaums (#954)', () => {
  it('vormerken, wieder herausnehmen, nur Gültiges, höchstens acht', () => {
    let s = withKnowledge(0);
    s = toggleQueued(s, 'a', 'oven-1', NOW);
    s = toggleQueued(s, 'a', 'royal-hand', NOW + 1);
    expect(researchQueue(s)).toEqual(['oven-1', 'royal-hand']);
    s = toggleQueued(s, 'a', 'oven-1', NOW + 2);
    expect(researchQueue(s)).toEqual(['royal-hand']);
    expect(toggleQueued(s, 'a', 'gibt-es-nicht', NOW + 3)).toBe(s);
    const many = setResearchQueue(s, 'a', ['oven-1', 'oven-1', 'foo', 'royal-hand', 'starter-kit', 'long-guild-day', 'scriptorium-plus', 'oven-2', 'oven-3', 'oven-4', 'oven-5', 'oven-6'], NOW + 4);
    expect(researchQueue(many)).toHaveLength(QUEUE_MAX);
    expect(researchQueue(many)).not.toContain('foo');
    expect(new Set(researchQueue(many)).size).toBe(researchQueue(many).length);
  });

  it('erledigte fallen heraus, bereits Entdecktes lässt sich nicht vormerken', () => {
    const s = discover(withKnowledge(500), 'a', 'oven-1');
    expect(toggleQueued(s, 'a', 'oven-1', NOW)).toBe(s);
    const q = setResearchQueue(withKnowledge(0), 'a', ['oven-1', 'royal-hand'], NOW);
    const done = discover({ ...q, devices: { a: { ...q.devices.a!, knowledge: 500 } } }, 'a', 'oven-1');
    expect(researchQueue(done)).toEqual(['royal-hand']);
  });

  it('abarbeiten: von vorn, solange das Wissen reicht; fehlt es, wartet die Schlange', () => {
    let s = setResearchQueue(withKnowledge(225), 'a', ['oven-1', 'oven-2', 'oven-3'], NOW);
    s = processResearch(s, 'a', NOW + 1);
    // oven-1 (60) und oven-2 (120) = 180, oven-3 (210) fehlt
    expect(hasDiscovery(s, 'oven-1')).toBe(true);
    expect(hasDiscovery(s, 'oven-2')).toBe(true);
    expect(hasDiscovery(s, 'oven-3')).toBe(false);
    expect(researchQueue(s)).toEqual(['oven-3']);
    expect(knowledgeBalance(s)).toBeCloseTo(45, 6);
    const p = queueProgress(s)!;
    expect(p.id).toBe('oven-3');
    expect(p.share).toBeCloseTo(45 / 210, 6);
    // mehr Wissen: die Schlange macht weiter
    const more = { ...s, devices: { a: { ...s.devices.a!, knowledge: 1000 } } };
    const done = processResearch(more, 'a', NOW + 2);
    expect(hasDiscovery(done, 'oven-3')).toBe(true);
    expect(researchQueue(done)).toEqual([]);
    expect(queueProgress(done)).toBeNull();
  });

  it('eine Entdeckung mit fehlender Voraussetzung blockiert die Schlange nicht', () => {
    let s = setResearchQueue(withKnowledge(1000), 'a', ['oven-3', 'royal-hand'], NOW);
    s = processResearch(s, 'a', NOW + 1);
    expect(hasDiscovery(s, 'royal-hand')).toBe(true);
    expect(hasDiscovery(s, 'oven-3')).toBe(false);
    expect(researchQueue(s)).toEqual(['oven-3']);
    expect(queueProgress(s)).toBeNull();
  });

  it('wiederholbare: eine Stufe je Eintrag', () => {
    let s = withKnowledge(100_000);
    s = { ...s, devices: { a: { ...s.devices.a!, privileges: { 'golden-long': 1, 'click-master': 1 } } } };
    s = setResearchQueue(s, 'a', ['meister-bakery', 'meister-bakery'], NOW);
    s = processResearch(s, 'a', NOW + 1);
    expect(researchQueue(s)).toEqual([]);
    expect(hasDiscovery(s, 'meister-bakery')).toBe(true);
  });

  it('Abgleich: die jüngste Änderung gewinnt, kommutativ; Bereinigung; bleibt beim Aufstieg', () => {
    const a = setResearchQueue(withKnowledge(0), 'a', ['oven-1'], NOW);
    const bBase = withKnowledge(0);
    const b = setResearchQueue({ ...bBase, devices: { b: { ...bBase.devices.a! } } }, 'b', ['royal-hand', 'starter-kit'], NOW + 5000);
    const ab = mergeBrezelbach(a, b);
    expect(researchQueue(ab)).toEqual(['royal-hand', 'starter-kit']);
    expect(researchQueue(mergeBrezelbach(b, a))).toEqual(['royal-hand', 'starter-kit']);
    expect(researchQueue(sanitizeBrezelbach(JSON.parse(JSON.stringify(ab))))).toEqual(['royal-hand', 'starter-kit']);
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { queue: { ids: ['oven-1', 5, 'foo', 'oven-1'], at: 7 } } }, credited: [] });
    expect(dirty.devices.a!.queue).toEqual({ ids: ['oven-1'], at: 7 });
    expect(sanitizeBrezelbach({ version: 1, devices: { a: { queue: { ids: ['oven-1'], at: -1 } } }, credited: [] }).devices.a!.queue).toBeUndefined();
    const s = { ...a, devices: { a: { ...a.devices.a!, earned: needFor(1) } } };
    expect(researchQueue(rise(s, 'a', NOW))).toEqual(['oven-1']);
  });
});
