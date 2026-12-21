/// <reference types="vite/client" />
/*
 * Repo-Prüfungen für Echtzeit-2D/3D-Welten unter `packages/worlds/*` und `@brett-und-blatt/welt3d/light` (#1611, W0 #1612).
 */
import type { WorldInfo } from '../packages/welt3d/src/light/types';
import { describe, expect, it } from 'vitest';

const metas = import.meta.glob<WorldInfo>('../packages/worlds/*/src/meta.ts', { eager: true, import: 'meta' });
const hudFiles = Object.keys(import.meta.glob('../packages/worlds/*/src/hud.ts'));
const tests = import.meta.glob<string>('../packages/worlds/*/test*/*.test.ts', { eager: true, query: '?raw', import: 'default' });
const nodeFs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: 'node:fs'): {
        readdirSync(path: URL): string[];
        readFileSync(path: URL, encoding: 'utf8'): string;
      };
    };
  }
).process.getBuiltinModule('node:fs');
const styles = Object.fromEntries(
  Object.keys(import.meta.glob('../packages/worlds/*/src/ui/*.css')).map((path) => [path, nodeFs.readFileSync(new URL(path, import.meta.url), 'utf8')]),
);

const folderOf = (path: string) => path.split('/')[3]!;

function runsWorldContractChecks(source: string): boolean {
  if (/of\s+worldContractChecks\(/.test(source)) return true;
  const assigned = /const\s+(\w+)\s*=\s*worldContractChecks\(/.exec(source);
  return assigned !== null && new RegExp(`of\\s+${assigned[1]}\\b`).test(source);
}

function runsHudContractChecks(source: string): boolean {
  if (/of\s+hudContractChecks\(/.test(source)) return true;
  const assigned = /const\s+(\w+)\s*=\s*hudContractChecks\(/.exec(source);
  return assigned !== null && new RegExp(`of\\s+${assigned[1]}\\b`).test(source);
}

const worlds = Object.entries(metas).map(([path, info]) => ({ folder: folderOf(path), info }));

describe('Welten-Repo-Regeln (#1612)', () => {
  it('jede fertige Welt führt die Vertragsprüfungen (worldContractChecks) wirklich aus', () => {
    const missing = worlds
      .filter(({ info }) => !info.draft)
      .filter(({ folder }) => !Object.entries(tests).some(([path, source]) => folderOf(path) === folder && runsWorldContractChecks(source)))
      .map(({ folder }) => folder);
    expect(missing).toEqual([]);
  });

  it('jede Welt mit src/hud.ts führt die HUD-Vertragsprüfungen (hudContractChecks) wirklich aus (#1803)', () => {
    expect(hudFiles.length).toBeGreaterThanOrEqual(1);
    const missing = hudFiles
      .map(folderOf)
      .filter((folder) => !Object.entries(tests).some(([path, source]) => folderOf(path) === folder && runsHudContractChecks(source)));
    expect(missing).toEqual([]);
  });

  it('Ordnername und Welt-id stimmen überein', () => {
    expect(worlds.filter(({ folder, info }) => folder !== info.id).map(({ folder }) => folder)).toEqual([]);
  });

  it('keine CSS-Klasse wird von zwei Welten benutzt', () => {
    const owners = new Map<string, Set<string>>();
    for (const [path, css] of Object.entries(styles)) {
      const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, name] of withoutComments.matchAll(/\.([a-zA-Z][\w-]*)/g)) {
        // Klassen gemeinsamer Pakete (Oberfläche, HUD, Strategie-Aufstellung) darf jede Welt unter ihrem eigenen Präfix anpassen.
        if (/^(?:bub|kns|hud|strat)-/.test(name!)) continue;
        const set = owners.get(name!) ?? new Set<string>();
        set.add(folderOf(path));
        owners.set(name!, set);
      }
    }
    const shared = [...owners].filter(([, set]) => set.size > 1).map(([name, set]) => `${name}: ${[...set].sort().join(', ')}`);
    expect(shared).toEqual([]);
  });

  it('@brett-und-blatt/welt3d/light importiert kein three, rapier oder react', () => {
    const dir = new URL('../packages/welt3d/src/light/', import.meta.url);
    const files = nodeFs.readdirSync(dir).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const file of files) {
      const src = nodeFs.readFileSync(new URL(file, dir), 'utf8');
      expect(src, file).not.toMatch(/from\s+['"](?:three|react|@react-three|@dimforge\/rapier)/);
    }
  });
});
