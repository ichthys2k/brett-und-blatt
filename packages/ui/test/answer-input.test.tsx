import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { answerToolComponent, AnswerInput, loadAnswerToolSettings, loadClassToolDefault, registerAnswerTool, resetAnswerToolSettingsCache, resetClassToolDefaultCache, saveClassToolDefault, saveSubtractionMethod, unregisterAnswerTool, type AnswerToolProps } from '../src';

/* Antwort-Werkzeuge (#1775): Ohne Werkzeug bleibt das Eingabefeld, mit angemeldetem Werkzeug erscheint dieses. */

const SPEC = 'schriftlich(minus; 532; 278)';

/** Ein Test-Werkzeug: ein Knopf, der die Antwort abgibt. */
function TestTool({ spec, tool, onSubmit, disabled }: AnswerToolProps) {
  return (
    <button type="button" className="test-tool" data-spec={spec} data-op={tool.kind === 'schriftlich' ? tool.task.op : tool.kind} disabled={disabled} onClick={() => onSubmit('254')}>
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

  it('Formeleditor (#1893): `formel()` und `formula` zeigen bis zum Laden das einfache Feld, der Editor ist kein angemeldetes Werkzeug', () => {
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool="formel()" />)).toContain('aria-label="Ziffernblock"');
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} formula />)).toContain('aria-label="Ziffernblock"');
    expect(answerToolComponent('formel()')).toBeNull();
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

describe('persönliche Einstellung (#1777)', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
    resetAnswerToolSettingsCache();
    resetClassToolDefaultCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetAnswerToolSettingsCache();
    resetClassToolDefaultCache();
  });

  it('kommt ohne ausdrückliche Einstellung beim Werkzeug an, Übergebenes hat Vorrang', () => {
    registerAnswerTool('schriftlich', TestTool);
    const onSubmit = vi.fn();
    expect((AnswerInput({ tool: SPEC, onSubmit }) as { props: AnswerToolProps }).props.settings).toEqual({});
    saveSubtractionMethod('abziehen-erweitern');
    expect((AnswerInput({ tool: SPEC, onSubmit }) as { props: AnswerToolProps }).props.settings).toEqual({ subtractionMethod: 'abziehen-erweitern' });
    const explicit = AnswerInput({ tool: SPEC, onSubmit, settings: { subtractionMethod: 'ergaenzen-erweitern' } }) as { props: AnswerToolProps };
    expect(explicit.props.settings).toEqual({ subtractionMethod: 'ergaenzen-erweitern' });
  });

  it('wird gespeichert, geladen und beim Zurücksetzen vergessen; Unbrauchbares wird ignoriert', () => {
    saveSubtractionMethod('ergaenzen-entbuendeln');
    resetAnswerToolSettingsCache();
    expect(loadAnswerToolSettings()).toEqual({ subtractionMethod: 'ergaenzen-entbuendeln' });
    saveSubtractionMethod(undefined);
    resetAnswerToolSettingsCache();
    expect(loadAnswerToolSettings()).toEqual({});
    window.localStorage.setItem('brett-und-blatt:antwortwerkzeug', '{"subtractionMethod":"zauber"}');
    resetAnswerToolSettingsCache();
    expect(loadAnswerToolSettings()).toEqual({});
    window.localStorage.setItem('brett-und-blatt:antwortwerkzeug', 'kaputt{');
    resetAnswerToolSettingsCache();
    expect(loadAnswerToolSettings()).toEqual({});
  });

  it('Vorgabe der Klasse (#1839): vor der persönlichen Wahl, nach dem Übergebenen, offline zuletzt bekannt', () => {
    registerAnswerTool('schriftlich', TestTool);
    const onSubmit = vi.fn();
    const settingsOf = (explicit?: { subtractionMethod: 'ergaenzen-erweitern' }) => (AnswerInput({ tool: SPEC, onSubmit, settings: explicit }) as { props: AnswerToolProps }).props.settings;
    saveSubtractionMethod('abziehen-erweitern');
    saveClassToolDefault({ subtractionMethod: 'ergaenzen-entbuendeln', from: 'Klasse 5b' });
    expect(settingsOf()).toEqual({ subtractionMethod: 'ergaenzen-entbuendeln' });
    expect(settingsOf({ subtractionMethod: 'ergaenzen-erweitern' })).toEqual({ subtractionMethod: 'ergaenzen-erweitern' });
    // Die persönliche Wahl bleibt gespeichert und gilt wieder, wenn die Klasse nichts mehr vorgibt.
    expect(loadAnswerToolSettings()).toEqual({ subtractionMethod: 'abziehen-erweitern' });
    // Nach einem Neustart (leerer Zwischenspeicher) kommt die Vorgabe aus dem Speicher
    resetClassToolDefaultCache();
    expect(loadClassToolDefault()).toEqual({ subtractionMethod: 'ergaenzen-entbuendeln', from: 'Klasse 5b' });
    saveClassToolDefault(null);
    expect(settingsOf()).toEqual({ subtractionMethod: 'abziehen-erweitern' });
    window.localStorage.setItem('brett-und-blatt:antwortwerkzeug-klasse', '{"subtractionMethod":"zauber","from":"x"}');
    resetClassToolDefaultCache();
    expect(loadClassToolDefault()).toBeNull();
  });
});
