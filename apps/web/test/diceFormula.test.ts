import { describe, expect, it } from 'vitest';
import { buildFormula, describeRoll, FORMULA_PRESETS, parseDiceFormula, rollFormula, type DiceFormula } from '../src/lib/diceFormula';

/** rng, der nacheinander die gewünschten Augenzahlen liefert (für Würfel mit `sides` Seiten). */
function faces(sides: number, ...values: number[]) {
  let i = 0;
  return () => {
    const v = values[i++ % values.length]!;
    return (v - 1 + 0.5) / sides;
  };
}

function parse(text: string): DiceFormula {
  const r = parseDiceFormula(text);
  if (!r.ok) throw new Error(r.error);
  return r.formula;
}

describe('Würfelformeln (#810)', () => {
  it('liest übliche Schreibweisen und schreibt sie einheitlich', () => {
    expect(parse('2W6+3').text).toBe('2W6+3');
    expect(parse(' 1d20 + 5 ').text).toBe('1W20+5');
    expect(parse('w8-1').text).toBe('1W8-1');
    expect(parse('W%').text).toBe('1W100');
    expect(parse('2W20kh1').text).toBe('2W20h1');
    expect(parse('2d20kl1').text).toBe('2W20n1');
    expect(parse('4W6h3').text).toBe('4W6h3');
    expect(parse('1W20+1W8+2W6').text).toBe('1W20+1W8+2W6');
    expect(parse('3W6!').text).toBe('3W6!');
    expect(parse('6W10>=7').text).toBe('6W10>=7');
    expect(parse('6W10≥7').text).toBe('6W10>=7');
    // „Behalte alle“ ist dasselbe wie ohne Behalten.
    expect(parse('3W6h3').text).toBe('3W6');
  });

  it('meldet Fehler verständlich', () => {
    for (const bad of ['', '5', '2W', 'W1', '2W6h5', '40W6', 'W6+abc', '2W6++3', '6W10>=11', '1W2000']) {
      const r = parseDiceFormula(bad);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });

  it('summiert Würfel und Zuschläge', () => {
    const roll = rollFormula(parse('2W6+3'), faces(6, 4, 5));
    expect(roll.terms[0]!.dice.map((d) => d.value)).toEqual([4, 5]);
    expect(roll.total).toBe(12);
    expect(describeRoll(roll)).toBe('[4, 5] + 3 = 12');
    expect(rollFormula(parse('1W8-1'), faces(8, 1)).total).toBe(0);
  });

  it('Vorteil und Nachteil behalten den höheren bzw. niedrigeren W20', () => {
    const adv = rollFormula(parse('2W20h1+5'), faces(20, 4, 17));
    expect(adv.total).toBe(22);
    expect(adv.terms[0]!.dice.map((d) => d.kept)).toEqual([false, true]);
    expect(describeRoll(adv)).toBe('[(4), 17] + 5 = 22');
    const dis = rollFormula(parse('2W20n1'), faces(20, 4, 17));
    expect(dis.total).toBe(4);
  });

  it('4W6h3 lässt genau einen niedrigsten Würfel weg, auch bei Gleichstand', () => {
    const roll = rollFormula(parse('4W6h3'), faces(6, 2, 2, 5, 6));
    expect(roll.total).toBe(13);
    expect(roll.terms[0]!.dice.filter((d) => !d.kept)).toHaveLength(1);
  });

  it('erkennt kritische Treffer und Patzer beim W20', () => {
    expect(rollFormula(parse('1W20+3'), faces(20, 20)).critical).toBe('hit');
    expect(rollFormula(parse('1W20'), faces(20, 1)).critical).toBe('miss');
    expect(rollFormula(parse('2W20h1'), faces(20, 1, 20)).critical).toBe('hit');
    expect(rollFormula(parse('2W20n1'), faces(20, 1, 20)).critical).toBe('miss');
    expect(rollFormula(parse('1W20'), faces(20, 10)).critical).toBeNull();
    // Zwei W20 ohne Behalten oder ein anderer Würfel: kein Kritisch.
    expect(rollFormula(parse('2W20'), faces(20, 20)).critical).toBeNull();
    expect(rollFormula(parse('1W12'), faces(12, 12)).critical).toBeNull();
  });

  it('explodierende Würfel werfen bei Höchstwert nach', () => {
    const roll = rollFormula(parse('2W6!'), faces(6, 6, 6, 2, 3));
    expect(roll.terms[0]!.dice.map((d) => d.value)).toEqual([6, 6, 2, 3]);
    expect(roll.terms[0]!.dice.map((d) => d.bonus)).toEqual([false, true, true, false]);
    expect(roll.total).toBe(17);
    // Endet spätestens nach zehn Nachwürfen je Würfel.
    expect(rollFormula(parse('1W6!'), faces(6, 6)).terms[0]!.dice).toHaveLength(11);
  });

  it('zählt Erfolge statt Augen', () => {
    const roll = rollFormula(parse('5W10>=7'), faces(10, 7, 3, 10, 6, 9));
    expect(roll.total).toBe(3);
    expect(describeRoll(roll)).toBe('[7, 3, 10, 6, 9] = 3 Erfolge');
  });

  it('würfelt gemischte Würfel und W100 im Bereich', () => {
    for (let i = 0; i < 50; i++) {
      const roll = rollFormula(parse('1W20+1W8+2W6+W100'));
      const [d20, d8, d6, d100] = roll.terms;
      expect(d20!.value).toBeGreaterThanOrEqual(1);
      expect(d20!.value).toBeLessThanOrEqual(20);
      expect(d8!.value).toBeLessThanOrEqual(8);
      expect(d6!.dice).toHaveLength(2);
      expect(d100!.value).toBeLessThanOrEqual(100);
      expect(roll.total).toBe(d20!.value + d8!.value + d6!.value + d100!.value);
    }
  });

  it('baut Formeln aus Bausteinen', () => {
    expect(buildFormula({ count: 2, sides: 20, keep: 'high', keepCount: 1, modifier: 5 })).toBe('2W20h1+5');
    expect(buildFormula({ count: 1, sides: 8, keep: 'all', keepCount: 1, modifier: -1 })).toBe('1W8-1');
    expect(buildFormula({ count: 3, sides: 6, keep: 'low', keepCount: 3, modifier: 0 })).toBe('3W6');
  });

  it('alle Vorlagen sind gültig', () => {
    for (const preset of FORMULA_PRESETS) expect(parseDiceFormula(preset.formula).ok, preset.id).toBe(true);
  });
});
