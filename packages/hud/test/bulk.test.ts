import { describe, expect, it } from 'vitest';
import { applyIntent, beutelToContainer, bulkIntents, containerToBeutel, createContainer, type Containers, type HudIntent, type HudSpec, type ItemDef } from '../src/light';

/* Sammelknöpfe im Kistenfenster: nur gewöhnliche Zugvorschläge, nichts entsteht und nichts geht verloren. */

const icon = { kind: 'glyph' as const, name: 'hand' as const };
const defs: ItemDef[] = ['holz', 'stein', 'erde', 'glas'].map((id) => ({ id, name: id, icon, category: 'natur', maxStack: 99 }));
const spec = {
  world: 't',
  items: defs,
  categories: [],
  containers: [],
  hotbars: [],
  actions: [],
  bindings: [],
  modes: [],
  transfer: [
    { from: 'beutel', to: ['kiste'] },
    { from: 'kiste', to: ['beutel'] },
  ],
  allowDrop: false,
} as unknown as HudSpec;

const chestOf = (slots: ({ item: string; count: number } | null)[], size = 4) => {
  const c = createContainer({ id: 'kiste', label: 'Kiste', form: 'grid', size, authority: 'local' }, { kind: 'world' });
  slots.forEach((s, i) => (c.slots[i] = s));
  return c;
};

const run = (containers: Containers, intents: HudIntent[]): Containers =>
  intents.reduce((all, intent) => {
    const r = applyIntent(all, defs, spec, { seq: 0, by: 'ich', base: {}, intent });
    return r.ok ? r.containers : all;
  }, containers);

describe('bulkIntents', () => {
  it('„Alles nehmen“ leert die Kiste in den Beutel', () => {
    const bag = beutelToContainer({ holz: 2 }, defs);
    const chest = chestOf([{ item: 'holz', count: 5 }, null, { item: 'glas', count: 1 }]);
    const after = run({ beutel: bag, kiste: chest }, bulkIntents('takeAll', bag, chest, defs));
    expect(containerToBeutel(after.beutel!)).toEqual({ holz: 7, glas: 1 });
    expect(after.kiste!.slots.every((s) => s === null)).toBe(true);
  });

  it('„Passendes ablegen“ legt nur Arten ab, die schon drin liegen, auch wenn der Beutel dabei nachrückt', () => {
    const bag = beutelToContainer({ holz: 3, stein: 4, erde: 5, glas: 6 }, defs);
    const chest = chestOf([{ item: 'holz', count: 1 }, { item: 'erde', count: 1 }]);
    const after = run({ beutel: bag, kiste: chest }, bulkIntents('deposit', bag, chest, defs));
    expect(containerToBeutel(after.beutel!)).toEqual({ stein: 4, glas: 6 });
    expect(containerToBeutel(after.kiste!)).toEqual({ holz: 4, erde: 6 });
  });

  it('volle Kiste: was nicht passt, bleibt im Beutel', () => {
    const bag = beutelToContainer({ holz: 10, stein: 10 }, defs);
    const chest = chestOf([{ item: 'holz', count: 95 }, { item: 'stein', count: 99 }], 2);
    const intents = bulkIntents('deposit', bag, chest, defs);
    expect(intents).toHaveLength(1);
    const after = run({ beutel: bag, kiste: chest }, intents);
    expect(containerToBeutel(after.beutel!)).toEqual({ holz: 6, stein: 10 });
    expect(containerToBeutel(after.kiste!)).toEqual({ holz: 99, stein: 99 });
  });

  it('„Sortieren“, leere Kiste und Höchstzahl', () => {
    const bag = beutelToContainer({}, defs);
    const chest = chestOf([{ item: 'glas', count: 1 }, { item: 'holz', count: 1 }]);
    expect(bulkIntents('sort', bag, chest, defs)).toEqual([{ type: 'sort', container: 'kiste' }]);
    expect(bulkIntents('takeAll', bag, chest, defs, 1)).toHaveLength(1);
    for (const action of ['takeAll', 'deposit', 'sort'] as const) expect(bulkIntents(action, bag, chestOf([]), defs)).toEqual([]);
  });
});
