import { describe, expect, it } from 'vitest';
import { ELEMENTS, EQUATIONS, equationText, fieldText, figureFileName, figureFromFileName, learnPackFromText, parseFigure, readContentPack, Rng, SUBSTANCES, templateExample, templateProblem } from '../packages/engine/src';

/* Die Doku für Paket-Autoren (#2006) stimmt mit dem Code überein: Bildnamen, Aufrufe, Beispieldatei und Tabellen. */

const DOC = Object.values(import.meta.glob<string>('../docs/spiele/werkzeuge-chemie.md', { eager: true, query: '?raw', import: 'default' }))[0]!;

describe('Doku werkzeuge-chemie.md', () => {
  it('jeder genannte Bildname und jeder Aufruf zeichnet', () => {
    const files = [...new Set([...DOC.matchAll(/figur-[A-Za-z0-9-]+\.svg/g)].map((m) => m[0]))];
    expect(files.length).toBeGreaterThan(25);
    for (const f of files) expect(figureFromFileName(f), f).not.toBeNull();
    const table = DOC.split('## 3.')[0]!.split('\n').filter((l) => /^\| `/.test(l) && l.includes('figur-'));
    for (const line of table) for (const [, call] of line.split('|')[1]!.matchAll(/`([^`]+)`/g)) expect(parseFigure(`figur:${call}`), call).not.toBeNull();
  });

  it('die Beispieldatei lässt sich lesen, jede Vorlage liefert Aufgaben mit dem gezeigten Beispiel', () => {
    const text = /### Vollständige Beispieldatei[\s\S]*?```text\n([\s\S]*?)\n```/.exec(DOC)![1]!;
    const pack = readContentPack(text, 'doku');
    expect(() => learnPackFromText(text)).not.toThrow();
    expect(pack.notes).toHaveLength(6);
    for (const note of pack.notes) {
      const f = note.fields.map(fieldText);
      const source = { prompt: f[0]!, variables: f[1]!, solution: f[2]!, format: f[3]!, conditions: f[4]!, errors: f[5]!, figure: f[11] ?? '', tool: f[13] ?? '' };
      expect(templateProblem(source, Rng.fromSeed(note.guid)), note.guid).toBeNull();
      const example = templateExample(source, Rng.fromSeed(note.guid, 'beispiel'))!;
      expect([f[9], f[10]], note.guid).toEqual([example.prompt, example.answer]);
      if (example.figure) expect(note.fields[12]).toContain(figureFileName(example.figure)!);
    }
  });

  it('die Tabellen enthalten alle Elemente, Stoffe und Gleichungen', () => {
    for (const e of ELEMENTS) expect(DOC).toContain(`| ${e.symbol} | ${e.name} | ${e.z} |`);
    for (const s of SUBSTANCES) expect(DOC).toContain(`| ${s.name} |`);
    for (const e of EQUATIONS) expect(DOC).toContain(`| \`${e.key}\` | ${e.level} | ${e.topics.join(', ')} | ${equationText(e)} |`);
  });
});
