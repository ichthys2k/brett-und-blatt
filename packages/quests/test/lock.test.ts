import { describe, expect, it } from 'vitest';
import {
  CHAIN_MAX_ENCODED,
  answerHash,
  answerTask,
  applyQuestEvent,
  blankCode,
  chainContractChecks,
  chainDone,
  chainProblem,
  checkCode,
  checkTaskAnswer,
  decodeChain,
  emptyQuestState,
  emptyRun,
  encodeChain,
  knownParts,
  lockCode,
  normalizeAnswer,
  pressureWords,
  questContractChecks,
  sanitizeRun,
  sealChain,
  sealPart,
  solveTask,
  tryOpen,
  turnWheel,
  unsealPart,
  wrongCodeHint,
  type LockChain,
  type QuestDef,
} from '../src';

const chain = (): LockChain => ({
  id: 'r-test01',
  title: 'Die Schultür',
  text: 'Öffne zwei Schlösser.',
  author: { by: 'teacher', label: 'Frau Meier' },
  locks: [
    {
      kind: 'zahl',
      title: 'Das Zahlenschloss',
      tasks: [
        { prompt: 'Was ist 6 · 7?', answer: '42', part: '2' },
        { prompt: 'Was ist 100 − 91?', answer: '9', part: '9' },
        { prompt: 'Was ist 0,5 + 0,25?', answer: '0,75|3/4', part: '7' },
      ],
    },
    {
      kind: 'wort',
      title: 'Das Wortschloss',
      tasks: [
        { prompt: 'Wie heißt die Hauptstadt von Frankreich?', answer: 'Paris', part: 'A' },
        { prompt: 'Welches Tier bellt?', answer: 'Hund', part: 'B' },
        { prompt: 'Welche Farbe hat Gras?', answer: 'grün', part: 'C' },
      ],
    },
  ],
});

describe('Rädchen', () => {
  it('drehen umlaufend und bleiben in den Zeichen', () => {
    expect(turnWheel('zahl', '9', 1)).toBe('0');
    expect(turnWheel('zahl', '0', -1)).toBe('9');
    expect(turnWheel('wort', 'Z', 1)).toBe('A');
    expect(turnWheel('wort', 'A', -1)).toBe('Z');
    expect(turnWheel('zahl', 'x', 3)).toBe('3');
    expect(blankCode('zahl', 4)).toBe('0000');
    expect(blankCode('wort', 9)).toBe('AAAAAA');
  });
});

describe('Prüfsummen', () => {
  it('Antworten werden vor dem Vergleich vereinheitlicht', () => {
    expect(normalizeAnswer(' 0,50 ')).toBe('0.5');
    expect(normalizeAnswer('Paris ')).toBe('paris');
    expect(normalizeAnswer('1 000')).toBe('1000');
    expect(answerHash('0,5', 's')).toBe(answerHash('0.50', 's'));
    expect(answerHash('42', 'a')).not.toBe(answerHash('42', 'b'));
  });

  it('Versiegeln und Entsiegeln sind Umkehrungen', () => {
    for (const part of ['0', '7', 'A', 'Z']) {
      const hash = answerHash('42', 'x');
      expect(unsealPart(sealPart(part, hash), hash)).toBe(part);
    }
  });
});

describe('Aufgaben prüfen', () => {
  const c = chain();
  const task = c.locks[0]!.tasks[2]!;
  it('Klartext: alle gleichwertigen Antworten zählen, mit eigener Prüfung', () => {
    expect(checkTaskAnswer(task, '0,75', c.id)).toBe(true);
    expect(checkTaskAnswer(task, '3/4', c.id)).toBe(true);
    expect(checkTaskAnswer(task, '0,7', c.id)).toBe(false);
    expect(checkTaskAnswer(task, '', c.id)).toBe(false);
    expect(checkTaskAnswer(task, '1/2', c.id, (i, a) => i === '1/2' && a === '0,75')).toBe(true);
  });
  it('versiegelt: gleiches Verhalten, die Lösung steht nicht mehr da', () => {
    const sealed = sealChain(c).locks[0]!.tasks[2]!;
    expect(sealed.answer).toBeUndefined();
    expect(sealed.part).toBeUndefined();
    expect(solveTask(sealed, '0,75', c.id)).toBe('7');
    expect(solveTask(sealed, '3/4', c.id)).toBe('7');
    expect(solveTask(sealed, '0,76', c.id)).toBeNull();
    expect(solveTask(sealed, '0,75', 'anderes-salz')).toBeNull();
  });
});

describe('Code prüfen', () => {
  it('Klartext und Prüfsumme; Buchstaben ohne Rücksicht auf Groß und Klein', () => {
    const c = chain();
    expect(lockCode(c.locks[0]!)).toBe('297');
    expect(checkCode(c.locks[0]!, '297', c.id)).toBe(true);
    expect(checkCode(c.locks[0]!, '298', c.id)).toBe(false);
    const sealed = sealChain(c);
    expect(sealed.locks[0]!.code).toBeUndefined();
    expect(checkCode(sealed.locks[0]!, '297', c.id)).toBe(true);
    expect(checkCode(sealed.locks[1]!, 'abc', c.id)).toBe(true);
    expect(checkCode(sealed.locks[1]!, 'ABD', c.id)).toBe(false);
  });
  it('der Hinweis bei falschem Code ist freundlich und ohne Strafe', () => {
    for (const text of [wrongCodeHint(1, 3), wrongCodeHint(3, 3)]) {
      expect(pressureWords(text)).toEqual([]);
      expect(text).toMatch(/^Noch nicht/);
    }
  });
});

describe('Ablauf einer Kette', () => {
  it('Aufgaben lösen, Code einstellen, Schlösser der Reihe nach öffnen', () => {
    const c = sealChain(chain());
    let run = emptyRun();
    // Das zweite Schloss ist erst nach dem ersten zugänglich.
    expect(answerTask(c, run, 1, 0, 'Paris').part).toBeNull();
    const wrong = answerTask(c, run, 0, 0, '41');
    expect(wrong.part).toBeNull();
    expect(wrong.run).toBe(run);
    for (const [j, input] of ['42', '9', '0,75'].entries()) run = answerTask(c, run, 0, j, input).run;
    expect(knownParts(run, 0, 3)).toEqual(['2', '9', '7']);
    expect(tryOpen(c, run, '000').opened).toBe(false);
    expect(tryOpen(c, run, '000').run).toBe(run);
    run = tryOpen(c, run, '297').run;
    expect(run.opened).toBe(1);
    expect(chainDone(c, run)).toBe(false);
    for (const [j, input] of ['paris', 'Hund', 'Grün'].entries()) run = answerTask(c, run, 1, j, input).run;
    run = tryOpen(c, run, 'abc').run;
    expect(chainDone(c, run)).toBe(true);
  });

  it('gespeicherter Stand wird bereinigt, nichts Unmögliches bleibt', () => {
    const c = sealChain(chain());
    const run = sanitizeRun({ opened: 99, parts: { '0:0': '2', '0:9': '1', '7:0': '1', '1:0': '4', '1:1': 'B', x: 'Q' } }, c);
    expect(run.opened).toBe(2);
    expect(run.parts).toEqual({ '0:0': '2', '1:1': 'B' });
    expect(sanitizeRun('kaputt', c)).toEqual(emptyRun());
  });
});

describe('Teilen per Link', () => {
  it('Hin und zurück; im Link steht keine Lösung und kein Code', () => {
    const c = chain();
    const encoded = encodeChain(c)!;
    expect(encoded.startsWith('1~')).toBe(true);
    expect(encoded.length).toBeLessThan(CHAIN_MAX_ENCODED);
    const text = new TextDecoder().decode(Uint8Array.from(atob(encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0)));
    for (const secret of ['"42"', '0,75', 'Paris', 'Hund', 'grün', '297', 'ABC']) expect(text).not.toContain(secret);
    expect(text).toContain('Was ist 6');
    const back = decodeChain(encoded)!;
    expect(back.title).toBe(c.title);
    expect(back.author).toEqual(c.author);
    expect(back).toEqual(sealChain(c));
    // Die geöffnete Kette spielt sich wie das Original.
    let run = emptyRun();
    for (const [j, input] of ['42', '9', '3/4'].entries()) run = answerTask(back, run, 0, j, input).run;
    expect(tryOpen(back, run, '297').opened).toBe(true);
  });

  it('Ungültiges und Verändertes wird abgelehnt', () => {
    const encoded = encodeChain(chain())!;
    expect(decodeChain('')).toBeNull();
    expect(decodeChain('2~abc')).toBeNull();
    expect(decodeChain('1~!!!')).toBeNull();
    expect(decodeChain(`1~${btoa('{"i":"x"}')}`)).toBeNull();
    expect(decodeChain(encoded.slice(0, -8))).toBeNull();
    expect(decodeChain('1~' + 'a'.repeat(7000))).toBeNull();
    const bad = chain();
    bad.locks[0]!.tasks = bad.locks[0]!.tasks.slice(0, 2);
    expect(encodeChain(bad)).toBeNull();
    const game = chain();
    game.author = { by: 'game', label: 'x' };
    expect(decodeChain(encodeChain(game)!)).toBeNull();
  });
});

describe('Kette prüfen', () => {
  it('findet unbrauchbare Ketten und nennt den Grund freundlich', () => {
    expect(chainProblem(chain())).toBeNull();
    const mut = (f: (c: LockChain) => void) => {
      const c = chain();
      f(c);
      return chainProblem(c);
    };
    expect(mut((c) => (c.title = ''))).toMatch(/Titel/);
    expect(mut((c) => (c.id = 'Gross!'))).toMatch(/Kennung/);
    expect(mut((c) => (c.locks = []))).toMatch(/Schlösser/);
    expect(mut((c) => (c.locks[0]!.tasks[1]!.answer = ''))).toMatch(/Lösung/);
    expect(mut((c) => (c.locks[0]!.tasks[1]!.part = 'x'))).toMatch(/Ziffer/);
    expect(mut((c) => (c.locks[1]!.tasks[1]!.part = '5'))).toMatch(/Buchstabe/);
    expect(mut((c) => (c.locks[0]!.tasks[0]!.prompt = ''))).toMatch(/Aufgabe/);
    expect(mut((c) => (c.locks[0]!.tasks = c.locks[0]!.tasks.slice(0, 2)))).toMatch(/3 bis 6/);
  });

  it('Vertragsprüfungen für Ketten: gültig, eindeutig, ohne Druck', () => {
    for (const check of chainContractChecks([chain()])) check.run();
    const same = [chain(), chain()];
    expect(() => chainContractChecks(same)[0]!.run()).toThrow(/Doppelte/);
    const rushed = chain();
    rushed.locks[0]!.tasks[0]!.prompt = 'Die Zeit läuft! Was ist 6 · 7?';
    expect(() => chainContractChecks([rushed])[1]!.run()).toThrow(/Druckwort/);
  });
});

describe('Ereignis lockOpened in Quests', () => {
  const T = 1_800_000_000_000;
  const quest: QuestDef = {
    id: 'raetsel:test',
    title: 'Ein Rätsel',
    text: 'Öffne zwei Schlösser.',
    source: 'builtin',
    order: 'sequence',
    goals: [
      { id: 'a', text: 'Öffne Schloss 1', match: { kind: 'lockOpened', chainId: 'k', lock: 1 }, target: 1 },
      { id: 'b', text: 'Öffne Schloss 2', match: { kind: 'lockOpened', chainId: 'k', lock: 2 }, target: 1 },
    ],
  };
  it('zählt das richtige Schloss der richtigen Kette, in Reihenfolge, nie doppelt', () => {
    for (const check of questContractChecks([quest])) check.run();
    let state = emptyQuestState();
    state = applyQuestEvent(state, [quest], { kind: 'lockOpened', at: T, chainId: 'andere', lock: 1 }).state;
    expect(state.progress['raetsel:test']).toBeUndefined();
    state = applyQuestEvent(state, [quest], { kind: 'lockOpened', at: T, chainId: 'k', lock: 2 }).state;
    expect(state.progress['raetsel:test']?.b).toBeUndefined();
    state = applyQuestEvent(state, [quest], { kind: 'lockOpened', at: T, chainId: 'k', lock: 1 }).state;
    expect(state.progress['raetsel:test']?.a?.n).toBe(1);
    const last = applyQuestEvent(state, [quest], { kind: 'lockOpened', at: T + 1, chainId: 'k', lock: 2 });
    expect(last.completed).toEqual(['raetsel:test']);
    expect(applyQuestEvent(last.state, [quest], { kind: 'lockOpened', at: T + 2, chainId: 'k', lock: 2 }).completed).toEqual([]);
  });
});
