import { describe, expect, it } from 'vitest';
import { checkWrittenStep, ERROR_RULES, SUBTRACTION_METHODS, validateWrittenTask, writtenLayout, type SubtractionMethod, type WrittenLayout, type WrittenOp } from '../src/math';

/** Fester Zufall (mulberry32), damit die Zufallstests reproduzierbar sind. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zufallszahl mit 1..maxDigits Stellen, Nullen bewusst häufig. */
function randNum(r: () => number, maxDigits: number, minDigits = 1): number {
  const n = minDigits + Math.floor(r() * (maxDigits - minDigits + 1));
  let s = '';
  for (let i = 0; i < n; i++) {
    const zero = r() < 0.3 && !(i === 0 && n > 1);
    s += zero ? '0' : String(i === 0 && n > 1 ? 1 + Math.floor(r() * 9) : Math.floor(r() * 10));
  }
  return Number(s);
}

const at = (l: WrittenLayout, row: number, col: number) => l.cells.find((c) => c.row === row && c.col === col);
const rowText = (l: WrittenLayout, row: number) => {
  const cs = l.cells.filter((c) => c.row === row).sort((a, b) => a.col - b.col);
  return cs.map((c) => c.text).join('');
};
const speeches = (l: WrittenLayout) => l.steps.map((s) => s.speech);

/** Schreibt alle erwarteten Eingaben in die Zellen und liest das Ergebnis aus dem Raster. */
function readResult(l: WrittenLayout): string {
  const text = (roles: string[]) =>
    l.cells
      .filter((c) => roles.includes(c.role) && c.row === (l.task.op === 'div' ? 0 : c.row))
      .sort((a, b) => a.col - b.col);
  if (l.task.op === 'div') {
    const q = l.cells.filter((c) => c.role === 'quotient').sort((a, b) => a.col - b.col).map((c) => c.text).join('');
    const rem = l.cells.filter((c) => c.role === 'remainder').sort((a, b) => a.col - b.col).map((c) => c.text).join('');
    return rem ? `${q} R ${rem}` : q;
  }
  const res = text(['result']);
  const last = Math.max(...res.map((c) => c.row));
  return res.filter((c) => c.row === last).map((c) => c.text).join('');
}

function expectedResult(op: WrittenOp, o: number[]): string {
  if (op === 'add') return String(o.reduce((a, b) => a + b, 0));
  if (op === 'sub') return String(o[0] - o[1]);
  if (op === 'mul') return String(BigInt(o[0]) * BigInt(o[1]));
  const q = Math.floor(o[0] / o[1]);
  const rest = o[0] - q * o[1];
  return rest > 0 ? `${q} R ${rest}` : String(q);
}

function structure(l: WrittenLayout): void {
  const ids = new Set<string>();
  const pos = new Set<string>();
  for (const c of l.cells) {
    expect(ids.has(c.id)).toBe(false);
    ids.add(c.id);
    const p = `${c.row}/${c.col}`;
    expect(pos.has(p)).toBe(false);
    pos.add(p);
    expect(c.id).toBe(`r${c.row}c${c.col}`);
    expect(c.row).toBeLessThan(l.rows);
    expect(c.col).toBeLessThan(l.cols);
    expect(c.text.length).toBeGreaterThan(0);
  }
  const referenced = new Map<string, number>();
  l.steps.forEach((s, i) => {
    const cell = l.cells.find((c) => c.id === s.cellId);
    expect(cell).toBeDefined();
    expect(cell!.given).toBe(false);
    expect(cell!.auto).toBeUndefined();
    expect(cell!.step).toBe(i);
    expect(cell!.text).toBe(s.expected);
    expect(s.prompt.length).toBeGreaterThan(0);
    expect(s.speech.length).toBeGreaterThan(0);
    referenced.set(s.cellId, (referenced.get(s.cellId) ?? 0) + 1);
    for (const sid of s.strikes ?? []) expect(ids.has(sid)).toBe(true);
    expect(checkWrittenStep(l, i, s.expected)).toEqual({ ok: true });
    for (const t of s.traps) {
      expect(ERROR_RULES[t.error]).toBeDefined();
      expect(t.answer).not.toBe(s.expected);
      expect(checkWrittenStep(l, i, t.answer)).toEqual({ ok: false, error: t.error });
    }
  });
  for (const c of l.cells) {
    if (!c.given && !c.auto) expect(referenced.get(c.id)).toBe(1);
    if (c.auto) expect(c.step).toBeLessThan(l.steps.length);
    if (c.given) expect(c.step).toBeUndefined();
  }
  expect(l.rows).toBe(Math.max(...l.cells.map((c) => c.row)) + 1);
  expect(l.cols).toBeGreaterThanOrEqual(Math.max(...l.cells.map((c) => c.col)) + 1);
  for (const ln of l.lines) {
    expect(ln.row).toBeLessThan(l.rows);
    expect(ln.row).toBeGreaterThan(0);
    expect(ln.fromCol).toBeLessThanOrEqual(ln.toCol);
  }
}

describe('Schriftlich rechnen: Subtraktion, Schulbuchbeispiel 325 − 162', () => {
  const l = writtenLayout({ op: 'sub', operands: [325, 162] });

  it('Raster in deutscher Schreibweise: Notizen über dem Minuenden', () => {
    expect(l.result).toBe('163');
    expect(l.rows).toBe(4);
    expect(l.cols).toBe(4);
    expect(rowText(l, 1)).toBe('325');
    expect(rowText(l, 2)).toBe('−162');
    expect(at(l, 0, 1)).toMatchObject({ text: '2', given: false, role: 'regroup', small: true }); // über der Hunderter-Ziffer
    expect(at(l, 0, 2)).toMatchObject({ text: '10', given: false, role: 'regroup' }); // „10“ über den Zehnern, nicht 12
    expect(at(l, 1, 1)).toMatchObject({ text: '3', given: true });
    expect(rowText(l, 3)).toBe('163');
    expect(l.lines).toEqual([{ row: 3, fromCol: 0, toCol: 3 }]);
  });

  it('Schritte und Sprechtexte', () => {
    expect(l.steps.map((s) => s.expected)).toEqual(['3', '2', '10', '6', '1']);
    expect(speeches(l)).toEqual([
      '5 E − 2 E = 3 E, schreibe 3.',
      '2 Z − 6 Z geht nicht, deshalb wechsle ich 1 H in 10 Z. Jetzt sind es nur noch 2 H.',
      'Über die Zehner schreibe ich klein 10.',
      '12 Z − 6 Z = 6 Z, schreibe 6.',
      '2 H − 1 H = 1 H, schreibe 1.',
    ]);
    expect(l.steps[1].strikes).toEqual([at(l, 1, 1)!.id]);
    expect(l.steps[1].cellId).toBe(at(l, 0, 1)!.id);
    expect(l.steps[3].place).toBe('Z');
    structure(l);
  });

  it('Fehlerkennungen', () => {
    expect(checkWrittenStep(l, 3, '6')).toEqual({ ok: true });
    expect(checkWrittenStep(l, 3, '4')).toEqual({ ok: false, error: 'kleine-von-grosser' });
    expect(checkWrittenStep(l, 3, '9')).toEqual({ ok: false });
    expect(checkWrittenStep(l, 4, '2')).toEqual({ ok: false, error: 'entbuendelung-vergessen' });
    expect(() => checkWrittenStep(l, 99, '1')).toThrow(RangeError);
  });

  it('ergaenzen-entbuendeln: gleiche Notizen, ergänzend gesprochen', () => {
    const e = writtenLayout({ op: 'sub', operands: [325, 162], method: 'ergaenzen-entbuendeln' });
    expect(e.steps.map((s) => s.expected)).toEqual(['3', '2', '10', '6', '1']);
    expect(e.steps[3].speech).toBe('6 + 6 = 12, schreibe 6.');
    expect(e.steps[0].speech).toBe('2 + 3 = 5, schreibe 3.');
    structure(e);
  });
});

describe('Schriftlich rechnen: Subtraktion mit Erweitern, 325 − 162', () => {
  it('ergaenzen-erweitern', () => {
    const l = writtenLayout({ op: 'sub', operands: [325, 162], method: 'ergaenzen-erweitern' });
    expect(l.rows).toBe(4);
    expect(rowText(l, 0)).toBe('325');
    expect(rowText(l, 1)).toBe('−162');
    expect(at(l, 2, 1)).toMatchObject({ text: '1', role: 'carry', small: true, given: false }); // unter der 1 der Hunderter
    expect(rowText(l, 3)).toBe('163');
    expect(speeches(l)).toEqual([
      '2 + 3 = 5, schreibe 3.',
      '6 + ? = 2 geht nicht, ich ergänze bis 12: 6 + 6 = 12, schreibe 6, übertrage 1.',
      'Die 1 schreibe ich klein unter die Hunderter-Ziffer der unteren Zahl.',
      '1 + 1 = 2, 2 + 1 = 3, schreibe 1.',
    ]);
    expect(checkWrittenStep(l, 3, '2')).toEqual({ ok: false, error: 'uebertrag-vergessen' });
    expect(checkWrittenStep(l, 1, '4')).toEqual({ ok: false, error: 'kleine-von-grosser' });
    structure(l);
  });

  it('abziehen-erweitern', () => {
    const l = writtenLayout({ op: 'sub', operands: [325, 162], method: 'abziehen-erweitern' });
    expect(speeches(l)).toEqual([
      '5 − 2 = 3, schreibe 3.',
      '12 − 6 = 6, schreibe 6, übertrage 1.',
      'Die 1 schreibe ich klein unter die Hunderter-Ziffer der unteren Zahl.',
      '1 + 1 = 2, 3 − 2 = 1, schreibe 1.',
    ]);
    structure(l);
  });

  it('ohne Übertrag keine Übertragszeile', () => {
    const l = writtenLayout({ op: 'sub', operands: [987, 654], method: 'ergaenzen-erweitern' });
    expect(l.rows).toBe(3);
    expect(l.steps).toHaveLength(3);
  });
});

describe('Schriftlich rechnen: Subtraktion mit Nullen', () => {
  it('503 − 278: von links entbündeln, die „10“ wird zur „9“', () => {
    const l = writtenLayout({ op: 'sub', operands: [503, 278] });
    expect(l.result).toBe('225');
    expect(l.rows).toBe(5); // zwei Notizzeilen
    expect(l.steps.map((s) => s.expected)).toEqual(['4', '10', '9', '10', '5', '2', '2']);
    expect(rowText(l, 2)).toBe('503');
    // H: „4“ in der Zeile direkt über dem Minuenden; Z: „10“ unten, „9“ darüber; E: „10“
    expect(at(l, 1, 1)).toMatchObject({ text: '4' });
    expect(at(l, 1, 2)).toMatchObject({ text: '10' });
    expect(at(l, 0, 2)).toMatchObject({ text: '9' });
    expect(at(l, 1, 3)).toMatchObject({ text: '10' });
    expect(l.steps[2].strikes).toEqual([at(l, 1, 2)!.id]);
    expect(l.steps[0].strikes).toEqual([at(l, 2, 1)!.id]);
    expect(l.steps[0].speech).toContain('Bei den Zehnern steht eine 0');
    expect(l.steps[2].speech).toBe('Davon wechsle ich 1 Z in 10 E. Jetzt sind es nur noch 9 Z.');
    expect(l.steps[4].speech).toBe('13 E − 8 E = 5 E, schreibe 5.');
    expect(l.steps[5].speech).toBe('9 Z − 7 Z = 2 Z, schreibe 2.');
    structure(l);
  });

  it('1000 − 1', () => {
    const l = writtenLayout({ op: 'sub', operands: [1000, 1] });
    expect(l.result).toBe('999');
    expect(readResult(l)).toBe('999');
    expect(l.steps.map((s) => s.expected)).toEqual(['0', '10', '9', '10', '9', '10', '9', '9', '9']);
    structure(l);
  });

  it('700 − 700 = 0', () => {
    const l = writtenLayout({ op: 'sub', operands: [700, 700] });
    expect(l.result).toBe('0');
    expect(l.steps).toHaveLength(1);
    expect(l.steps[0].speech).toBe('0 E − 0 E = 0 E, schreibe 0.');
    structure(l);
  });

  it('alle Verfahren liefern bei Nullen das richtige Ergebnis', () => {
    for (const method of SUBTRACTION_METHODS) {
      for (const [a, b] of [[503, 278], [1000, 1], [700, 700], [90000, 9999], [100, 0]]) {
        const l = writtenLayout({ op: 'sub', operands: [a, b], method });
        expect(readResult(l)).toBe(String(a - b));
        structure(l);
      }
    }
  });
});

describe('Schriftlich rechnen: Addition', () => {
  it('Übertrag klein unter den Summanden, über dem Strich', () => {
    const l = writtenLayout({ op: 'add', operands: [358, 467] });
    expect(l.result).toBe('825');
    expect(rowText(l, 0)).toBe('358');
    expect(rowText(l, 1)).toBe('+467');
    expect(at(l, 2, 2)).toMatchObject({ text: '1', role: 'carry', small: true });
    expect(at(l, 2, 1)).toMatchObject({ text: '1', role: 'carry' });
    expect(l.lines).toEqual([{ row: 3, fromCol: 0, toCol: 3 }]);
    expect(rowText(l, 3)).toBe('825');
    expect(l.steps[0].speech).toBe('8 + 7 = 15, schreibe 5, übertrage 1.');
    expect(l.steps[2].speech).toBe('5 + 6 + 1 = 12, schreibe 2, übertrage 1.');
    expect(checkWrittenStep(l, 1, '1')).toEqual({ ok: true });
    expect(checkWrittenStep(l, 3, '1')).toEqual({ ok: true });
    expect(checkWrittenStep(l, 1, '2')).toEqual({ ok: false });
    structure(l);
  });

  it('Übertrag vergessen', () => {
    const l = writtenLayout({ op: 'add', operands: [18, 27] });
    expect(checkWrittenStep(l, 2, '3')).toEqual({ ok: false, error: 'uebertrag-vergessen' });
    expect(checkWrittenStep(l, 1, '0')).toEqual({ ok: false, error: 'uebertrag-vergessen' });
  });

  it('Ergebnis länger als die Summanden, vier Summanden', () => {
    const l = writtenLayout({ op: 'add', operands: [999, 999, 999, 999] });
    expect(readResult(l)).toBe('3996');
    structure(l);
    const m = writtenLayout({ op: 'add', operands: [5, 5] });
    expect(m.result).toBe('10');
    expect(m.steps.map((s) => s.expected)).toEqual(['0', '1', '1']);
    expect(m.steps[2].speech).toBe('Hier steht nur der Übertrag 1: schreibe 1.');
    structure(m);
  });
});

describe('Schriftlich rechnen: Multiplikation', () => {
  it('352 · 23: Teilprodukte beginnen mit der höchsten Stelle, keine Platzhalter-Null', () => {
    const l = writtenLayout({ op: 'mul', operands: [352, 23] });
    expect(l.result).toBe('8096');
    expect(rowText(l, 0)).toBe('352·23');
    expect(at(l, 0, 3)).toMatchObject({ text: '·', role: 'operator' });
    // 704: letzte Ziffer unter der 2 (Spalte 4), 1056: letzte Ziffer unter der 3 (Spalte 5)
    expect(at(l, 1, 4)).toMatchObject({ text: '4', role: 'partial' });
    expect(at(l, 1, 2)).toMatchObject({ text: '7' });
    expect(at(l, 1, 5)).toBeUndefined();
    expect(at(l, 2, 5)).toMatchObject({ text: '6' });
    expect(at(l, 2, 2)).toMatchObject({ text: '1' });
    expect(rowText(l, 1)).toBe('704');
    expect(rowText(l, 2)).toBe('1056');
    expect(rowText(l, 3)).toBe('8096');
    expect(l.lines).toEqual([
      { row: 1, fromCol: 0, toCol: 5 },
      { row: 3, fromCol: 0, toCol: 5 },
    ]);
    expect(speeches(l).slice(0, 3)).toEqual(['2 · 2 = 4, schreibe 4.', '5 · 2 = 10, schreibe 0, merke 1.', '3 · 2 = 6 und 1 = 7, schreibe 7.']);
    expect(speeches(l).slice(3, 7)).toEqual([
      '2 · 3 = 6, schreibe 6.',
      '5 · 3 = 15, schreibe 5, merke 1.',
      '3 · 3 = 9 und 1 = 10, schreibe 0, merke 1.',
      'Dazu kommt der gemerkte Übertrag: schreibe 1.',
    ]);
    expect(l.steps[0].traps.map((t) => t.error)).toContain('einmaleins-fehler');
    expect(checkWrittenStep(l, 0, '6')).toEqual({ ok: false, error: 'einmaleins-fehler' });
    expect(checkWrittenStep(l, 2, '6')).toEqual({ ok: false, error: 'uebertrag-vergessen' });
    structure(l);
  });

  it('1234 · 5: eine Zeile, zugleich das Ergebnis', () => {
    const l = writtenLayout({ op: 'mul', operands: [1234, 5] });
    expect(l.result).toBe('6170');
    expect(l.rows).toBe(2);
    expect(rowText(l, 1)).toBe('6170');
    expect(l.cells.filter((c) => c.row === 1).every((c) => c.role === 'result')).toBe(true);
    structure(l);
  });

  it('609 · 307: Null im zweiten Faktor, Übertrag der Summe', () => {
    const l = writtenLayout({ op: 'mul', operands: [609, 307] });
    expect(l.result).toBe('186963');
    expect(rowText(l, 1)).toBe('1827');
    expect(rowText(l, 2)).toBe('0');
    expect(at(l, 2, 5)).toMatchObject({ text: '0' });
    expect(rowText(l, 3)).toBe('4263');
    expect(readResult(l)).toBe('186963');
    structure(l);
  });
});

describe('Schriftlich rechnen: Division', () => {
  it('844 : 8 = 105', () => {
    const l = writtenLayout({ op: 'div', operands: [844, 8] });
    expect(l.result).toBe('105 R 4');
    expect(rowText(l, 0)).toBe('844:8=105R4');
    expect(at(l, 0, 7)).toMatchObject({ text: '1', role: 'quotient' });
    expect(at(l, 1, 1)).toMatchObject({ text: '8', role: 'product' });
    expect(at(l, 1, 0)).toMatchObject({ text: '−', auto: true });
    expect(at(l, 2, 1)).toMatchObject({ text: '0', role: 'difference' });
    expect(at(l, 2, 2)).toMatchObject({ text: '4', role: 'bring-down' });
    expect(at(l, 3, 2)).toMatchObject({ text: '0', role: 'product' });
    expect(at(l, 5, 3)).toMatchObject({ text: '0' });
    expect(at(l, 5, 2)).toMatchObject({ text: '4' });
    expect(at(l, 6, 3)).toMatchObject({ text: '4', role: 'difference' });
    expect(l.rows).toBe(7);
    expect(l.steps.slice(0, 5).map((s) => [s.kind, s.expected])).toEqual([
      ['quotient', '1'],
      ['product', '8'],
      ['difference', '0'],
      ['bring-down', '4'],
      ['quotient', '0'],
    ]);
    expect(l.steps[0].prompt).toBe('Wie oft passt 8 in 8?');
    expect(l.steps[0].speech).toBe('8 : 8 = 1, schreibe 1.');
    expect(l.steps[3].prompt).toBe('Hole die nächste Ziffer herunter.');
    expect(l.steps[4].speech).toBe('4 : 8 = 0, schreibe 0.');
    expect(checkWrittenStep(l, 4, '')).toEqual({ ok: false, error: 'null-im-quotienten' });
    expect(checkWrittenStep(l, 0, '2')).toEqual({ ok: false, error: 'einmaleins-fehler' });
    structure(l);
  });

  it('845 : 8 = 105 R 5 und glatte Division ohne Rest', () => {
    const l = writtenLayout({ op: 'div', operands: [845, 8] });
    expect(l.result).toBe('105 R 5');
    expect(l.steps.at(-2)).toMatchObject({ expected: 'R', kind: 'remainder' });
    expect(l.steps.at(-1)).toMatchObject({ expected: '5' });
    const g = writtenLayout({ op: 'div', operands: [840, 8] });
    expect(g.result).toBe('105');
    expect(g.steps.some((s) => s.kind === 'remainder')).toBe(false);
    structure(l);
    structure(g);
  });

  it('7203 : 24 = 300 R 3 (zweistelliger Teiler)', () => {
    const l = writtenLayout({ op: 'div', operands: [7203, 24] });
    expect(l.result).toBe('300 R 3');
    expect(l.steps[0].prompt).toBe('Wie oft passt 24 in 72?');
    expect(l.steps[1]).toMatchObject({ kind: 'product', expected: '2' });
    expect(rowText(l, 1)).toBe('−72');
    structure(l);
  });

  it('6 : 7 = 0 R 6 und 0 : 7', () => {
    const l = writtenLayout({ op: 'div', operands: [6, 7] });
    expect(l.result).toBe('0 R 6');
    expect(l.steps.map((s) => s.expected)).toEqual(['0', 'R', '6']);
    expect(l.steps[0].speech).toBe('6 : 7 = 0, schreibe 0.');
    structure(l);
    const z = writtenLayout({ op: 'div', operands: [0, 7] });
    expect(z.result).toBe('0');
    expect(z.steps).toHaveLength(1);
  });

  it('Differenz mit Übertrag stellenweise (7203 : 24, zweistellige Differenz)', () => {
    const l = writtenLayout({ op: 'div', operands: [95, 12] });
    expect(l.result).toBe('7 R 11');
    expect(readResult(l)).toBe('7 R 11');
    structure(l);
  });
});

describe('Schriftlich rechnen: validateWrittenTask', () => {
  const bad = (t: Parameters<typeof validateWrittenTask>[0]) => validateWrittenTask(t);
  it('gültige Aufgaben', () => {
    expect(bad({ op: 'add', operands: [1, 2] })).toBeNull();
    expect(bad({ op: 'sub', operands: [5, 5], method: 'ergaenzen-erweitern' })).toBeNull();
    expect(bad({ op: 'mul', operands: [999999, 999] })).toBeNull();
    expect(bad({ op: 'div', operands: [9999999, 99] })).toBeNull();
  });
  it('ungültige Aufgaben', () => {
    expect(bad({ op: 'sub', operands: [3, 5] })).toMatch(/negativ/);
    expect(bad({ op: 'div', operands: [5, 0] })).toMatch(/0/);
    expect(bad({ op: 'div', operands: [5, 100] })).toMatch(/zweistellig/);
    expect(bad({ op: 'div', operands: [12345678, 3] })).toMatch(/Stellen/);
    expect(bad({ op: 'mul', operands: [1234567, 3] })).toMatch(/sechs/);
    expect(bad({ op: 'mul', operands: [3, 1234] })).toMatch(/drei/);
    expect(bad({ op: 'add', operands: [1] })).toMatch(/zwei bis vier/);
    expect(bad({ op: 'add', operands: [1, 2, 3, 4, 5] })).toMatch(/zwei bis vier/);
    expect(bad({ op: 'add', operands: [1.5, 2] })).toMatch(/ganze/);
    expect(bad({ op: 'add', operands: [-1, 2] })).toMatch(/ganze/);
    expect(bad({ op: 'sub', operands: [5, 2], method: 'x' as SubtractionMethod })).toMatch(/Subtraktionsverfahren/);
    expect(bad({ op: 'pow' as WrittenOp, operands: [1, 2] })).toMatch(/Rechenart/);
    expect(() => writtenLayout({ op: 'div', operands: [1, 0] })).toThrow(/0/);
  });
});

describe('Schriftlich rechnen: Zufallsaufgaben (fester Seed)', () => {
  const N = 500;
  const check = (op: WrittenOp, o: number[], method?: SubtractionMethod) => {
    const l = writtenLayout({ op, operands: o, ...(method ? { method } : {}) });
    expect(l.result).toBe(expectedResult(op, o));
    expect(readResult(l)).toBe(l.result);
    structure(l);
  };

  it('Addition', () => {
    const r = rng(1);
    for (let i = 0; i < N; i++) {
      const n = 2 + Math.floor(r() * 3);
      check('add', Array.from({ length: n }, () => randNum(r, 6)));
    }
  });

  for (const method of SUBTRACTION_METHODS) {
    it(`Subtraktion ${method}`, () => {
      const r = rng(2 + SUBTRACTION_METHODS.indexOf(method));
      for (let i = 0; i < N; i++) {
        const a = randNum(r, 7);
        const b = randNum(r, 7);
        check('sub', [Math.max(a, b), Math.min(a, b)], method);
      }
    });
  }

  it('Multiplikation', () => {
    const r = rng(10);
    for (let i = 0; i < N; i++) check('mul', [randNum(r, 6), randNum(r, 3)]);
  });

  it('Division', () => {
    const r = rng(11);
    for (let i = 0; i < N; i++) check('div', [randNum(r, 7), 1 + Math.floor(r() * 99)]);
  });
});
