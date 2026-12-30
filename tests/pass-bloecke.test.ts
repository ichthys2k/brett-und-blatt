import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ALL_PASS_BLOCK_NAMES, PART_PASS_BLOCK_NAMES } from '../packages/ui/src/sync/pass';

const root = fileURLToPath(new URL('..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === 'dist') return [];
    const path = `${dir}/${e.name}`;
    return e.isDirectory() ? sources(path) : /\.tsx?$/.test(e.name) ? [path] : [];
  });
}

describe('Blöcke des Passes', () => {
  it('jeder angemeldete Block steht in ALL_PASS_BLOCK_NAMES (sonst bliebe er beim Löschen liegen)', () => {
    const games = readdirSync(join(root, 'packages/games')).map((g) => `packages/games/${g}/src`);
    const found = new Set<string>();
    const split = new Set<string>();
    for (const file of ['apps/web/src', ...games].flatMap(sources)) {
      const text = readFileSync(join(root, file), 'utf8');
      const calls = text.split(/registerPassBlock(?:<[^\n]*?>)?\(\{/).slice(1);
      for (const call of calls) {
        const name = /\bname:\s*'([^']+)'/.exec(call)?.[1];
        expect(name, `${file}: Blockname nicht als Text`).toBeTruthy();
        found.add(name!);
        if (/^\s+parts:/m.test(call.split(/^\s*\}\);/m)[0]!)) split.add(name!);
      }
    }
    // Früherer Block (Gruppen im Aufbauspiel, bis 30.12.2026): Beim Löschen eines Passes geht er weiter mit.
    found.add('aufbau-gruppen');
    expect([...found].sort()).toEqual([...ALL_PASS_BLOCK_NAMES].sort());
    // Blöcke, die in Teile wachsen: Ohne Eintrag blieben ihre Teile beim Löschen liegen.
    expect([...split].sort()).toEqual([...PART_PASS_BLOCK_NAMES].sort());
  });
});
