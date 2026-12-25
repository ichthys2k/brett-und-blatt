import { describe, expect, it } from 'vitest';
import { annehmen } from '../src/baustelle';
import type { Eintrag } from '../src/live';

const teil = { id: 'x1', kit: 'city-kit-suburban', model: 'building-type-a', pos: [0, 0, 0] as [number, number, number], rotY: 0 };

describe('Gemeinsame Baustelle: neue Teile und Gruppen', () => {
  it('nimmt für ein neues Teil keinen Änderungs-Eintrag an, in keiner Reihenfolge', () => {
    const stand = new Map<string, Eintrag>([['t:x1', teil]]);
    const r = annehmen(stand, [{ k: 'b:x1', v: { id: 'x1', scale: 3 }, alt: null }], false);
    expect(r.abgelehnt).toBe('ungueltig');
    expect(r.stand.has('b:x1')).toBe(false);
    const vorab = annehmen(new Map<string, Eintrag>([['b:x1', { id: 'x1', scale: 3 }]]), [{ k: 't:x1', v: teil, alt: null }], false);
    expect(vorab.stand.has('t:x1')).toBe(false);
  });

  it('speichert Gruppen ohne eigenen Namen', () => {
    const r = annehmen(new Map(), [{ k: 'g:g1', v: { id: 'g1', name: 'mein Text', teile: ['x1'] }, alt: null }], false);
    expect(r.stand.get('g:g1')).toMatchObject({ name: 'Gruppe' });
  });
});
