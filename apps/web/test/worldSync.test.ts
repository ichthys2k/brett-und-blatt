import { beforeEach, describe, expect, it } from 'vitest';
import { WORLD_SLOTS_PER_PASS, encodeWorldChunk, memoryWorldSlotStorage, worldSlotAct, type WorldSlotData, type WorldSlotMeta } from '@brett-und-blatt/online';
import { KLOETZCHEN_LOCAL_KEY, docTextFromSlotData, readLocalWorldText, slotDataFromDocText } from '../src/lib/worldSlots';
import {
  NOTE_FULL,
  WORLD_ASIDE_KEY,
  WORLD_LINK_KEY,
  WORLD_RESET_KEY,
  WORLD_SLOTS,
  loadWorldLink,
  localWorldSafe,
  newWorldOnSlot,
  playElsewhere,
  playSlot,
  syncWorld,
  type WorldSyncServer,
} from '../src/lib/worldSync';

/* Automatischer Abgleich (#1850): Zwei Geräte und der echte Platz-Speicher des Servers; keine Welt darf verloren gehen. */

const BOX = 'a'.repeat(32);
let devices: Map<string, string>[] = [];
let clock = 1000;
let slots: ReturnType<typeof memoryWorldSlotStorage>;
let online = true;

function use(device: number): void {
  const map = (devices[device] ??= new Map());
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    },
  };
}

const act = (body: Record<string, unknown>) => worldSlotAct(slots, body, WORLD_SLOTS_PER_PASS, (clock += 1));

const server: WorldSyncServer = {
  box: () => BOX,
  list: async () => (online ? ((await act({ action: 'worldList' })).value.slots as WorldSlotMeta[]) : null),
  load: async (slot) => {
    const reply = await act({ action: 'worldLoad', slot, maxGen: 3 });
    return reply.status === 200 ? (reply.value.world as WorldSlotData & { at: number }) : null;
  },
  save: async (slot, data, base) => {
    const reply = await act({ action: 'worldSave', slot, base, world: 'kloetzchenland', ...data });
    if (reply.status === 409) return 'conflict';
    return reply.status === 200 ? { at: (reply.value.saved as { at: number }).at } : null;
  },
};

/** Eine Welt mit genau den genannten Blöcken (je Nummer einer). */
const build = (...blocks: number[]) => {
  const chunks: WorldSlotData['chunks'] = blocks.length ? { '0,0,0': encodeWorldChunk(new Map(blocks.map((b) => [b, 4]))) } : {};
  window.localStorage.setItem(KLOETZCHEN_LOCAL_KEY, docTextFromSlotData({ world: 'kloetzchenland', seed: 'kloetzchenland-1', gen: 2, chunks }));
};
const blocksOf = (text: string | null): string => {
  const data = slotDataFromDocText(text);
  if (!data || 'error' in data) return '';
  return JSON.stringify(data.chunks);
};
const onServer = async (): Promise<string[]> => {
  const out: string[] = [];
  for (const meta of (await server.list())!) out.push(JSON.stringify((await server.load(meta.slot))!.chunks));
  return out;
};
const sync = (mayReplace = true) => syncWorld(server, { pass: 'kind', mayReplace: () => mayReplace });
const chunksFor = (...blocks: number[]) => {
  use(9);
  build(...blocks);
  return blocksOf(readLocalWorldText());
};

beforeEach(() => {
  devices = [];
  clock = 1000;
  online = true;
  slots = memoryWorldSlotStorage();
  use(0);
});

describe('Automatischer Welt-Abgleich (#1850)', () => {
  it('bietet so viele Plätze wie der Server', () => {
    expect(WORLD_SLOTS).toBe(10);
    expect(WORLD_SLOTS_PER_PASS).toBe(10);
  });

  it('nimmt die Welt von einem Gerät aufs andere mit und wieder zurück', async () => {
    build(1);
    await sync();
    use(1);
    expect((await sync()).replaced).toBe(true);
    expect(blocksOf(readLocalWorldText())).toBe(blocksOf(devices[0]!.get(KLOETZCHEN_LOCAL_KEY)!));
    build(1, 2);
    await sync();
    use(0);
    expect((await sync()).replaced).toBe(true);
    expect(blocksOf(readLocalWorldText())).toBe(chunksFor(1, 2));
    expect((await onServer()).length).toBe(1);
  });

  it('behält beide, wenn auf zwei Geräten verschieden weitergebaut wurde', async () => {
    build(1);
    await sync();
    use(1);
    await sync();
    build(1, 2);
    await sync();
    use(0);
    build(1, 3);
    const result = await sync();
    expect(result.replaced).toBe(false);
    expect(result.note).toContain('Platz 2');
    expect(blocksOf(readLocalWorldText())).toBe(chunksFor(1, 3));
    expect(await onServer()).toEqual([chunksFor(1, 2), chunksFor(1, 3)]);
  });

  it('tauscht die eigene Welt eines noch nie abgeglichenen Geräts nicht aus', async () => {
    build(1);
    await sync();
    use(1);
    build(7);
    const result = await sync();
    expect(result.replaced).toBe(false);
    expect(result.note).toContain('Platz 2');
    expect(await onServer()).toEqual([chunksFor(1), chunksFor(7)]);
    use(1);
    expect((await sync()).replaced).toBe(false);
    // Erst wer woanders später weiterbaut, holt dieses Gerät dorthin.
    use(0);
    await sync();
    build(1, 2);
    await sync();
    use(1);
    expect((await sync()).replaced).toBe(true);
    expect(blocksOf(readLocalWorldText())).toBe(chunksFor(1, 2));
  });

  it('überschreibt nichts, wenn alle zehn Plätze belegt sind', async () => {
    for (let slot = 0; slot < 10; slot += 1) await act({ action: 'worldSave', slot, world: 'kloetzchenland', seed: 'kloetzchenland-1', chunks: { '0,0,0': encodeWorldChunk(new Map([[slot, 4]])) } });
    const before = await onServer();
    build(99);
    expect((await sync()).note).toBe(NOTE_FULL);
    expect(blocksOf(readLocalWorldText())).toBe(chunksFor(99));
    use(0);
    expect(localWorldSafe()).toBe(false);
    expect(await onServer()).toEqual(before);
  });

  it('lässt beim Zurücksetzen den bisherigen Platz stehen', async () => {
    build(1);
    await sync();
    window.localStorage.setItem(WORLD_RESET_KEY, '1');
    build();
    expect((await sync()).replaced).toBe(false);
    expect(await onServer()).toEqual([chunksFor(1)]);
    use(0);
    build(5);
    await sync();
    expect(await onServer()).toEqual([chunksFor(1), chunksFor(5)]);
  });

  it('wechselt zwischen Plätzen, ohne zurückzuspringen, und beginnt neue Welten', async () => {
    build(1);
    await sync();
    newWorldOnSlot(BOX, 3, loadWorldLink()!.seen);
    expect(readLocalWorldText()).toBeNull();
    build(2);
    await sync();
    const first = (await server.load(0))!;
    playSlot(first, BOX, 0, (await server.list())!.reduce((m, s) => Math.max(m, s.at), 0));
    expect((await sync()).replaced).toBe(false);
    expect(blocksOf(readLocalWorldText())).toBe(chunksFor(1));
  });

  it('sichert eine Welt von außerhalb erst, wenn daran gebaut wurde', async () => {
    build(1);
    await sync();
    playElsewhere({ world: 'kloetzchenland', seed: 'kloetzchenland-1', gen: 2, chunks: { '0,0,0': encodeWorldChunk(new Map([[50, 4]])) } }, BOX);
    await sync();
    expect((await onServer()).length).toBe(1);
  });

  it('legt die Welt eines anderen Passes beiseite und gibt sie ihm zurück', async () => {
    build(1);
    await sync();
    await syncWorld({ ...server, box: () => 'b'.repeat(32), list: async () => [] }, { pass: 'geschwister' });
    expect(window.localStorage.getItem(`${WORLD_ASIDE_KEY}kind`)).not.toBeNull();
    window.localStorage.removeItem(WORLD_LINK_KEY);
    build(8);
    expect((await sync()).replaced).toBe(true);
    expect(blocksOf(window.localStorage.getItem(`${WORLD_ASIDE_KEY}geschwister`))).toBe(chunksFor(8));
  });

  it('behält die Welt, wenn der Pass erst später eingetragen wird', async () => {
    build(1);
    await syncWorld(server, { pass: '' });
    build(1, 2);
    expect((await sync()).replaced).toBe(false);
    expect(window.localStorage.getItem(`${WORLD_ASIDE_KEY}`)).toBeNull();
    expect(await onServer()).toEqual([chunksFor(1, 2)]);
  });

  it('ohne Netz ändert sich nichts', async () => {
    build(1);
    online = false;
    expect(await sync()).toEqual({ replaced: false, offline: true });
    expect(window.localStorage.getItem(WORLD_LINK_KEY)).toBeNull();
  });
});
