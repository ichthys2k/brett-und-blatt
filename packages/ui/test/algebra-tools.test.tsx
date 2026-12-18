import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool, scaleStart, type CrossAnswerTool, type LineAnswerTool, type ScaleAnswerTool } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent } from '../src';
import { Malkreuz } from '../src/answerTools/malkreuz/Malkreuz';
import { Scale } from '../src/answerTools/waage/Scale';
import { Line } from '../src/answerTools/gerade/Line';
import { allCellsOk, cleanCellInput, crossMessage, emptyGrid, neighbourCell, nextOpenCell } from '../src/answerTools/malkreuz/crossModel';
import { currentState, isSolved, makeOp, opAllowed, popOp, pushOp, scaleMessage, submitText, type ScaleLines } from '../src/answerTools/waage/scaleModel';
import { lineSegment, samePoint, snapToGrid, toX, toY, togglePoint } from '../src/answerTools/gerade/lineModel';

/* Malkreuz, Waage und Gerade (#1779): Zustand und Zeichnung ohne Browser; Tippen, Tasten und Steuerkreuz prüft der Browsertest. */

const mk = (spec: string) => parseAnswerTool(spec) as CrossAnswerTool;
const wg = (spec: string) => parseAnswerTool(spec) as ScaleAnswerTool;
const gz = (spec: string) => parseAnswerTool(spec) as LineAnswerTool;

describe('Malkreuz: Felder', () => {
  const task = mk('malkreuz(23; 14)').task;

  it('findet das nächste offene Feld in Leserichtung und die Nachbarn', () => {
    const grid = emptyGrid(task);
    expect(nextOpenCell(grid, 0, 0)).toEqual([0, 1]);
    expect(nextOpenCell(grid, 0, 1)).toEqual([1, 0]);
    expect(nextOpenCell(grid, 1, 1)).toEqual([0, 0]);
    grid[0]![1] = { ...grid[0]![1]!, status: 'ok' };
    expect(nextOpenCell(grid, 0, 0)).toEqual([1, 0]);
    expect(neighbourCell(grid, 0, 0, 'right')).toEqual([0, 1]);
    expect(neighbourCell(grid, 0, 0, 'left')).toBeNull();
    expect(neighbourCell(grid, 0, 0, 'down')).toEqual([1, 0]);
    expect(neighbourCell(grid, 1, 1, 'down')).toBeNull();
  });

  it('die Summe öffnet sich erst, wenn alle Felder stimmen; der Hinweis folgt dem Stand', () => {
    const grid = emptyGrid(task);
    expect(allCellsOk(grid)).toBe(false);
    expect(crossMessage(task, grid, false)).toMatch(/Rechne 23 · 14/);
    grid[0]![0] = { text: '2', status: 'bad', hint: 'Hänge die Nullen an.' };
    expect(crossMessage(task, grid, false)).toBe('Hänge die Nullen an.');
    const done = grid.map((row) => row.map((c) => ({ ...c, status: 'ok' as const })));
    expect(allCellsOk(done)).toBe(true);
    expect(crossMessage(task, done, true)).toMatch(/Zähle nun alle Teilprodukte zusammen/);
    expect(cleanCellInput('1a2 3')).toBe('123');
    expect(cleanCellInput('1234567890123')).toHaveLength(9);
  });

  it('zeichnet Kopfzeile, Zeilen und Felder mit deutschen Beschriftungen; die Summe ist gesperrt', () => {
    const html = renderToStaticMarkup(<Malkreuz spec="malkreuz(23; 14)" tool={mk('malkreuz(23; 14)')} onSubmit={() => {}} autoFocus={false} />);
    for (const label of ['Teilprodukt 10 mal 20', 'Teilprodukt 10 mal 3', 'Teilprodukt 4 mal 20', 'Teilprodukt 4 mal 3']) expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain('aria-label="Spalte 20"');
    expect(html).toContain('aria-label="Zeile 4"');
    expect(html).toMatch(/<input[^>]*bub-mk-sum-input[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
    expect(html).not.toContain('window.confirm');
  });
});

describe('Waage: Verlauf', () => {
  const lines0 = (): ScaleLines => [{ state: scaleStart(wg('waage(2; 3; 1; 5)').task) }];

  it('hängt Schritte an, nimmt sie zurück und erkennt die gelöste Gleichung', () => {
    let lines = lines0();
    expect(isSolved(lines)).toBe(false);
    lines = pushOp(lines, makeOp('subx', 1))!;
    lines = pushOp(lines, makeOp('sub', 3))!;
    expect(lines).toHaveLength(3);
    expect(isSolved(lines)).toBe(true);
    expect(submitText(lines)).toBe('2');
    expect(isSolved(popOp(lines))).toBe(false);
    expect(popOp(lines0())).toHaveLength(1);
    expect(scaleMessage(lines, '')).toMatch(/Fertig: x = 2/);
    expect(scaleMessage(lines, 'Hinweis')).toBe('Hinweis');
  });

  it('Mal und Teilen mit 1 sind nicht wählbar; zu viele Schritte werden abgelehnt', () => {
    expect(opAllowed('mul', 1)).toBe(false);
    expect(opAllowed('div', 2)).toBe(true);
    expect(opAllowed('add', 1)).toBe(true);
    let lines = lines0();
    for (let i = 0; i < 40; i++) lines = pushOp(lines, makeOp('add', 1)) ?? lines;
    expect(lines.length).toBeLessThan(40);
    expect(pushOp(lines, makeOp('add', 1))).toBeNull();
    // Zahlen, die zu groß würden, lehnt der Verlauf ab, statt abzustürzen.
    let big: ScaleLines = [{ state: scaleStart(wg('waage(99; 99; 98; 99)').task) }];
    for (let i = 0; i < 12; i++) big = pushOp(big, makeOp('mul', 20)) ?? big;
    expect(currentState(big)).toBeDefined();
  });

  it('zeigt Waage, Gleichungszeilen, Umformknöpfe mit deutschen Beschriftungen und sperrt die Abgabe', () => {
    const html = renderToStaticMarkup(<Scale spec="waage(2; 3; 1; 5)" tool={wg('waage(2; 3; 1; 5)')} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('aria-label="Waage: links 2x + 3, rechts x + 5"');
    expect(html).toContain('aria-label="Auf beiden Seiten 2 addieren"');
    expect(html).toContain('aria-label="Beide Seiten durch 2 teilen"');
    expect(html).toContain('aria-label="Auf beiden Seiten 2x abziehen"');
    expect(html).toContain('aria-label="Beide Seiten mit minus 1 malnehmen"');
    expect(html).toContain('aria-label="Ausgangsgleichung: 2x + 3 = x + 5"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });
});

describe('Gerade: Gitter', () => {
  it('rechnet Bild- und Gitterkoordinaten ineinander um und rastet ein', () => {
    expect(snapToGrid(toX(2), toY(-3))).toEqual({ x: 2, y: -3 });
    expect(snapToGrid(toX(2) + 9, toY(-3) - 9)).toEqual({ x: 2, y: -3 });
    expect(snapToGrid(-100, 1000)).toEqual({ x: -5, y: -5 });
    expect(snapToGrid(1000, -100)).toEqual({ x: 5, y: 5 });
  });

  it('setzt und entfernt Punkte; ein dritter ersetzt den ältesten', () => {
    let pts = togglePoint([], { x: 1, y: 1 });
    pts = togglePoint(pts, { x: 2, y: 3 });
    expect(pts).toHaveLength(2);
    pts = togglePoint(pts, { x: 0, y: 0 });
    expect(pts).toEqual([{ x: 2, y: 3 }, { x: 0, y: 0 }]);
    expect(togglePoint(pts, { x: 0, y: 0 })).toEqual([{ x: 2, y: 3 }]);
    expect(samePoint({ x: 1, y: 2 }, { x: 1, y: 2 })).toBe(true);
  });

  it('zieht die Gerade durch das ganze Gitter, senkrechte und gleiche Punkte inbegriffen', () => {
    expect(lineSegment({ x: 1, y: 1 }, { x: 1, y: 1 })).toBeNull();
    const vertical = lineSegment({ x: 2, y: 0 }, { x: 2, y: 3 })!;
    expect(vertical.x1).toBe(vertical.x2);
    const diagonal = lineSegment({ x: 0, y: 0 }, { x: 1, y: 1 })!;
    expect(diagonal.x1).toBeLessThan(toX(-5));
    expect(diagonal.x2).toBeGreaterThan(toX(5));
    expect(diagonal.y1).toBeGreaterThan(diagonal.y2);
  });

  it('zeichnet die Gleichung, das Gitter und die Pfeilknöpfe mit deutschen Beschriftungen; Abgabe gesperrt', () => {
    const html = renderToStaticMarkup(<Line spec="gerade(2; -1)" tool={gz('gerade(2; -1)')} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('y = 2x − 1');
    for (const label of ['Zeiger nach oben', 'Zeiger nach unten', 'Zeiger nach links', 'Zeiger nach rechts', 'Punkt (0|0) setzen']) expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain('Koordinatengitter');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });
});

describe('Waage mit Klammern und Gerade mit Bruch (#1811)', () => {
  it('mit Klammer geht zuerst nur „Klammer ausmultiplizieren“ (und Tauschen); danach die übrigen Umformungen', () => {
    const task = wg('waage(klammer; 2; 3; 14)').task;
    const start: ScaleLines = [{ state: scaleStart(task) }];
    const state = currentState(start);
    expect(opAllowed('expand', 2, state)).toBe(true);
    expect(opAllowed('swap', 2, state)).toBe(true);
    for (const kind of ['add', 'sub', 'mul', 'div', 'addx', 'subx', 'neg'] as const) expect(opAllowed(kind, 3, state), kind).toBe(false);
    expect(pushOp(start, makeOp('sub', 3))).toBeNull();
    const open = pushOp(start, makeOp('expand', 2))!;
    expect(currentState(open).left.paren).toBeUndefined();
    expect(opAllowed('expand', 2, currentState(open))).toBe(false);
    expect(opAllowed('sub', 3, currentState(open))).toBe(true);
  });

  it('zeigt die Gleichung mit Klammern und den Knopf „Klammer ausmultiplizieren“ nur bei Klammer-Aufgaben', () => {
    const spec = 'waage(klammer; 2; 3; 14)';
    const html = renderToStaticMarkup(<Scale spec={spec} tool={wg(spec)} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('aria-label="Waage: links 2(x + 3), rechts 14"');
    expect(html).toContain('aria-label="Die Klammern ausmultiplizieren"');
    expect(renderToStaticMarkup(<Scale spec="waage(2; 3; 1; 5)" tool={wg('waage(2; 3; 1; 5)')} onSubmit={() => {}} autoFocus={false} />)).not.toContain('ausmultiplizieren');
  });

  it('Gerade mit gebrochener Steigung: Gleichung mit Bruch', () => {
    const html = renderToStaticMarkup(<Line spec="gerade(1/2; 1)" tool={gz('gerade(1/2; 1)')} onSubmit={() => {}} autoFocus={false} />);
    expect(html).toContain('y = (1/2)x + 1');
  });
});

describe('Anmeldung', () => {
  it('die drei Werkzeuge sind angemeldet; AnswerInput zeigt statt des Eingabefelds das Werkzeug', () => {
    for (const spec of ['malkreuz(23; 14)', 'waage(2; 3; 1; 5)', 'gerade(2; -1)']) {
      expect(answerToolComponent(spec), spec).not.toBeNull();
      expect(renderToStaticMarkup(<AnswerInput onSubmit={() => {}} tool={spec} />), spec).not.toContain('aria-label="Ziffernblock"');
    }
  });
});
