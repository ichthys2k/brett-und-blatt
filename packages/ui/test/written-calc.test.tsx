import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool, writtenLayout, type WrittenAnswerTool, type WrittenLayout } from '@brett-und-blatt/engine';
import { answerToolComponent, AnswerInput } from '../src';
import { WrittenCalc } from '../src/answerTools/written/WrittenCalc';
import {
  cellViews,
  checkAll,
  confirmKey,
  eraseKey,
  feedbackText,
  initialCalcState,
  isFinished,
  pressKey,
  selectCell,
  submitText,
  visibleCommas,
  visibleLines,
  writtenAnswer,
  type CalcState,
  type WrittenMode,
} from '../src/answerTools/written/writtenModel';

/* Schriftlich rechnen (#1776): Zustand und Zeichnung ohne Browser. Echte Tasten und Steuerkreuz prüft der Browsertest in der Entwicklung. */

const layoutOf = (spec: string, method?: Parameters<typeof writtenLayout>[0]['method']): WrittenLayout => {
  const tool = parseAnswerTool(spec) as WrittenAnswerTool;
  return writtenLayout(method ? { ...tool.task, method } : tool.task);
};

/** Tippt Zeichen nacheinander; eine Zeichenfolge wie „10“ sind zwei Tastendrücke. */
const type = (layout: WrittenLayout, mode: WrittenMode, state: CalcState, text: string): CalcState => [...text].reduce((s, k) => pressKey(layout, s, mode, k), state);

const SUB = 'schriftlich(minus; 325; 162)';

describe('Geführt', () => {
  const layout = layoutOf(SUB);

  it('füllt 325 − 162 mit richtigen Eingaben bis zur Antwort 163', () => {
    let s = initialCalcState(layout, 'guided');
    for (const input of ['3', '2', '10', '6', '1']) {
      expect(isFinished(layout, s, 'guided')).toBe(false);
      s = type(layout, 'guided', s, input);
      expect(s.feedback).toBeNull();
    }
    expect(isFinished(layout, s, 'guided')).toBe(true);
    expect(submitText(layout, s, 'guided')).toBe('163');
  });

  it('zeigt bei falscher Eingabe einen Hinweis zur Fehlerart und lässt es nochmal versuchen', () => {
    let s = type(layout, 'guided', initialCalcState(layout, 'guided'), '3');
    expect(s.step).toBe(1);
    s = type(layout, 'guided', s, '3'); // Entbündeln vergessen: die 3 bleibt stehen
    expect(s.step).toBe(1);
    expect(s.feedback).toMatchObject({ kind: 'wrong', error: 'entbuendelung-vergessen', cellId: layout.steps[1]!.cellId });
    expect(feedbackText(s.feedback!)).toMatch(/Entbündeln/);
    s = type(layout, 'guided', s, '2');
    expect(s.step).toBe(2);
    expect(s.feedback).toBeNull();
  });

  it('gibt bei unbekannter Fehlerart einen allgemeinen Hinweis und prüft mit OK auch kurze Eingaben', () => {
    let s = initialCalcState(layout, 'guided');
    s = type(layout, 'guided', s, '9');
    expect(s.feedback?.error).toBeUndefined();
    expect(feedbackText(s.feedback!)).toMatch(/noch einmal/);
    s = confirmKey(layout, s, 'guided'); // leer abschicken ist falsch, nicht fertig
    expect(s.step).toBe(0);
  });

  it('löscht mit Rücktaste und ignoriert andere Zeichen', () => {
    let s = type(layout, 'guided', initialCalcState(layout, 'guided'), '32'); // Schritt 2 erwartet „10“
    s = pressKey(layout, s, 'guided', '1');
    expect(s.entry).toBe('1');
    expect(pressKey(layout, s, 'guided', 'x')).toBe(s);
    expect(pressKey(layout, s, 'guided', 'Enter')).toBe(s);
    s = eraseKey(layout, s, 'guided');
    expect(s.entry).toBe('');
    expect(s.step).toBe(2);
    s = type(layout, 'guided', s, '10');
    expect(s.step).toBe(3);
  });

  it('rechnet 844 : 8 = 105 R 4 komplett geführt, mit R und Rest', () => {
    const div = layoutOf('schriftlich(geteilt; 844; 8)');
    let s = initialCalcState(div, 'guided');
    const inputs = div.steps.map((st) => st.expected);
    for (const input of inputs) s = type(div, 'guided', s, input);
    s = pressKey(div, initialCalcState(div, 'guided'), 'guided', 'r'); // Kleinbuchstabe zählt wie R (hier falsch, weil nicht erwartet)
    expect(s.feedback).not.toBeNull();
    s = initialCalcState(div, 'guided');
    for (const input of inputs) s = type(div, 'guided', s, input.toLowerCase());
    expect(isFinished(div, s, 'guided')).toBe(true);
    expect(submitText(div, s, 'guided')).toBe('105 R 4');
  });

  it('rechnet alle vier Rechenarten und beide Hauptverfahren der Subtraktion durch', () => {
    for (const [spec, method] of [
      ['schriftlich(plus; 4728; 396; 85)'],
      ['schriftlich(minus; 532; 278)', 'abziehen-entbuendeln'],
      ['schriftlich(minus; 532; 278)', 'ergaenzen-erweitern'],
      ['schriftlich(mal; 352; 23)'],
      ['schriftlich(geteilt; 849; 8)'],
    ] as const) {
      const l = layoutOf(spec, method);
      let s = initialCalcState(l, 'guided');
      for (const st of l.steps) s = type(l, 'guided', s, st.expected);
      expect(isFinished(l, s, 'guided'), `${spec} ${method ?? ''}`).toBe(true);
      expect(submitText(l, s, 'guided')).toBe(l.result);
    }
  });
});

describe('verborgene Lösungen', () => {
  const layout = layoutOf(SUB);
  const hidden = layout.steps.map((s) => s.cellId);

  it('stehen vor ihrem Schritt nicht in der Anzeige (Geführt)', () => {
    const views = cellViews(layout, initialCalcState(layout, 'guided'), 'guided');
    for (const v of views) {
      if (v.cell.given) expect(v.visible).toBe(true);
      else if (v.cell.id === hidden[0]) expect(v).toMatchObject({ visible: true, slot: true, text: '' });
      else expect(v.visible, v.cell.id).toBe(false);
    }
    const html = renderToStaticMarkup(<WrittenCalc spec={SUB} tool={parseAnswerTool(SUB)!} onSubmit={() => {}} autoFocus={false} />);
    for (const id of hidden.slice(1)) expect(html).not.toContain(`data-cell="${id}"`);
    // Die Ergebnis-Ziffern (1, 6, 3) tauchen in den Ergebnis-Kästchen nicht auf.
    expect(html).toMatch(new RegExp(`data-cell="${hidden[0]}"[^>]*>(<span[^>]*></span>)?</span>`));
  });

  it('erscheinen nach ihrem Schritt, durchgestrichene Ziffern und Striche mit dem richtigen Schritt', () => {
    let s = type(layout, 'guided', initialCalcState(layout, 'guided'), '3');
    expect(cellViews(layout, s, 'guided').find((v) => v.cell.id === hidden[0])).toMatchObject({ visible: true, text: '3', slot: false });
    expect(cellViews(layout, s, 'guided').some((v) => v.struck)).toBe(false);
    s = type(layout, 'guided', s, '2'); // Entbündeln: die 3 bei den Hundertern wird durchgestrichen
    expect(cellViews(layout, s, 'guided').filter((v) => v.struck).map((v) => v.cell.id)).toEqual(layout.steps[1]!.strikes);
    expect(visibleLines(layout, s, 'guided')).toHaveLength(1);
  });

  it('Zuschauen zeigt Schritt für Schritt samt Sprechtext, Zurück nimmt zurück', () => {
    let s = initialCalcState(layout, 'watch');
    expect(cellViews(layout, s, 'watch').filter((v) => !v.cell.given && v.visible)).toHaveLength(0);
    s = confirmKey(layout, s, 'watch');
    expect(cellViews(layout, s, 'watch').find((v) => v.cell.id === hidden[0])).toMatchObject({ visible: true, text: '3', current: true });
    for (let i = 0; i < 10; i++) s = confirmKey(layout, s, 'watch');
    expect(isFinished(layout, s, 'watch')).toBe(true);
    expect(submitText(layout, s, 'watch')).toBe('163');
  });

  it('Allein zeigt leere Kästchen und füllt sie nur mit dem, was das Kind schreibt', () => {
    const s = initialCalcState(layout, 'free');
    const views = cellViews(layout, s, 'free').filter((v) => !v.cell.given && !v.cell.auto);
    expect(views.every((v) => v.slot && v.text === '')).toBe(true);
    const html = renderToStaticMarkup(<WrittenCalc spec={SUB} tool={parseAnswerTool(SUB)!} onSubmit={() => {}} mode="free" autoFocus={false} />);
    expect(html).toContain('aria-label="Einer, Ergebnis, leer"');
    expect(html).toContain('Prüfen');
  });
});

describe('Allein', () => {
  const layout = layoutOf(SUB);
  const [e, z, h] = [layout.steps.find((s) => s.place === 'E' && s.kind === 'result')!, layout.steps.find((s) => s.place === 'Z' && s.kind === 'result')!, layout.steps.find((s) => s.place === 'H' && s.kind === 'result')!];

  it('gibt die Ergebniszeile des Kindes ab, auch wenn sie falsch ist', () => {
    expect(writtenAnswer(layout, { [h.cellId]: '1', [z.cellId]: '6', [e.cellId]: '4' })).toBe('164');
    expect(writtenAnswer(layout, { [h.cellId]: '1', [z.cellId]: '6', [e.cellId]: '3' })).toBe('163');
    expect(writtenAnswer(layout, {})).toBe('');
    let s = selectCell(layout, initialCalcState(layout, 'free'), e.cellId);
    s = type(layout, 'free', s, '4');
    expect(submitText(layout, s, 'free')).toBe('4');
  });

  it('markiert beim Prüfen die erste falsche Stelle in der Reihenfolge der Schritte', () => {
    let s = initialCalcState(layout, 'free');
    s = checkAll(layout, s);
    expect(s.feedback).toMatchObject({ kind: 'missing', cellId: layout.steps[0]!.cellId });
    const values: Record<string, string> = {};
    layout.steps.forEach((st, i) => (values[st.cellId] = i === 2 ? '9' : st.expected));
    s = checkAll(layout, { ...s, values });
    expect(s.feedback).toMatchObject({ kind: 'wrong', cellId: layout.steps[2]!.cellId });
    expect(s.selected).toBe(layout.steps[2]!.cellId);
    s = checkAll(layout, { ...s, values: Object.fromEntries(layout.steps.map((st) => [st.cellId, st.expected])) });
    expect(s.feedback).toBeNull();
    expect(s.checked).toBe(true);
  });

  it('schreibt in das gewählte Kästchen, ersetzt eine volle Ziffer und lässt zwei Zeichen für „10“', () => {
    let s = selectCell(layout, initialCalcState(layout, 'free'), layout.steps[2]!.cellId);
    s = type(layout, 'free', s, '10');
    expect(s.values[layout.steps[2]!.cellId]).toBe('10');
    s = selectCell(layout, s, layout.steps[0]!.cellId);
    s = type(layout, 'free', s, '73');
    expect(s.values[layout.steps[0]!.cellId]).toBe('3');
    s = eraseKey(layout, s, 'free');
    expect(s.values[layout.steps[0]!.cellId]).toBeUndefined();
  });

  it('OK springt zum nächsten leeren Kästchen', () => {
    let s = initialCalcState(layout, 'free');
    s = type(layout, 'free', s, '3');
    s = confirmKey(layout, s, 'free');
    expect(s.selected).toBe(layout.steps[1]!.cellId);
  });

  it('Division mit Rest: Ergebniszeile „105 R 4“', () => {
    const div = layoutOf('schriftlich(geteilt; 844; 8)');
    const values: Record<string, string> = {};
    for (const st of div.steps) if (st.kind === 'quotient' || st.kind === 'remainder') values[st.cellId] = st.expected;
    expect(writtenAnswer(div, values)).toBe('105 R 4');
    const noRest = layoutOf('schriftlich(geteilt; 840; 8)');
    const v2: Record<string, string> = {};
    for (const st of noRest.steps) if (st.kind === 'quotient') v2[st.cellId] = st.expected;
    expect(writtenAnswer(noRest, v2)).toBe('105');
  });
});

describe('Anmeldung', () => {
  it('das Werkzeug „schriftlich“ ist angemeldet und AnswerInput zeigt es statt des Eingabefelds', () => {
    expect(answerToolComponent(SUB)).not.toBeNull();
    const html = renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool={SUB} />);
    expect(html).not.toContain('aria-label="Ziffernblock"');
  });
});

describe('Dezimalzahlen (#1780)', () => {
  const DECIMAL = ['schriftlich(plus; 3,75; 12,4)', 'schriftlich(minus; 17,1; 7,22)', 'schriftlich(mal; 3,75; 1,2)', 'schriftlich(mal; 0,3; 0,2)', 'schriftlich(geteilt; 7,5; 5)', 'schriftlich(geteilt; 0,75; 4)', 'schriftlich(geteilt; 3,6; 0,4)', 'schriftlich(geteilt-dezimal; 7; 4)'];

  it('geführt: alle Aufgaben mit den erwarteten Eingaben (auch „,“) bis zur Antwort mit Komma', () => {
    for (const spec of DECIMAL) {
      for (const method of spec.includes('minus') ? (['abziehen-entbuendeln', 'ergaenzen-erweitern', 'abziehen-erweitern', 'ergaenzen-entbuendeln'] as const) : [undefined]) {
        const l = layoutOf(spec, method);
        let s = initialCalcState(l, 'guided');
        for (const st of l.steps) {
          s = type(l, 'guided', s, st.expected);
          expect(s.feedback, `${spec} ${st.expected}`).toBeNull();
        }
        expect(isFinished(l, s, 'guided'), spec).toBe(true);
        expect(submitText(l, s, 'guided')).toBe(l.result);
      }
    }
  });

  it('Kommas erscheinen: die der Zahlen gleich, das im Ergebnis nach der letzten Nachkommastelle', () => {
    const l = layoutOf('schriftlich(plus; 3,75; 12,4)');
    let s = initialCalcState(l, 'guided');
    expect(visibleCommas(l, s, 'guided')).toHaveLength(2);
    s = type(l, 'guided', s, l.steps[0]!.expected); // Hundertstel
    expect(visibleCommas(l, s, 'guided')).toHaveLength(2);
    s = type(l, 'guided', s, l.steps[1]!.expected); // Zehntel
    expect(visibleCommas(l, s, 'guided')).toHaveLength(3);
    expect(visibleCommas(l, initialCalcState(l, 'free'), 'free')).toHaveLength(2);
  });

  it('die graue Endnull steht von Anfang an da und ist keine Eingabe', () => {
    const l = layoutOf('schriftlich(plus; 3,75; 12,4)');
    const view = cellViews(l, initialCalcState(l, 'guided'), 'guided').find((v) => v.cell.pad)!;
    expect(view.visible).toBe(true);
    expect(view.text).toBe('0');
    expect(view.slot).toBe(false);
    expect(l.steps.some((st) => st.cellId === view.cell.id)).toBe(false);
  });

  it('Multiplikation: falsche Stellenzahl gibt den Hinweis, Eingabe „,“ ist nur erlaubt, wenn ein Komma erwartet wird', () => {
    const l = layoutOf('schriftlich(mal; 3,75; 1,2)');
    let s = initialCalcState(l, 'guided');
    for (const st of l.steps.slice(0, -1)) s = type(l, 'guided', s, st.expected);
    s = type(l, 'guided', s, '2');
    expect(s.feedback).toMatchObject({ kind: 'wrong', error: 'nachkommastellen-gezaehlt' });
    expect(feedbackText(s.feedback!)).toMatch(/Nachkommastellen/);
    expect(pressKey(l, initialCalcState(l, 'guided'), 'guided', ',').entry).toBe('');
    const div = layoutOf('schriftlich(geteilt; 7,5; 5)');
    expect(pressKey(div, initialCalcState(div, 'guided'), 'guided', ',')).not.toBeNull();
  });

  it('Allein: die Antwort entsteht aus den Kästchen, bei der Multiplikation setzt die Stellenzahl des Kindes das Komma', () => {
    const l = layoutOf('schriftlich(mal; 3,75; 1,2)');
    const values = Object.fromEntries(l.steps.map((st) => [st.cellId, st.expected]));
    expect(writtenAnswer(l, values)).toBe('4,500');
    const places = l.steps.find((st) => st.kind === 'places')!;
    expect(writtenAnswer(l, { ...values, [places.cellId]: '2' })).toBe('45,00');
    expect(writtenAnswer(l, { ...values, [places.cellId]: '' })).toBe('4500');
    const small = layoutOf('schriftlich(mal; 0,3; 0,2)');
    expect(writtenAnswer(small, Object.fromEntries(small.steps.map((st) => [st.cellId, st.expected])))).toBe('0,06');

    const add = layoutOf('schriftlich(plus; 3,75; 12,4)');
    expect(writtenAnswer(add, Object.fromEntries(add.steps.map((st) => [st.cellId, st.expected])))).toBe('16,15');
    const sub = layoutOf('schriftlich(minus; 0,5; 0,25)', 'ergaenzen-entbuendeln');
    expect(writtenAnswer(sub, Object.fromEntries(sub.steps.map((st) => [st.cellId, st.expected])))).toBe('0,25');
    const div = layoutOf('schriftlich(geteilt; 0,75; 4)');
    expect(writtenAnswer(div, Object.fromEntries(div.steps.map((st) => [st.cellId, st.expected])))).toBe('0,1875');
    expect(writtenAnswer(layoutOf('schriftlich(geteilt; 3,6; 0,4)'), {})).toBe('');
  });

  it('Allein: Prüfen findet die falsche Kommastelle', () => {
    const l = layoutOf('schriftlich(geteilt; 3,6; 0,4)');
    const values = Object.fromEntries(l.steps.map((st) => [st.cellId, st.expected]));
    const s = checkAll(l, { ...initialCalcState(l, 'free'), values: { ...values, [l.steps[0]!.cellId]: '0' } });
    expect(s.feedback).toMatchObject({ kind: 'wrong', error: 'komma-nicht-verschoben' });
    expect(feedbackText(s.feedback!)).toMatch(/ganze Zahl/);
  });

  it('die umgeformte Aufgabe der Division durch eine Dezimalzahl erscheint erst nach dem Verschieben', () => {
    const l = layoutOf('schriftlich(geteilt; 3,6; 0,4)');
    let s = initialCalcState(l, 'guided');
    const hidden = (st: CalcState) => cellViews(l, st, 'guided').filter((v) => v.cell.auto && v.cell.role === 'digit' && v.visible).length;
    expect(hidden(s)).toBe(0);
    s = type(l, 'guided', s, '1');
    expect(hidden(s)).toBe(3);
  });

  it('wird gezeichnet: Kommas, graue Null, Taste „,“ und Beschriftung mit Komma', () => {
    const add = renderToStaticMarkup(<WrittenCalc spec="schriftlich(plus; 3,75; 12,4)" tool={parseAnswerTool('schriftlich(plus; 3,75; 12,4)') as WrittenAnswerTool} onSubmit={() => {}} mode="guided" />);
    expect(add).toContain('bub-wcalc-dot');
    expect(add).toContain('bub-wcalc-zero');
    expect(add).toContain('3,75 + 12,4');
    expect(add).not.toContain('aria-label="Komma"');
    const div = renderToStaticMarkup(<WrittenCalc spec="schriftlich(geteilt; 7,5; 5)" tool={parseAnswerTool('schriftlich(geteilt; 7,5; 5)') as WrittenAnswerTool} onSubmit={() => {}} mode="guided" />);
    expect(div).toContain('aria-label="Komma"');
    const plain = renderToStaticMarkup(<WrittenCalc spec="schriftlich(plus; 12; 30)" tool={parseAnswerTool('schriftlich(plus; 12; 30)') as WrittenAnswerTool} onSubmit={() => {}} mode="guided" />);
    expect(plain).not.toContain('bub-wcalc-dot');
  });
});
