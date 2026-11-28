import { describe, expect, it } from 'vitest';
import { MILESTONES, STAFF, bakeBook, createBrezelbach, discover, hireStaff, milestoneById, reachedMilestones, recordBookStamps, tick, type BrezelbachState } from '../src';

const NOW = new Date(2026, 10, 28, 12).getTime();

const rich = (extra: Partial<BrezelbachState['devices'][string]> = {}): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 2e6, spent: 0, clicks: 3, bought: { oven: 3, monastery: 1 }, lastTick: NOW - 1000, days: {}, knowledge: 300, ...extra };
  return s;
};

describe('Backbuch und Ausruf (#953)', () => {
  it('Backbuch kennt Wissen, Entdeckungen, Sauerteig, Stempelbuch, Feste und die Öfen', () => {
    const empty = bakeBook(createBrezelbach(), NOW);
    expect(empty).toMatchObject({ knowledgeEarned: 0, discoveries: 0, sourdough: false, harvested: 0, levels: 0, strokes: 0, festFinds: 0, ovenFullMs: STAFF[0]!.fullMs });
    expect(empty.nextStaff!.level).toBe(1);
    expect(empty.discoveriesTotal).toBeGreaterThanOrEqual(25);
    let s = tick(rich(), 'a', NOW).state;
    s = discover(s, 'a', 'oven-1');
    s = recordBookStamps(s, 'a', 12);
    const book = bakeBook(s, NOW);
    expect(book.sourdough).toBe(true);
    expect(book.discoveries).toBe(1);
    expect(book.knowledgeBalance).toBeCloseTo(300 - 40, 2);
    expect(book.knowledgeEarned).toBeCloseTo(300, 2);
    expect(book.strokes).toBe(12);
    expect(book.staff.level).toBe(1);
    expect(book.nextStaff!.level).toBe(2);
    expect(book.ovenFullMs).toBe(30 * 60_000);
    expect(bakeBook(hireStaff(s, 'a', 8), NOW).nextStaff).toBeNull();
  });

  it('Ausrufe: Sauerteig, Hinze, erste Entdeckung – erst wenn erreicht', () => {
    expect(MILESTONES.map((m) => m.id)).toEqual(['sauerteig', 'hinze', 'entdeckung']);
    expect(reachedMilestones(createBrezelbach())).toEqual([]);
    let s = tick(rich(), 'a', NOW).state;
    expect(reachedMilestones(s)).toEqual(['sauerteig']);
    s = recordBookStamps(s, 'a', 10);
    expect(reachedMilestones(s)).toEqual(['sauerteig', 'hinze']);
    s = discover(s, 'a', 'oven-1');
    expect(reachedMilestones(s)).toEqual(['sauerteig', 'hinze', 'entdeckung']);
    for (const m of MILESTONES) expect(milestoneById(m.id)!.title && milestoneById(m.id)!.text).toBeTruthy();
    expect(milestoneById('gibt-es-nicht')).toBeUndefined();
  });
});
