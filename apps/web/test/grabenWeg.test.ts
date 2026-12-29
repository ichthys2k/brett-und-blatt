import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vomGraben, weltAdresse, zumGraben } from '../src/lib/grabenWeg';
import { ankunftNehmen } from '../src/lib/mutschelbachPortale';
import { stadtOrtAuskunft } from '../src/lib/stadtOrte';
import { ortMitId } from '@brett-und-blatt/world-mutschelbach';

describe('Weg zum Graben und zurück', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it.each([
    ['aus der öffentlichen Stadt', undefined, '#/welt/mutschelbach/ABCD', '#/welt/mutschelbach'],
    ['aus der Klassenstadt in denselben Raum', 'KLAS', '#/welt/mutschelbach/KLAS', '#/welt/mutschelbach/KLAS'],
    ['aus der Stadt allein', undefined, '#/welt/mutschelbach?allein=1', '#/welt/mutschelbach?allein=1'],
  ])('%s', (_, room, von, zurueck) => {
    const ziel = zumGraben(room, von);
    expect(ziel).toBe('#/welt/mutschelbach?graben=1');
    expect(vomGraben(ziel)).toBe(zurueck);
    expect(ankunftNehmen()).toBe('ort-graben');
    expect(ortMitId('ort-graben')).not.toBeNull();
    expect(vomGraben(ziel)).toBeNull();
  });

  it('führt in der Stadt selbst nirgendwohin und merkt sich beim Graben den Weg vom Spieltisch zurück', () => {
    zumGraben(undefined, '#/welt/mutschelbach');
    expect(vomGraben('#/welt/mutschelbach')).toBeNull();
    expect(weltAdresse('#/welt/mutschelbach?graben=1')).toBe('#/welt/mutschelbach?graben=1');
    expect(weltAdresse('#/welt/mutschelbach/KLAS?ziel=golf-1')).toBe('#/welt/mutschelbach/KLAS');
  });

  it('bietet das Graben nur an, wo es geht', () => {
    expect(stadtOrtAuskunft('graben', [])?.actions.map((a) => a.id)).toEqual(['graben']);
    expect(stadtOrtAuskunft('graben', [], { vr: true })?.actions).toEqual([]);
    expect(stadtOrtAuskunft('graben', [], { graebt: true })?.actions).toEqual([]);
  });

  it('führt vom gemeinsamen Berg zuerst an den eigenen Grabplatz und von dort weiter zurück', () => {
    zumGraben(undefined, '#/welt/mutschelbach');
    const berg = '#/welt/mutschelbach?abbauberg=kalkberg';
    expect(weltAdresse(berg)).toBe(berg);
    expect(vomGraben(berg)).toBe('#/welt/mutschelbach?graben=1');
    expect(vomGraben('#/welt/mutschelbach?graben=1')).toBe('#/welt/mutschelbach');
  });
});
