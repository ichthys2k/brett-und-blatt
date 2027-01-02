import { describe, expect, it } from 'vitest';
import { LEARN_MODULES, MODULE_IDS } from '../src/console/module/registry';
import { moduleHash, moved, pathHash, readPath } from '../src/lib/lernModule';
import { parseRoute } from '../src/lib/router';

describe('Lernmodule', () => {
  it('haben eindeutige Kennungen, die in einen Link passen', () => {
    expect(MODULE_IDS.size).toBe(LEARN_MODULES.length);
    for (const m of LEARN_MODULES) {
      expect(m.id).toMatch(/^[a-z0-9-]+$/);
      expect(m.id).not.toBe('weg');
      expect(m.goal).toBeGreaterThan(0);
    }
  });

  it('ein Lernweg übersteht den Weg durch den Link', () => {
    const ids = LEARN_MODULES.slice(-20).map((m) => m.id);
    const route = parseRoute(pathHash(ids, 'Bis Freitag & so'));
    expect(route).toMatchObject({ name: 'lernmodule', id: 'weg', title: 'Bis Freitag & so' });
    expect(readPath(route.name === 'lernmodule' ? route.list : '', MODULE_IDS)).toEqual(ids);
    expect(parseRoute(moduleHash(ids[0]!))).toEqual({ name: 'lernmodule', id: ids[0] });
  });

  it('übergeht Unbekanntes und Doppeltes und ordnet um', () => {
    expect(readPath('x,quadernetz,quadernetz', MODULE_IDS)).toEqual(['quadernetz']);
    expect(moved([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
    expect(moved([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});
