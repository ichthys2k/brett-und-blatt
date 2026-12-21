import { describe, expect, it } from 'vitest';
import { elementByName, elementOf, ELEMENTS, EQUATIONS, METAL_BOARD_ELEMENTS, SHORT_BOARD_ELEMENTS, SUBSTANCES } from '../src';
import { longPlace } from '../src/chem/pse';

/* Elementtabelle (#2006): maschinell gegen die Regeln des Periodensystems geprüft (Quelle Wikidata, siehe THIRD_PARTY.md). */

describe('Elemente', () => {
  it('118 Elemente mit lückenloser Ordnungszahl, eindeutigem Symbol und Namen', () => {
    expect(ELEMENTS.map((e) => e.z)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
    expect(new Set(ELEMENTS.map((e) => e.symbol)).size).toBe(118);
    expect(new Set(ELEMENTS.map((e) => e.name.toLowerCase())).size).toBe(118);
    for (const e of ELEMENTS) expect(e.symbol).toMatch(/^[A-Z][a-z]?$/);
  });

  it('Periode und Gruppe folgen aus der Ordnungszahl', () => {
    const noble = [0, 2, 10, 18, 36, 54, 86, 118];
    for (const e of ELEMENTS) {
      const period = noble.findIndex((z) => e.z <= z);
      expect(e.period, e.name).toBe(period);
      const [from, to] = [noble[period - 1]! + 1, noble[period]!];
      const pos = e.z - from + 1;
      const left = to - e.z;
      const inner = to - from + 1 === 32 && pos >= 4 && pos <= 17;
      const group = pos <= 2 && e.z !== 2 ? pos : left <= 5 ? 18 - left : inner ? null : pos === 3 ? 3 : 18 - left;
      expect(e.group, e.name).toBe(group);
      expect(e.mainGroup, e.name).toBe(group === null ? null : group <= 2 ? group : group >= 13 ? group - 10 : null);
    }
  });

  it('jeder Platz im langen Periodensystem ist einmal belegt', () => {
    expect(new Set(ELEMENTS.map((e) => longPlace(e).join('|'))).size).toBe(118);
  });

  it('Schalen: Summe ist die Ordnungszahl, Außenelektronen stimmen mit der Hauptgruppe überein', () => {
    for (const e of ELEMENTS.filter((x) => x.z <= 103)) {
      expect(e.shells!.reduce((a, b) => a + b, 0), e.name).toBe(e.z);
      if (e.symbol !== 'Pd') expect(e.shells, e.name).toHaveLength(e.period);
      if (e.mainGroup !== null) {
        expect(e.valence, e.name).toBe(e.z === 2 ? 2 : e.mainGroup);
        expect(e.shells!.at(-1), e.name).toBe(e.valence);
      }
    }
  });

  it('Atommassen steigen bis auf die bekannten Ausnahmen und tragen eine Nachkommastelle', () => {
    for (const e of ELEMENTS) expect(Math.round(e.mass * 10) / 10, e.name).toBe(e.mass);
    const drops = ELEMENTS.slice(1, 92).filter((e, i) => e.mass < ELEMENTS[i]!.mass).map((e) => e.symbol);
    expect(drops).toEqual(expect.arrayContaining(['K', 'Ni', 'I']));
    expect(drops.length).toBeLessThanOrEqual(6);
    for (const [s, m] of [['H', 1], ['C', 12], ['N', 14], ['O', 16], ['Na', 23], ['Mg', 24.3], ['S', 32.1], ['Cl', 35.5], ['Ca', 40.1], ['Fe', 55.8], ['Cu', 63.5], ['Zn', 65.4], ['Ag', 107.9], ['Au', 197], ['Pb', 207.2]] as const) expect(elementOf(s)!.mass, s).toBe(m);
  });

  it('Elektronegativität nach Pauling, Zustand und Metallcharakter der bekannten Elemente', () => {
    for (const [s, en] of [['H', 2.2], ['C', 2.55], ['N', 3.04], ['O', 3.44], ['F', 3.98], ['Na', 0.93], ['Cl', 3.16]] as const) expect(elementOf(s)!.en, s).toBe(en);
    expect(ELEMENTS.filter((e) => e.state === 'flüssig').map((e) => e.symbol)).toEqual(['Br', 'Hg']);
    expect(ELEMENTS.filter((e) => e.state === 'gasförmig').map((e) => e.symbol)).toEqual(['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn']);
    expect(ELEMENTS.filter((e) => e.kind === 'nichtmetall').map((e) => e.symbol)).toEqual(['H', 'He', 'C', 'N', 'O', 'F', 'Ne', 'P', 'S', 'Cl', 'Ar', 'Se', 'Br', 'Kr', 'I', 'Xe', 'Rn']);
  });

  it('Suche nach Symbol und Namen; Co ist nicht CO', () => {
    expect(elementOf('Co')!.name).toBe('Cobalt');
    expect(elementOf('CO')).toBeUndefined();
    expect(elementByName('natrium')!.symbol).toBe('Na');
  });

  it('Tafeln: Hauptgruppen der Perioden 1 bis 4 und die schulwichtigen Metalle', () => {
    expect(SHORT_BOARD_ELEMENTS).toHaveLength(26);
    expect(METAL_BOARD_ELEMENTS.map((e) => e.symbol)).toEqual(expect.arrayContaining(['Fe', 'Cu', 'Zn', 'Ag', 'Au', 'Hg']));
  });

  it('Doku: Stoff- und Gleichungsnummern bleiben fest (sie stehen in Dateinamen von Bildern)', () => {
    expect(SUBSTANCES.slice(0, 8).map((s) => s.formula.key)).toEqual(['H2', 'O2', 'N2', 'Cl2', 'H2O', 'CO2', 'NH3', 'CH4']);
    expect(EQUATIONS.slice(0, 3).map((e) => e.key)).toEqual(['wasser', 'magnesiumoxid', 'kupferoxid']);
  });
});
