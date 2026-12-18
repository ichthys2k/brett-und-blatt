import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { answerToolComponent, AnswerInput, registerAnswerTool, unregisterAnswerTool, type AnswerToolProps } from '../src';

/* Antwort-Werkzeuge (#1775): Ohne Werkzeug bleibt das Eingabefeld, mit angemeldetem Werkzeug erscheint dieses. */

const SPEC = 'schriftlich(minus; 532; 278)';

/** Ein Test-Werkzeug: ein Knopf, der die Antwort abgibt. */
function TestTool({ spec, tool, onSubmit, disabled }: AnswerToolProps) {
  return (
    <button type="button" className="test-tool" data-spec={spec} data-op={tool.task.op} disabled={disabled} onClick={() => onSubmit('254')}>
      Werkzeug
    </button>
  );
}

// Das mitgelieferte Werkzeug (#1776) ist beim Import angemeldet; die Tests prüfen mit ihren eigenen.
beforeEach(() => unregisterAnswerTool('schriftlich'));
afterEach(() => unregisterAnswerTool('schriftlich'));

describe('AnswerInput', () => {
  it('zeigt ohne Werkzeug das Eingabefeld, mit unveränderten Eigenschaften', () => {
    const html = renderToStaticMarkup(<AnswerInput onSubmit={() => {}} signs />);
    expect(html).toContain('aria-label="Vergleichszeichen"');
    expect(html).not.toContain('test-tool');
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} />)).toContain('aria-label="Ziffernblock"');
  });

  it('bleibt beim Eingabefeld, wenn das Werkzeug nicht angemeldet oder ungültig ist', () => {
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool={SPEC} />)).toContain('aria-label="Ziffernblock"');
    registerAnswerTool('schriftlich', TestTool);
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool="schriftlich(minus; 3; 5)" />)).toContain('aria-label="Ziffernblock"');
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool="zauber(plus; 1; 2)" />)).toContain('aria-label="Ziffernblock"');
    expect(answerToolComponent('schriftlich(minus; 3; 5)')).toBeNull();
    expect(answerToolComponent(undefined)).toBeNull();
  });

  it('zeigt das angemeldete Werkzeug statt des Eingabefelds', () => {
    registerAnswerTool('schriftlich', TestTool);
    const html = renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool={SPEC} />);
    expect(html).toContain('test-tool');
    expect(html).toContain(`data-spec="${SPEC}"`);
    expect(html).toContain('data-op="sub"');
    expect(html).not.toContain('Ziffernblock');
  });

  it('gibt die Antwort des Werkzeugs an onSubmit und reicht disabled und Einstellungen weiter', () => {
    const onSubmit = vi.fn();
    registerAnswerTool('schriftlich', TestTool);
    const found = answerToolComponent(SPEC)!;
    expect(found.Component).toBe(TestTool);
    const element = TestTool({ spec: SPEC, tool: found.tool, onSubmit, disabled: true, settings: { subtractionMethod: 'ergaenzen-erweitern' } }) as { props: { onClick: () => void; disabled: boolean } };
    expect(element.props.disabled).toBe(true);
    element.props.onClick();
    expect(onSubmit).toHaveBeenCalledWith('254');
    const via = AnswerInput({ tool: SPEC, onSubmit, disabled: true, settings: { subtractionMethod: 'ergaenzen-erweitern' } }) as { props: AnswerToolProps };
    expect(via.props.settings).toEqual({ subtractionMethod: 'ergaenzen-erweitern' });
    expect(via.props.disabled).toBe(true);
    expect(via.props.onSubmit).toBe(onSubmit);
  });
});
