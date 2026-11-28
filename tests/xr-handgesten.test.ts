/** VR-Taverne T5 (#912): Fingerstellung aus Controller-Tasten, Daumen hoch, Gestenrad, Bewegungen. */
import { REACTIONS } from '../packages/online/src/protocol';
import { describe, expect, it } from 'vitest';
import { ControllerThumbs, EMOTE_CLIP, WHEEL, fingersFromController, isThumbsUp } from '../apps/xr/src/controller-fingers';

interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string;
}
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');

describe('Hände und Gesten (T5)', () => {
  it('entspannte Hand, Zeigen, Faust, Daumen hoch', () => {
    expect(fingersFromController({ trigger: 0, grip: 0, thumbDown: true })).toEqual([7, 2, 2, 2, 2]);
    const point = fingersFromController({ trigger: 0, grip: 1, thumbDown: true });
    expect(point[1]).toBeLessThanOrEqual(2);
    expect(point.slice(2)).toEqual([9, 9, 9]);
    expect(isThumbsUp(point)).toBe(false);
    const fist = fingersFromController({ trigger: 1, grip: 1, thumbDown: true });
    expect(fist).toEqual([7, 9, 9, 9, 9]);
    expect(isThumbsUp(fist)).toBe(false);
    const thumbs = fingersFromController({ trigger: 1, grip: 1, thumbDown: false });
    expect(isThumbsUp(thumbs)).toBe(true);
    // nur halb gegriffen: kein Daumen hoch
    expect(isThumbsUp(fingersFromController({ trigger: 0.5, grip: 0.5, thumbDown: false }))).toBe(false);
  });

  it('Daumen hoch erst nach 500 ms halten, dann 5 s Pause', () => {
    const t = new ControllerThumbs();
    expect(t.feed(0, true)).toBe(false);
    expect(t.feed(400, true)).toBe(false);
    expect(t.feed(520, true)).toBe(true);
    expect(t.feed(1200, true)).toBe(false);
    expect(t.feed(1300, false)).toBe(false);
    expect(t.feed(2000, true)).toBe(false);
    expect(t.feed(3000, true)).toBe(false);
    expect(t.feed(5600, true)).toBe(true);
  });

  it('Gestenrad: sechs erlaubte Reaktionen mit Namen', () => {
    expect(WHEEL).toHaveLength(6);
    for (const g of WHEEL) {
      expect(REACTIONS as readonly string[]).toContain(g.emoji);
      expect(g.label.length).toBeGreaterThan(2);
    }
  });

  it('jede Bewegung zu einer Reaktion gibt es in den Figuren', () => {
    const list = JSON.parse(fs.readFileSync('apps/xr/modelle.json', 'utf8')) as { datei: string; animationen?: string[] }[];
    const figures = list.filter((e) => e.datei.startsWith('figur-'));
    expect(figures.length).toBeGreaterThan(10);
    for (const [emoji, clip] of Object.entries(EMOTE_CLIP)) {
      expect(REACTIONS as readonly string[]).toContain(emoji);
      for (const f of figures) expect(f.animationen, `${f.datei} ${clip}`).toContain(clip);
    }
  });
});
