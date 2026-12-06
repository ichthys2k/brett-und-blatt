/**
 * VR-App: Antwort tippen (#1129) mit Ziffernblock, Formeln als Klartext auf den Schildern.
 * Geprüft wird, dass die Eingabe in Quiz-Hülle, Schatzleiter und Wissensrad erscheint, den erlaubten Zug baut und der Server ihn annimmt.
 */
import { describe, expect, it } from 'vitest';
import type { AnyGameModule, ChoiceItem } from '../packages/engine/src';
import { encodeLearnOption, resolveOptions } from '../packages/engine/src';
import { sampleLearnOptions } from '../packages/engine/src/testing';
import type { GameMessage } from '../packages/online/src';
import { onlineGames } from '../apps/server/src/games';
import { hiddenMoveIndexes, inputPlan, listedMoveIndexes } from '../apps/xr/src/scene/input-spec';
import { MATH_PAD_ROWS, pressMathKey, pressSignKey, SIGN_PAD_ROW, TYPED_MAX, wrapText } from '../apps/xr/src/scene/math-pad';
import { plainMath, texToPlain } from '../apps/xr/src/scene/math-plain';

describe('VR: Formeln als Klartext', () => {
  it('Brüche, Potenzen, Wurzeln und Zeichen', () => {
    expect(plainMath('Wie viel ist \\(\\frac{3}{4}\\) von 20?')).toBe('Wie viel ist 3/4 von 20?');
    expect(texToPlain('\\frac{1}{2} + \\frac{1}{3}')).toBe('1/2 + 1/3');
    expect(texToPlain('\\frac{a+b}{2}')).toBe('(a+b)/2');
    expect(texToPlain('x^2 + y^{10}')).toBe('x² + y¹⁰');
    expect(texToPlain('x^{a+b}')).toBe('x^(a+b)');
    expect(texToPlain('3 \\cdot 4 \\times 5 \\div 2')).toBe('3 · 4 × 5 : 2');
    expect(texToPlain('\\sqrt{16} = 4')).toBe('√16 = 4');
    expect(texToPlain('25\\,\\%')).toBe('25 %');
    expect(texToPlain('\\left( \\frac{1}{2} \\right)')).toBe('( 1/2 )');
    expect(texToPlain('\\frac{\\frac{1}{2}}{3}')).toBe('(1/2)/3');
  });
  it('Text ohne Formel bleibt, HTML und Umbrüche verschwinden', () => {
    expect(plainMath('Zwei Wörter')).toBe('Zwei Wörter');
    expect(plainMath('<b>Fett</b><br>und &nbsp;Leer')).toBe('Fett und Leer');
  });
  it('kaputte Formeln werfen nicht', () => {
    for (const bad of ['\\frac{1}', '\\frac', '{{', '^', '\\', 'a_{', '\\sqrt']) expect(() => texToPlain(bad), bad).not.toThrow();
  });
});

describe('VR: Zeilenumbruch auf dem Schild', () => {
  it('bricht an Wortgrenzen, verliert nichts und kennt lange Wörter', () => {
    const text = 'Welche Person aus dem Neuen Testament zeigen diese Emojis? (z. B. 3/4, 0,75 oder 75 %)';
    const lines = wrapText(text, 30);
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) expect([...l].length).toBeLessThanOrEqual(30);
    expect(lines.join(' ')).toBe(text);
    expect(wrapText('Donaudampfschifffahrtsgesellschaft ist', 10)).toEqual(['Donaudampfschifffahrtsgesellschaft', 'ist']);
    expect(wrapText('   ')).toEqual(['']);
    expect(wrapText('kurz')).toEqual(['kurz']);
  });
});

describe('VR: Ziffernblock', () => {
  it('hängt Ziffern und Zeichen an, löscht, kennt Leerzeichen und Obergrenze', () => {
    let t = '';
    for (const k of ['1', 'Leer', '1', '/', '2']) t = pressMathKey(t, k);
    expect(t).toBe('1 1/2');
    expect(pressMathKey(t, '⌫')).toBe('1 1/');
    expect(pressMathKey('', 'Leer')).toBe('');
    expect(pressMathKey('3 ', 'Leer')).toBe('3 ');
    expect(pressMathKey('a', 'x')).toBe('a');
    expect(pressMathKey('9'.repeat(TYPED_MAX), '1')).toHaveLength(TYPED_MAX);
  });
  it('bietet alle Zeichen, die checkTypedAnswer liest', () => {
    const keys = MATH_PAD_ROWS.flat();
    for (const k of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '/', ',', '%', '−', 'Leer', '⌫']) expect(keys).toContain(k);
  });
});

describe('VR: Zeichen-Ziffernblock (#1392)', () => {
  it('ein Zeichen ersetzt die Eingabe statt sie zu verlängern, ⌫ löscht', () => {
    expect(pressSignKey('', '<')).toBe('<');
    expect(pressSignKey('<', '=')).toBe('=');
    expect(pressSignKey('>', '⌫')).toBe('');
    expect(pressSignKey('<', 'x')).toBe('<');
  });
  it('kennt genau die drei Vergleichszeichen und Löschen', () => {
    expect(SIGN_PAD_ROW).toEqual(['<', '=', '>', '⌫']);
  });
});

const GAMES = ['treasure-ladder', 'knowledge-wheel', 'quiz-tic-tac-toe', 'quiz-four-in-a-row', 'quiz-battleship'];

describe('VR: Antwort tippen im Spiel', () => {
  for (const id of GAMES) {
    it(`${id}: Eingabe erscheint, Zug ist erlaubt, Beispielzug steht nicht in der Leiste`, () => {
      const module = onlineGames.find((m) => m.info.id === id) as AnyGameModule;
      // Die Schatzleiter bietet das Tippen nur allein an; die Quiz-Hülle braucht Lernstoff.
      const seats = id === 'treasure-ladder' ? 1 : Math.max(2, module.info.players.min);
      let state = module.setup(seats, resolveOptions(module, sampleLearnOptions('choice', 12, { antworten: 'tippen' })), `tippen-${id}`);
      let seen = 0;
      for (let step = 0; step < 60 && !module.result(state) && seen < 3; step++) {
        const seat = module.currentPlayers(state).find((a): a is number => a !== 'system' && module.legalMoves(state, a).length > 0);
        if (seat === undefined) break;
        const legalMoves = module.legalMoves(state, seat) as Record<string, unknown>[];
        const message = { gameId: id, yourSeat: seat, seats: Array.from({ length: seats }, (_, i) => ({ name: `P${i + 1}` })), view: module.playerView(state, seat), legalMoves, result: null } as unknown as GameMessage;
        const plan = inputPlan(message);
        if (plan) {
          expect(plan.spec.kind).toBe('text');
          if (plan.spec.kind !== 'text') return;
          expect(plan.spec.pad).toBe('math');
          expect(plan.spec.prompt).not.toMatch(/\\\(|\\\[|<[a-z]/);
          const move = plan.spec.make('3/4', 0);
          expect(module.isLegal?.(state, seat, move), JSON.stringify(move)).toBe(true);
          expect(plan.hide.length).toBeGreaterThan(0);
          for (const i of listedMoveIndexes(message)) expect(plan.hide).not.toContain(legalMoves[i]!.type);
          expect(hiddenMoveIndexes(message).size).toBeGreaterThan(0);
          // Der Server nimmt den Zug an, auch wenn er falsch ist.
          expect(() => module.applyMove(state, seat, move)).not.toThrow();
          seen++;
        }
        state = module.applyMove(state, seat, legalMoves[0]).state;
      }
      expect(seen, `${id}: keine Tipp-Eingabe gesehen`).toBeGreaterThan(0);
    });
  }

  it('ohne Option „tippen“ gibt es keine Eingabe (Auswahl bleibt)', () => {
    for (const id of GAMES) {
      const module = onlineGames.find((m) => m.info.id === id) as AnyGameModule;
      const seats = id === 'treasure-ladder' ? 1 : Math.max(2, module.info.players.min);
      const state = module.setup(seats, resolveOptions(module, sampleLearnOptions('choice', 12)), `wahl-${id}`);
      const seat = module.currentPlayers(state).find((a): a is number => a !== 'system')!;
      const message = { gameId: id, yourSeat: seat, seats: [], view: module.playerView(state, seat), legalMoves: module.legalMoves(state, seat), result: null } as unknown as GameMessage;
      expect(inputPlan(message), id).toBeNull();
    }
  });

  it('Formeln in der Frage erscheinen als Klartext', () => {
    const message = {
      gameId: 'quiz-tic-tac-toe',
      yourSeat: 0,
      seats: [],
      view: { inner: {}, quiz: { current: [{ question: 'Rechne \\(\\frac{1}{2}+\\frac{1}{4}\\).', options: [], correct: -1 }, null] } },
      legalMoves: [{ type: 'quizTyped', text: '?' }],
      result: null,
    } as unknown as GameMessage;
    const plan = inputPlan(message)!;
    expect(plan.spec.kind === 'text' && plan.spec.prompt).toContain('Rechne 1/2+1/4.');
    expect(plan.spec.kind === 'text' && plan.spec.make('3/4', 0)).toEqual({ type: 'quizTyped', text: '3/4' });
    expect(inputPlan({ ...message, yourSeat: 1 } as GameMessage)).toBeNull();
  });

  it('Vergleichsaufgaben (Format `zeichen`, #1392) bekommen den Zeichen-Ziffernblock', () => {
    const message = {
      gameId: 'quiz-tic-tac-toe',
      yourSeat: 0,
      seats: [],
      view: { inner: {}, quiz: { current: [{ question: 'Vergleiche: 3 _ 5', options: [], correct: -1, signs: true }, null] } },
      legalMoves: [{ type: 'quizTyped', text: '?' }],
      result: null,
    } as unknown as GameMessage;
    const plan = inputPlan(message)!;
    expect(plan.spec.kind === 'text' && plan.spec.pad).toBe('sign');
    expect(plan.spec.kind === 'text' && plan.spec.make('<', 0)).toEqual({ type: 'quizTyped', text: '<' });
  });

  it('quiz-tic-tac-toe mit echten Vergleichsaufgaben: Eingabe nutzt den Zeichen-Ziffernblock', () => {
    const module = onlineGames.find((m) => m.info.id === 'quiz-tic-tac-toe') as AnyGameModule;
    const comparisons: ChoiceItem[] = (['<', '=', '>', '<'] as const).map((sign, i) => ({
      kind: 'choice',
      id: `z-${i}`,
      question: `Vergleiche: ${i} _ ${i + 1}`,
      correct: sign,
      wrong: (['<', '=', '>'] as const).filter((s) => s !== sign),
    }));
    const options = resolveOptions(module, { lern: encodeLearnOption({ name: 'Vergleichen', kind: 'choice', items: comparisons }), antworten: 'tippen' });
    const state = module.setup(2, options, 'vr-zeichen');
    const seat = module.currentPlayers(state).find((a): a is number => a !== 'system')!;
    const message = { gameId: 'quiz-tic-tac-toe', yourSeat: seat, seats: [], view: module.playerView(state, seat), legalMoves: module.legalMoves(state, seat), result: null } as unknown as GameMessage;
    const plan = inputPlan(message)!;
    expect(plan.spec.kind === 'text' && plan.spec.pad).toBe('sign');
  });

  it('die Lösung steht weder im Schild noch in der Eingabe', () => {
    const module = onlineGames.find((m) => m.info.id === 'treasure-ladder') as AnyGameModule;
    const state = module.setup(1, resolveOptions(module, { antworten: 'tippen' }), 'geheim') as { question: { options: string[]; correct: number } };
    const seat = module.currentPlayers(state)[0] as number;
    const message = { gameId: 'treasure-ladder', yourSeat: seat, seats: [], view: module.playerView(state, seat), legalMoves: module.legalMoves(state, seat), result: null } as unknown as GameMessage;
    const plan = inputPlan(message)!;
    expect(JSON.stringify(plan.spec.kind === 'text' ? plan.spec.prompt : '')).not.toContain(state.question.options[state.question.correct]!);
  });
});
