import { describe, expect, it } from 'vitest';
import {
  answerToolHasRemainder,
  answerToolResult,
  checkTypedAnswer,
  checkWrittenStep,
  decimalText,
  ERROR_RULES,
  parseAnswerTool,
  SUBTRACTION_METHODS,
  validateWrittenTask,
  writtenLayout,
  writtenTaskText,
  type WrittenLayout,
  type WrittenTask,
} from '../src/math';

/* Schriftlich rechnen mit Dezimalzahlen (#1780): Raster, Schritte, Kommastellung und Fehlerkennungen. */

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (l: WrittenLayout, row: number, col: number) => l.cells.find((c) => c.row === row && c.col === col);
/** Text einer Zeile, Kommas an den Zellen mit eingerechnet („3,75“). */
const rowWithCommas = (l: WrittenLayout, row: number, onlyResult = false) =>
  l.cells
    .filter((c) => c.row === row)
    .sort((a, b) => a.col - b.col)
    .map((c) => c.text + (l.commas.some((k) => k.row === row && k.col === c.col && (!onlyResult || k.result)) ? ',' : ''))
    .join('');
const num = (text: string): number => Number(text.replace(',', '.'));

function structure(l: WrittenLayout): void {
  const ids = new Set<string>();
  for (const c of l.cells) {
    expect(ids.has(c.id)).toBe(false);
    ids.add(c.id);
    expect(c.id).toBe(`r${c.row}c${c.col}`);
    expect(c.row).toBeLessThan(l.rows);
    expect(c.col).toBeLessThan(l.cols);
    expect(c.col).toBeGreaterThanOrEqual(0);
    if (c.pad) expect(c.given).toBe(true);
  }
  l.steps.forEach((s, i) => {
    const cell = l.cells.find((c) => c.id === s.cellId)!;
    expect(cell.given).toBe(false);
    expect(cell.step).toBe(i);
    expect(checkWrittenStep(l, i, s.expected)).toEqual({ ok: true });
    for (const t of s.traps) {
      expect(ERROR_RULES[t.error]).toBeDefined();
      expect(t.answer).not.toBe(s.expected);
      expect(checkWrittenStep(l, i, t.answer)).toEqual({ ok: false, error: t.error });
    }
  });
  for (const k of l.commas) {
    expect(k.row).toBeLessThan(l.rows);
    expect(k.col).toBeLessThan(l.cols);
    if (k.step !== undefined) expect(k.step).toBeLessThan(l.steps.length);
    // Ein Komma sitzt immer an einer Zelle.
    expect(l.cells.some((c) => c.row === k.row && c.col === k.col)).toBe(true);
  }
}

describe('Addition mit Dezimalzahlen', () => {
  const task: WrittenTask = { op: 'add', operands: [375, 124], decimals: [2, 1] };
  const l = writtenLayout(task);

  it('3,75 + 12,4: Komma unter Komma, fehlende Endnull grau ergänzt, Ergebnis 16,15', () => {
    expect(l.result).toBe('16,15');
    expect(writtenTaskText(task)).toBe('3,75 + 12,4');
    expect(rowWithCommas(l, 0)).toBe('3,75');
    expect(rowWithCommas(l, 1)).toBe('+12,40');
    const pads = l.cells.filter((c) => c.pad);
    expect(pads.map((c) => [c.row, c.col, c.text])).toEqual([[1, 4, '0']]);
    // Kommas aller Zahlen in derselben Spalte, im Ergebnis auch.
    const cols = new Set(l.commas.map((k) => k.col));
    expect(cols.size).toBe(1);
    expect(l.commas.filter((k) => k.result)).toHaveLength(1);
    structure(l);
  });

  it('das Komma im Ergebnis erscheint nach der letzten Nachkommastelle', () => {
    const k = l.commas.find((c) => c.result)!;
    expect(k.step).toBe(l.steps.findIndex((s) => s.place === 'd1'));
    expect(l.steps[k.step!]!.speech).toMatch(/Komma/);
    // Stellennamen der Nachkommastellen
    expect(l.steps.map((s) => s.place)).toEqual(['d2', 'd1', 'E', 'E', 'Z']); // Hundertstel, Zehntel, Übertrag in die Einer, Einer, Zehner
    expect(l.steps[0]!.prompt).toMatch(/^Hundertstel/);
  });

  it('Übertrag über das Komma hinweg, vergessener Übertrag wird erkannt', () => {
    const c = writtenLayout({ op: 'add', operands: [875, 345], decimals: [2, 2] }); // 8,75 + 3,45 = 12,20
    expect(c.result).toBe('12,20');
    expect(rowWithCommas(c, 3, true)).toBe('12,20');
    const i = c.steps.findIndex((s) => s.place === 'E' && s.kind === 'result');
    expect(checkWrittenStep(c, i, '1')).toMatchObject({ ok: false, error: 'uebertrag-vergessen' });
    structure(c);
  });

  it('Null vor dem Komma: 0,5 + 0,25 = 0,75; ganze Zahl dazu: 7 + 2,35', () => {
    const a = writtenLayout({ op: 'add', operands: [5, 25], decimals: [1, 2] });
    expect(a.result).toBe('0,75');
    expect(rowWithCommas(a, 0)).toBe('0,5' + '0');
    structure(a);
    const b = writtenLayout({ op: 'add', operands: [7, 235], decimals: [0, 2] });
    expect(b.result).toBe('9,35');
    expect(b.cells.filter((c) => c.pad)).toHaveLength(2);
    expect(rowWithCommas(b, 0)).toBe('7,00');
    structure(b);
  });

  it('drei Summanden, Summe mit zusätzlicher Stelle (9,9 + 9,9 + 0,2 = 20,0)', () => {
    const c = writtenLayout({ op: 'add', operands: [99, 99, 2], decimals: [1, 1, 1] });
    expect(c.result).toBe('20,0');
    structure(c);
  });
});

describe('Subtraktion mit Dezimalzahlen', () => {
  it('17,1 − 7,22 = 9,88 in allen vier Verfahren', () => {
    for (const method of SUBTRACTION_METHODS) {
      const l = writtenLayout({ op: 'sub', operands: [171, 722], decimals: [1, 2], method });
      expect(l.result, method).toBe('9,88');
      expect(rowWithCommas(l, l.rows - 1, true).replace(/^.*?(\d,\d\d)$/, '$1'), method).toBe('9,88');
      expect(l.cells.filter((c) => c.pad)).toHaveLength(1);
      expect(l.commas.length).toBe(3);
      structure(l);
    }
  });

  it('0,5 − 0,25 = 0,25 (Null vor dem Komma) und 3 − 0,001 mit Nullen entbündeln', () => {
    for (const method of SUBTRACTION_METHODS) {
      const a = writtenLayout({ op: 'sub', operands: [5, 25], decimals: [1, 2], method });
      expect(a.result, method).toBe('0,25');
      structure(a);
      const b = writtenLayout({ op: 'sub', operands: [3, 1], decimals: [0, 3], method });
      expect(b.result, method).toBe('2,999');
      structure(b);
    }
  });

  it('Entbündeln über das Komma: Stellennamen und Fehlerkennung', () => {
    const l = writtenLayout({ op: 'sub', operands: [1710, 722], decimals: [2, 2], method: 'abziehen-entbuendeln' });
    expect(l.result).toBe('9,88');
    expect(l.steps.some((s) => s.place === 'd2')).toBe(true);
    const res = l.steps.findIndex((s) => s.kind === 'result');
    expect(l.steps[res]!.prompt).toMatch(/^Hundertstel/);
    expect(l.steps.filter((s) => s.kind === 'result').some((s) => s.traps.some((t) => t.error === 'kleine-von-grosser' || t.error === 'entbuendelung-vergessen'))).toBe(true);
  });

  it('Minuend kleiner als Subtrahend wird erst nach dem Angleichen der Stellen verglichen', () => {
    expect(validateWrittenTask({ op: 'sub', operands: [5, 49], decimals: [1, 2] })).toBeNull(); // 0,5 − 0,49
    expect(validateWrittenTask({ op: 'sub', operands: [5, 51], decimals: [1, 2] })).toMatch(/negativ/);
  });
});

describe('Multiplikation mit Dezimalzahlen', () => {
  const task: WrittenTask = { op: 'mul', operands: [375, 12], decimals: [2, 1] };
  const l = writtenLayout(task);

  it('3,75 · 1,2: ohne Komma rechnen, dann Nachkommastellen zählen; Ergebnis 4,500', () => {
    expect(l.result).toBe('4,500');
    expect(writtenTaskText(task)).toBe('3,75 · 1,2');
    expect(rowWithCommas(l, 0)).toBe('3,75·1,2');
    const places = l.steps.find((s) => s.kind === 'places')!;
    expect(places.expected).toBe('3');
    expect(l.steps[l.steps.length - 1]).toBe(places); // das Komma ist der letzte Schritt
    expect(l.commas.find((k) => k.result)!.step).toBe(l.steps.length - 1);
    structure(l);
  });

  it('typische Fehler beim Zählen der Nachkommastellen', () => {
    const i = l.steps.length - 1;
    expect(checkWrittenStep(l, i, '2')).toEqual({ ok: false, error: 'nachkommastellen-gezaehlt' }); // nur die größere Zahl
    expect(checkWrittenStep(l, i, '1')).toEqual({ ok: false, error: 'nachkommastellen-gezaehlt' });
    expect(checkWrittenStep(l, i, '4')).toEqual({ ok: false, error: 'nachkommastellen-gezaehlt' });
    expect(checkWrittenStep(l, i, '0')).toEqual({ ok: false, error: 'komma-vergessen' });
    expect(checkWrittenStep(l, i, '3')).toEqual({ ok: true });
    expect(checkWrittenStep(l, i, '5')).toEqual({ ok: false });
  });

  it('0,3 · 0,2 = 0,06: vorne fehlen Nullen, die das Kind schreibt', () => {
    const z = writtenLayout({ op: 'mul', operands: [3, 2], decimals: [1, 1] });
    expect(z.result).toBe('0,06');
    const zeros = z.steps.filter((s) => s.kind === 'result' && s.expected === '0');
    expect(zeros).toHaveLength(2); // die 0 vor dem Komma und die 0 nach dem Komma (im Produkt 06)
    structure(z);
  });

  it('0,01 · 0,01: Nullen vorne, auch wenn die Aufgabe schmal ist (alles rutscht nach rechts, keine negative Spalte)', () => {
    const z = writtenLayout({ op: 'mul', operands: [1, 1], decimals: [2, 2] });
    expect(z.result).toBe('0,0001');
    structure(z);
  });

  it('Zweiziffriger zweiter Faktor mit Summe der Teilprodukte: 2,5 · 1,4 = 3,50', () => {
    const z = writtenLayout({ op: 'mul', operands: [25, 14], decimals: [1, 1] });
    expect(z.result).toBe('3,50');
    structure(z);
  });

  it('ganze Zahl mal Dezimalzahl: 4 · 0,25 = 1,00; Dezimalzahl mal ganze Zahl: 2,5 · 4 = 10,0', () => {
    expect(writtenLayout({ op: 'mul', operands: [4, 25], decimals: [0, 2] }).result).toBe('1,00');
    expect(writtenLayout({ op: 'mul', operands: [25, 4], decimals: [1, 0] }).result).toBe('10,0');
  });
});

describe('Division mit Dezimalzahlen', () => {
  it('7,5 : 5 = 1,5: das Komma im Ergebnis schreibt das Kind', () => {
    const l = writtenLayout({ op: 'div', operands: [75, 5], decimals: [1, 0] });
    expect(l.result).toBe('1,5');
    const c = l.steps.find((s) => s.kind === 'comma')!;
    expect(c.expected).toBe(',');
    expect(checkWrittenStep(l, l.steps.indexOf(c), '.')).toEqual({ ok: true }); // der Punkt gilt als Komma
    // Das Komma kommt direkt nach der Ziffer, nach der das Komma im Dividenden überschritten wird.
    const before = l.steps[l.steps.indexOf(c) - 1]!;
    expect(before.kind).toBe('bring-down');
    expect(before.speech).toMatch(/Komma/);
    expect(l.commas).toEqual([{ row: 0, col: 1 }]);
    structure(l);
  });

  it('0,75 : 4 = 0,1875: Null vor dem Komma, Nullen anhängen bis es aufgeht', () => {
    const l = writtenLayout({ op: 'div', operands: [75, 4], decimals: [2, 0] });
    expect(l.result).toBe('0,1875');
    const quotient = l.cells.filter((c) => c.row === 0 && (c.role === 'quotient' || c.role === 'comma')).sort((a, b) => a.col - b.col).map((c) => c.text).join('');
    expect(quotient).toBe('0,1875');
    const appended = l.steps.filter((s) => s.kind === 'bring-down' && /Rest/.test(s.prompt));
    expect(appended.length).toBeGreaterThanOrEqual(2);
    structure(l);
  });

  it('0,03 : 5 = 0,006 (mehrere Nullen vor der ersten Quotientenziffer)', () => {
    const l = writtenLayout({ op: 'div', operands: [3, 5], decimals: [2, 0] });
    expect(l.result).toBe('0,006');
    structure(l);
  });

  it('7 : 4 mit „geteilt-dezimal“ geht auf: 1,75; ohne die Angabe bleibt es bei Rest', () => {
    const l = writtenLayout({ op: 'div', operands: [7, 4], exact: true });
    expect(l.result).toBe('1,75');
    structure(l);
    expect(writtenLayout({ op: 'div', operands: [7, 4] }).result).toBe('1 R 3');
    const tool = parseAnswerTool('schriftlich(geteilt-dezimal; 7; 4)')!;
    expect(answerToolResult(tool)).toBe('1,75');
    expect(answerToolHasRemainder(tool)).toBe(false);
    expect(answerToolHasRemainder(parseAnswerTool('schriftlich(geteilt; 7; 4)')!)).toBe(true);
  });

  it('Teiler mit Komma: 3,6 : 0,4 – erst das Komma verschieben, dann 36 : 4', () => {
    const l = writtenLayout({ op: 'div', operands: [36, 4], decimals: [1, 1] });
    expect(l.result).toBe('9');
    const shift = l.steps[0]!;
    expect(shift.kind).toBe('places');
    expect(shift.expected).toBe('1');
    // Die umgeformte Aufgabe erscheint erst nach dem Schritt.
    const auto = l.cells.filter((c) => c.auto && c.role === 'digit');
    expect(auto.length).toBeGreaterThan(0);
    expect(auto.every((c) => c.step === 0)).toBe(true);
    expect(auto.map((c) => c.text).join('')).toBe('364');
    expect(checkWrittenStep(l, 0, '0')).toEqual({ ok: false, error: 'komma-nicht-verschoben' });
    structure(l);
  });

  it('3 : 0,25 = 12: dem Dividenden werden Nullen angehängt; 0,9 : 0,06 = 15 mit zwei Stellen Unterschied', () => {
    const a = writtenLayout({ op: 'div', operands: [3, 25], decimals: [0, 2] });
    expect(a.result).toBe('12');
    expect(a.cells.filter((c) => c.auto && c.role === 'digit').map((c) => c.text).join('')).toBe('30025');
    structure(a);
    const b = writtenLayout({ op: 'div', operands: [9, 6], decimals: [1, 2] });
    expect(b.result).toBe('15');
    expect(b.steps[0]!.expected).toBe('2');
    expect(checkWrittenStep(b, 0, '1')).toEqual({ ok: false, error: 'komma-nur-einmal-verschoben' });
    structure(b);
  });

  it('Dezimalzahl durch Dezimalzahl mit Rest im Komma: 1,26 : 0,6 = 2,1', () => {
    const l = writtenLayout({ op: 'div', operands: [126, 6], decimals: [2, 1] });
    expect(num(l.result)).toBeCloseTo(2.1);
    structure(l);
  });

  it('Grenzen: nicht abbrechende Division und zu viele Nullen sind nicht erlaubt', () => {
    expect(validateWrittenTask({ op: 'div', operands: [10, 3], decimals: [1, 0] })).toMatch(/aufgeht|aufgehen|auf\./);
    expect(validateWrittenTask({ op: 'div', operands: [1, 32], exact: true })).toMatch(/aufgeht|auf\./); // 1 : 32 = 0,03125 braucht 5 Nullen
    expect(validateWrittenTask({ op: 'div', operands: [1, 16], exact: true })).toBeNull(); // 0,0625
    expect(validateWrittenTask({ op: 'div', operands: [0, 5], decimals: [1, 0] })).toMatch(/0/);
  });
});

describe('Aufgaben prüfen und lesen', () => {
  it('validateWrittenTask: Nachkommastellen', () => {
    expect(validateWrittenTask({ op: 'add', operands: [1, 2], decimals: [1] })).toMatch(/Nachkommastellen/);
    expect(validateWrittenTask({ op: 'add', operands: [1, 2], decimals: [1, 5] })).toMatch(/Nachkommastellen/);
    expect(validateWrittenTask({ op: 'add', operands: [1, 2], decimals: [1, -1] })).toMatch(/Nachkommastellen/);
    expect(validateWrittenTask({ op: 'add', operands: [999999999, 1], decimals: [0, 2] })).toMatch(/Stellen/); // mit angehängten Nullen zu lang
    expect(validateWrittenTask({ op: 'mul', operands: [1, 1], decimals: [4, 4] })).toMatch(/Nachkommastellen/);
    expect(validateWrittenTask({ op: 'add', operands: [1, 2], exact: true })).toMatch(/Division/);
    expect(validateWrittenTask({ op: 'add', operands: [1, 2], decimals: [0, 0] })).toBeNull();
  });

  it('parseAnswerTool liest Zahlen mit Komma und behält die Nachkommastellen (auch 3,50)', () => {
    expect(parseAnswerTool('schriftlich(plus; 3,75; 12,4)')).toEqual({ kind: 'schriftlich', task: { op: 'add', operands: [375, 124], decimals: [2, 1] } });
    expect(parseAnswerTool('schriftlich(mal; 3,50; 2)')).toEqual({ kind: 'schriftlich', task: { op: 'mul', operands: [350, 2], decimals: [2, 0] } });
    expect(parseAnswerTool('schriftlich(plus; 12; 30)')).toEqual({ kind: 'schriftlich', task: { op: 'add', operands: [12, 30] } });
    expect(parseAnswerTool('schriftlich(geteilt; 0,36; 0,4)')?.task).toMatchObject({ op: 'div', operands: [36, 4], decimals: [2, 1] });
  });

  it('die Antwort des Werkzeugs gilt als richtig, auch mit Endnullen und Punkt', () => {
    for (const [spec, answer] of [
      ['schriftlich(plus; 3,75; 12,4)', '16,15'],
      ['schriftlich(minus; 17,1; 7,22)', '9,88'],
      ['schriftlich(mal; 3,75; 1,2)', '4,5'],
      ['schriftlich(geteilt; 7,5; 5)', '1,5'],
    ] as const) {
      const r = answerToolResult(parseAnswerTool(spec)!);
      expect(checkTypedAnswer(r, answer), spec).toBe(true);
      expect(checkTypedAnswer(answer.replace(',', '.'), r), spec).toBe(true);
    }
    expect(checkTypedAnswer('16,150', answerToolResult(parseAnswerTool('schriftlich(plus; 3,75; 12,4)')!))).toBe(true);
    expect(checkTypedAnswer('16,16', answerToolResult(parseAnswerTool('schriftlich(plus; 3,75; 12,4)')!))).toBe(false);
  });

  it('decimalText', () => {
    expect(decimalText(375, 2)).toBe('3,75');
    expect(decimalText(5, 2)).toBe('0,05');
    expect(decimalText(12, 0)).toBe('12');
    expect(decimalText(0, 1)).toBe('0,0');
  });

  it('ohne Dezimalzahlen bleibt alles wie bisher: keine Kommas, keine grauen Ziffern', () => {
    for (const task of [{ op: 'add', operands: [12, 30] }, { op: 'sub', operands: [325, 162] }, { op: 'mul', operands: [352, 23] }, { op: 'div', operands: [844, 8] }] as WrittenTask[]) {
      const l = writtenLayout(task);
      expect(l.commas).toEqual([]);
      expect(l.cells.some((c) => c.pad)).toBe(false);
    }
  });
});

describe('Zufallsaufgaben mit Dezimalzahlen (fester Seed)', () => {
  const N = 400;
  const pick = (r: () => number, max: number): number => Math.floor(r() * max);
  const decNum = (r: () => number, intDigits: number, maxDec: number): { n: number; d: number } => {
    const d = pick(r, maxDec + 1);
    const total = intDigits + d;
    let s = '';
    for (let i = 0; i < total; i++) s += String(r() < 0.25 ? 0 : pick(r, 10));
    return { n: Number(s || '0'), d };
  };

  it('Addition und Subtraktion in allen Verfahren stimmen mit der Ganzzahlrechnung überein', () => {
    const r = rng(21);
    for (let i = 0; i < N; i++) {
      const a = decNum(r, 1 + pick(r, 3), 3);
      const b = decNum(r, 1 + pick(r, 3), 3);
      const places = Math.max(a.d, b.d);
      const x = a.n * 10 ** (places - a.d);
      const y = b.n * 10 ** (places - b.d);
      const add = writtenLayout({ op: 'add', operands: [a.n, b.n], decimals: [a.d, b.d] });
      expect(add.result).toBe(decimalText(x + y, places));
      structure(add);
      const [hi, lo] = x >= y ? [a, b] : [b, a];
      for (const method of SUBTRACTION_METHODS) {
        const sub = writtenLayout({ op: 'sub', operands: [hi.n, lo.n], decimals: [hi.d, lo.d], method });
        expect(sub.result, method).toBe(decimalText(Math.abs(x - y), places));
        structure(sub);
      }
    }
  });

  it('Multiplikation', () => {
    const r = rng(22);
    for (let i = 0; i < N; i++) {
      const a = decNum(r, 1 + pick(r, 2), 3);
      const b = decNum(r, 1, 2);
      if (a.n > 999_999 || b.n > 999) continue;
      const l = writtenLayout({ op: 'mul', operands: [a.n, b.n], decimals: [a.d, b.d] });
      expect(l.result).toBe(decimalText(a.n * b.n, a.d + b.d));
      structure(l);
    }
  });

  it('Division durch ganze und durch Dezimalzahlen, wenn sie aufgeht', () => {
    const r = rng(23);
    let done = 0;
    for (let i = 0; i < N * 3 && done < N; i++) {
      const a = decNum(r, 1 + pick(r, 2), 3);
      const b = decNum(r, 1, 1);
      const task: WrittenTask = { op: 'div', operands: [a.n, b.n], decimals: [a.d, b.d], exact: true };
      if (b.n === 0 || b.n > 99 || validateWrittenTask(task) !== null) continue;
      done++;
      const l = writtenLayout(task);
      const want = num(decimalText(a.n, a.d)) / num(decimalText(b.n, b.d));
      expect(num(l.result), JSON.stringify(task)).toBeCloseTo(want, 6);
      structure(l);
    }
    expect(done).toBeGreaterThan(50);
  });
});
