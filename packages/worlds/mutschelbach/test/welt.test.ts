import { hasKenneyModel, kenneyKey, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { CELL, SPAWN, STADT_R, WELT_R, buildWelt, TORE } from '../src/index';

const welt = buildWelt('mutschelbach-1', 900);

describe('Welt Mutschelbach in Kenney-Optik (#2101)', () => {
  it('nutzt nur Modelle des Manifests', () => {
    const fehlt = new Set(welt.teile.filter((p) => !hasKenneyModel(p)).map((p) => kenneyKey(p)));
    expect([...fehlt]).toEqual([]);
  });

  it('ist deterministisch', () => {
    const b = buildWelt('mutschelbach-1', 900);
    expect(b.teile.length).toBe(welt.teile.length);
    expect(b.teile[500]).toEqual(welt.teile[500]);
  });

  it('hat Häuser, Wald und eine überschaubare Zahl verschiedener Modelle', () => {
    expect(welt.haeuser).toBeGreaterThan(10);
    expect(welt.baeume).toBeGreaterThan(100);
    expect(new Set(welt.teile.map((p) => kenneyKey(p))).size).toBeLessThanOrEqual(105);
  });

  it('lässt Spawn, Marktmitte-Rand und alle Tore begehbar (Figur 0,4 m)', () => {
    expect(welt.kollision.blocked(SPAWN[0], SPAWN[1], 0.4)).toBe(false);
    for (const t of TORE) {
      expect(welt.kollision.blocked(t.x, t.z, 0.4), t.id).toBe(false);
      const out = t.seite === 's' ? [t.x, t.z + 10] : t.seite === 'n' ? [t.x, t.z - 10] : [t.x + 10, t.z];
      expect(welt.kollision.blocked(out[0]!, out[1]!, 0.4), `${t.id} außen`).toBe(false);
    }
  });

  it('sperrt Mauer und Brunnen, und man kommt vom Spawn durch das Tübinger Tor hinaus', () => {
    expect(welt.kollision.blocked(10 * CELL, STADT_R, 0.4)).toBe(true);
    expect(welt.kollision.blocked(0, 0, 0.4)).toBe(true);
    let [x, z] = SPAWN as [number, number];
    for (let i = 0; i < 200 && z < STADT_R + 30; i += 1) [x, z] = welt.kollision.move(x, z, 0, 0.5, 0.4);
    expect(z).toBeGreaterThan(STADT_R + 25);
  });

  it('liegt jedes Teil im Radius und über dem Grund (Kacheln ausgenommen)', () => {
    for (const p of welt.teile) {
      if (p.from === 'umland') continue;
      const b = placementBox(p);
      expect(Math.hypot(p.pos[0], p.pos[2]), `${p.from} ${kenneyKey(p)}`).toBeLessThanOrEqual(WELT_R);
      expect(b.min[1], `${p.from} ${kenneyKey(p)}`).toBeGreaterThanOrEqual(-8);
    }
  });
});

describe('Bearbeiter-Haken (#2116)', () => {
  it('holeSpielWelt wendet den gesetzten Bearbeiter an und ohne ihn die erzeugte Welt', async () => {
    const { holeSpielWelt, setzeWeltBearbeiter, buildWelt } = await import('../src');
    const roh = buildWelt();
    expect(holeSpielWelt().teile.length).toBe(roh.teile.length - 2); // ohne die zwei Stände vor den Rathaustüren
    setzeWeltBearbeiter((w) => ({ ...w, teile: w.teile.slice(0, 5) }));
    try {
      expect(holeSpielWelt().teile.length).toBe(5);
    } finally {
      setzeWeltBearbeiter(null);
    }
    expect(holeSpielWelt().teile.length).toBe(roh.teile.length - 2); // ohne die zwei Stände vor den Rathaustüren
  });
});
