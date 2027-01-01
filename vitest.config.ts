import { defineConfig } from 'vitest/config';
import { ankiText } from './apps/web/ankitext.ts';
import { spielorte } from './apps/web/spielorte.ts';

export default defineConfig({
  // Inhaltsdateien als Anki-Text (`content/**/*.txt`, #792).
  plugins: [ankiText(), spielorte()],
  test: {
    include: ['packages/**/test/**/*.test.{ts,tsx}', 'apps/server/test/**/*.test.ts', 'apps/xr/test/**/*.test.ts', 'apps/snes/test/**/*.test.ts', 'tests/**/*.test.{ts,tsx}', 'apps/web/test/**/*.test.{ts,tsx}', 'apps/erweiterung/test/**/*.test.ts', 'apps/plasma/test/**/*.test.ts'],
    environment: 'node',
    // Der Bibel-Quiz-Katalog kommt im Betrieb vom Server; für alle Tests wird er einmal gesetzt.
    setupFiles: ['tests/katalog.ts'],
    // Die Prüfungen für Spielmodule spielen viele ganze Partien durch.
    testTimeout: 60_000,
  },
});
