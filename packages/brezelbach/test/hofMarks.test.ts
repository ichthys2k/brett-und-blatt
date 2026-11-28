import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, bringHarvestFromHof, createBrezelbach, earnedAchievements, hasFestItem, hasHofMark, hofMarksOf, mergeBrezelbach, sanitizeBrezelbach, setHofMarks, type BrezelbachState } from '../src';

const AUTUMN = new Date(2027, 9, 3, 12).getTime();
const SPRING = new Date(2027, 2, 3, 12).getTime();

function village(): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e9, spent: 0, clicks: 0, bought: {}, lastTick: AUTUMN, days: {} };
  return s;
}

describe('Marken des Hofs und Stempel', () => {
  it('Marken wachsen nur und lassen die sechs Hof-Stempel entstehen', () => {
    let s = village();
    expect(hofMarksOf(s)).toBe(0);
    s = setHofMarks(s, 'a', 0b000001);
    expect(hasHofMark(s, 0)).toBe(true);
    expect(earnedAchievements(s)).toContain('hof-ernte');
    s = setHofMarks(s, 'a', 0b000100);
    expect(hofMarksOf(s)).toBe(0b000101);
    expect(setHofMarks(s, 'a', 0b000001)).toBe(s);
    s = setHofMarks(s, 'a', 0b111111);
    for (const id of ['hof-ernte', 'hof-grundpflanzen', 'hof-kreuzungen', 'hof-album', 'hof-koch', 'hof-meisterkoch']) expect(earnedAchievements(s)).toContain(id);
    expect(ACHIEVEMENTS.filter((a) => a.id.startsWith('hof-')).length).toBe(6);
  });

  it('Abgleich: ODER, kommutativ und idempotent; Bereinigung', () => {
    const a = setHofMarks(village(), 'a', 0b000011);
    const b = setHofMarks(village(), 'b', 0b010000);
    const m = mergeBrezelbach(a, b);
    expect(hofMarksOf(m)).toBe(0b010011);
    expect(hofMarksOf(mergeBrezelbach(b, a))).toBe(0b010011);
    expect(hofMarksOf(mergeBrezelbach(m, m))).toBe(0b010011);
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { hofMarks: 2 ** 20 + 5 } }, credited: [] });
    expect(dirty.devices.a!.hofMarks).toBe(5);
    expect(sanitizeBrezelbach({ version: 1, devices: { a: { hofMarks: -3 } }, credited: [] }).devices.a!.hofMarks).toBeUndefined();
  });
});

describe('Erntegaben aus dem Hof (Erntedank)', () => {
  it('im Erntedank zählt eine Gabe aus dem Hof wie eine aus den Gebäuden, auch ohne Gebäude', () => {
    const s = village();
    const after = bringHarvestFromHof(s, 'a', 'weizen', AUTUMN);
    expect(after).not.toBe(s);
    expect(hasFestItem(after, 'erntedank', 0)).toBe(true);
  });

  it('außerhalb des Erntedanks und für unbekannte Gaben passiert nichts', () => {
    const s = village();
    expect(bringHarvestFromHof(s, 'a', 'weizen', SPRING)).toBe(s);
    expect(bringHarvestFromHof(s, 'a', 'unfug', AUTUMN)).toBe(s);
  });
});
