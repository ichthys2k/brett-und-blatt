import { beforeEach, describe, expect, it } from 'vitest';
import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { beutelToContainer } from '@brett-und-blatt/hud/light';
import { BEUTEL_ID, EIGENE_KISTE_ID, EIGENE_KISTE_SIZE, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from '../src/hud';
import { EIGENE_KISTE_KEY, EIGENE_KISTE_SLOTS, applyEigeneKiste, containerOfEigene, loadEigeneKiste, parseEigeneKiste, saveEigeneKiste } from '../src/eigeneKiste';
import type { Beutel } from '../src/kreislauf';

/*
 * Eigene Kiste (Item-System A2, #2039): persönlich, verfällt nie, Umlagern ohne Verlust.
 */

const platz = (beutel: Beutel, item: string) => beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }).slots.findIndex((s) => s?.item === item);

describe('Eigene Kiste', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    };
  });

  it('ist ein lokaler Behälter mit 18 Plätzen im HUD', () => {
    const def = KLOETZCHEN_HUD.containers.find((c) => c.id === EIGENE_KISTE_ID);
    expect(def).toMatchObject({ authority: 'local', form: 'grid', size: EIGENE_KISTE_SIZE });
    expect(EIGENE_KISTE_SLOTS).toBe(EIGENE_KISTE_SIZE);
  });

  it('hineinlegen und herausnehmen: nichts geht verloren, nichts entsteht', () => {
    const beutel: Beutel = { holz: 5, stein: 3 };
    const a = applyEigeneKiste([], beutel, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'holz') } });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(a.beutel.holz ?? 0).toBe(0);
    expect(a.slots).toEqual([{ item: 'holz', count: 5 }]);
    const b = applyEigeneKiste(a.slots, a.beutel, { type: 'take', from: EIGENE_KISTE_ID, item: 'holz', count: 2 });
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    expect(b.beutel.holz).toBe(2);
    expect(b.slots).toEqual([{ item: 'holz', count: 3 }]);
  });

  it('verfällt nie: der Inhalt bleibt gespeichert und kommt unverändert zurück', () => {
    saveEigeneKiste([{ item: 'holz', count: 7 }, null, { item: 'stein', count: 1 }]);
    expect(loadEigeneKiste()).toEqual([{ item: 'holz', count: 7 }, null, { item: 'stein', count: 1 }]);
    expect(containerOfEigene(loadEigeneKiste()).slots.filter(Boolean)).toHaveLength(2);
    saveEigeneKiste([null]);
    expect(window.localStorage.getItem(EIGENE_KISTE_KEY)).toBeNull();
  });

  it('Unlesbares ergibt eine leere Kiste', () => {
    for (const raw of [null, 'x', '{}', '[{"item":"gibtsnicht","count":1}]', '[{"item":"holz","count":0}]', JSON.stringify(Array(30).fill(null))]) {
      expect(parseEigeneKiste(raw)).toEqual([]);
    }
  });

  it('HUD-Vertrag bleibt gültig', () => {
    expect(hudContractChecks(KLOETZCHEN_HUD).length).toBeGreaterThan(0);
  });
});
