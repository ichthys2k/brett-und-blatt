import { describe, expect, it } from 'vitest';
import { addCombatant, addCondition, EMPTY_COMBAT, loadCombat, moveCombatant, newEncounter, nextTurn, removeCombatant, sortedIds, undo, updateCombatant, upNext, type CombatState } from '../src/lib/initiative';

const names = (s: CombatState) => s.order.map((id) => s.combatants.find((c) => c.id === id)!.name);
const activeName = (s: CombatState) => s.combatants.find((c) => c.id === s.active)?.name ?? null;

function party(): CombatState {
  let s = EMPTY_COMBAT;
  s = addCombatant(s, { name: 'Mira', side: 'held', bonus: 3, count: 1, initiative: 15 });
  s = addCombatant(s, { name: 'Goblin', side: 'gegner', bonus: 2, count: 3, initiative: 18 });
  s = addCombatant(s, { name: 'Bram', side: 'held', bonus: 1, count: 1, initiative: 15 });
  s = addCombatant(s, { name: 'Wolf', side: 'gegner', bonus: 2, count: 1, initiative: 9 });
  return s;
}

describe('Initiative-Liste (#812)', () => {
  it('sortiert nach Initiative, bei Gleichstand nach Bonus', () => {
    expect(names(party())).toEqual(['Goblin', 'Mira', 'Bram', 'Wolf']);
  });

  it('würfelt W20 + Bonus, wenn kein Wert angegeben ist', () => {
    const s = addCombatant(EMPTY_COMBAT, { name: 'Zufall', side: 'held', bonus: 4, count: 1 }, () => 0.5);
    expect(s.combatants[0]!.initiative).toBe(15);
  });

  it('zieht reihum weiter und zählt Runden', () => {
    let s = party();
    expect(activeName(s)).toBeNull();
    s = nextTurn(s);
    expect(activeName(s)).toBe('Goblin');
    expect(s.round).toBe(1);
    s = nextTurn(nextTurn(nextTurn(s)));
    expect(activeName(s)).toBe('Wolf');
    expect(upNext(s)?.name).toBe('Goblin');
    s = nextTurn(s);
    expect(activeName(s)).toBe('Goblin');
    expect(s.round).toBe(2);
  });

  it('überspringt Teilnehmer außer Gefecht', () => {
    let s = party();
    const mira = s.combatants.find((c) => c.name === 'Mira')!.id;
    s = updateCombatant(s, mira, { out: true });
    s = nextTurn(nextTurn(s));
    expect(activeName(s)).toBe('Bram');
  });

  it('Zustände zählen zu Beginn des eigenen Zugs herunter und verschwinden', () => {
    let s = party();
    const goblin = s.combatants.find((c) => c.name === 'Goblin')!.id;
    s = addCondition(s, goblin, 'Betäubt', 1);
    s = addCondition(s, goblin, 'Liegend', null);
    s = addCondition(s, goblin, 'Vergiftet', 2);
    s = nextTurn(s);
    expect(s.combatants.find((c) => c.id === goblin)!.conditions.map((c) => [c.name, c.rounds])).toEqual([
      ['Liegend', null],
      ['Vergiftet', 1],
    ]);
  });

  it('verschiebt von Hand und nimmt Schritte zurück', () => {
    let s = party();
    const bram = s.combatants.find((c) => c.name === 'Bram')!.id;
    s = moveCombatant(s, bram, -1);
    expect(names(s)).toEqual(['Goblin', 'Bram', 'Mira', 'Wolf']);
    expect(moveCombatant(s, s.order[0]!, -1)).toBe(s);
    s = nextTurn(s);
    s = undo(s);
    expect(s.active).toBeNull();
    s = undo(s);
    expect(names(s)).toEqual(['Goblin', 'Mira', 'Bram', 'Wolf']);
  });

  it('Entfernen des Aktiven gibt den Zug weiter', () => {
    let s = nextTurn(nextTurn(party()));
    expect(activeName(s)).toBe('Mira');
    s = removeCombatant(s, s.active!);
    expect(activeName(s)).toBe('Bram');
  });

  it('neuer Kampf: Runde 1, Zustände weg, auf Wunsch neu gewürfelt', () => {
    let s = nextTurn(party());
    s = addCondition(s, s.active!, 'Betäubt', 3);
    s = newEncounter(s, true, () => 0);
    expect(s.round).toBe(1);
    expect(s.active).toBeNull();
    expect(s.combatants.every((c) => c.conditions.length === 0 && c.initiative === 1 + c.bonus)).toBe(true);
    expect(s.order).toEqual(sortedIds(s.combatants));
  });

  it('lädt gespeicherte Zustände vorsichtig', () => {
    expect(loadCombat(null)).toEqual(EMPTY_COMBAT);
    expect(loadCombat({ combatants: 'x' })).toEqual(EMPTY_COMBAT);
    const s = nextTurn(party());
    const back = loadCombat(JSON.parse(JSON.stringify(s)));
    expect(back.order).toEqual(s.order);
    expect(back.active).toBe(s.active);
    expect(back.history).toEqual([]);
  });
});
