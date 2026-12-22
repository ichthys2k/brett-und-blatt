import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TypedAnswer } from '../src';

/* Antwort tippen bei Vergleichsaufgaben (#1392): mit `signs` zeigt der Ziffernblock „<“, „=“ und „>“ statt Ziffern. */
describe('TypedAnswer', () => {
  it('zeigt ohne `signs` den gewohnten Ziffernblock', () => {
    const html = renderToStaticMarkup(<TypedAnswer onSubmit={() => {}} />);
    expect(html).toContain('aria-label="Ziffernblock"');
    for (const key of ['7', '/', ',', '%', '−', '⌫']) expect(html).toContain(`>${key}<`);
    expect(html).not.toContain('>&lt;<');
  });

  it('zeigt mit `signs` nur „<“, „=“, „>“ und Löschen', () => {
    const html = renderToStaticMarkup(<TypedAnswer onSubmit={() => {}} signs />);
    expect(html).toContain('aria-label="Vergleichszeichen"');
    expect(html).toContain('>&lt;<');
    expect(html).toContain('>=<');
    expect(html).toContain('>&gt;<');
    expect(html).toContain('>⌫<');
    expect(html).not.toContain('>7<');
    expect(html).toContain('inputMode="text"');
  });

  it('öffnet die Zifferntastatur nur bei Zahl-Antworten', () => {
    const words = renderToStaticMarkup(<TypedAnswer onSubmit={() => {}} />);
    expect(words).toContain('inputMode="text"');
    expect(words).toMatch(/autoCapitalize="off"/i);
    expect(words).toMatch(/autoCorrect="off"/i);
    expect(words).toMatch(/spellCheck="false"/i);
    expect(renderToStaticMarkup(<TypedAnswer onSubmit={() => {}} numeric />)).toContain('inputMode="decimal"');
  });
});
