import { applyWorksheetCommand, createWorksheet, type Worksheet, type WorksheetBlock } from '@brett-und-blatt/engine';
import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { docxPlain, worksheetDocx, worksheetFigures } from '../src/lib/worksheetDocx';

export function sample(): Worksheet {
  let s = createWorksheet('w1', 1, { title: 'Probe <&> "A"', subject: 'Mathe', grade: '6' });
  const blocks: WorksheetBlock[] = [
    { id: 'h', type: 'heading', text: 'Brüche \\(\\frac{1}{2}\\)' },
    { id: 'n', type: 'note', title: 'Merke', text: 'Zeile eins\nZeile zwei\u0007' },
    { id: 'g', type: 'space', style: 'grid', height: 20 },
    { id: 'l', type: 'space', style: 'lines', height: 20 },
    { id: 'p', type: 'space', style: 'primary', height: 30 },
    { id: 'b', type: 'break' },
    { id: 't', type: 'exercise', form: 'task', prompt: 'Rechne.', items: [{ id: 'u', kind: 'task', prompt: 'Wie spät? {a}', variables: 'a: 3..5', solution: 'a', figure: 'uhr(a; 0)' }], perItem: 2, points: 1, space: 10, columns: 2 },
    { id: 'c', type: 'exercise', form: 'choice', prompt: 'Kreuze an.', items: [{ id: 'q', kind: 'choice', question: 'Hauptstadt?', correct: 'Stuttgart', wrong: ['Ulm', 'Aalen'] }], perItem: 1, points: 2, space: 0, columns: 1 },
    { id: 'm', type: 'exercise', form: 'match', prompt: 'Ordne zu.', items: [{ id: 'x', kind: 'pair', a: 'eins', b: 'one' }, { id: 'y', kind: 'pair', a: 'zwei', b: 'two' }], perItem: 1, points: 1, space: 0, columns: 1 },
  ];
  for (const block of blocks) s = applyWorksheetCommand(s, { type: 'addBlock', block });
  return applyWorksheetCommand(s, { type: 'setMeta', patch: { versions: 2 } });
}

const text = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)['word/document.xml']!);
/** Jedes geöffnete Element wird in der richtigen Reihenfolge geschlossen. */
function wellFormed(xml: string): boolean {
  const stack: string[] = [];
  for (const [, close, name, self] of xml.replace(/<\?.*?\?>/g, '').matchAll(/<(\/?)([\w:]+)[^<>]*?(\/?)>/g)) {
    if (self) continue;
    if (!close) stack.push(name!);
    else if (stack.pop() !== name) return false;
  }
  return stack.length === 0;
}

describe('Arbeitsblatt als Word-Datei (#2247)', () => {
  const sheet = sample();
  const image = { png: new Uint8Array([137, 80, 78, 71]), width: 120, height: 120 };
  const images = new Map(worksheetFigures(sheet).map((code) => [code, image]));

  it('enthält beide Fassungen, maskiert Zeichen und wandelt Formeln um', () => {
    const xml = text(worksheetDocx(sheet, false, images));
    expect(xml).toContain('Probe &lt;&amp;&gt; &quot;A&quot; – Fassung A');
    expect(xml).toContain('– Fassung B');
    expect(xml).toContain('Brüche 1/2');
    expect(xml).not.toContain('\\frac');
    expect(xml).not.toContain('\u0007');
    expect(xml).not.toContain('Lösungsblatt');
    expect(xml).not.toContain('☒');
    expect(wellFormed(xml)).toBe(true);
    expect(docxPlain('\\(3 + \\underline{\\qquad} = 7\\)')).toBe('3 + __________ = 7');
  });
  it('legt das Lösungsblatt getrennt an und bettet Bilder ein', () => {
    const files = unzipSync(worksheetDocx(sheet, true, images));
    const xml = strFromU8(files['word/document.xml']!);
    expect(xml).toContain('Lösungsblatt: ');
    expect(xml).toContain('☒ Stuttgart');
    expect(xml).not.toContain('Name: ');
    expect(wellFormed(xml)).toBe(true);
    const media = Object.keys(files).filter((n) => n.startsWith('word/media/'));
    expect(media.length).toBe(images.size);
    expect(media.length).toBeGreaterThan(0);
    for (const name of media) expect(strFromU8(files['word/_rels/document.xml.rels']!)).toContain(name.slice(5));
  });
  it('nennt fehlende Bilder, ohne die Lösung zu verraten', () => {
    const xml = text(worksheetDocx(sheet, false));
    expect(xml).toContain('[Bild fehlt, siehe Druckansicht]');
    expect(xml).not.toContain('Zeiger');
  });
});
