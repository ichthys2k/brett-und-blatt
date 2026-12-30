import { describe, expect, it } from 'vitest';
import { WARE_CHAPTER, type WareKey } from '@brett-und-blatt/fabrik';
import { checkJob, goodsText, JOBS, needLine, needText, progressText, type Area, type Job, type Need, type Point } from '../src';
import { solveJob, TRIAL_SPOT, trialFor } from '../src/testing';

const pointsIn = (need: Need): Point[] =>
  'area' in need ? [...(need.area as Area)] : 'at' in need ? [need.at] : 'from' in need ? [need.from, need.to] : [];

describe('Anliegen der Leute', () => {
  it('42 Stück, in jedem Kapitel mindestens vier, Kennungen und Titel eindeutig', () => {
    expect(JOBS).toHaveLength(42);
    for (let chapter = 1; chapter <= 8; chapter++) expect(JOBS.filter((j) => j.chapter === chapter).length, `Kapitel ${chapter}`).toBeGreaterThanOrEqual(4);
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(JOBS.length);
    expect(new Set(JOBS.map((j) => j.title)).size).toBe(JOBS.length);
    expect(new Set(JOBS.map((j) => j.leaves)).size).toBe(JOBS.length);
  });

  it('verlangt nur Waren, die es im Kapitel gibt, und höchstens so viele, wie man in wenigen Gängen trägt', () => {
    for (const job of JOBS) {
      for (const need of job.needs) {
        if (need.kind !== 'goods') continue;
        const goods = Object.entries(need.goods) as [WareKey, number][];
        for (const [ware] of goods) expect(WARE_CHAPTER[ware], `${job.id}: ${ware}`).toBeLessThanOrEqual(job.chapter);
        expect(goods.reduce((sum, [, n]) => sum + n, 0), job.id).toBeLessThanOrEqual(120);
      }
    }
  });

  it('jeder Auftrag verändert das Gelände oder pflanzt, bloßes Liefern gibt es nicht', () => {
    for (const job of JOBS) expect(job.needs.some((n) => n.kind !== 'goods'), job.id).toBe(true);
  });

  it('Fleisch wird abgenommen (Auftrag aus L2)', () => {
    expect(JOBS.filter((j) => j.needs.some((n) => n.kind === 'goods' && n.goods.meat)).length).toBeGreaterThanOrEqual(2);
  });

  it('Sätze lassen sich gut vorlesen: kurz, ohne Ziffern, Klammern und Gedankenstriche', () => {
    for (const job of JOBS) {
      for (const text of [job.task, ...job.hints, job.done]) {
        expect(text, job.id).toMatch(/[.!?]$/);
        expect(text, job.id).not.toMatch(/[0-9()–—;]/);
        for (const sentence of text.split(/[.!?:]/)) expect(sentence.trim().split(/\s+/).length, `${job.id}: ${sentence}`).toBeLessThanOrEqual(19);
      }
      expect(job.task.length, job.id).toBeLessThanOrEqual(230);
    }
  });

  it('niemand drängelt und nichts wird gekauft', () => {
    for (const job of JOBS) expect(JSON.stringify(job), job.id).not.toMatch(/beeil|schnell|rechtzeitig|bevor es zu spät|bezahl|Taler|Münze|Geld|schlacht/i);
  });

  for (const job of JOBS) {
    it(`Kapitel ${job.chapter}: ${job.title}`, () => {
      const [width, height] = job.size;
      expect(Math.max(width, height)).toBeLessThanOrEqual(24);
      for (const [x, y] of job.needs.flatMap(pointsIn)) expect(x > 0 && y > 0 && x < width - 1 && y < height - 1, `${x}, ${y} am Rand`).toBe(true);

      const trial = trialFor(job);
      const before = checkJob(job, TRIAL_SPOT, trial.scene);
      expect(before.needs.filter((n) => n.done && n.need.kind !== 'cover').map((n) => n.need.kind), 'schon ohne Zutun fertig').toEqual([]);
      for (const n of before.needs) if (!n.done && n.need.kind !== 'goods') expect(n.marks.length, n.need.kind).toBeGreaterThan(0);

      const after = solveJob(job, trial, TRIAL_SPOT);
      expect(after.needs.filter((n) => !n.done).map((n) => `${needText(n.need)}: ${n.have} von ${n.want}`)).toEqual([]);
      expect(after.needs.flatMap((n) => n.marks)).toEqual([]);
      if (process.env.ANLIEGEN_TABELLE) report(job, trial.moved);
    });
  }
});

/** Grobe Schätzung für docs/spiele/anliegen.md: Stein- bzw. Eisenhacke, Beutel mit 20 Waren, je Gang 45 Sekunden, 4 Minuten Umsehen und Planen. */
function report(job: Job, moved: number): void {
  const goods = job.needs.reduce((sum, n) => sum + (n.kind === 'goods' ? Object.values(n.goods).reduce((a, b) => a + b, 0) : 0), 0);
  const trees = job.needs.reduce((sum, n) => sum + (n.kind === 'trees' ? n.count : 0), 0);
  const seconds = moved / (job.chapter < 4 ? 40 : 80) + (moved / 1000 + goods / 20) * 45 + trees * 12 + 240;
  console.log(`| ${job.chapter} | ${job.title} | ${Math.round(moved / 50)} | ${goods || ''} | ${Math.round(seconds / 60)} |`);
}

describe('Texte zur Liste', () => {
  it('nennen Maß und Ware', () => {
    expect(needText({ kind: 'flat', area: [[2, 2], [6, 6]], slack: 15 })).toBe('Ebne 10 × 10 m, höchstens 15 cm Unterschied');
    expect(needText({ kind: 'pool', at: [5, 5], depth: 150, cells: 12, lining: 'clay' })).toBe('Lass Wasser 1,5 m tief stehen, 48 m² groß, Grund aus Lehm');
    expect(goodsText({ board: 20, rope: 4 }, { board: 25 })).toBe('Brett: 20 von 20, Seil: 4');
    expect(progressText({ need: { kind: 'goods', goods: { board: 4 } }, done: false, have: 1, want: 4, marks: [] })).toBe('1 von 4');
    expect(needLine({ need: { kind: 'goods', goods: { wood: 10 } }, done: false, have: 0, want: 10, marks: [] })).toBe('Bringe Holz: 0 von 10');
  });
});
