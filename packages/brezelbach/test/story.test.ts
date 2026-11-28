import { describe, expect, it } from 'vitest';
import { STABLE_PLACE, nativityScene, CRIB_FIGURES, bookStar, buy, bookReward, candlesLit, createBrezelbach, cribCount, cribFactor, production, storyStage } from '../src';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);

describe('Weihnachtsgeschichte im Dorf (W8, #893)', () => {
  it('keine Geschichte außerhalb der Saison', () => {
    expect(storyStage(d(2026, 11, 28))).toBeNull();
    expect(storyStage(d(2027, 1, 7))).toBeNull();
    expect(storyStage(d(2026, 7, 1))).toBeNull();
  });

  it('Etappen nach dem Kalender', () => {
    expect(storyStage(d(2026, 11, 29))!.stage).toBe('herbergssuche');
    expect(storyStage(d(2026, 12, 23))!.stage).toBe('herbergssuche');
    expect(storyStage(d(2026, 12, 24))!.stage).toBe('heiligabend');
    expect(storyStage(d(2026, 12, 25))!.stage).toBe('weihnachten');
    expect(storyStage(d(2026, 12, 26))!.stage).toBe('weihnachten');
    expect(storyStage(d(2026, 12, 27))!.stage).toBe('koenige');
    expect(storyStage(d(2027, 1, 5))!.stage).toBe('koenige');
    expect(storyStage(d(2027, 1, 6))!.stage).toBe('dreikoenig');
  });

  it('Maria und Josef kommen von Tag zu Tag näher, die Könige ebenso', () => {
    const a = storyStage(d(2026, 11, 29))!.progress;
    const b = storyStage(d(2026, 12, 10))!.progress;
    const c = storyStage(d(2026, 12, 23))!.progress;
    expect(a).toBe(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(1);
    const k1 = storyStage(d(2026, 12, 27))!.progress;
    const k2 = storyStage(d(2027, 1, 3))!.progress;
    expect(k1).toBe(0);
    expect(k2).toBeGreaterThan(k1);
    expect(storyStage(d(2027, 1, 6))!.progress).toBe(1);
  });

  it('jede Etappe hat Bild, Titel und Text', () => {
    for (const date of [d(2026, 12, 1), d(2026, 12, 24), d(2026, 12, 25), d(2026, 12, 30), d(2027, 1, 6)]) {
      const s = storyStage(date)!;
      expect(s.scene).toMatch(/^szene-/);
      expect(s.title.length).toBeGreaterThan(3);
      expect(s.text.length).toBeGreaterThan(30);
    }
  });

  it('Adventskranz: eine Kerze je Adventssonntag, höchstens vier', () => {
    expect(candlesLit(d(2026, 11, 29))).toBe(1);
    expect(candlesLit(d(2026, 12, 5))).toBe(1);
    expect(candlesLit(d(2026, 12, 6))).toBe(2);
    expect(candlesLit(d(2026, 12, 13))).toBe(3);
    expect(candlesLit(d(2026, 12, 20))).toBe(4);
    expect(candlesLit(d(2026, 12, 31))).toBe(4);
    expect(candlesLit(d(2026, 7, 1))).toBe(0);
  });

  it('jede Krippenfigur lässt alle Gebäude 1 % mehr backen', () => {
    let s = bookReward(createBrezelbach(), 'a', { sessionId: 's', gameId: 'g', seconds: 60, pretzels: 1e6, now: d(2026, 12, 1).getTime() });
    s = buy(s, 'a', 'dough-bowl', 1);
    const before = production(s);
    expect(cribFactor(s)).toBe(1);
    s = bookStar(s, 'a', '2026-12-01', 60, 1, CRIB_FIGURES[0]!.bit | CRIB_FIGURES[1]!.bit);
    expect(cribCount(s)).toBe(2);
    expect(cribFactor(s)).toBeCloseTo(1.02);
    expect(production(s)).toBeCloseTo(before * 1.02, 8);
  });
});

describe('Stall im Dorfbild (28.11.2026)', () => {
  const at = (y: number, m: number, d: number) => nativityScene(storyStage(new Date(y, m - 1, d, 12))!);

  it('im Advent leer und dunkel, Maria und Josef kommen von Tag zu Tag näher', () => {
    const first = at(2026, 11, 29);
    const later = at(2026, 12, 15);
    const eve = at(2026, 12, 23);
    for (const s of [first, later, eve]) {
      expect(s.stable).toBe('leer');
      expect(s.starLit).toBe(false);
      expect(s.walker?.kind).toBe('pilger');
    }
    expect(later.walker!.x).toBeGreaterThan(first.walker!.x);
    expect(eve.walker!.x).toBeGreaterThan(later.walker!.x);
    expect(eve.walker!.x).toBeLessThan(STABLE_PLACE.x);
  });

  it('Heiligabend und Weihnachten: Krippe, leuchtender Stern, Engel und Hirten, niemand unterwegs', () => {
    for (const s of [at(2026, 12, 24), at(2026, 12, 25), at(2026, 12, 26)]) {
      expect(s).toMatchObject({ stable: 'krippe', starLit: true, angel: true, shepherds: true });
      expect(s.walker).toBeUndefined();
    }
  });

  it('27. Dezember bis 5. Januar sind die Könige unterwegs, an Dreikönig stehen sie am Stall', () => {
    const a = at(2026, 12, 27);
    const b = at(2027, 1, 3);
    expect(a.walker?.kind).toBe('koenige');
    expect(b.walker!.x).toBeGreaterThan(a.walker!.x);
    expect(a.angel || a.shepherds).toBe(false);
    const done = at(2027, 1, 6);
    expect(done.walker).toMatchObject({ kind: 'koenige', arrived: true });
    expect(done.walker!.x).toBeLessThan(STABLE_PLACE.x);
  });

  it('alles liegt in der Szene (0 bis 100 Prozent)', () => {
    for (const date of [at(2026, 11, 29), at(2026, 12, 23), at(2026, 12, 24), at(2027, 1, 5), at(2027, 1, 6)]) {
      if (date.walker) {
        expect(date.walker.x).toBeGreaterThanOrEqual(0);
        expect(date.walker.x + date.walker.size / 2).toBeLessThanOrEqual(100);
        expect(date.walker.y).toBeLessThanOrEqual(100);
      }
    }
    expect(STABLE_PLACE.x + STABLE_PLACE.size / 2).toBeLessThanOrEqual(100);
  });
});
