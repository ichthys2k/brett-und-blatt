import { describe, expect, it } from 'vitest';
import { choiceRowMode, splitMode, stepperValue } from '../src/konsole/logic';
import { shelfWheelDelta } from '../src/konsole/tiles';

describe('Konsolen-Bausteine (#636)', () => {
  it('choiceRowMode: bis vier Möglichkeiten in der Zeile, mehr im Fenster', () => {
    expect(choiceRowMode(2)).toBe('inline');
    expect(choiceRowMode(4)).toBe('inline');
    expect(choiceRowMode(5)).toBe('dialog');
  });

  it('splitMode: Kategorien links nur im breiten Querformat', () => {
    expect(splitMode(1280, 800)).toBe('side');
    expect(splitMode(900, 600)).toBe('side');
    expect(splitMode(899, 600)).toBe('top');
    expect(splitMode(844, 390)).toBe('top');
    expect(splitMode(1024, 1366)).toBe('top');
  });

  it('stepperValue bleibt in den Grenzen', () => {
    expect(stepperValue(3, 1, 5, 1)).toBe(4);
    expect(stepperValue(5, 1, 5, 1)).toBe(5);
    expect(stepperValue(1, 1, 5, -1)).toBe(1);
    expect(stepperValue(2, 0, 10, -5)).toBe(0);
  });

  it('shelfWheelDelta lenkt ein senkrechtes Mausrad ins Regal um, solange dort noch etwas kommt', () => {
    const row = { scrollLeft: 0, scrollWidth: 1000, clientWidth: 400 };
    // Überwiegend senkrecht: scrollt das Regal nach rechts, bis zum Rand gekappt.
    expect(shelfWheelDelta(row, 0, 100)).toBe(100);
    expect(shelfWheelDelta(row, 0, 900)).toBe(600);
    // Am linken Rand nach links: nichts zu tun, das Scrollen bleibt beim Fenster.
    expect(shelfWheelDelta(row, 0, -50)).toBeNull();
    // Am rechten Rand nach rechts: ebenso nichts zu tun.
    expect(shelfWheelDelta({ ...row, scrollLeft: 600 }, 0, 50)).toBeNull();
    // Dazwischen geht beides.
    expect(shelfWheelDelta({ ...row, scrollLeft: 300 }, 0, -80)).toBe(220);
    // Eher waagrecht (Trackpad, Shift+Rad): funktioniert schon nativ, nicht eingreifen.
    expect(shelfWheelDelta(row, 120, 20)).toBeNull();
    // Zu wenig Inhalt zum Scrollen: nichts tun.
    expect(shelfWheelDelta({ scrollLeft: 0, scrollWidth: 400, clientWidth: 400 }, 0, 100)).toBeNull();
  });
});
