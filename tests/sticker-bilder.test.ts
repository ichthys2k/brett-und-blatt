import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Zu jedem gemalten Menü-, Ehrungs-, Porträt- und Spielsymbol gehört ein Aufkleber für das Aussehen „Sticker“. */
const root = join(__dirname, '..');
const PAARE = [
  ['packages/ui/src/icons/gemalt', '.webp', 'packages/ui/src/icons/sticker/gemalt'],
  ['packages/ui/src/icons/farbig', '.svg', 'packages/ui/src/icons/sticker/farbig'],
  ['apps/web/src/assets/konsole', '.webp', 'apps/web/src/assets/sticker/konsole'],
  ['apps/web/src/assets/hof', '.webp', 'apps/web/src/assets/sticker/hof'],
  ['apps/web/src/assets/ehrung', '.webp', 'apps/web/src/assets/sticker/ehrung'],
  ['apps/web/src/assets/rahmen', '.webp', 'apps/web/src/assets/sticker/rahmen'],
  ['apps/web/src/assets/avatare', '.webp', 'apps/web/src/assets/sticker/avatare'],
] as const;
/** Funken-Animation und der unbenutzte Pass-Einband bleiben gemalt. */
const OHNE = new Set(['sterne', 'pass-einband']);

describe('Sticker-Bilder', () => {
  for (const [original, ending, sticker] of PAARE) {
    const names = readdirSync(join(root, original))
      .filter((file) => file.endsWith(ending))
      .map((file) => file.slice(0, -ending.length))
      .filter((name) => !OHNE.has(name));

    it(`${sticker} ist vollständig und lesbar`, () => {
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) {
        const file = join(root, sticker, `${name}.svg`);
        expect(existsSync(file), `${name} fehlt`).toBe(true);
        // Breite und Höhe braucht jedes SVG, das auf eine Leinwand oder als Textur gezeichnet wird.
        expect(readFileSync(file, 'utf8'), name).toMatch(/^<svg xmlns="[^"]+" viewBox="[^"]+" width="\d+" height="\d+">/);
      }
    });
  }
});
