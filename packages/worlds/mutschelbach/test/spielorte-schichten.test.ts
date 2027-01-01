import { describe, expect, it } from 'vitest';
import { SPIELORTE } from '../src/spielorte';
import { naheOrte, trenneSpielorte } from '../src/spielorte/schichten';
import { mitSpielorten } from '../src/spielorte/welt';
import { stadtFlaeche } from '../src/stadtNeu/an';
import { holeSpielWelt } from '../src/welt';

describe('Schauplätze draußen in eigener Schicht', () => {
  const welt = holeSpielWelt();
  const mit = mitSpielorten(welt, SPIELORTE);
  const { rest, gruppen } = trenneSpielorte(mit.teile, SPIELORTE.map((o) => o.id));

  it('trennt genau die Teile der Orte ab', () => {
    expect(rest).toHaveLength(welt.teile.length);
    expect(rest.length + gruppen.reduce((n, g) => n + g.teile.length, 0)).toBe(mit.teile.length);
  });

  it('zeigt Orte erst in ihrer Nähe und behält sie', () => {
    const erster = gruppen[0]!;
    const nichts = new Set<string>();
    expect(naheOrte(gruppen, 1e6, 1e6, 100, nichts)).toBe(nichts);
    const da = naheOrte(gruppen, erster.x, erster.z, 100, nichts);
    expect(da.has(erster.id)).toBe(true);
    expect(naheOrte(gruppen, 1e6, 1e6, 100, da)).toBe(da);
  });

  it('steht außer dem Wirtshaus nicht in der neuen Stadt', () => {
    const drin = gruppen.filter((g) => g.id !== 'wirtshaus').filter((g) => g.teile.some((t) => stadtFlaeche(t.pos[0], t.pos[2], 0))).map((g) => g.id);
    expect(drin).toEqual([]);
  });
});
