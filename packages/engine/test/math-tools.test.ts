import { describe, expect, it } from 'vitest';
import { answerToolError, answerToolHasRemainder, answerToolResult, checkTypedAnswer, compileTemplate, nearbyAnswers, trapAnswers, decodeLearnOption, encodeLearnOption, learnItemsOf, contentPackCollection, readContentPack, learnPackFromText, learnPackToText, BUB_TASK_FIELDS, instantiateMany, parseAnswerTool, Rng, taskInstances, templateProblem, type ChoiceItem, type TaskItem, type WrittenAnswerTool } from '../src';

/* Antwort-Werkzeuge (#1775): Feld „Werkzeug“ der Aufgabenvorlage, Lesen, Ergebnis, Durchreichen. */

const MINUS: TaskItem = { kind: 'task', id: 'w1', prompt: '{a} − {b}', variables: 'b: 100..400; a: 401..999', solution: 'a - b', tool: 'schriftlich(minus; a; b)' };

describe('parseAnswerTool', () => {
  it('liest die vier Rechenarten', () => {
    expect(parseAnswerTool('schriftlich(plus; 12; 30; 4)')).toEqual({ kind: 'schriftlich', task: { op: 'add', operands: [12, 30, 4] } });
    expect(parseAnswerTool('schriftlich(minus; 532; 278)')).toEqual({ kind: 'schriftlich', task: { op: 'sub', operands: [532, 278] } });
    expect((parseAnswerTool('schriftlich(mal; 352; 23)') as WrittenAnswerTool).task.op).toBe('mul');
    expect(parseAnswerTool('Schriftlich(geteilt; 844; 8)')?.task).toEqual({ op: 'div', operands: [844, 8] });
  });

  it('lehnt Unbekanntes und Ungültiges ab', () => {
    for (const bad of ['', 'zauber(plus; 1; 2)', 'schriftlich(hoch; 2; 3)', 'schriftlich(plus; 1)', 'schriftlich(minus; 3; 5)', 'schriftlich(geteilt; 8; 0)', 'schriftlich(plus; a; 2)', 'schriftlich(plus; 1,23456; 2)', 'schriftlich(plus; 1,; 2)', 'schriftlich(plus; -1; 2)', 'schriftlich(geteilt-dezimal; 1; 3)', 'schriftlich(minus; 1,5; 2)', 'schriftlich(plus; 1; 2', 'x'.repeat(300)]) {
      expect(parseAnswerTool(bad), bad).toBeNull();
      expect(answerToolError(bad), bad).not.toBeNull();
    }
    expect(answerToolError('schriftlich(minus; 532; 278)')).toBeNull();
  });
});

describe('answerToolResult', () => {
  it('liefert das Ergebnis des Verfahrens', () => {
    expect(answerToolResult(parseAnswerTool('schriftlich(minus; 532; 278)')!)).toBe('254');
    expect(answerToolResult(parseAnswerTool('schriftlich(plus; 12; 30; 4)')!)).toBe('46');
    expect(answerToolResult(parseAnswerTool('schriftlich(mal; 352; 23)')!)).toBe('8096');
    const rest = parseAnswerTool('schriftlich(geteilt; 844; 8)')!;
    expect(answerToolResult(rest)).toBe('105 R 4');
    expect(answerToolHasRemainder(rest)).toBe(true);
    expect(answerToolHasRemainder(parseAnswerTool('schriftlich(geteilt; 840; 8)')!)).toBe(false);
  });
});

describe('Vorlage mit Werkzeug', () => {
  it('setzt die Zahlen ein, und das Ergebnis des Werkzeugs ist die Lösung', () => {
    const tasks = instantiateMany(compileTemplate(MINUS), Rng.fromSeed('t', 'a'), 30);
    expect(tasks.length).toBe(30);
    for (const task of tasks) {
      expect(task.tool).toMatch(/^schriftlich\(minus; \d+; \d+\)$/);
      expect(checkTypedAnswer(answerToolResult(parseAnswerTool(task.tool!)!), task.answer)).toBe(true);
    }
  });

  it('verwirft Belegungen, die sich nicht schriftlich rechnen lassen', () => {
    // a kann kleiner als b sein: solche Belegungen fallen weg, es bleiben nur gültige Aufgaben.
    const mixed: TaskItem = { ...MINUS, variables: 'a: 1..20; b: 1..20', solution: 'a - b' };
    const tasks = instantiateMany(compileTemplate(mixed), Rng.fromSeed('t', 'b'), 30);
    expect(tasks.every((t) => parseAnswerTool(t.tool!) !== null)).toBe(true);
  });

  it('meldet Fehler im Feld auf Deutsch', () => {
    expect(templateProblem({ ...MINUS, tool: 'schriftlich(minus; a)' }, Rng.fromSeed('t', 'c'))).toMatch(/Zahlen/);
    expect(templateProblem({ ...MINUS, tool: 'schriftlich(hoch; a; b)' }, Rng.fromSeed('t', 'c'))).toMatch(/plus, minus, mal, geteilt oder geteilt-dezimal/);
    expect(templateProblem({ ...MINUS, tool: 'zauber(plus; a; b)' }, Rng.fromSeed('t', 'c'))).toMatch(/gibt es nicht/);
    expect(templateProblem({ ...MINUS, tool: 'schriftlich(minus; a; q)' }, Rng.fromSeed('t', 'c'))).toMatch(/unbekannte Variable/);
    expect(templateProblem({ ...MINUS, tool: '' }, Rng.fromSeed('t', 'c'))).toBeNull();
    expect(templateProblem(MINUS, Rng.fromSeed('t', 'c'))).toBeNull();
  });

  it('ohne Werkzeug tragen die Aufgaben keins', () => {
    const { tool: _tool, ...plain } = MINUS;
    expect(instantiateMany(compileTemplate(plain), Rng.fromSeed('t', 'd'), 5).every((t) => t.tool === undefined)).toBe(true);
  });
});

describe('Werkzeug durch die Lernschicht', () => {
  it('taskInstances trägt das Werkzeug, die Option `lern` reicht es durch und prüft es', () => {
    const instances = taskInstances(MINUS, Rng.fromSeed('t', 'e'));
    expect(instances.every((i) => i.task.tool?.startsWith('schriftlich(minus;'))).toBe(true);
    const item: ChoiceItem = { kind: 'choice', id: 'c1', question: '532 − 278', correct: '254', wrong: ['244', '264', '354'], tool: 'schriftlich(minus; 532; 278)' };
    const decoded = decodeLearnOption(encodeLearnOption({ name: 'x', kind: 'choice', items: [item] }));
    expect((decoded!.items[0] as ChoiceItem).tool).toBe('schriftlich(minus; 532; 278)');
    // Ein unbrauchbares Werkzeug fällt weg, die Frage bleibt.
    const bad = decodeLearnOption(encodeLearnOption({ name: 'x', kind: 'choice', items: [{ ...item, tool: 'schriftlich(minus; 3; 5)' }] }));
    expect((bad!.items[0] as ChoiceItem).tool).toBeUndefined();
    expect(bad!.items[0]!.id).toBe('c1');
  });
});

describe('Feld „Werkzeug“ in Inhaltsdateien', () => {
  const row = (guid: string, tool: string) => ({ guid, fields: BUB_TASK_FIELDS.map((name) => ({ Vorlage: '{a} − {b}', Variablen: 'b: 100..400<br>a: 401..999', Lösung: 'a - b', Werkzeug: tool })[name as 'Vorlage'] ?? '') });
  const data = (tool: string) => ({ notetype: 'Brett & Blatt: Aufgabenvorlage', deck: 'Test', meta: {}, rows: [row('bub:test:1', tool)] });

  it('ohne Werkzeug bleibt die Spalte weg (ältere Dateien bleiben unverändert), mit Werkzeug steht sie am Ende', () => {
    const plain = learnPackToText(data(''));
    expect(plain.split('\n').find((l) => l.startsWith('#columns'))).not.toContain('Werkzeug');
    expect(learnPackToText(learnPackFromText(plain))).toBe(plain);
    const withTool = learnPackToText(data('schriftlich(minus; a; b)'));
    expect(withTool.split('\n').find((l) => l.startsWith('#columns'))).toMatch(/Beispiel-Bild\tWerkzeug$/);
    expect(learnPackToText(learnPackFromText(withTool))).toBe(withTool);
  });

  it('die Lernschicht liest das Werkzeug als Feld der Aufgabenvorlage und prüft es', () => {
    const items = learnItemsOf(contentPackCollection(readContentPack(learnPackToText(data('schriftlich(minus; a; b)')))));
    expect((items[0] as TaskItem).tool).toBe('schriftlich(minus; a; b)');
    expect(items[0]!.kind).toBe('task');
    // Ein ungültiges Werkzeug macht die Vorlage unbrauchbar (wie ein ungültiges Bild).
    expect(learnItemsOf(contentPackCollection(readContentPack(learnPackToText(data('schriftlich(hoch; a; b)')))))).toEqual([]);
  });
});

describe('Division mit Rest (Format rest, #1776)', () => {
  const DIV: TaskItem = {
    kind: 'task',
    prompt: 'Rechne {a} : {d}.',
    variables: 'd: 3..9; q: 100..400; r: 0..8; a = q * d + r',
    solution: 'q; r',
    format: 'rest',
    conditions: 'r < d',
    errors: 'rest-vergessen = q',
    tool: 'schriftlich(geteilt; a; d)',
  } as unknown as TaskItem;

  it('liefert „q R r“, ohne Rest nur „q“, und das Werkzeug stimmt damit überein', () => {
    const tasks = instantiateMany(compileTemplate(DIV), Rng.fromSeed('t', 'rest'), 60);
    expect(tasks.some((t) => / R /.test(t.answer))).toBe(true);
    expect(tasks.some((t) => !/ R /.test(t.answer))).toBe(true);
    for (const task of tasks) {
      expect(checkTypedAnswer(answerToolResult(parseAnswerTool(task.tool!)!), task.answer)).toBe(true);
      expect(task.answer).toMatch(/^\d+( R \d+)?$/);
    }
  });

  it('verlangt zwei Ausdrücke', () => {
    expect(templateProblem({ ...DIV, solution: 'q' }, Rng.fromSeed('t', 'c'))).toMatch(/Quotient; Rest/);
  });

  it('akzeptiert die üblichen Schreibweisen', () => {
    for (const ok of ['105 R 4', '105 R4', '105 Rest 4', '105 r 4', '105r4', ' 105  R  4 ']) expect(checkTypedAnswer(ok, '105 R 4'), ok).toBe(true);
    for (const bad of ['105', '105 R 5', '104 R 4', 'R 4', '4 R 105', '105,4']) expect(checkTypedAnswer(bad, '105 R 4'), bad).toBe(false);
    expect(checkTypedAnswer('105', '105')).toBe(true);
    expect(checkTypedAnswer('105 R 0', '105')).toBe(true);
    expect(checkTypedAnswer('105 R 1', '105')).toBe(false);
  });

  it('bietet Falschantworten im Format der Lösung', () => {
    const t = compileTemplate(DIV);
    const task = instantiateMany(t, Rng.fromSeed('t', 'near'), 40).find((x) => / R /.test(x.answer))!;
    const near = nearbyAnswers(task.value, task.format, Rng.fromSeed('t', 'n2'), 3, undefined, task.remainder);
    expect(near).toHaveLength(3);
    for (const w of near) {
      expect(w).toMatch(/^\d+( R \d+)?$/);
      expect(w).not.toBe(task.answer);
      expect(checkTypedAnswer(w, task.answer)).toBe(false);
    }
    for (const trap of trapAnswers(t, task)) expect(trap.text).not.toBe(task.answer);
  });
});

describe('Stellenwert-Material (#1778)', () => {
  it('liest „legen“ und „buendeln“ samt Spalten und Startzustand', () => {
    expect(parseAnswerTool('stellenwert(legen; 347)')).toEqual({ kind: 'stellenwert', task: { mode: 'legen', columns: 3, start: [0, 0, 0], value: 347 } });
    expect(parseAnswerTool('stellenwert(legen; 7)')?.task).toMatchObject({ columns: 2, value: 7 });
    expect(parseAnswerTool('Stellenwert(legen; 4705)')?.task).toMatchObject({ columns: 4 });
    // T; H; Z; E → Einer zuerst im Zustand
    expect(parseAnswerTool('stellenwert(buendeln; 0; 0; 3; 14)')).toEqual({ kind: 'stellenwert', task: { mode: 'buendeln', columns: 2, start: [14, 3], value: 44 } });
    expect(parseAnswerTool('stellenwert(buendeln; 0; 2; 13; 15)')?.task).toMatchObject({ columns: 3, start: [15, 13, 2], value: 345 });
  });

  it('die Antwort ist die dargestellte Zahl', () => {
    expect(answerToolResult(parseAnswerTool('stellenwert(legen; 347)')!)).toBe('347');
    expect(answerToolResult(parseAnswerTool('stellenwert(buendeln; 0; 0; 3; 14)')!)).toBe('44');
  });

  it('lehnt Ungültiges mit deutscher Meldung ab', () => {
    const bad: [string, RegExp][] = [
      ['stellenwert(legen; 0)', /1 bis 9999/],
      ['stellenwert(legen; 10000)', /1 bis 9999/],
      ['stellenwert(legen; 3; 4)', /genau 1/],
      ['stellenwert(buendeln; 0; 0; 3; 4)', /nichts zu bündeln/],
      ['stellenwert(buendeln; 0; 0; 3)', /genau 4/],
      ['stellenwert(buendeln; 0; 0; 3; 41)', /0 bis 40/],
      ['stellenwert(buendeln; 12; 0; 0; 0)', /1 bis 9999|Spalte/],
      ['stellenwert(zaubern; 5)', /legen oder buendeln/],
      ['stellenwert(legen; a)', /ganze Zahlen/],
    ];
    for (const [spec, message] of bad) {
      expect(parseAnswerTool(spec), spec).toBeNull();
      expect(answerToolError(spec), spec).toMatch(message);
    }
  });

  it('Vorlage mit Werkzeug: Beispielaufgaben tragen den Aufruf, Ergebnis stimmt mit der Lösung', () => {
    const item: TaskItem = { kind: 'task', id: 's1', prompt: '{z} Zehner, {e} Einer: Welche Zahl?', variables: 'z: 2..8; e: 11..19', solution: '10 * z + e', tool: 'stellenwert(buendeln; 0; 0; z; e)' };
    const tasks = instantiateMany(compileTemplate(item), Rng.fromSeed('t', 'sw'), 25);
    expect(tasks).toHaveLength(25);
    for (const task of tasks) {
      expect(task.tool).toMatch(/^stellenwert\(buendeln; 0; 0; \d+; \d+\)$/);
      expect(checkTypedAnswer(answerToolResult(parseAnswerTool(task.tool!)!), task.answer)).toBe(true);
    }
    // Ohne etwas zu bündeln wird die Belegung verworfen.
    const nothing: TaskItem = { ...item, variables: 'z: 2..8; e: 1..9' };
    expect(instantiateMany(compileTemplate(nothing), Rng.fromSeed('t', 'sw2'), 5)).toEqual([]);
  });
});

describe('Zahlenstrahl (#1778)', () => {
  it('liest „einordnen“ (mit und ohne Raster) und „runden“', () => {
    expect(parseAnswerTool('zahlenstrahl(einordnen; 0; 100; 10; 70)')?.task).toEqual({ mode: 'einordnen', from: 0, to: 100, step: 10, raster: 10, number: 70 });
    expect(parseAnswerTool('zahlenstrahl(einordnen; 0; 100; 10; 73; 1)')?.task).toMatchObject({ raster: 1, number: 73 });
    expect(parseAnswerTool('zahlenstrahl(runden; 300; 400; 10; 347)')?.task).toEqual({ mode: 'runden', from: 300, to: 400, step: 10, raster: 10, number: 347 });
  });

  it('die Antwort: beim Einordnen die Zahl, beim Runden die nächste Marke (ab der Mitte auf)', () => {
    expect(answerToolResult(parseAnswerTool('zahlenstrahl(einordnen; 0; 100; 10; 70)')!)).toBe('70');
    expect(answerToolResult(parseAnswerTool('zahlenstrahl(runden; 300; 400; 10; 347)')!)).toBe('350');
    expect(answerToolResult(parseAnswerTool('zahlenstrahl(runden; 300; 400; 10; 344)')!)).toBe('340');
    expect(answerToolResult(parseAnswerTool('zahlenstrahl(runden; 300; 400; 10; 345)')!)).toBe('350');
    expect(answerToolResult(parseAnswerTool('zahlenstrahl(runden; 0; 1000; 100; 640)')!)).toBe('600');
    expect(answerToolResult(parseAnswerTool('zahlenstrahl(runden; 0; 100000; 10000; 85999)')!)).toBe('90000');
  });

  it('lehnt Ungültiges mit deutscher Meldung ab', () => {
    const bad: [string, RegExp][] = [
      ['zahlenstrahl(einordnen; 100; 0; 10; 50)', /größer/],
      ['zahlenstrahl(einordnen; 0; 100; 30; 50)', /aufgehen/],
      ['zahlenstrahl(einordnen; 0; 1000; 10; 50)', /höchstens 20/],
      ['zahlenstrahl(einordnen; 0; 100; 10; 150)', /nicht auf dem Zahlenstrahl/],
      ['zahlenstrahl(einordnen; 0; 100; 10; 55)', /Rasterstellen/],
      ['zahlenstrahl(einordnen; 0; 100; 10; 50; 3)', /Schritt des Markers/],
      ['zahlenstrahl(runden; 5; 105; 10; 50)', /Marken/],
      ['zahlenstrahl(runden; 0; 100; 10; 50; 1)', /genau 4/],
      ['zahlenstrahl(springen; 0; 100; 10; 50)', /einordnen oder runden/],
      ['zahlenstrahl(einordnen; 0; 100; 10)', /4 bis 5/],
    ];
    for (const [spec, message] of bad) {
      expect(parseAnswerTool(spec), spec).toBeNull();
      expect(answerToolError(spec), spec).toMatch(message);
    }
  });

  it('Vorlage mit Werkzeug: Runden auf Zehner liefert dieselbe Lösung wie die Vorlage', () => {
    const item: TaskItem = { kind: 'task', id: 'z1', prompt: 'Runde {a} auf Zehner.', variables: 'h: 1..8; e: 1..9; z: 0..9; a = 100 * h + 10 * z + e', solution: 'rund(a / 10; 0) * 10', tool: 'zahlenstrahl(runden; 100 * h; 100 * h + 100; 10; a)' };
    const tasks = instantiateMany(compileTemplate(item), Rng.fromSeed('t', 'zs'), 40);
    expect(tasks).toHaveLength(40);
    for (const task of tasks) expect(checkTypedAnswer(answerToolResult(parseAnswerTool(task.tool!)!), task.answer), task.tool).toBe(true);
  });
});
