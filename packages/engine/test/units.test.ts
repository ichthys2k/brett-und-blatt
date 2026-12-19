import { describe, expect, it } from 'vitest';
import unitmath from 'unitmath';
import {
  celsiusToKelvin,
  checkQuantityAnswer,
  convert,
  formatNormal,
  formatQuantity,
  formatQuantityTex,
  MathError,
  parseQuantity,
  parseTolerance,
  parseUnit,
  rat,
  sameDimension,
  sameUnit,
  tryParseUnit,
  unitTex,
  unitText,
} from '../src';

/* Einheitenalgebra (#1857). */

describe('Einheiten lesen', () => {
  it('liest dieselbe Einheit in allen Schreibweisen', () => {
    for (const t of ['m/s', 'm·s⁻¹', 'm*s^-1', 'm s-1', 'm/s^1', 'm·s^(-1)', 'm.s⁻¹']) expect(sameUnit(t, 'm/s'), t).toBe(true);
    for (const t of ['kg/m^3', 'kg/m³', 'kg·m⁻³', 'kg/m3', 'kg m^-3']) expect(sameUnit(t, 'kg/m³'), t).toBe(true);
    for (const t of ['Ω', 'Ohm', 'ohm', 'kΩ', 'k Ohm']) if (t !== 'k Ohm') expect(sameDimension(t, 'V/A'), t).toBe(true);
    expect(sameUnit('µm', 'um')).toBe(true);
    expect(sameUnit('µm', 'μm')).toBe(true);
    expect(sameUnit('J/(kg·K)', 'J/kg/K')).toBe(true);
  });

  it('rechnet exakt um', () => {
    expect(convert(rat(12), 'm/s', 'km/h')).toEqual(rat(216, 5));
    expect(convert(rat(36), 'km/h', 'm/s')).toEqual(rat(10));
    expect(convert(rat(1), 'kWh', 'J')).toEqual(rat(3600000));
    expect(convert(rat(1), 'g/cm³', 'kg/m³')).toEqual(rat(1000));
    expect(convert(rat(1), 'm²', 'cm²')).toEqual(rat(10000));
    expect(convert(rat(2500), 'ml', 'l')).toEqual(rat(5, 2));
    expect(convert(rat(1), 'l', 'cm³')).toEqual(rat(1000));
    expect(convert(rat(2), 'bar', 'Pa')).toEqual(rat(200000));
    expect(convert(rat(90), 'min', 'h')).toEqual(rat(3, 2));
    expect(convert(rat(3), 'N/kg', 'm/s²')).toEqual(rat(3));
    expect(convert(rat(1), 'kg·m/s²', 'N')).toEqual(rat(1));
    expect(convert(rat(1), 'W·s', 'J')).toEqual(rat(1));
    expect(convert(rat(1), 'V·A', 'W')).toEqual(rat(1));
    expect(convert(rat(1), 'V/A', 'Ω')).toEqual(rat(1));
    expect(convert(rat(1), 'kJ/(kg·K)', 'J/(kg·K)')).toEqual(rat(1000));
    expect(convert(rat(5), 'µs', 'ms')).toEqual(rat(1, 200));
    expect(convert(rat(1), 'C', 'A·s')).toEqual(rat(1));
    expect(convert(rat(1), 'F·V', 'C')).toEqual(rat(1));
    expect(convert(rat(1), 'T·m²', 'V·s')).toEqual(rat(1));
    expect(convert(rat(1), 'H·A', 'V·s')).toEqual(rat(1));
    expect(convert(rat(1), 'Hz', '1/s')).toEqual(rat(1));
    expect(convert(rat(1), 't', 'kg')).toEqual(rat(1000));
    expect(convert(rat(1), 'd', 'h')).toEqual(rat(24));
  });

  it('prüft Dimensionen', () => {
    expect(sameDimension('m/s', 'km/h')).toBe(true);
    expect(sameDimension('J', 'N·m')).toBe(true);
    expect(sameDimension('J', 'W')).toBe(false);
    expect(sameDimension('m²', 'cm')).toBe(false);
    expect(sameDimension('°C', 'K')).toBe(true);
    expect(() => convert(rat(1), 'm', 's')).toThrow(MathError);
    expect(() => convert(rat(1), 'J', 'W')).toThrow(/umrechnen/);
  });

  it('meldet Fehler als MathError', () => {
    for (const t of ['', 'xyz', 'm//s', 'm/(s', 'kmin', 'm^x', '5']) expect(() => parseUnit(t), t).toThrow(MathError);
    expect(tryParseUnit('foo')).toBeNull();
  });

  it('liest Groß- und Kleinschreibung nur mit ignoreCase und nur eindeutig', () => {
    expect(tryParseUnit('KM/H')).toBeNull();
    expect(sameUnit(parseUnit('KM/H', { ignoreCase: true }), 'km/h')).toBe(true);
    expect(sameUnit(parseUnit('kwh', { ignoreCase: true }), 'kWh')).toBe(true);
    expect(tryParseUnit('mw', { ignoreCase: true })).toBeNull(); // mW oder MW
  });

  it('Temperatur: °C ist Differenz wie K, absolut nur über celsiusToKelvin', () => {
    expect(convert(rat(5), '°C', 'K')).toEqual(rat(5));
    expect(celsiusToKelvin(rat(20))).toEqual(rat(29315, 100));
    expect(sameUnit('J/(kg·°C)', 'J/(kg·K)')).toBe(true);
  });
});

describe('Einheiten schreiben', () => {
  it('als Text', () => {
    expect(unitText(parseUnit('m*s^-1'))).toBe('m/s');
    expect(unitText(parseUnit('kg/m^3'))).toBe('kg/m³');
    expect(unitText(parseUnit('J/(kg·K)'))).toBe('J/(kg·K)');
    expect(unitText(parseUnit('s^-1'))).toBe('s⁻¹');
    expect(unitText(parseUnit('Ohm'))).toBe('Ω');
    expect(unitText(parseUnit('um'))).toBe('µm');
    expect(unitText(parseUnit('kg m/s2'))).toBe('kg·m/s²');
    expect(unitText(parseUnit('1/s'))).toBe('s⁻¹');
  });

  it('Text ergibt gelesen dieselbe Einheit', () => {
    for (const t of ['km/h', 'J/(kg·K)', 'm/s²', 'kg·m²/s²', 'µA', 'g/cm³', 'N/kg']) expect(sameUnit(unitText(parseUnit(t)), t), t).toBe(true);
  });

  it('als LaTeX', () => {
    expect(unitTex(parseUnit('m/s'))).toBe('\\mathrm{m/s}');
    expect(unitTex(parseUnit('kg·m/s²'))).toBe('\\mathrm{kg\\cdot m/s^{2}}');
    expect(unitTex(parseUnit('J/(kg·K)'))).toBe('\\mathrm{J/(kg\\cdot K)}');
    expect(unitTex(parseUnit('kΩ'))).toBe('\\mathrm{k\\Omega }');
    expect(unitTex(parseUnit('µm'))).toBe('\\mathrm{\\mu m}');
  });
});

describe('Größen schreiben und lesen', () => {
  it('formatiert mit Dezimalkomma und Leerzeichen', () => {
    expect(formatQuantity(rat(12), 'm/s')).toBe('12 m/s');
    expect(formatQuantity(rat(5, 2), 'kg/m^3')).toBe('2,5 kg/m³');
    expect(formatQuantity(rat(-3, 2), 'N')).toBe('−1,5 N');
    expect(formatQuantity(rat(10, 3), 'm/s')).toBe('≈ 3,333 m/s');
    expect(formatQuantity(rat(12500), 'J')).toBe('12\u202f500 J');
    expect(formatQuantityTex(rat(5, 2), 'm/s')).toBe('2{,}5\\,\\mathrm{m/s}');
  });

  it('schreibt Normdarstellung', () => {
    expect(formatNormal(rat(300000000))).toBe('3·10⁸');
    expect(formatNormal(rat(300000000), 1)).toBe('3,0·10⁸');
    expect(formatNormal(rat(1, 2000))).toBe('5·10⁻⁴');
    expect(formatNormal(rat(-15, 10000))).toBe('−1,5·10⁻³');
    expect(formatNormal(rat(1234567890))).toBe('1,23456789·10⁹');
    expect(formatQuantity(rat(300000000), 'm/s')).toBe('3·10⁸ m/s');
    expect(formatQuantity(rat(1, 10000), 'A')).toBe('1·10⁻⁴ A');
    expect(formatQuantityTex(rat(300000000), 'm/s')).toBe('3\\cdot 10^{8}\\,\\mathrm{m/s}');
    expect(formatQuantity(rat(9999999), 'm')).toBe('9\u202f999\u202f999 m');
  });

  it('liest Größen', () => {
    const q = parseQuantity('12 m/s')!;
    expect(q.value).toEqual(rat(12));
    expect(sameUnit(q.unit!, 'm/s')).toBe(true);
    expect(parseQuantity('12,5km/h')!.value).toEqual(rat(25, 2));
    expect(parseQuantity('3,0·10⁸ m/s')!.value).toEqual(rat(300000000));
    expect(parseQuantity('3e8 m/s')!.value).toEqual(rat(300000000));
    expect(parseQuantity('3*10^8 m/s')!.value).toEqual(rat(300000000));
    expect(parseQuantity('3 · 10^8 m/s')!.value).toEqual(rat(300000000));
    expect(parseQuantity('1,5·10⁻³ A')!.value).toEqual(rat(3, 2000));
    expect(parseQuantity('12 500 J')!.value).toEqual(rat(12500));
    expect(parseQuantity('−3 N')!.value).toEqual(rat(-3));
    expect(parseQuantity('12')!.unit).toBeNull();
    expect(parseQuantity('≈ 3,333 m/s')!.value).toEqual(rat(3333, 1000));
    expect(parseQuantity('m/s')).toBeNull();
    expect(parseQuantity('12 Äpfel')).toBeNull();
    // zu groß für Brüche: nur als Näherung
    const big = parseQuantity('6,63·10^-34 J·s')!;
    expect(big.value).toBeNull();
    expect(big.approx).toBeCloseTo(6.63e-34, 40);
  });

  it('liest Toleranzen', () => {
    expect(parseTolerance('2%')).toEqual({ rel: rat(1, 50) });
    expect(parseTolerance('±0,5')).toEqual({ abs: rat(1, 2) });
    expect(parseTolerance('abc')).toBeNull();
  });
});

describe('Größen prüfen', () => {
  it('rechnet gleichwertige Einheiten um', () => {
    expect(checkQuantityAnswer('12 m/s', '12 m/s')).toBe(true);
    expect(checkQuantityAnswer('43,2 km/h', '12 m/s')).toBe(true);
    expect(checkQuantityAnswer('12000 mm/s', '12 m/s')).toBe(true);
    expect(checkQuantityAnswer('12m/s', '12 m/s')).toBe(true);
    expect(checkQuantityAnswer('1,2·10^1 m/s', '12 m/s')).toBe(true);
    expect(checkQuantityAnswer('0,012 km/s', '12 m/s')).toBe(true);
    expect(checkQuantityAnswer('3,6 km/h', '1 m/s')).toBe(true);
    expect(checkQuantityAnswer('43 km/h', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('KM/H', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('43,2 KM/H', '12 m/s')).toBe(true);
  });

  it('lehnt falsche Dimension, fehlende Einheit und falsche Zahl ab', () => {
    expect(checkQuantityAnswer('12 m', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('12 J', '12 W')).toBe(false);
    expect(checkQuantityAnswer('12', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('13 m/s', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('zwölf m/s', '12 m/s')).toBe(false);
    expect(checkQuantityAnswer('1', '12')).toBeNull();
  });

  it('streng: nur genau diese Einheit', () => {
    expect(checkQuantityAnswer('12 m/s', '12 m/s', true)).toBe(true);
    expect(checkQuantityAnswer('12 m·s⁻¹', '12 m/s', true)).toBe(true);
    expect(checkQuantityAnswer('43,2 km/h', '12 m/s', true)).toBe(false);
    expect(checkQuantityAnswer('12000 mm/s', '12 m/s', true)).toBe(false);
  });

  it('Toleranz für Messwerte', () => {
    expect(checkQuantityAnswer('12,2 m/s', '12 m/s', false, '2%')).toBe(true);
    expect(checkQuantityAnswer('12,3 m/s', '12 m/s', false, '2%')).toBe(false);
    expect(checkQuantityAnswer('11,8 m/s', '12 m/s', false, '2%')).toBe(true);
    expect(checkQuantityAnswer('12,4 m/s', '12 m/s', false, '0,5')).toBe(true);
    expect(checkQuantityAnswer('43 km/h', '12 m/s', false, '2%')).toBe(true);
    expect(checkQuantityAnswer('12,2 m/s', '12 m/s')).toBe(false);
  });

  it('Näherung und Skala', () => {
    expect(checkQuantityAnswer('3,333 m/s', '≈ 3,333 m/s')).toBe(true);
    expect(checkQuantityAnswer('10/3 m/s', '≈ 3,333 m/s')).toBe(false); // Bruch ist keine Größe-Schreibweise
    expect(checkQuantityAnswer('3,3333 m/s', '≈ 3,333 m/s')).toBe(true);
    expect(checkQuantityAnswer('20 K', '20 °C')).toBe(false);
    expect(checkQuantityAnswer('20 °C', '20 °C')).toBe(true);
    expect(checkQuantityAnswer('20 °C', '20 K')).toBe(false);
    expect(checkQuantityAnswer('4,2 kJ/(kg·K)', '4200 J/(kg·K)')).toBe(true);
  });

  it('große Zehnerpotenzen vergleichen als Näherung', () => {
    expect(checkQuantityAnswer('6,63·10^-34 J·s', '6,63·10^-34 J·s')).toBe(true);
    expect(checkQuantityAnswer('6,64·10^-34 J·s', '6,63·10^-34 J·s')).toBe(false);
  });
});

/* Gegenprobe gegen die Bibliothek unitmath (nur hier, nur als devDependency): gleiche Umrechnungsfaktoren. */
describe('Gegenprobe gegen unitmath', () => {
  // [Wert, eigene Schreibweise von, nach, unitmath-Schreibweise von, nach]
  const pairs: [number, string, string, string, string][] = [
    [12, 'm/s', 'km/h', 'm/s', 'km/h'],
    [90, 'km/h', 'm/s', 'km/h', 'm/s'],
    [1, 'kWh', 'J', 'kWh', 'J'],
    [2.5, 'kJ', 'J', 'kJ', 'J'],
    [1, 'g/cm³', 'kg/m³', 'g/cm^3', 'kg/m^3'],
    [3, 'm²', 'cm²', 'm^2', 'cm^2'],
    [250, 'ml', 'l', 'ml', 'L'],
    [1, 'l', 'cm³', 'L', 'cm^3'],
    [2, 'bar', 'Pa', 'bar', 'Pa'],
    [90, 'min', 'h', 'min', 'hr'],
    [5, 'µs', 'ms', 'us', 'ms'],
    [3, 'MHz', 'Hz', 'MHz', 'Hz'],
    [0.5, 'kΩ', 'Ω', 'kohm', 'ohm'],
    [4.2, 'kJ/(kg·K)', 'J/(kg·K)', 'kJ/(kg K)', 'J/(kg K)'],
    [1, 't', 'kg', 'tonne', 'kg'],
    [1, 'd', 'h', 'day', 'hr'],
    [1, 'N', 'kg·m/s²', 'N', 'kg m/s^2'],
    [1, 'mA', 'A', 'mA', 'A'],
  ];
  for (const [value, from, to, umFrom, umTo] of pairs) {
    it(`${value} ${from} → ${to}`, () => {
      const mine = convert(rat(Math.round(value * 10), 10), from, to);
      const theirs = (unitmath(`${value} ${umFrom}`).to(umTo).value as number);
      expect(mine.n / mine.d).toBeCloseTo(theirs, 9);
    });
  }
});
