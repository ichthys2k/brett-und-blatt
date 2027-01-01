import { WILD_REGROWTH, createWorksite } from '@brett-und-blatt/werkort';
import { DigWork, toWild, type Deed } from '@brett-und-blatt/graben';
import { afterEach, describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { BIOME } from '../src/biome/index';
import { digPlace, freshDigSite, treesAround } from '../src/graben';
import { DEPOSITS } from '../src/grabgebiete';
import { FernKacheln } from '../src/fernKacheln';
import { ABSCHNITT, weltAbschnitte } from '../src/physik';
import { STADT_R } from '../src/spec';
import { traufWald } from '../src/trauf';
import { buildWelt } from '../src/welt';
import { WildWood, clearedTrees, mayFell, wildSource } from '../src/wildwald';

const welt = buildWelt();
const biome = baueBiome(welt, BIOME);
const wood = new WildWood([...welt.teile, ...biome.gross], traufWald(), welt.relief.y, new FernKacheln(welt));
const wald = welt.teile.filter((t) => t.from === 'wald');
const target = wald.find((t) => mayFell(t.pos[0], t.pos[2]))!;
const [x, , z] = target.pos;

afterEach(() => {
  wildSource.set(null);
  wildSource.clear(new Set());
});

function open() {
  wildSource.set(wood);
  const worksite = freshDigSite(welt, 'test', DEPOSITS);
  // Erst danach: Der Werkort merkt sich seine Uhrzeit, und das Bauen dauert unter Last über eine Sekunde.
  let now = Date.now();
  const work = new DigWork(worksite, { ...digPlace(welt), clock: () => now });
  return { work, wait: (ms: number) => void (now += ms) };
}

function fell(work: DigWork): Deed[] {
  const feet = { x: x + 1.5, z };
  const tree = treesAround(work, welt.relief.y, feet, 3).find((t) => t.x === x && t.z === z)!;
  return Array.from({ length: 200 }, () => work.step(0.05, { dig: true, dump: null, aim: tree, feet, tree })).flat();
}

describe('Holz überall', () => {
  it('nimmt den größten Teil des Walds, aber keinen Baum in der Stadt, an Orten oder Wegen', () => {
    const allowed = wald.filter((t) => wood.at(toWild(t.pos[0], t.pos[2]).x, toWild(t.pos[0], t.pos[2]).z));
    expect(allowed.length).toBeGreaterThan(wald.length * 0.5);
    expect(allowed.length).toBeLessThan(wald.length);
    for (const t of welt.teile) {
      if (!/^tree/.test(t.model) || t.from === 'wald') continue;
      const at = toWild(t.pos[0], t.pos[2]);
      expect(wood.at(at.x, at.z), t.model).toBeNull();
    }
    for (let a = 0; a < 40; a += 1) expect(wood.around(Math.cos(a) * STADT_R * 0.7, Math.sin(a) * STADT_R * 0.7, 20)).toEqual([]);
  });

  it('findet Bäume auch am Albtrauf und in fernen Ländern', () => {
    expect(traufWald().some((k) => wood.at(toWild(k.x, k.z).x, toWild(k.x, k.z).z)?.krone)).toBe(true);
    // Regenwald im Norden.
    const far = Array.from({ length: 30 }, (_, n) => wood.around(-300 + n * 20, -1300, 20)).flat();
    expect(far.length).toBeGreaterThan(0);
    expect(far.every((s) => s.part)).toBe(true);
    // Im Regenwald steht keine Buche.
    expect(far.some((s) => s.species === 1)).toBe(false);
  });

  it('fällt einen Baum, nimmt ihn aus Bild und Physik und stellt ihn nach einem Tag wieder hin', () => {
    const { work, wait } = open();
    const sections = weltAbschnitte({ relief: { ...welt.relief, abbau: { offen: () => false, stand: () => 0, grund: welt.relief } as never }, blocker: welt.blocker }, undefined, undefined, [], undefined, wildSource);
    const at = [Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT)] as const;
    const trunk = () => sections.live!.at(...at).filter((c) => c.kind === 'cuboid' && Math.abs(c.position[0] - x) < 0.01 && Math.abs(c.position[2] - z) < 0.01).length;
    const ground = () => sections.live!.at(...at).find((c) => c.kind === 'heightfield');
    expect(trunk()).toBe(1);
    expect(sections.at(...at).some((c) => c.kind === 'cuboid' && Math.abs(c.position[0] - x) < 0.01 && Math.abs(c.position[2] - z) < 0.01)).toBe(false);
    const [before, soil] = [sections.live!.revision(...at), ground()];

    expect(fell(work).filter((d) => d.kind === 'wildFelled')).toHaveLength(1);
    wildSource.update(work);
    expect(wildSource.has(x, z)).toBe(true);
    expect(trunk()).toBe(0);
    expect(sections.live!.revision(...at)).toBeGreaterThan(before);
    // Der Boden bleibt derselbe, die Physik tauscht nur den Stamm.
    expect(ground()).toBe(soil);
    expect(wildSource.stumps(x, z, 5).map((s) => s.part)).toEqual([target]);
    expect(treesAround(work, welt.relief.y, { x, z }, 1).filter((t) => t.x === x && t.z === z)).toEqual([]);

    // Reichlich Luft: Das Wäldchen öffnet erst, wenn sein Boden festgeschrieben ist, auf langsamen Rechnern Sekunden nach `now`.
    wait(WILD_REGROWTH * 50 + 60_000);
    wildSource.update(work);
    expect(wildSource.has(x, z)).toBe(false);
    expect(trunk()).toBe(1);
  });

  it('kennt ohne Holzschlag keinen Baum', () => {
    expect(digPlace(welt).wildTree!(toWild(x, z).x, toWild(x, z).z)).toBeNull();
    expect(createWorksite('leer').wild).toEqual([]);
  });
});

describe('Bauplätze', () => {
  const frei = [{ x0: x - 5, z0: z - 5, x1: x + 5, z1: z + 5 }];

  it('zeigt dort keinen Baum, auch wenn er nachgewachsen ist, und stellt ihn ohne Bauplatz wieder hin', () => {
    wildSource.set(wood);
    const before = wildSource.version;
    wildSource.clear(clearedTrees([...welt.teile, ...biome.gross], [], frei));
    expect(wildSource.version).toBeGreaterThan(before);
    expect(wildSource.has(x, z)).toBe(true);
    expect(wildSource.spots({ x, z }, 3)).toEqual([]);
    wildSource.clear(new Set());
    expect(wildSource.has(x, z)).toBe(false);
  });

  it('rührt nichts außerhalb an und nichts, was kein Baum ist', () => {
    const gone = clearedTrees([...welt.teile, ...biome.gross], [], frei);
    expect(gone.size).toBeGreaterThan(0);
    const trees = [...welt.teile, ...biome.gross].filter((t) => /^tree/.test(t.model) && Math.abs(t.pos[0] - x) < 5 && Math.abs(t.pos[2] - z) < 5);
    expect(gone.size).toBeLessThanOrEqual(trees.length);
  });
});
