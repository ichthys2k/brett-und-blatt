import { describe, expect, it, vi } from 'vitest';
import { createWorldVrStore, dismissVrReturn, suspendWorldVr, vrReturnVisible, type VrRendererLike } from '../src/light/vrStore';

function storeWithSession(end: () => Promise<void>) {
  const store = createWorldVrStore();
  store.gl = { xr: { getSession: () => ({ end }) } } as unknown as VrRendererLike;
  store.presenting = true;
  return store;
}

describe('Sitzung für ein Fenster beenden', () => {
  it('beendet die Sitzung und bietet danach die Rückkehr an', () => {
    const end = vi.fn(() => Promise.resolve());
    const store = storeWithSession(end);
    suspendWorldVr(store);
    expect(end).toHaveBeenCalledOnce();
    expect(vrReturnVisible(store, false)).toBe(false); // Sitzung läuft noch
    store.presenting = false;
    expect(vrReturnVisible(store, true)).toBe(false); // Fenster noch offen
    expect(vrReturnVisible(store, false)).toBe(true);
    dismissVrReturn(store);
    expect(vrReturnVisible(store, false)).toBe(false);
  });

  it('führt die Aktion ohne Sitzung sofort aus und bietet nichts an', () => {
    const store = createWorldVrStore();
    const then = vi.fn();
    suspendWorldVr(store, then);
    expect(then).toHaveBeenCalledOnce();
    expect(store.returnOffer).toBe(false);
  });
});
