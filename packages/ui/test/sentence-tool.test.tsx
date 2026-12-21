import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool, type SentenceTask } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent, MathText, SentenceReview } from '../src';
import { SentenceTool } from '../src/answerTools/satz/SentenceTool';
import { canSubmit, isChosen, nextTarget, rememberSentence, sentenceMessage, tapSentence, targetInRow, targetLabel } from '../src/answerTools/satz/sentenceModel';

/* Im Satz markieren (#2006): Zeichnung, Beschriftungen und Auswahl ohne Browser; Tippen und Pfeiltasten prüft die Probe im Browser. */

const task = (spec: string): SentenceTask => {
  const tool = parseAnswerTool(spec);
  if (tool?.kind !== 'satz') throw new Error(spec);
  return tool.task;
};
const draw = (spec: string, disabled = false) => renderToStaticMarkup(<SentenceTool spec={spec} tool={parseAnswerTool(spec)!} onSubmit={() => {}} disabled={disabled} />);
const labels = (html: string) => [...html.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);

describe('Satz: Oberfläche', () => {
  it('ist angemeldet und wird von AnswerInput gezeigt', () => {
    expect(answerToolComponent('satz(wort; -; Der|Hund|bellt.)')).not.toBeNull();
    expect(answerToolComponent('satz(wort; -; Hund)')).toBeNull();
    expect(renderToStaticMarkup(<AnswerInput tool="satz(wort; -; Der|Hund|bellt.)" onSubmit={() => {}} />)).toContain('bub-sz-loading');
  });

  it('Wörter: ein Knopf je Wort in Satzfolge, Satzzeichen allein sind keiner, gleiche Wörter mit Nummer', () => {
    expect(labels(draw('satz(wort; -; Die|Katze|–|die|kleine|–|schläft.)'))).toEqual(['Wort 1. „Die“', 'Wort Katze', 'Wort 2. „die“', 'Wort kleine', 'Wort schläft']);
  });

  it('Kommas: ein Knopf je Lücke, nicht am Satzende und nicht hinter einem Komma; Abgabe ohne Komma möglich', () => {
    const html = draw('satz(komma; 1; Er|hofft|dass,|sie|kommt.)');
    expect(labels(html)).toEqual(['Komma setzen nach „Er“', 'Komma setzen nach „hofft“', 'Komma setzen nach „sie“']);
    expect(html).toMatch(/<button[^>]*class="bub-game-button bub-game-primary">Ohne Komma abgeben/);
    // Die freiwillige Stelle wird nicht verraten.
    expect(html).not.toMatch(/freiwillig|\(,\)/);
  });

  it('gesperrt sind alle Knöpfe aus', () => {
    const html = draw('satz(ordnen; .; wir|sind|Gestern)', true);
    expect(html.match(/<button/g)!.length).toBe(html.match(/disabled=""/g)!.length);
  });
});

describe('Satz: Auswahl', () => {
  it('je Modus', () => {
    expect(tapSentence('wort', [1], 3)).toEqual([3]);
    expect(tapSentence('woerter', [3], 1)).toEqual([1, 3]);
    expect(tapSentence('woerter', [1, 3], 3)).toEqual([1]);
    expect(tapSentence('spanne', [], 4)).toEqual([4]);
    expect(tapSentence('spanne', [4], 2)).toEqual([2, 4]);
    expect(tapSentence('spanne', [2, 4], 3)).toEqual([3]);
    expect(tapSentence('spanne', [3], 3)).toEqual([]);
    expect(tapSentence('ordnen', [2], 0)).toEqual([2, 0]);
    expect(tapSentence('ordnen', [2, 0], 2)).toEqual([0]);
    expect(isChosen('spanne', [2, 4], 3)).toBe(true);
    expect(isChosen('woerter', [2, 4], 3)).toBe(false);
    expect(canSubmit('komma', [])).toBe(true);
    expect(canSubmit('woerter', [])).toBe(false);
  });

  it('Meldungen und Beschriftungen', () => {
    const t = task('satz(ordnen; .; wir|sind|Gestern)');
    expect(targetLabel(t, 2, [2])).toBe('Baustein „Gestern“, Platz 1');
    expect(sentenceMessage(t, [2])).toBe('Noch 2 Bausteine übrig.');
    expect(sentenceMessage(task('satz(stelle; -; Er|hofft|dass)'), [1])).toContain('nach „hofft“');
  });

  it('Pfeiltasten: in der Reihe und in der nächsten Zeile zum nächstgelegenen Ziel', () => {
    const t = task('satz(wort; -; a|–|b|c)');
    expect(nextTarget(t, 0, 1)).toBe(2);
    expect(nextTarget(t, 0, -1)).toBeNull();
    const box = (left: number, top: number) => ({ left, top, width: 40, height: 44 });
    const boxes = new Map([[0, box(0, 0)], [1, box(50, 0)], [2, box(0, 50)], [3, box(60, 50)], [4, box(50, 100)]]);
    expect(targetInRow(boxes, 1, 1)).toBe(3);
    expect(targetInRow(boxes, 1, -1)).toBeNull();
    expect(targetInRow(boxes, 4, -1)).toBe(3);
  });
});

describe('Satz: Rückmeldung und Hervorhebung', () => {
  it('zeigt die Lösung, mit eigener Antwort auch falsche und übersehene Stellen', () => {
    const spec = 'satz(komma; -; Er|hofft|dass|sie|kommt.)';
    const correct = 'Er hofft, dass sie kommt.';
    expect(renderToStaticMarkup(<SentenceReview spec={spec} correct={correct} />)).toContain('aria-label="richtig"');
    rememberSentence(spec, [2]);
    const html = renderToStaticMarkup(<SentenceReview spec={spec} correct={correct} />);
    expect(html).toContain('aria-label="übersehen"');
    expect(html).toContain('aria-label="falsch"');
    expect(html).not.toContain('aria-label="richtig"');
    expect(renderToStaticMarkup(<SentenceReview spec="malkreuz(23; 14)" correct="322" />)).toBe('');
  });

  it('MathText hebt 【…】 hervor', () => {
    expect(renderToStaticMarkup(<MathText text="Der 【Hund】 bellt." />)).toBe('<span>Der <mark class="bub-sz-mark">Hund</mark> bellt.</span>');
  });
});
