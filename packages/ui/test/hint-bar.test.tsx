import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HintBar } from '../src/answerTools/hints';

/* Hinweisstufen (#1902): Der Tipp-Knopf erscheint, sobald es Antwortform oder Hinweis gibt; gezeigt wird erst nach dem Klick. */

describe('HintBar', () => {
  it('bietet Tipp und Aufgeben an, ohne den Hinweis vorab zu zeigen', () => {
    const html = renderToStaticMarkup(<HintBar form="als gekürzter Bruch" hint="Der Faktor a steht vor der Klammer." onGiveUp={() => {}} />);
    expect(html).toContain('Tipp');
    expect(html).toContain('Aufgeben');
    expect(html).not.toContain('Faktor a steht');
    expect(html).not.toContain('gekürzter Bruch');
  });
  it('zeigt den Tipp-Knopf auch nur mit Hinweis, ohne Form', () => {
    expect(renderToStaticMarkup(<HintBar hint="Ansatz" onGiveUp={() => {}} />)).toContain('Tipp');
  });
  it('ohne Form und Hinweis bleibt nur Aufgeben', () => {
    const html = renderToStaticMarkup(<HintBar onGiveUp={() => {}} />);
    expect(html).not.toContain('Tipp');
    expect(html).toContain('Aufgeben');
  });
});
