import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool, type ParabolaAnswerTool } from '@brett-und-blatt/engine';
import { answerToolComponent } from '../src';
import { Parabola } from '../src/answerTools/parabel/Parabola';

/* Parabel zeichnen (#1902): Zeichnung ohne Browser; Tippen, Tasten und Steuerkreuz sind wie beim Geradenwerkzeug. */

describe('Parabel zeichnen', () => {
  const spec = 'parabel(1; 2; -1)';
  it('zeigt Gleichung, Gitter und Knöpfe', () => {
    const html = renderToStaticMarkup(<Parabola spec={spec} tool={parseAnswerTool(spec) as ParabolaAnswerTool} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('(x − 2)² − 1');
    expect(html).toContain('Koordinatengitter');
    expect(html).toContain('Punkt setzen');
    expect(html).toContain('Setze zuerst den Scheitel A');
  });
  it('ist unter dem Namen parabel angemeldet', () => {
    expect(answerToolComponent(spec)).not.toBeNull();
  });
});
