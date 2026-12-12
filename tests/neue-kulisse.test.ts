/** Vorlage für neue 3D-Kulissen (#1498 K3): `scripts/3d/neue-kulisse.mjs`. */
/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
// @ts-expect-error – Skript ohne Typen
import { TABLE_KINDS, backdropFiles, componentName, exportName, registerBackdrop, validId } from '../scripts/3d/neue-kulisse.mjs';
import { TABLE_KINDS as KINDS } from '../packages/tisch3d/src/kulissen/types';
import registry from '../packages/tisch3d/src/kulissen/registry.ts?raw';

describe('neue-kulisse.mjs', () => {
  it('kennt dieselben Tischarten wie tisch3d', () => {
    expect(TABLE_KINDS).toEqual([...KINDS]);
  });
  it('prüft die Kennung und bildet Namen', () => {
    expect(validId('wirtsstube')).toBe(true);
    expect(validId('alter-hafen')).toBe(true);
    expect(validId('Wirtsstube')).toBe(false);
    expect(validId('a')).toBe(false);
    expect(componentName('alter-hafen')).toBe('AlterHafen');
    expect(exportName('alter-hafen')).toBe('alterHafen');
  });
  it('trägt die Kulisse in registry.ts ein (Import und Liste)', () => {
    const out = registerBackdrop(registry, 'alter-hafen');
    expect(out).toContain("import { alterHafen } from './alter-hafen';");
    expect(out).toMatch(/\[[\w, ]*alterHafen\]\.map\(\(b\) => \[b\.id, b\]\)/);
    // Alle bisherigen Kulissen bleiben drin.
    for (const m of registry.matchAll(/^import \{ (\w+) \} from '\.\/[\w-]+';$/gm)) expect(out).toContain(m[1]);
  });
  it('erzeugt Steckbrief und Komponente mit Kennung, Name und Tischarten', () => {
    const files = backdropFiles('alter-hafen', "Alter Hafen", ['brett', 'karten']);
    expect(Object.keys(files).sort()).toEqual(['AlterHafen.tsx', 'index.ts']);
    expect(files['index.ts']).toContain("id: 'alter-hafen'");
    expect(files['index.ts']).toContain("kinds: ['brett', 'karten']");
    expect(files['AlterHafen.tsx']).toContain('export function AlterHafen(');
    expect(files['AlterHafen.tsx']).toContain('<TableBursts spec={spec} />');
  });
});
