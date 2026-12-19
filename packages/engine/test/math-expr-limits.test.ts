import { describe, expect, it } from 'vitest';
import { evalExpr, MathError, parseExpr, rat } from '../src';

describe('Ausdrucksleser: Tiefenlimit (Audit PKG-5)', () => {
  it('tief verschachtelte Klammern, Minuszeichen und Potenzen werfen MathError', () => {
    expect(() => parseExpr('('.repeat(20000) + '1' + ')'.repeat(20000))).toThrow(MathError);
    expect(() => parseExpr('-'.repeat(50000) + '1')).toThrow(MathError);
    expect(() => parseExpr('1' + '^1'.repeat(50000))).toThrow(MathError);
    expect(() => parseExpr('('.repeat(1000) + '1' + ')'.repeat(1000))).toThrow(MathError);
    expect(() => parseExpr('1' + '+1'.repeat(5000))).toThrow(MathError);
  });

  it('übliche Ausdrücke bleiben unberührt', () => {
    expect(evalExpr(parseExpr('((1+2)*(3-1))^2 - -3'), {})).toEqual(rat(39));
    expect(() => parseExpr('(' .repeat(50) + '1' + ')'.repeat(50))).not.toThrow();
  });
});
