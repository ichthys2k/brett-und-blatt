import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent } from '../src';
import { Tiles } from '../src/answerTools/kacheln/Tiles';
import { Rewrite } from '../src/answerTools/umformen/Rewrite';

/* Algebra-Kacheln und Termumformen (#1972): Zeichnung und Beschriftungen ohne Browser; Tippen und Steuerkreuz prüft die Werkzeug-Probe. */

const render = (spec: string, C: typeof Tiles | typeof Rewrite) => renderToStaticMarkup(<C spec={spec} tool={parseAnswerTool(spec)!} onSubmit={() => {}} />);

describe('Kacheln: Oberfläche', () => {
  it('ist angemeldet und wird von AnswerInput gezeigt', () => {
    expect(answerToolComponent('kacheln(gleichung; 3; 2; 1; 8)')).not.toBeNull();
    expect(renderToStaticMarkup(<AnswerInput tool="kacheln(gleichung; 3; 2; 1; 8)" onSubmit={() => {}} />)).toContain('bub-ak-loading');
  });
  it('Zusammenfassen: Vorrat mit gesprochenen Namen, Abgeben gesperrt, Ergebnis nicht sichtbar', () => {
    const html = render('kacheln(zusammenfassen; 2; 3; -1; 1; 1)', Tiles);
    expect(html).toContain('2x + 3 − x + 1');
    for (const n of ['positive x²-Kachel dazulegen', 'negative x-Kachel dazulegen', 'negative 1-Kachel dazulegen']) expect(html).toContain(`aria-label="${n}"`);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });
  it('negative Kacheln tragen ein Minuszeichen (nicht nur Farbe)', () => {
    expect(render('kacheln(zusammenfassen; 2; 3; -1; 1; 1)', Tiles)).toContain('data-neg="true" aria-hidden="true">−x²');
  });
  it('Rechteck: Seiten und leere Felder', () => {
    const html = render('kacheln(ausmultiplizieren; 2; 3; 1)', Tiles);
    expect(html).toContain('Feld Zeile 1, Spalte 1: leer');
    expect(html.match(/bub-ak-slot/g)?.length).toBe(12);
  });
  it('Rechteck mit Vorzahlen: Seiten, Felder, kürzere Streifen bei vielen Streifen', () => {
    const html = render('kacheln(ausmultiplizieren; 2; 1; 3; 2; 1)', Tiles);
    expect(html).toContain('(2x + 1)(3x + 2)');
    expect(html.match(/bub-ak-slot/g)?.length).toBe(15);
    expect(html).toContain('--ak-l:');
    expect(html).toMatch(/−?x<\/span>/);
  });
  it('x²-Zusammenfassen: Aufgabe, x²-Kachel im Vorrat, Umdrehen', () => {
    const html = render('kacheln(quadratisch; 2; -1; 3; 1; 2; -1; 2)', Tiles);
    expect(html).toContain('2x² − x + 3 + x² + 2x − 1');
    expect(html).toContain('aria-label="positive x²-Kachel dazulegen"');
    expect(html).toContain('aria-label="Umdrehen"');
  });
  it('Gleichung: beide Seiten stehen da', () => {
    const html = render('kacheln(gleichung; 3; 2; 1; 8)', Tiles);
    expect(html).toContain('Linke Seite');
    expect(html).toContain('Links: <strong>3x + 2</strong>');
    expect(html).toContain('Rechts: <strong>x + 8</strong>');
  });
  it('macht aus anderen Aufgaben nichts', () => {
    expect(render('malkreuz(23; 14)', Tiles)).toBe('');
  });
});

describe('Umformen: Oberfläche', () => {
  it('Binom und Klammerpaar zeigen die Aufgabe als erste Zeile', () => {
    expect(render('umformen(binom; 2; 3; 1)', Rewrite)).toContain('aria-label="Aufgabe: (2x + 3)²"');
    expect(render('umformen(dritte; 3; 4; 0)', Rewrite)).toContain('(3x + 4)(3x − 4)');
    expect(render('umformen(klammerpaar; 2; 1; 3; -4; 1; -1; 0)', Rewrite)).toContain('2(x + 3) − 4(x − 1)');
  });
  it('zeigt die Aufgabe als erste Zeile und das Feld für die Umformung nur bei Gleichungen', () => {
    const eq = render('umformen(gleichung; 3; 1; 1; 7)', Rewrite);
    expect(eq).toContain('3x + 1 = x + 7');
    expect(eq).toContain('Umformung auf beiden Seiten');
    const term = render('umformen(zusammenfassen; 2; 3; -1; 1; 1)', Rewrite);
    expect(term).toContain('2x + 3 − x + 1');
    expect(term).not.toContain('Umformung auf beiden Seiten');
    expect(term).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });
  it('bietet Zeicheneingabe mit Namen an', () => {
    const html = render('umformen(klammer; 3; 2; -4; 5; 0)', Rewrite);
    for (const n of ['minus', 'mal', 'Klammer auf', 'Zeichen löschen', '7']) expect(html).toContain(`aria-label="${n}"`);
  });
});
