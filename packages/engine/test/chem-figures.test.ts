import { describe, expect, it } from 'vitest';
import { elementOf, figureAlt, figureCode, figureFromFileName, figureMediaSvg, figureSvg, parseFigure, SUBSTANCES } from '../src';
import { GHS, LAB_DEVICES } from '../src/chem/labware';
import { bondsOf, freeAngles, lonePairs, MOLECULES, partialCharges } from '../src/chem/molecules';
import { CHEM_FIGURES } from '../src/chem/chemFigures';
import { CHEM_SAMPLES } from './chem-samples';

/* Chemie-Figuren (#2006): Moleküle gegen Formel und Oktettregel, Wörter statt Zahlen, Beschreibungen ohne Lösung. */

const byKey = (key: string) => SUBSTANCES.find((s) => s.key === key)!;

describe('Moleküle', () => {
  it.each(Object.entries(MOLECULES))('%s: Atome wie in der Formel, Oktettregel, keine Überlappung', (key, m) => {
    const s = byKey(key);
    const counts: Record<string, number> = {};
    for (const [symbol] of m.atoms) counts[symbol] = (counts[symbol] ?? 0) + 1;
    expect(counts).toEqual(s.formula.atoms);
    expect(m.charge?.[1] ?? 0).toBe(s.formula.charge);
    let electrons = 0;
    m.atoms.forEach(([symbol], i) => {
      const pairs = lonePairs(m, i);
      const shared = bondsOf(m, i).reduce((n, b) => n + b.order, 0);
      expect(2 * pairs + 2 * shared, `${symbol} ${i}`).toBe(symbol === 'H' ? 2 : 8);
      expect(freeAngles(m, i, pairs)).toHaveLength(pairs);
      electrons += 2 * pairs + shared;
    });
    expect(electrons).toBe(m.atoms.reduce((n, [symbol]) => n + elementOf(symbol)!.valence!, 0) - s.formula.charge);
    for (let i = 0; i < m.atoms.length; i++) for (let j = i + 1; j < m.atoms.length; j++) expect(Math.hypot(m.atoms[i]![1] - m.atoms[j]![1], m.atoms[i]![2] - m.atoms[j]![2]), `${i}–${j}`).toBeGreaterThan(0.8);
  });

  it('Partialladungen: Wasser und Chlorwasserstoff polar, Methan nicht markiert', () => {
    expect(partialCharges(MOLECULES.H2O!)).toEqual([-1, 1, 1]);
    expect(partialCharges(MOLECULES.HCl!)).toEqual([1, -1]);
    expect(partialCharges(MOLECULES.CH4!)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('Aufruf mit Wörtern', () => {
  it('Formel, Name, Symbol und Kennung ergeben dieselbe Figur wie die Nummer', () => {
    for (const [word, code] of [
      ['lewis(H2O)', 'lewis(5)'],
      ['lewis(Wasser)', 'lewis(5)'],
      ['pse(Na; Cl)', 'pse(11; 17)'],
      ['schalenmodell(Na; 1)', 'schalenmodell(11; 1)'],
      ['schalenmodell(Cl; -1)', 'schalenmodell(17; m1)'],
      ['energiediagramm(exo)', 'energiediagramm(1)'],
      ['energiediagramm(endotherm; 0)', 'energiediagramm(2; 0)'],
      ['teilchenmodell(flüssig)', 'teilchenmodell(2)'],
      ['laborgeraet(trichter)', 'laborgeraet(6)'],
      ['gemisch(rauch)', 'gemisch(5)'],
    ] as const) expect(figureCode(parseFigure(`figur:${word}`)!), word).toBe(`figur:${code}`);
  });

  it('Dateinamen mit Wörtern für feste Fragen', () => {
    expect(figureFromFileName('figur-lewis-H2O.svg')).toBe('figur:lewis(5)');
    expect(figureFromFileName('figur-schalenmodell-Na-m1.svg')).toBe('figur:schalenmodell(11; m1)');
    expect(figureFromFileName('figur-pse-na-cl.svg')).toBe('figur:pse(11; 17)');
    expect(figureFromFileName('figur-phskala-5p5.svg')).toBe('figur:phskala(5.5)');
    expect(figureMediaSvg('figur-laborgeraet-bunsenbrenner.svg')).toContain('<svg');
  });

  it('Unbekanntes und Unmögliches ergibt kein Bild', () => {
    for (const bad of ['lewis(NaCl)', 'lewis(Xx)', 'pse(CO)', 'pse(119)', 'schalenmodell(21)', 'schalenmodell(Na; 4)', 'lewisatom(Fe)', 'lewisatom(Na; -8)', 'ghs(10)', 'phskala(15)', 'energiediagramm(3)', 'laborgeraet(löffel)', 'hauptgruppen(Fe)', 'teilchenmodell(plasma)', 'energiediagramm(exo; 0; 1)']) expect(parseFigure(`figur:${bad}`), bad).toBeNull();
  });
});

describe('Bilder', () => {
  it('jede Figur hat ein Beispiel, Hilfetext und gültiges SVG', () => {
    expect(Object.keys(CHEM_SAMPLES).filter((n) => !/^pse(kurz|metalle|gruppen)$/.test(n)).sort()).toEqual(Object.keys(CHEM_FIGURES).sort());
    for (const [name, def] of Object.entries(CHEM_FIGURES)) expect(def.usage.startsWith(`${name}(`), name).toBe(true);
  });

  it('alle Geräte und Piktogramme zeichnen, die Beschreibung nennt den Namen des Geräts nicht', () => {
    LAB_DEVICES.forEach((d, i) => {
      expect(figureSvg(`figur:laborgeraet(${i + 1})`), d.name).not.toMatch(/NaN|undefined/);
      expect(figureAlt(`figur:laborgeraet(${i + 1})`).toLowerCase()).not.toContain(d.name.toLowerCase());
    });
    expect(GHS).toHaveLength(9);
    GHS.forEach((g, i) => expect(figureAlt(`figur:ghs(${i + 1})`), g.name).toContain(g.shape));
  });

  it('Schalenmodell: so viele Elektronen wie Ordnungszahl minus Ladung', () => {
    for (let z = 1; z <= 20; z++) expect(figureSvg(`figur:schalenmodell(${z})`)!.match(/r="4\.2"/g), String(z)).toHaveLength(z);
    expect(figureSvg('figur:schalenmodell(Na; 1)')!.match(/r="4\.2"/g)).toHaveLength(10);
    expect(figureAlt('figur:schalenmodell(Na)')).not.toContain('Natrium');
  });

  it('verdeckte Angaben stehen weder im Bild noch in der Beschreibung', () => {
    for (const [h, hidden] of [[1, 'Chlor'], [3, '17'], [4, '35,5']] as const) {
      expect(figureSvg(`figur:elementkachel(17; ${h})`), hidden).not.toContain(`>${hidden}<`);
      expect(figureAlt(`figur:elementkachel(17; ${h})`), hidden).not.toContain(hidden);
    }
    expect(figureAlt('figur:pseluecke(12)')).not.toContain('Magnesium');
    expect(figureAlt('figur:branddreieck(2)')).not.toContain('Sauerstoff');
  });
});
