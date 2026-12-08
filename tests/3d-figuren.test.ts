/**
 * 3D-Physik P3 (#1457): Jede 3D-Spielfigur unter `packages/tisch3d/src/figures/modelle/`
 * steht mit Herkunft, Werkzeugen, Lizenz, Dreiecken, Größe und Kollisionsform in
 * `packages/tisch3d/src/figures/modelle.json` und in `THIRD_PARTY.md`.
 *
 * Lizenzregel (7.12.2026):
 * - Selbst erzeugte 3D-Modelle (`quelle: "eigen:…"`) stehen unter `CC BY-SA 4.0` (oder `CC0-1.0`).
 * - Fremdmodelle (`quelle: "https://…"`) bleiben `CC0-1.0`.
 * - Budget je Spielfigur (LOD0): ≤ 3 000 Dreiecke, ≤ 150 KB, meshopt-komprimiert.
 */
import { describe, expect, it } from 'vitest';

interface Fs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
  readFileSync(path: string): { includes(text: string): boolean };
  readdirSync(path: string, opts: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  statSync(path: string): { size: number };
}
const { existsSync, readFileSync, readdirSync, statSync } = (
  globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }
).process.getBuiltinModule('node:fs');

interface FigureModelEntry {
  schluessel: string;
  datei: string;
  lod1?: string;
  lod1Dreiecke?: number;
  titel: string;
  autor: string;
  quelle: string;
  werkzeuge: string;
  lizenz: string;
  dreiecke: number;
  groesseKb: number;
  hoeheMeter: number;
  kollision: { form: 'cylinder' | 'capsule' | 'convex' };
  uebernommen: string;
}

const DIR = 'packages/tisch3d/src/figures/modelle';
const LIST_PATH = 'packages/tisch3d/src/figures/modelle.json';
const third = readFileSync('THIRD_PARTY.md', 'utf8');
const list = JSON.parse(readFileSync(LIST_PATH, 'utf8')) as FigureModelEntry[];

function walkFiles(dir: string, prefix = ''): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walkFiles(`${dir}/${entry.name}`, rel));
    else out.push(rel);
  }
  return out;
}

const files = walkFiles(DIR);

describe('3D-Spielfiguren (P3, #1457)', () => {
  it('im Modellordner liegen nur GLB-Dateien', () => {
    expect(files.filter((f) => !f.endsWith('.glb'))).toEqual([]);
  });

  it('jede Datei steht in modelle.json und umgekehrt', () => {
    const listed = list.flatMap((e) => (e.lod1 ? [e.datei, e.lod1] : [e.datei])).sort();
    expect([...files].sort()).toEqual(listed);
  });

  it('jeder Eintrag erfüllt Lizenzregel, Budget (≤ 3 000 Dreiecke, ≤ 150 KB) und Kollisionsform', () => {
    for (const e of list) {
      expect(e.schluessel).toMatch(/^[a-z0-9-]+\.[a-z0-9-]+$/);
      expect(e.titel.length).toBeGreaterThan(0);
      expect(e.autor.length).toBeGreaterThan(0);
      expect(e.werkzeuge.length).toBeGreaterThan(0);
      expect(e.quelle, e.datei).toMatch(/^(https:\/\/\S+|eigen:\S+)$/);
      if (e.quelle.startsWith('eigen:')) {
        expect(['CC BY-SA 4.0', 'CC0-1.0'], e.datei).toContain(e.lizenz);
      } else {
        expect(e.lizenz, e.datei).toBe('CC0-1.0');
      }
      expect(e.dreiecke, e.datei).toBeGreaterThan(0);
      expect(e.dreiecke, e.datei).toBeLessThanOrEqual(3000);
      if (e.lod1Dreiecke !== undefined) {
        expect(e.lod1Dreiecke, e.datei).toBeLessThanOrEqual(800);
      }
      expect(['cylinder', 'capsule', 'convex'], e.datei).toContain(e.kollision.form);
      const abs = `${DIR}/${e.datei}`;
      const size = statSync(abs).size;
      expect(size, e.datei).toBeLessThanOrEqual(150 * 1024);
      expect(readFileSync(abs).includes('EXT_meshopt_compression'), e.datei).toBe(true);
      expect(third, e.datei).toContain(`- \`${e.datei}\` – `);
    }
  });
});
