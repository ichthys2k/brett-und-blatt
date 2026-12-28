// Bericht des Testspielers (#2577): Zeit je Kapitel neben dem Ziel, Lagerspitzen und Engpässe.
// Aufruf: node packages/fabrik/scripts/testspieler.mjs
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const result = spawnSync(
  'corepack',
  ['pnpm', 'exec', 'vitest', 'run', 'packages/fabrik/test/testspieler.test.ts', '-t', 'schafft alle Kapitel', '--disable-console-intercept'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, FABRIK_BERICHT: '1' }, shell: process.platform === 'win32' },
);
process.exit(result.status ?? 1);
