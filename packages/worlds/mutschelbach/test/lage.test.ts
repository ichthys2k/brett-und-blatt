import { describe, expect, it } from 'vitest';
import { echazAuen } from '../src/auen';
import { bambusWegDistance } from '../src/bambus';
import { baueBiome, type Biom } from '../src/biome';
import { BAMBUSBERGE } from '../src/biome/bambusberge';
import { ALLE_BIOME as BIOME, FERNE_BIOME } from '../src/biome/index';
import { REGENWALD } from '../src/biome/regenwald';
import { SAVANNE } from '../src/biome/savanne';
import { WUESTE } from '../src/biome/wueste';
import { HEIM_R } from '../src/kranz';
import { LAGEN, rectWelt, toLokal, toWelt, type LandId } from '../src/lage';
import { landColliders } from '../src/lande';
import { buildRelief } from '../src/relief';
import { urwaldWegDistance } from '../src/regenwald';
import { seedNumber } from '../src/rng';
import { buildWelt } from '../src/welt';
import { wuestenWegDistance } from '../src/wueste';

const welt = buildWelt();
const relief = buildRelief();

/** Früherer Anfang des Wüstenwegs durch den Regenwald; mit dem Umzug beginnt der Weg erst an der Wüste. */
const ALTER_WUESTENWEG = [[966, 2270], [972, 2310], [990, 2370], [1030, 2410]] as const;

/** Wo Wege aus dem Nachbarland liefen (oder liefen) und jetzt Pflanzen stehen dürfen: nicht mitzählen (lokale Koordinaten). */
const ausgenommen: Partial<Record<LandId, (x: number, z: number) => boolean>> = {
  savanne: (x, z) => Math.min(bambusWegDistance(x, z), urwaldWegDistance(x, z)) < 8,
  regen: (x, z) =>
    ALTER_WUESTENWEG.slice(1).some(([bx, bz], i) => {
      const [ax, az] = ALTER_WUESTENWEG[i]!;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) < 8;
    }) || wuestenWegDistance(x, z) < 8,
};

/**
 * Prüfsummen der Kerne: Savanne und Wüste noch wie vor dem Umbau „Klimakranz“, nur umgezogen. Bambusberge und Regenwald
 * sind neu gerechnet, seit sich ihre Schluchten schlängeln und die Stufenkanten weit ausschwingen. Die Höhen der
 * Heimat unten nie anpassen: Dort würde Gebautes verrutschen. Die Pflanzen der Savanne und die Teile der Heimat kamen
 * mit dem Feinschliff (#2426: Bewuchs und Orte an Achalm und Savanne) dazu.
 *
 * Die Werte der Heimat sind mit dem Umbau nach der echten Reutlinger Lage (Achalm im Osten, neue Echaz, Neckar,
 * Georgenberg, Roßberg, Stausee) bewusst neu ermittelt: Er ändert die Heimat absichtlich. `altesRelief` und
 * `reliefVorKranz` bleiben eingefroren (`altGeografie.ts`). Für Gebautes im neu geformten Gelände gibt es noch keine
 * eigene Schutzstufe. Zuletzt geändert mit den Bahnbrücken: Die Streifen queren die Flüsse rechtwinklig, die Meterspur
 * nach Altenburg läuft über Oferdingen. Dazu die sieben Weiler.
 */
const KERNE: readonly { land: LandId; biom: Biom; kern: readonly [number, number, number, number]; hoehen: number; pflanzen: readonly [number, number] }[] = [
  { land: 'savanne', biom: SAVANNE, kern: [-590, 2010, 190, 2790], hoehen: 1820251699, pflanzen: [12168, 443367547] },
  { land: 'bambus', biom: BAMBUSBERGE, kern: [-1400, 2000, -860, 2760], hoehen: 2610929069, pflanzen: [5700, 1667020560] },
  { land: 'regen', biom: REGENWALD, kern: [520, 2000, 1080, 2760], hoehen: 572069916, pflanzen: [7961, 2182254455] },
  { land: 'wueste', biom: WUESTE, kern: [1420, 2000, 2000, 2760], hoehen: 1641913280, pflanzen: [4822, 1591880314] },
];

describe('Bestandsschutz: Die Kerne der Länder', () => {
  for (const { land, biom, kern: [x0, z0, x1, z1], hoehen, pflanzen } of KERNE) {
    it(`${land}: unveränderte Höhen und Pflanzen im Kern`, () => {
      const lage = LAGEN[land];
      const h: string[] = [];
      for (let x = x0; x <= x1; x += 10) for (let z = z0; z <= z1; z += 10) h.push(relief.y(...toWelt(lage, x, z)).toFixed(3));
      expect(seedNumber(h.join(';'))).toBe(hoehen);
      const g = baueBiome(welt, BIOME.filter((b) => b.landschaft.id === biom.landschaft.id));
      const t: string[] = [];
      for (const p of [...g.gross, ...g.klein]) {
        const [x, z] = toLokal(lage, p.pos[0], p.pos[2]);
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && !ausgenommen[land]?.(x, z)) t.push(`${p.id}:${[x, p.pos[1], z].map((v) => v.toFixed(1))}:${p.model}`);
      }
      expect([t.length, seedNumber(t.sort().join(';'))]).toEqual(pflanzen);
    });
  }
});

describe('Bestandsschutz: Die Heimat bleibt', () => {
  it('hat bis 950 m um die Stadt dieselben Höhen wie zuletzt (mit Kleinstädten, Dörfern und Trassen)', () => {
    const h: string[] = [];
    for (let x = -950; x <= 950; x += 10) for (let z = -950; z <= 950; z += 10) if (Math.hypot(x, z) <= 950) h.push(relief.y(x, z).toFixed(3));
    expect([h.length, seedNumber(h.join(';'))]).toEqual([28345, 3547099600]);
  });

  it('hat dort dieselben Teile wie vorher', () => {
    const g = baueBiome(welt, BIOME);
    const t = [...welt.teile, ...g.gross, ...g.klein, ...echazAuen(welt).teile]
      .filter((p) => Math.hypot(p.pos[0]!, p.pos[2]!) <= 950)
      .map((p) => `${p.model}:${p.pos.map((v) => v.toFixed(2))}`);
    expect([t.length, seedNumber(t.sort().join(';'))]).toEqual([12342, 2355731158]);
  });
});

describe('Lage der Länder', () => {
  it('rechnet hin und zurück', () => {
    for (const lage of Object.values(LAGEN)) {
      const [x, z] = toLokal(lage, ...toWelt(lage, 123, -45));
      expect([x, z]).toEqual([123, -45]);
    }
  });

  it('legt Savanne, Bambusberge, Regenwald und Wüste in vier Himmelsrichtungen hinter die Heimat', () => {
    const mitte = (id: string) => {
      const b = FERNE_BIOME.find((e) => e.landschaft.id === id)!;
      const r = rectWelt(LAGEN[b.land!], b.landschaft.gebiet);
      return [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2] as const;
    };
    for (const [id, dx, dz] of [['savanne', 0, 1], ['bambusberge', -1, 0], ['regenwald', 0, -1], ['wueste', 1, 0]] as const) {
      const [x, z] = mitte(id);
      expect(x * dx + z * dz, id).toBeGreaterThan(HEIM_R);
      expect(Math.abs(x * dz - z * dx), id).toBeLessThan(x * dx + z * dz);
    }
  });
});

describe('Brücken der Länder', () => {
  it('liegen außerhalb der Reichweite des Welt-Editors (1400 m), dort kann nichts gebaut sein', () => {
    // Sie sind fest und weichen keinem Bau; deshalb dürfen sie nicht in den Baubereich rücken.
    for (const c of landColliders()) {
      if (c.kind !== 'cuboid') continue;
      expect(Math.hypot(c.position[0], c.position[2])).toBeGreaterThan(1400);
    }
  });
});
