import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CASH_UNITS, parseAnswerTool } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent } from '../src';
import { Cashier } from '../src/answerTools/kasse/Cashier';
import { pileRows } from '../src/answerTools/kasse/cashModel';

/* Kasse (#1769): Zeichnung, Beschriftungen und Ablage ohne Browser; Tippen und Steuerkreuz prüft die Werkzeug-Probe. */

const spec = 'kasse(345; 500)';
const tool = parseAnswerTool(spec)!;

describe('Kasse: Oberfläche', () => {
  it('ist angemeldet und wird von AnswerInput gezeigt', () => {
    expect(answerToolComponent('kasse')).toBeDefined();
    const html = renderToStaticMarkup(<AnswerInput tool={spec} onSubmit={() => {}} />);
    expect(html).toContain('bub-ks-loading');
  });

  it('zeigt Preis, bezahlten Betrag und Anweisung, nie das Wechselgeld', () => {
    const html = renderToStaticMarkup(<Cashier spec={spec} tool={tool} onSubmit={() => {}} />);
    expect(html).toContain('Kasse: Preis 3,45 €, bezahlt 5,00 €');
    expect(html).toContain('Zähle vom Preis 3,45 € hoch bis 5,00 €');
    expect(html).not.toContain('1,55');
    expect(html).toContain('Noch nichts hingelegt');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Herausgeben<\/button>/);
  });

  it('bietet Münzen und Scheine bis zum bezahlten Betrag an, jeweils mit gesprochenem Namen', () => {
    const html = renderToStaticMarkup(<Cashier spec={spec} tool={tool} onSubmit={() => {}} />);
    for (const unit of CASH_UNITS.filter((u) => u.cents <= 500)) expect(html).toContain(`aria-label="${unit.name} dazulegen"`);
    expect(html).not.toContain('10 Euro dazulegen');
    const big = parseAnswerTool('kasse(1275; 5000)')!;
    expect(renderToStaticMarkup(<Cashier spec="kasse(1275; 5000)" tool={big} onSubmit={() => {}} />)).toContain('aria-label="50 Euro dazulegen"');
  });

  it('die Ablage ordnet die Stücke groß zuerst', () => {
    expect(pileRows({ 5: 1, 100: 2, 50: 1 }).map((r) => [r.unit.cents, r.n])).toEqual([[100, 2], [50, 1], [5, 1]]);
    expect(pileRows({})).toEqual([]);
  });

  it('macht aus anderen Aufgaben nichts', () => {
    expect(renderToStaticMarkup(<Cashier spec="malkreuz(23; 14)" tool={parseAnswerTool('malkreuz(23; 14)')!} onSubmit={() => {}} />)).toBe('');
  });
});
