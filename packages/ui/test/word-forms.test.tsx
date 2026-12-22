import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readWordForms, SPECIAL_CHARACTERS, wordFormTables } from '@brett-und-blatt/engine';
import { AnswerInput, WordFormTable } from '../src';
import { cellRight, cellsOf, tableScore } from '../src/answerTools/formen/formTableModel';
import { insertKey } from '../src/answerTools/zeichen/insertKey';

/* Wortformen (#2006): Zeichenleiste und Formentabelle ohne Browser. */

const forms = readWordForms({ word: 'préférer', language: 'fr', paradigm: 'verbe-er', stems: '', rows: 'présent; futur simple' });
const tables = wordFormTables(forms.cells);

describe('Zeichenleiste', () => {
  it('zeichen(fr) zeigt ein Textfeld mit allen Sonderzeichen statt des Ziffernblocks', () => {
    const html = renderToStaticMarkup(<AnswerInput tool="zeichen(fr)" onSubmit={() => {}} />);
    expect(html).toContain('inputMode="text"');
    expect(html).not.toContain('Ziffernblock');
    for (const c of SPECIAL_CHARACTERS.fr!) expect(html, c).toContain(`>${c}</button>`);
    expect(html).toContain('aria-label="Apostroph"');
  });
  it('Latein hat keine Sonderzeichen, aber Buchstaben auf Wunsch; Unbekanntes bleibt beim Ziffernblock', () => {
    const html = renderToStaticMarkup(<AnswerInput tool="zeichen(la)" onSubmit={() => {}} />);
    expect(html).not.toContain('aria-label="Sonderzeichen"');
    expect(html).toContain('aria-expanded="false"');
    expect(renderToStaticMarkup(<AnswerInput tool="zeichen(xx)" onSubmit={() => {}} />)).toContain('Ziffernblock');
  });
  it('setzt Zeichen am Cursor ein und löscht davor', () => {
    expect(insertKey('prfère', 'é', 2, 2, 40)).toEqual({ text: 'préfère', caret: 3 });
    expect(insertKey('abc', '⌫', 2, 2, 40)).toEqual({ text: 'ac', caret: 1 });
    expect(insertKey('abc', '⌫', 0, 2, 40)).toEqual({ text: 'c', caret: 0 });
    expect(insertKey('abc', '⌫', 0, 0, 40)).toEqual({ text: 'abc', caret: 0 });
    expect(insertKey('abc', 'd', 3, 3, 3)).toEqual({ text: 'abc', caret: 3 });
  });
});

describe('Formentabelle', () => {
  it('je Form ein Feld mit Bestimmung als Namen, die Lösung steht nicht im Text', () => {
    const html = renderToStaticMarkup(<WordFormTable tables={tables} language="fr" />);
    expect(html.match(/class="bub-ft-input"/g)).toHaveLength(12);
    expect(html).toContain('0 von 12 richtig');
    expect(html).not.toContain('préfère');
  });
  it('prüft mit Akzenten, lässt aber alle gültigen Schreibweisen zu', () => {
    const cell = forms.cells.find((c) => c.key === 'fu-1s')!;
    expect(cellRight('préférerai', cell)).toBe(true);
    expect(cellRight('préfèrerai', cell)).toBe(true);
    expect(cellRight('prefererai', cell)).toBe(false);
  });
  it('gezeigte Lösungen zählen nicht als gewusst', () => {
    const cells = cellsOf(tables);
    const states = Object.fromEntries(cells.map((c, i) => [c.key, i ? 'right' : 'shown'] as const));
    expect(tableScore(cells, states)).toEqual({ right: 11, total: 12, done: true });
  });
});
