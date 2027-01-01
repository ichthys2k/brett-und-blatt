import { describe, expect, it } from 'vitest';
import { wegeMerker } from '../src/fuehrung';
import { neueStadt } from '../src/stadtNeu/viertel';
import { WEGE_GEMESSEN } from '../src/wegeGemessen';
import { holeUrWelt } from '../src/welt';

/*
 * Die Meter auf den Wegweisern sind vorab ausgemessen: Sonst sucht jedes Gerät beim Laden alle Wege selbst (auf schwachen Geräten
 * Sekunden). Schlägt der Test fehl, weil sich Gelände oder Häuser geändert haben, neu schreiben mit
 * `WEGE_SCHREIBEN=1 corepack pnpm exec vitest run packages/worlds/mutschelbach/test/wege-gemessen.test.ts`.
 */
interface Proc {
  env: Record<string, string | undefined>;
  getBuiltinModule(name: 'node:fs'): { writeFileSync(path: URL, text: string): void };
}
const process = (globalThis as unknown as { process: Proc }).process;

describe('Ausgemessene Fußwege der Wegweiser', () => {
  it('stimmen mit der heutigen Welt überein', () => {
    wegeMerker.vergessen();
    // Die neue Stadt baut auf der alten auf und stellt Wegweiser um: beide ausmessen, in der Reihenfolge wie beim Laden.
    neueStadt(holeUrWelt());
    const jetzt = wegeMerker.alle();
    if (process.env.WEGE_SCHREIBEN) {
      const zeilen = Object.entries(jetzt).map(([k, m]) => `  '${k}': ${m},`);
      process.getBuiltinModule('node:fs').writeFileSync(new URL('../src/wegeGemessen.ts', import.meta.url), `// Erzeugt von test/wege-gemessen.test.ts.\nexport const WEGE_GEMESSEN: Readonly<Record<string, number>> = {\n${zeilen.join('\n')}\n};\n`);
      return;
    }
    expect(WEGE_GEMESSEN).toEqual(jetzt);
  }, 60_000);
});
