import { describe, expect, it } from 'vitest';
import { addTracker, applyDamage, changeLife, defaultLife, lifeLevel, lifeText, loadLife, removeTracker, resetAll, setTemp, undoLife, updateTracker } from '../src/lib/lifePoints';

describe('Lebenspunkte (#813)', () => {
  it('Schaden trifft erst vorübergehende Punkte, nie unter 0', () => {
    const t = { id: 'a', name: 'Mira', max: 20, current: 15, temp: 5 };
    expect(applyDamage(t, 3)).toMatchObject({ temp: 2, current: 15 });
    expect(applyDamage(t, 8)).toMatchObject({ temp: 0, current: 12 });
    expect(applyDamage(t, 50)).toMatchObject({ temp: 0, current: 0 });
  });

  it('Heilung füllt bis zum Höchstwert', () => {
    let s = defaultLife();
    s = changeLife(s, 'spieler-1', -7, 'von Goblin');
    expect(s.trackers[0]!.current).toBe(13);
    expect(s.log[0]!.text).toBe('−7 von Goblin');
    s = changeLife(s, 'spieler-1', 100);
    expect(s.trackers[0]!.current).toBe(20);
    expect(s.log[0]!.text).toBe('+100');
  });

  it('ohne Wirkung kein Eintrag im Verlauf', () => {
    const s = defaultLife();
    expect(changeLife(s, 'spieler-1', 3)).toBe(s);
    const down = changeLife(s, 'spieler-1', -20);
    expect(changeLife(down, 'spieler-1', -5)).toBe(down);
  });

  it('Rückgängig stellt den Stand vorher wieder her', () => {
    let s = setTemp(defaultLife(), 'spieler-2', 4);
    s = changeLife(s, 'spieler-2', -6);
    expect(s.trackers[1]).toMatchObject({ current: 18, temp: 0 });
    s = changeLife(s, 'spieler-1', -1);
    s = undoLife(s);
    expect(s.trackers[0]!.current).toBe(20);
    s = undoLife(s);
    expect(s.trackers[1]).toMatchObject({ current: 20, temp: 4 });
    expect(undoLife(s)).toBe(s);
  });

  it('Figuren anlegen, ändern, entfernen, alle zurücksetzen', () => {
    let s = addTracker(defaultLife(), 'Oger', 59);
    const oger = s.trackers[2]!;
    expect(oger).toMatchObject({ name: 'Oger', max: 59, current: 59 });
    s = updateTracker(s, oger.id, { max: 30 });
    expect(s.trackers[2]).toMatchObject({ max: 30, current: 30 });
    s = changeLife(s, oger.id, -10);
    s = removeTracker(s, oger.id);
    expect(s.trackers).toHaveLength(2);
    expect(s.log).toHaveLength(0);
    s = resetAll(changeLife(s, 'spieler-1', -5), 40);
    expect(s.trackers.every((t) => t.max === 40 && t.current === 40)).toBe(true);
    expect(s.log).toEqual([]);
  });

  it('Stufe und Text für Balken und Vorlesen', () => {
    expect(lifeLevel({ id: 'a', name: 'A', max: 20, current: 20, temp: 0 }).level).toBe('voll');
    expect(lifeLevel({ id: 'a', name: 'A', max: 20, current: 10, temp: 0 }).level).toBe('mittel');
    expect(lifeLevel({ id: 'a', name: 'A', max: 20, current: 4, temp: 0 }).level).toBe('knapp');
    expect(lifeLevel({ id: 'a', name: 'A', max: 20, current: 0, temp: 0 }).level).toBe('null');
    expect(lifeText({ id: 'a', name: 'Bram', max: 20, current: 0, temp: 3 })).toBe('Bram: 0 von 20, 3 vorübergehend, am Boden');
  });

  it('lädt gespeicherte Stände vorsichtig', () => {
    expect(loadLife(undefined)).toEqual(defaultLife());
    const s = changeLife(defaultLife(), 'spieler-1', -3);
    expect(loadLife(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});
