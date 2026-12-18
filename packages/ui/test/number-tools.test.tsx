import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool, type NumberLineAnswerTool, type PlaceValueAnswerTool } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent } from '../src';
import { NumberLine } from '../src/answerTools/zahlenstrahl/NumberLine';
import { PlaceValue } from '../src/answerTools/stellenwert/PlaceValue';
import { fraction, labelEvery, lineMessage, marks, moveMarker, snapTo, valueAt } from '../src/answerTools/zahlenstrahl/lineModel';
import { addTile, bundle, canBundle, canSubmit, canUnbundle, firstBundlable, placeMessage, removeTile, submitText, unbundle } from '../src/answerTools/stellenwert/placeModel';

/* Stellenwert-Material und Zahlenstrahl (#1778): Zustand und Zeichnung ohne Browser; Tasten, Ziehen und Steuerkreuz prüft der Browsertest. */

const pv = (spec: string) => parseAnswerTool(spec) as PlaceValueAnswerTool;
const nl = (spec: string) => parseAnswerTool(spec) as NumberLineAnswerTool;

describe('Stellenwert: Plättchen', () => {
  it('legt Plättchen dazu und nimmt sie weg, nie unter 0 und nie über 40', () => {
    let c: readonly number[] = [0, 0];
    expect(removeTile(c, 0)).toBe(c);
    for (let i = 0; i < 45; i++) c = addTile(c, 0);
    expect(c[0]).toBe(40);
    expect(addTile(c, 5)).toBe(c);
    expect(removeTile(c, 0)[0]).toBe(39);
  });

  it('bündelt 10 Einer zu 1 Zehner und entbündelt umgekehrt; die Zahl bleibt gleich', () => {
    const start = [14, 3];
    expect(canBundle(start, 0)).toBe(true);
    expect(bundle(start, 0)).toEqual([4, 4]);
    expect(unbundle([4, 4], 1)).toEqual([14, 3]);
    expect(canBundle([4, 4], 0)).toBe(false);
    expect(bundle([4, 4], 0)).toEqual([4, 4]);
    // Die oberste Spalte lässt sich nicht bündeln, die unterste nicht entbündeln.
    expect(canBundle([4, 12], 1)).toBe(false);
    expect(canUnbundle([4, 4], 0)).toBe(false);
    expect(canUnbundle([0, 0], 1)).toBe(false);
  });

  it('gibt erst ab, wenn fertig gebündelt ist, und liefert die Zahl', () => {
    expect(canSubmit([0, 0])).toBe(false);
    expect(canSubmit([14, 3])).toBe(false);
    expect(firstBundlable([14, 3])).toBe(0);
    expect(canSubmit([4, 4])).toBe(true);
    expect(submitText([4, 4])).toBe('44');
    expect(submitText([14, 3])).toBe('44');
  });

  it('der Hinweis nennt die Spalte, die noch zu bündeln ist', () => {
    const task = pv('stellenwert(buendeln; 0; 0; 3; 14)').task;
    expect(placeMessage(task, [14, 3])).toMatch(/Spalte E liegen 14 Einer/);
    expect(placeMessage(task, [4, 4])).toMatch(/Fertig gebündelt: 44/);
    expect(placeMessage(pv('stellenwert(legen; 347)').task, [0, 0, 0])).toMatch(/Lege die Zahl/);
  });
});

describe('Stellenwert: Zeichnung', () => {
  it('zeigt die Spalten nach der Zahl, links der höchste Stellenwert, mit deutschen Beschriftungen', () => {
    const html = renderToStaticMarkup(<PlaceValue spec="stellenwert(legen; 347)" tool={pv('stellenwert(legen; 347)')} onSubmit={() => {}} autoFocus={false} />);
    expect(html.indexOf('data-place="2"')).toBeLessThan(html.indexOf('data-place="1"'));
    expect(html).not.toContain('data-place="3"');
    expect(html).toContain('aria-label="Ein Zehner-Plättchen dazulegen"');
    expect(html).toContain('aria-label="Ein Einer-Plättchen wegnehmen"');
    expect(html).toContain('aria-label="10 Einer zu 1 Zehner bündeln"');
    expect(html).toContain('aria-label="1 Zehner in 10 Einer entbündeln"');
  });

  it('zeigt vorgelegte Plättchen beim Bündeln und sperrt die Abgabe', () => {
    const spec = 'stellenwert(buendeln; 0; 0; 3; 14)';
    const html = renderToStaticMarkup(<PlaceValue spec={spec} tool={pv(spec)} onSubmit={() => {}} autoFocus={false} />);
    expect((html.match(/bub-pv-tile bub-pv-tile-0/g) ?? []).length).toBe(14);
    expect((html.match(/bub-pv-tile bub-pv-tile-1/g) ?? []).length).toBe(3);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });

  it('AnswerInput zeigt statt des Eingabefelds die Tafel; die Werkzeuge sind angemeldet', () => {
    expect(answerToolComponent('stellenwert(legen; 347)')).not.toBeNull();
    expect(answerToolComponent('zahlenstrahl(einordnen; 0; 100; 10; 70)')).not.toBeNull();
    expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool="stellenwert(legen; 347)" />)).not.toContain('<input');
  });
});

describe('Zahlenstrahl: Marker', () => {
  const task = nl('zahlenstrahl(einordnen; 300; 400; 10; 340)').task;
  const fine = nl('zahlenstrahl(einordnen; 0; 100; 10; 73; 1)').task;

  it('rastet auf Rasterstellen ein und bleibt auf dem Strahl', () => {
    expect(snapTo(task, 347)).toBe(350);
    expect(snapTo(task, 999)).toBe(400);
    expect(snapTo(task, -5)).toBe(300);
    expect(moveMarker(task, 300, -1)).toBe(300);
    expect(moveMarker(task, 300, 3)).toBe(330);
    expect(moveMarker(fine, 70, 1)).toBe(71);
    expect(moveMarker(fine, 70, 1, fine.step)).toBe(80);
  });

  it('rechnet Anteil und Stelle um (Tippen und Ziehen)', () => {
    expect(fraction(task, 350)).toBe(0.5);
    expect(valueAt(task, 0.5)).toBe(350);
    expect(valueAt(task, 0.76)).toBe(380);
    expect(valueAt(task, -1)).toBe(300);
    expect(valueAt(task, 2)).toBe(400);
    expect(valueAt(fine, 0.734)).toBe(73);
  });

  it('beschriftet bei bis zu 8 Abschnitten jede Marke, bei mehr nur jede zweite, dritte …', () => {
    expect(marks(task)).toHaveLength(11);
    expect(labelEvery(task)).toBe(2);
    expect(labelEvery(nl('zahlenstrahl(einordnen; 0; 20; 1; 7)').task)).toBe(3);
    expect(labelEvery(nl('zahlenstrahl(einordnen; 0; 80; 10; 50)').task)).toBe(1);
    expect(labelEvery(nl('zahlenstrahl(runden; 0; 1000; 100; 640)').task)).toBe(2);
  });

  it('der Hinweis nennt beim Runden die Zahl', () => {
    const r = nl('zahlenstrahl(runden; 300; 400; 10; 347)').task;
    expect(lineMessage(r, 300, false)).toContain('347');
    expect(lineMessage(r, 350, true)).toContain('350');
  });
});

describe('Zahlenstrahl: Zeichnung', () => {
  it('ist ein Schieberegler mit Grenzen und deutschen Beschriftungen', () => {
    const spec = 'zahlenstrahl(einordnen; 0; 100; 10; 73; 1)';
    const html = renderToStaticMarkup(<NumberLine spec={spec} tool={nl(spec)} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain('aria-label="Marker um 1 nach links"');
    expect(html).toContain('aria-label="Marker um 10 nach rechts"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });

  it('beim Runden steht die zu rundende Zahl als Punkt auf dem Strahl, ohne feine Knöpfe', () => {
    const spec = 'zahlenstrahl(runden; 300; 400; 10; 347)';
    const html = renderToStaticMarkup(<NumberLine spec={spec} tool={nl(spec)} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('aria-label="Zu runden: 347"');
    expect(html).not.toContain('nach links"><');
    expect(html).not.toContain('◀◀');
  });
});
