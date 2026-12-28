import type { WorldSlotData } from '@brett-und-blatt/online';
import { loadWorldKeys } from './worldKeys';
import { pullWorldKeys } from './worldKeysSync';
import { listWorldSlotsOf, worldSlotRequest } from './worldSlots';
import type { WorldSyncServer } from './worldSync';

/** Die zehn Plätze des Passes als Gegenstelle des automatischen Abgleichs. */
export function worldSyncServer(): WorldSyncServer {
  return {
    box: () => loadWorldKeys().keys[0] ?? '',
    list: async () => {
      const list = await listWorldSlotsOf({ kind: 'pass' });
      return 'error' in list ? null : list.slots;
    },
    load: async (slot) => {
      const reply = await worldSlotRequest({ kind: 'pass' }, { action: 'worldLoad', slot, maxGen: 3 });
      return reply?.ok ? ((reply.value.world as (WorldSlotData & { at: number }) | undefined) ?? null) : null;
    },
    save: async (slot, data, base) => {
      const fresh = loadWorldKeys().keys.length === 0;
      const reply = await worldSlotRequest({ kind: 'pass' }, { action: 'worldSave', slot, base, world: 'kloetzchenland', ...data });
      // Ein gerade entstandener Schlüssel gehört sofort in den Pass.
      if (fresh && reply?.ok) await pullWorldKeys();
      if (reply?.status === 409 && reply.value.conflict === true) return 'conflict';
      const saved = reply?.ok ? (reply.value.saved as { at?: unknown } | undefined) : undefined;
      return typeof saved?.at === 'number' ? { at: saved.at } : null;
    },
  };
}
