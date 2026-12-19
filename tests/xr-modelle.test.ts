/**
 * VR-Taverne T0 (#907) & 3D-Physik P3 (#1457): Jede Modelldatei der VR-App hat Quelle und Lizenz
 * (Fremdmodelle nur CC0-1.0, selbst erzeugte Modelle mit `eigen:` auch CC BY-SA 4.0) in
 * `apps/xr/modelle.json`, steht in THIRD_PARTY.md und bleibt klein. Neue Modelle nur über
 * `node scripts/xr/modell-uebernehmen.mjs`.
 */
import { describe, expect, it } from 'vitest';

interface Fs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
  readFileSync(path: string): { includes(text: string): boolean };
  readdirSync(path: string): string[];
  statSync(path: string): { size: number };
}
const { existsSync, readFileSync, readdirSync, statSync } = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');
const join = (a: string, b: string) => `${a}/${b}`;

const DIR = 'apps/xr/public/modelle';
const files = existsSync(DIR) ? readdirSync(DIR) : [];
const list = JSON.parse(readFileSync('apps/xr/modelle.json', 'utf8')) as { datei: string; titel: string; autor: string; quelle: string; lizenz: string; dreiecke: number }[];
const third = readFileSync('THIRD_PARTY.md', 'utf8');

describe('Modelle der VR-App (T0)', () => {
  it('im Ordner liegen nur GLB-Dateien', () => {
    expect(files.filter((f) => !f.endsWith('.glb'))).toEqual([]);
  });

  it('jede Datei steht in modelle.json und umgekehrt', () => {
    expect(files.sort()).toEqual(list.map((e) => e.datei).sort());
  });

  it('jeder Eintrag: Fremdmodelle CC0-1.0, eigene Modelle CC0-1.0 oder CC BY-SA 4.0, Titel und Urheber', () => {
    for (const e of list) {
      expect(e.quelle, e.datei).toMatch(/^(https:\/\/\S+|eigen:\S+)$/);
      if (e.quelle.startsWith('eigen:')) {
        expect(['CC0-1.0', 'CC BY-SA 4.0'], e.datei).toContain(e.lizenz);
        expect(existsSync(e.quelle.slice(6)), e.quelle).toBe(true);
      } else {
        expect(e.lizenz, e.datei).toBe('CC0-1.0');
      }
      expect(e.titel.length).toBeGreaterThan(0);
      expect(e.autor.length).toBeGreaterThan(0);
      expect(e.dreiecke).toBeGreaterThan(0);
    }
  });

  it('jede Datei ist in THIRD_PARTY.md genannt', () => {
    for (const e of list) expect(third, e.datei).toContain(`- \`${e.datei}\` – `);
  });

  it('keine Datei über 2 MB, alle zusammen unter 30 MB', () => {
    let total = 0;
    for (const f of files) {
      const size = statSync(join(DIR, f)).size;
      total += size;
      expect(size, f).toBeLessThanOrEqual(2 * 1024 * 1024);
    }
    expect(total).toBeLessThan(30 * 1024 * 1024);
  });

  it('jede Datei ist meshopt-komprimiert (durch die Leitung gegangen)', () => {
    for (const f of files) expect(readFileSync(join(DIR, f)).includes('EXT_meshopt_compression'), f).toBe(true);
  });
});

const TEX = 'apps/xr/public/texturen';
const texFiles = existsSync(TEX) ? readdirSync(TEX) : [];
const texList = JSON.parse(readFileSync('apps/xr/texturen.json', 'utf8')) as { name: string; dateien: string[]; lizenz: string; quelle: string; titel: string; autor: string }[];

describe('Kacheltexturen der VR-App (T1)', () => {
  it('jede Datei steht in texturen.json und umgekehrt, nur WebP', () => {
    expect(texFiles.sort()).toEqual(texList.flatMap((e) => e.dateien).sort());
    expect(texFiles.every((f) => f.endsWith('.webp'))).toBe(true);
  });

  it('jeder Eintrag: Fremdtexturen CC0 mit https-Quelle, eigene (eigen:) auch CC BY-SA 4.0, Farbe immer dabei, in THIRD_PARTY.md genannt', () => {
    for (const e of texList) {
      if (e.quelle.startsWith('eigen:')) expect(['CC0-1.0', 'CC BY-SA 4.0'], e.name).toContain(e.lizenz);
      else {
        expect(e.lizenz, e.name).toBe('CC0-1.0');
        expect(e.quelle).toMatch(/^https:\/\/\S+$/);
      }
      expect(e.dateien).toContain(`${e.name}-farbe.webp`);
      expect(third).toContain(`- \`texturen/${e.name}-*.webp\` – `);
    }
  });

  it('keine Textur über 1 MB, alle zusammen unter 10 MB', () => {
    let total = 0;
    for (const f of texFiles) {
      const size = statSync(join(TEX, f)).size;
      total += size;
      expect(size, f).toBeLessThanOrEqual(1024 * 1024);
    }
    expect(total).toBeLessThan(10 * 1024 * 1024);
  });

  it('die Taverne nutzt nur vorhandene Texturen', () => {
    const source = readFileSync('apps/xr/src/scene/tavern/materials.ts', 'utf8');
    const names = /export type TileName = ([^;]+);/.exec(source)![1]!.match(/'([a-z-]+)'/g)!.map((n) => n.slice(1, -1));
    for (const n of names) expect(texList.map((e) => e.name), n).toContain(n);
  });
});
