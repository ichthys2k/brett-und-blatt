import { describe, expect, it } from 'vitest';
import { checkFigure, compileTemplate, figureAlt, figureFileName, figureFromFileName, figureSvg, instantiate, parseFigure, Rng } from '../src';
import { GEO_FIGURES } from '../src/math/geoFigures';
import { evaluate } from '../src/math/expr';
import { GEO_SAMPLES } from './geo-samples';

/* Figuren für Erdkunde und Geschichte (#2006): jede zeichnet, beschreibt sich und lehnt unsinnige Werte ab. */

const BAD: Record<string, string[]> = {
  klimadiagramm: ['1; 2; 3', `${Array(12).fill(50).join('; ')}; ${Array(12).fill(10).join('; ')}`, `${Array(12).fill(10).join('; ')}; ${Array(12).fill(-1).join('; ')}`],
  alterspyramide: ['4', '1; 2', `${Array(18).fill(0).join('; ')}`],
  gradnetz: ['100; 0', '0; 200', '45; 10'],
  globus: ['7'],
  kompass: ['360', '30', '45; 2'],
  massstab: ['10; 4', '25000; 0', '25000; 11', '25000; 1.25', '25000; 4; 2'],
  hoehenprofil: ['1; 2', '1; 2; 10000'],
  hoehenlinien: ['300; 0; 5; 1', '300; 50; 2; 1', '300; 50; 5; 5'],
  erdschalen: ['6', '1; 2'],
  plattengrenze: ['5', '2; 3'],
  vulkan: ['3', '2; 6'],
  passatkreislauf: ['5'],
  jahreszeiten: ['-1'],
  wasserkreislauf: ['1.5'],
  zeitleiste: ['500; -1000; 0', '-1000; 500; 900', '-1000; 500; 0', '-1000; 500'],
  zeitmarken: ['0; 10; 11'],
  zeitbalken: ['0; 100; 50; 20', '0; 100; 10; 20; 30', '0; 100; 10; 200'],
  staendepyramide: ['2', '7', '4; 5'],
};

describe('Figuren für Erdkunde und Geschichte', () => {
  it('jede Figur hat ein Beispiel und unsinnige Werte', () => {
    expect(Object.keys(GEO_SAMPLES).sort()).toEqual(Object.keys(GEO_FIGURES).sort());
    expect(Object.keys(BAD).sort()).toEqual(Object.keys(GEO_FIGURES).sort());
  });

  for (const [name, code] of Object.entries(GEO_SAMPLES)) {
    it(`${name}: SVG, Alternativtext, Dateiname`, () => {
      expect(figureSvg(code)).toContain('<svg');
      expect(figureSvg(code)).not.toMatch(/NaN|undefined|Infinity/);
      expect(figureAlt(code).length).toBeGreaterThan(20);
      expect(figureFromFileName(figureFileName(code)!)).toBe(code);
    });
    it(`${name}: lehnt unsinnige Werte ab`, () => {
      for (const args of BAD[name]!) expect(parseFigure(`figur:${name}(${args})`), args).toBeNull();
    });
  }

  it('jede Nummer und jeder Typ zeichnet', () => {
    const codes = ['plattengrenze(1; 3)', 'plattengrenze(2; 2)', 'plattengrenze(3; 3)', 'plattengrenze(4; 1)', 'vulkan(1; 6)', 'vulkan(2; 5)', 'erdschalen(5)', 'wasserkreislauf(4)', 'jahreszeiten(3)', 'passatkreislauf(1)', 'massstab(100000; 3.5; 1)', 'kompass(315; 1)', 'staendepyramide(6; 6)', 'zeitleiste(-3000000; 2000; -2500000; -10000; 1)', 'klimadiagramm(-30; -28; -25; -15; -5; 2; 6; 5; 0; -10; -20; -27; 5; 5; 5; 5; 5; 10; 20; 25; 15; 10; 5; 5)'];
    for (const c of codes) expect(figureSvg(`figur:${c}`), c).toContain('<svg');
  });

  it('Jahre v. Chr. und Alternativtexte ohne Lösung', () => {
    expect(figureSvg('figur:zeitleiste(-1000; 500; -753)')).toContain('753 v.\u00a0Chr.');
    expect(figureSvg('figur:zeitmarken(-1000; 500; -753)')).not.toContain('753');
    expect(figureAlt('figur:zeitmarken(-1000; 500; -753)')).not.toContain('753');
    expect(figureAlt('figur:plattengrenze(2)')).not.toMatch(/Subduktion|konvergent/);
    expect(figureAlt('figur:erdschalen()')).not.toMatch(/Kern|Mantel|Kruste/);
    expect(() => checkFigure({ name: 'zeitleiste', args: [0, 10, 0.5] })).toThrow(/ganze Zahl/);
  });

  it('Funktionen für Vorlagen', () => {
    const v = (s: string) => evaluate(s).n / evaluate(s).d;
    expect(v('summe(1; 2; 3; 4; 5; 6; 7; 8; 9; 10; 11; 12)')).toBe(78);
    expect(v('mittel(1; 2; 3; 6)')).toBe(3);
    expect(v('maxstelle(3; 9; 9; 1)')).toBe(2);
    expect(v('minstelle(3; 9; 1)')).toBe(3);
    expect(v(`aridmonate(${Array(12).fill(20).join('; ')}; 10; 39; 40; 80; 10; 50; 60; 70; 80; 90; 100; 110)`)).toBe(3);
  });

  it('die Beispiele der Doku ergeben Aufgaben', () => {
    const scale = compileTemplate({ prompt: 'Auf einer Karte im Maßstab 1 : {n:gegliedert} ist die Strecke AB {cm} cm lang. Wie lang ist sie in Wirklichkeit?', variables: 'n: 25000|50000|100000; cm: 2..9', solution: 'n*cm/100000', format: 'groesse:km', figure: 'massstab(n; cm)' });
    const s = instantiate(scale, Rng.fromSeed('a', 'geo'))!;
    expect(s.figure).toMatch(/^figur:massstab\(/);
    expect(s.answer).toMatch(/km$/);
    const climate = compileTemplate({
      prompt: 'Wie hoch ist der Jahresniederschlag ungefähr?',
      variables: 'd: 0..10 schritt 5; n1 = 40+d; n2 = 40+d; n3 = 50+d; n4 = 60+d; n5 = 80+d; n6 = 90+d; n7 = 90+d; n8 = 80+d; n9 = 60+d; n10 = 60+d; n11 = 50+d; n12 = 50+d',
      solution: 'summe(n1; n2; n3; n4; n5; n6; n7; n8; n9; n10; n11; n12)',
      format: 'groesse:mm~5%',
      figure: 'klimadiagramm(0; 2; 6; 10; 14; 17; 19; 18; 15; 10; 5; 1; n1; n2; n3; n4; n5; n6; n7; n8; n9; n10; n11; n12)',
    });
    const c = instantiate(climate, Rng.fromSeed('b', 'geo'))!;
    expect(c.figure).toMatch(/^figur:klimadiagramm\(/);
    expect(figureSvg(c.figure!)).toContain('<svg');
  });

  it('globus() hebt nichts hervor, globus(n) genau eine Nummer', () => {
    const lines = (code: string) => figureSvg(code)!.match(/stroke-width="3\.4"/g)?.length ?? 0;
    expect(lines('figur:globus()')).toBe(0);
    expect(lines('figur:globus(4)')).toBe(1);
  });
});
