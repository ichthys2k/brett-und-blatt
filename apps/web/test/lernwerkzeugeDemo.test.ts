import { answerToolError, compileTemplate, ERROR_RULES, figureSvg, instantiate, parseAnswerTool, Rng, trapAnswers } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { DEMO_TEMPLATES, FIGURE_EXAMPLES, TOOL_GROUPS } from '../src/lib/lernwerkzeugeDemo';
import { toolFeedback } from '../src/console/lernwerkzeuge/ConsoleLearnTools';

describe('Demoseite Lernwerkzeuge', () => {
  for (const g of TOOL_GROUPS) {
    for (const p of g.presets) {
      it(`Werkzeug ${p.spec} ist gültig`, () => {
        expect(answerToolError(p.spec)).toBeNull();
        expect(parseAnswerTool(p.spec)).not.toBeNull();
      });
    }
  }
  it('Werkzeug-Rückmeldung erkennt die berechnete Lösung', () => {
    const fb = toolFeedback('schriftlich(minus; 532; 278)', '254');
    expect(fb.ok).toBe(true);
    expect(toolFeedback('schriftlich(minus; 532; 278)', '255').ok).toBe(false);
  });
  for (const f of FIGURE_EXAMPLES) {
    it(`Bild ${f.call} wird gezeichnet`, () => {
      expect(figureSvg(`figur:${f.call}`)).not.toBeNull();
    });
  }
  for (const t of DEMO_TEMPLATES) {
    it(`Vorlage ${t.id} ergibt Aufgaben mit bekannten Fehlerarten`, () => {
      const compiled = compileTemplate(t);
      for (let i = 0; i < 5; i++) {
        const task = instantiate(compiled, Rng.fromSeed(`demo${i}`));
        expect(task).not.toBeNull();
        for (const trap of trapAnswers(compiled, task!)) expect(ERROR_RULES[trap.rule]).toBeDefined();
        if (task!.tool) expect(answerToolError(task!.tool)).toBeNull();
        if (task!.figure) expect(figureSvg(task!.figure)).not.toBeNull();
      }
    });
  }
});
