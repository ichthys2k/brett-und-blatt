import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* Vorgabe des Subtraktionsverfahrens durch die Klassen (#1839): welche Klasse gewinnt, was gespeichert wird. */

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, addEventListener: () => {}, removeEventListener: () => {} });
});
afterEach(() => vi.unstubAllGlobals());

const { classToolDefault, noteClassSubtraction } = await import('../src/lib/classes');
const { classSubtractionRules, setClassSubtraction } = await import('../src/lib/classFlags');
const { loadClassToolDefault, resetClassToolDefaultCache } = await import('@brett-und-blatt/ui/antwortwerkzeug');

const classes = [
  { code: 'AAAAAA', name: 'Klasse 5a', at: 100 },
  { code: 'BBBBBB', name: 'Familie', at: 300 },
  { code: 'CCCCCC', name: 'AG', at: 200 },
];

describe('Vorgabe der Klassen (#1839)', () => {
  it('keine Vorgabe, wenn keine Klasse eine macht', () => {
    expect(classToolDefault(classes, {}, ['AAAAAA', 'BBBBBB'])).toBeNull();
  });

  it('bei mehreren Klassen gilt die zuletzt besuchte mit Vorgabe; unbekannte Verfahren und fremde Klassen zählen nicht', () => {
    const codes = ['AAAAAA', 'BBBBBB', 'CCCCCC'];
    expect(classToolDefault(classes, { AAAAAA: 'abziehen-erweitern', CCCCCC: 'ergaenzen-erweitern' }, codes)).toEqual({ subtractionMethod: 'ergaenzen-erweitern', from: 'AG' });
    expect(classToolDefault(classes, { AAAAAA: 'abziehen-erweitern', BBBBBB: 'zauberei', CCCCCC: 'ergaenzen-erweitern' }, codes)?.from).toBe('AG');
    expect(classToolDefault(classes, { AAAAAA: 'abziehen-erweitern', BBBBBB: 'ergaenzen-entbuendeln' }, codes)).toEqual({ subtractionMethod: 'ergaenzen-entbuendeln', from: 'Familie' });
    expect(classToolDefault(classes, { BBBBBB: 'ergaenzen-entbuendeln' }, ['AAAAAA'])).toBeNull();
  });

  it('merkt die Vorgabe aus der Ansicht, führt sie nach und nimmt sie zurück', () => {
    store.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'AAAAAA', name: 'Klasse 5a', at: 5 }]));
    resetClassToolDefaultCache();
    const view = (subtraction?: string) => ({ me: 'x', subtraction }) as never;
    noteClassSubtraction('AAAAAA', view('abziehen-erweitern'));
    expect(classSubtractionRules()).toEqual({ AAAAAA: 'abziehen-erweitern' });
    expect(loadClassToolDefault()).toEqual({ subtractionMethod: 'abziehen-erweitern', from: 'Klasse 5a' });
    // Die Leitung nimmt die Vorgabe zurück
    noteClassSubtraction('AAAAAA', view());
    expect(classSubtractionRules()).toEqual({});
    expect(loadClassToolDefault()).toBeNull();
    // Wer nicht (mehr) Mitglied ist, bekommt keine Vorgabe
    setClassSubtraction('AAAAAA', 'abziehen-erweitern');
    noteClassSubtraction('AAAAAA', { me: null, subtraction: 'abziehen-erweitern' } as never);
    expect(loadClassToolDefault()).toBeNull();
  });
});
