import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent } from '../src';
import { Equation } from '../src/answerTools/gleichung/Equation';

/* Reaktionsgleichung ausgleichen (#2006): Zeichnung und Beschriftungen ohne Browser. */

const spec = 'gleichung(1)';

describe('Werkzeug gleichung: Oberfläche', () => {
  it('ist angemeldet und wird von AnswerInput gezeigt', () => {
    expect(answerToolComponent('gleichung')).toBeDefined();
    expect(renderToStaticMarkup(<AnswerInput tool={spec} onSubmit={() => {}} />)).toContain('bub-rg-loading');
  });

  it('zeigt alle Stoffe mit 1 und zwei Knöpfen, nie die Lösung', () => {
    const html = renderToStaticMarkup(<Equation spec={spec} tool={parseAnswerTool(spec)!} onSubmit={() => {}} />);
    expect(html.match(/class="bub-rg-step"/g)).toHaveLength(6);
    expect(html.match(/<strong class="bub-rg-count">1<\/strong>/g)).toHaveLength(3);
    expect(html).toContain('H₂O');
    expect(html).toContain('aria-label="H 2 O: eins mehr, jetzt 1"');
    expect(html).toContain('Wasserstoff + Sauerstoff → Wasser');
    expect(html).not.toContain('2 H₂');
    expect(html).toContain('Atome zählen');
  });

  it('macht aus anderen Aufgaben nichts', () => {
    expect(renderToStaticMarkup(<Equation spec="malkreuz(23; 14)" tool={parseAnswerTool('malkreuz(23; 14)')!} onSubmit={() => {}} />)).toBe('');
  });
});
