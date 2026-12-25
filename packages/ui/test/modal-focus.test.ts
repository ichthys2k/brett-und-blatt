import { describe, expect, it } from 'vitest';
import { isCloseLabel, pickModalEntry, tabWrapTarget } from '../src/input/modalFocus';

describe('Fenster mit Controller (#619)', () => {
  it('erkennt Schließen-Knöpfe', () => {
    for (const label of ['✕', 'Schließen', 'Abbrechen', 'Zurück', 'Fenster schließen', 'Tafel schließen']) expect(isCloseLabel(label)).toBe(true);
    for (const label of ['Rot', 'Partie laden', 'Dame', 'Mit Herz weiter', 'Weiter']) expect(isCloseLabel(label)).toBe(false);
  });
  it('Anfangsfokus: markiert vor erstem, Hintergrund-Knöpfe nie', () => {
    expect(pickModalEntry([{ autofocus: false, backdrop: true }, { autofocus: false, backdrop: false }, { autofocus: true, backdrop: false }])).toBe(2);
    expect(pickModalEntry([{ autofocus: false, backdrop: true }, { autofocus: false, backdrop: false }])).toBe(1);
    expect(pickModalEntry([{ autofocus: false, backdrop: true }])).toBe(-1);
  });
  it('Anfangsfokus überspringt das ✕ im Kopf eines KnsDialog, solange es anderes gibt (#645)', () => {
    expect(pickModalEntry([{ autofocus: false, backdrop: false, headerClose: true }, { autofocus: false, backdrop: false }])).toBe(1);
    expect(pickModalEntry([{ autofocus: false, backdrop: false, headerClose: true }])).toBe(0);
  });
});

describe('tabWrapTarget', () => {
  it('springt am Rand auf die andere Seite und lässt dazwischen den Browser gehen', () => {
    expect(tabWrapTarget(3, 2, false)).toBe(0);
    expect(tabWrapTarget(3, 0, true)).toBe(2);
    expect(tabWrapTarget(3, 1, false)).toBeNull();
    expect(tabWrapTarget(3, 1, true)).toBeNull();
  });

  it('holt den Fokus von außen ins Fenster', () => {
    expect(tabWrapTarget(3, -1, false)).toBe(0);
    expect(tabWrapTarget(3, -1, true)).toBe(2);
    expect(tabWrapTarget(0, -1, false)).toBeNull();
  });
});
