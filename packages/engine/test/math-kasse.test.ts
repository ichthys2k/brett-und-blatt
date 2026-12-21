import { describe, expect, it } from 'vitest';
import {
  addPiece,
  answerToolError,
  answerToolResult,
  buildCashier,
  cashierMessage,
  cashierWrongHint,
  checkTypedAnswer,
  formatCents,
  formatEuro,
  parseAnswerTool,
  pileValue,
  readEuroCents,
  standCustomer,
  unitsFor,
  CASH_UNITS,
  MAX_PIECES,
  STAND_LEVELS,
  type CashPile,
} from '../src';

/* Kasse (#1769): Werkzeug `kasse(preis; bezahlt)` und die Kundschaft des Brezelstands. */

describe('Kasse: Aufruf und Ergebnis', () => {
  it('liest den Aufruf in Cent und liefert das Wechselgeld mit Komma', () => {
    const tool = parseAnswerTool('kasse(345; 500)');
    expect(tool?.kind).toBe('kasse');
    expect(answerToolResult(tool!)).toBe('1,55');
    expect(answerToolResult(parseAnswerTool('kasse(99; 100)')!)).toBe('0,01');
    expect(answerToolResult(parseAnswerTool('kasse(1; 5000)')!)).toBe('49,99');
  });

  it('die Antwort passt zum Format geld (Lösung in Euro)', () => {
    const tool = parseAnswerTool('kasse(1850; 2000)')!;
    expect(checkTypedAnswer(answerToolResult(tool), '1,50', false)).toBe(true);
    expect(checkTypedAnswer('1,5', '1,50', false)).toBe(true);
    expect(checkTypedAnswer('1,55', '1,50', false)).toBe(false);
  });

  it('weist unbrauchbare Aufgaben mit deutscher Meldung ab', () => {
    expect(answerToolError('kasse(500; 500)')).toMatch(/mehr bezahlt/);
    expect(answerToolError('kasse(600; 500)')).toMatch(/mehr bezahlt/);
    expect(answerToolError('kasse(0; 500)')).toMatch(/Preis/);
    expect(answerToolError('kasse(100; 200000)')).toMatch(/höchstens/);
    expect(answerToolError('kasse(100)')).toMatch(/genau 2/);
    expect(answerToolError('kasse(1,5; 5)')).toMatch(/ganze Zahlen/);
    expect(answerToolError('kasse(345; 500)')).toBeNull();
    expect(typeof buildCashier([100, 500])).toBe('object');
  });
});

describe('Kasse: Münzen, Scheine und Hinweise', () => {
  it('es gibt zwölf Stücke von 1 ct bis 50 €, aufsteigend, Scheine ab 5 €', () => {
    expect(CASH_UNITS.map((u) => u.cents)).toEqual([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]);
    expect(CASH_UNITS.filter((u) => u.kind === 'note').map((u) => u.label)).toEqual(['5 €', '10 €', '20 €', '50 €']);
    expect(CASH_UNITS.find((u) => u.cents === 5)!.name).toBe('5 Cent');
    expect(CASH_UNITS.find((u) => u.cents === 200)!.name).toBe('2 Euro');
  });

  it('der Haufen wächst und schrumpft, nie unter 0 und nie über das Höchstmaß', () => {
    let pile: CashPile = {};
    pile = addPiece(pile, 50);
    pile = addPiece(pile, 50);
    pile = addPiece(pile, 200);
    expect(pileValue(pile)).toBe(300);
    pile = addPiece(pile, 50, -1);
    expect(pile).toEqual({ 50: 1, 200: 1 });
    expect(addPiece(pile, 20, -1)).toBe(pile);
    expect(addPiece(pile, 7)).toBe(pile);
    let full: CashPile = {};
    for (let i = 0; i < MAX_PIECES + 5; i++) full = addPiece(full, 1);
    expect(full[1]).toBe(MAX_PIECES);
  });

  it('bietet nur Stücke bis zum bezahlten Betrag an', () => {
    const task = buildCashier([345, 500]) as Exclude<ReturnType<typeof buildCashier>, string>;
    expect(unitsFor(task).map((u) => u.cents).at(-1)).toBe(500);
    const small = buildCashier([30, 100]) as Exclude<ReturnType<typeof buildCashier>, string>;
    expect(unitsFor(small).map((u) => u.cents).at(-1)).toBe(100);
  });

  it('Hinweise nennen den Weg (Ergänzen), nie das Wechselgeld', () => {
    const task = buildCashier([345, 500]) as Exclude<ReturnType<typeof buildCashier>, string>;
    expect(cashierMessage(task, {})).toMatch(/3,45 € hoch bis 5,00 €/);
    expect(cashierMessage(task, { 5: 1 })).toBe('Du bist bei 3,50 €. Zähle weiter bis 5,00 €.');
    expect(cashierMessage(task, { 5: 1, 50: 1, 100: 1 })).toMatch(/bei 5,00 €.*passt/);
    expect(cashierMessage(task, { 200: 1 })).toMatch(/über 5,00 €/);
    for (const text of [cashierMessage(task, {}), cashierMessage(task, { 5: 1 }), cashierWrongHint(task, 100), cashierWrongHint(task, 300)]) expect(text).not.toContain('1,55');
    expect(cashierWrongHint(task, 100)).toMatch(/zu wenig/);
    expect(cashierWrongHint(task, 300)).toMatch(/zu viel/);
  });

  it('Beträge schreiben und lesen', () => {
    expect(formatCents(5)).toBe('0,05');
    expect(formatCents(500)).toBe('5,00');
    expect(formatCents(12345)).toBe('123,45');
    expect(formatEuro(155)).toBe('1,55 €');
    expect(readEuroCents('3,45')).toBe(345);
    expect(readEuroCents('3.5')).toBe(350);
    expect(readEuroCents('3,45 €')).toBe(345);
    expect(readEuroCents('7')).toBe(700);
    expect(readEuroCents('3,456')).toBeNull();
    expect(readEuroCents('abc')).toBeNull();
    expect(readEuroCents('')).toBeNull();
  });
});

describe('Mutschelstand: Kundschaft', () => {
  it('ist reproduzierbar, die Stufe wächst bis fünf und der Aufruf passt zur Rechnung', () => {
    expect(standCustomer(2, 0)).toEqual(standCustomer(2, 0));
    expect(standCustomer(2, 0)).not.toEqual(standCustomer(2, 1));
    for (let round = 0; round < 6; round++) {
      for (let i = 1; i <= 8; i++) {
        const c = standCustomer(i, round);
        expect(c.level).toBe(Math.min(i, STAND_LEVELS));
        expect(c.wares.length).toBeGreaterThanOrEqual(1);
        expect(c.wares.length).toBeLessThanOrEqual(4);
        expect(new Set(c.wares.map((w) => w.id)).size).toBe(c.wares.length);
        expect(c.total).toBe(c.wares.reduce((s, w) => s + w.cents, 0));
        expect(c.paid).toBeGreaterThan(c.total);
        expect(c.paid - c.total).toBeLessThan(5000);
        expect(c.tool).toBe(`kasse(${c.total}; ${c.paid})`);
        expect(answerToolError(c.tool)).toBeNull();
        if (c.level === 1) expect(c.wares.every((w) => w.cents % 100 === 0)).toBe(true);
        if (c.level === 2) expect(c.wares.every((w) => w.cents % 50 === 0)).toBe(true);
        if (c.level >= 3) expect(c.wares.every((w) => w.cents % 5 === 0)).toBe(true);
        if (c.level >= 3) expect(c.wares.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
