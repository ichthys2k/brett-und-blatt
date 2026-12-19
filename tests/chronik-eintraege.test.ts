// Einzeleinträge der Chronik (docs/chronik/*.md): Dateiname und Form, damit das Zusammenführen nie scheitert.
import { describe, expect, it } from 'vitest';

interface Proc {
  execPath: string;
  getBuiltinModule(name: 'node:child_process'): {
    spawnSync(file: string, args: string[], options: { encoding: 'utf8' }): { status: number | null; stdout: string; stderr: string };
  };
}
const process = (globalThis as unknown as { process: Proc }).process;
const { spawnSync } = process.getBuiltinModule('node:child_process');

describe('Chronik-Einzeleinträge', () => {
  it('haben gültige Namen und Form', () => {
    const r = spawnSync(process.execPath, ['scripts/chronik-zusammenfuehren.mjs', '--pruefen'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});
