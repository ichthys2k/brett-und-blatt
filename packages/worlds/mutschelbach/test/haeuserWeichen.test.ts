import { describe, expect, it } from 'vitest';
import { ohneHaeuser } from '../src/haeuserWeichen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
/** Ein Bauplatz (56 m) um diesen Punkt, so groß wie die eigenen. */
const platz = (x: number, z: number) => ({ x0: x - 30, z0: z - 30, x1: x + 30, z1: z + 30 });
const haus = welt.teile.find((t) => /^haus-\d+$/.test(t.from ?? '') && t.solid && t.model !== 'tree')!;
const flaeche = platz(haus.pos[0], haus.pos[2]);
const drin = (p: readonly number[]) => p[0]! > flaeche.x0 && p[0]! < flaeche.x1 && p[2]! > flaeche.z0 && p[2]! < flaeche.z1;
const wohnt = (from = '') => /^(haus-|fuell-haus-|gasthaus$|brettgasse-haeuser$)|-haus-\d+$/.test(from);

describe('Wohnhäuser unter Bauplätzen', () => {
  it('lässt ohne Platz und weit draußen die Welt, wie sie ist', () => {
    expect(ohneHaeuser(welt, [])).toBe(welt);
    expect(ohneHaeuser(welt, [platz(5000, 5000)])).toBe(welt);
  });

  it('nimmt die Häuser unter dem Platz weg, zum Sehen und im Weg', () => {
    const neu = ohneHaeuser(welt, [flaeche]);
    expect(welt.teile.some((t) => wohnt(t.from) && drin(t.pos))).toBe(true);
    expect(neu.teile.some((t) => wohnt(t.from) && drin(t.pos))).toBe(false);
    expect(welt.kollision.blocked(haus.pos[0], haus.pos[2], 0.1)).toBe(true);
    expect(neu.kollision.blocked(haus.pos[0], haus.pos[2], 0.1)).toBe(false);
  });

  it('lässt alles andere stehen, auch Häuser daneben', () => {
    const neu = ohneHaeuser(welt, [flaeche]);
    expect(neu.teile.filter((t) => !wohnt(t.from))).toEqual(welt.teile.filter((t) => !wohnt(t.from)));
    expect(neu.teile.some((t) => wohnt(t.from))).toBe(true);
    // Die erzeugte Welt bleibt unberührt.
    expect(welt.teile).toContain(haus);
  });

  it('gibt für dieselben Häuser dasselbe Ergebnis', () => {
    expect(ohneHaeuser(welt, [flaeche])).toBe(ohneHaeuser(welt, [{ ...flaeche }, platz(5000, 5000)]));
  });

  it('lässt keine halben Häuser stehen', () => {
    // Die Kante des Platzes läuft mitten durch ein Haus: Es weicht ganz.
    const kante = { x0: haus.pos[0], z0: haus.pos[2] - 1, x1: haus.pos[0] + 60, z1: haus.pos[2] + 1 };
    const neu = ohneHaeuser(welt, [kante]);
    expect(neu.teile.filter((t) => t.from === haus.from && Math.hypot(t.pos[0] - haus.pos[0], t.pos[2] - haus.pos[2]) < 4)).toEqual([]);
  });
});
