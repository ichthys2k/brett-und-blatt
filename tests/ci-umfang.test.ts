// Prüfumfang der CI (scripts/ci-umfang.mjs): Was eine Änderung betreffen kann, wird geprüft – nicht mehr, nicht weniger.
import { describe, expect, it } from 'vitest';

// Ohne Node-Typen im Projekt (wie tests/bot-portraits.test.ts).
interface Proc {
  execPath: string;
  env: Record<string, string | undefined>;
  getBuiltinModule(name: 'node:child_process'): {
    execFileSync(file: string, args: string[], options: { encoding: 'utf8'; env: Record<string, string | undefined> }): string;
  };
}
const process = (globalThis as unknown as { process: Proc }).process;
const { execFileSync } = process.getBuiltinModule('node:child_process');

interface Umfang {
  voll: boolean;
  pruefen: boolean;
  spiele: string[];
  tests: string[];
  server: boolean;
  browser: boolean;
  konsole: boolean;
  xr: boolean;
  snes: boolean;
  snesSpiele: string[];
}

const umfang = (...dateien: string[]): Umfang => umfangMit({}, ...dateien);

const umfangMit = (env: Record<string, string>, ...dateien: string[]): Umfang =>
  JSON.parse(
    execFileSync(process.execPath, ['scripts/ci-umfang.mjs', '--json', '--dateien', ...dateien], {
      encoding: 'utf8',
      env: { ...process.env, CI_VOLL: '', CI_GEPRUEFT: '', CI_SCHLANK: '', ...env, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '' },
    }),
  );

describe('Prüfumfang der CI', () => {
  it('Doku allein: nur die Repo-Tests', () => {
    const u = umfang('docs/CHRONIK.md', 'packages/games/go/README.md', '.agent/workflows/issue-bearbeiten.md');
    expect(u.voll).toBe(false);
    expect(u.pruefen).toBe(true);
    expect(u.tests).toEqual([]);
    expect(u.browser).toBe(false);
    expect(u.konsole).toBe(false);
    expect(u.snes).toBe(false);
  });

  it('Regeln eines Spiels: dieses Spiel, der Server und das ROM nur für dieses Spiel', () => {
    const u = umfang('packages/games/tic-tac-toe/src/rules.ts');
    expect(u.spiele).toEqual(expect.arrayContaining(['tic-tac-toe']));
    expect(u.spiele).not.toContain('chess');
    expect(u.tests).toEqual(expect.arrayContaining(['packages/games/tic-tac-toe/test', 'apps/server/test']));
    expect(u.server).toBe(true);
    expect(u.konsole).toBe(false);
    expect(u.snesSpiele).toEqual(['tic-tac-toe']);
  });

  it('Oberfläche eines Spiels: kein SNES', () => {
    const u = umfang('packages/games/go/src/ui/index.tsx');
    expect(u.spiele).toContain('go');
    expect(u.snes).toBe(false);
  });

  it('Engine: alle Spiele, alle SNES-Spiele, Konsolen-Proben', () => {
    const u = umfang('packages/engine/src/types.ts');
    expect(u.spiele.length).toBeGreaterThan(40);
    expect(u.snes).toBe(true);
    expect(u.snesSpiele).toEqual([]);
    expect(u.konsole).toBe(true);
  });

  it('Web-App: Rauchtest aller Spiele und Konsolen-Proben', () => {
    const u = umfang('apps/web/src/App.tsx');
    expect(u.spiele.length).toBeGreaterThan(40);
    expect(u.konsole).toBe(true);
    expect(u.tests).toContain('apps/web/test');
  });

  it('Inhalte: die Spiele, die den Ordner nutzen', () => {
    const u = umfang('content/paare/tiere.txt');
    expect(u.spiele).toContain('pairs');
    expect(u.spiele).not.toContain('chess');
  });

  it('SNES-ROM: SNES-Prüfung, sonst nichts', () => {
    const u = umfang('apps/snes/src/main.c');
    expect(u.snes).toBe(true);
    expect(u.browser).toBe(false);
  });

  it('Weltpaket welt3d: welt3d-, Welten- und web-Tests, kein Spiele-Rauchtest und kein SNES', () => {
    const u = umfang('packages/welt3d/src/light/loop.ts');
    expect(u.tests).toEqual(expect.arrayContaining(['apps/web/test', 'packages/welt3d/test', 'packages/worlds/gipfelhuepfer/test']));
    // Nur Spiele, deren Tests Teile der Web-App importieren.
    expect(u.tests.filter((t) => t.startsWith('packages/games/')).length).toBeLessThan(5);
    expect(u.tests).not.toContain('packages/games/chess/test');
    expect(u.browser).toBe(false);
    expect(u.snes).toBe(false);
  });

  it('HUD-Kern (packages/hud, #1803): eigene Tests, Welten mit HUD und web-Tests, kein Spiele-Rauchtest und kein SNES', () => {
    const u = umfang('packages/hud/src/light/containers.ts');
    expect(u.voll).toBe(false);
    expect(u.tests).toEqual(expect.arrayContaining(['packages/hud/test', 'packages/worlds/kloetzchenland/test', 'apps/web/test']));
    // Nur Spiele, deren Tests Teile der Web-App importieren.
    expect(u.tests.filter((t) => t.startsWith('packages/games/')).length).toBeLessThan(5);
    expect(u.tests).not.toContain('packages/games/chess/test');
    expect(u.browser).toBe(false);
    expect(u.snes).toBe(false);
  });

  it('VR-App: ihre eigenen Tests', () => {
    expect(umfang('apps/xr/src/catalog.ts').tests).toContain('apps/xr/test');
  });

  it('Importe über Paketgrenzen zählen, auch ohne Eintrag in package.json', () => {
    // apps/web/test importiert Regeln aus Spielen.
    expect(umfang('packages/games/skat/src/premoves.ts').tests).toContain('apps/web/test');
    // apps/plasma/src importiert Quelltext der Erweiterung.
    expect(umfang('apps/erweiterung/src/webCrypto.ts').tests).toContain('apps/plasma/test');
    // Nur die Tests von packages/ui importieren packages/online: Sie laufen mit, ziehen aber nicht alle Spiele nach.
    const online = umfang('packages/online/src/features.ts');
    expect(online.tests).toContain('packages/ui/test');
    expect(online.spiele.length).toBeLessThan(12);
  });

  it('Lockfile, Skripte, Workflow und Unbekanntes: alles', () => {
    for (const datei of ['pnpm-lock.yaml', 'scripts/rauchtest.mjs', '.github/workflows/ci.yml', 'irgendwas.txt']) {
      expect(umfang(datei).voll, datei).toBe(true);
    }
  });

  describe('schlank (PR und main)', () => {
    const schlank = (...d: string[]) => umfangMit({ CI_SCHLANK: 'true' }, ...d);

    it('Web-App: Stichprobe statt aller Spiele, Konsolen-Proben nur bei Änderungen an der Konsole', () => {
      const lib = schlank('apps/web/src/lib/gameCatalog.ts');
      expect(lib.spiele.length).toBeLessThanOrEqual(12);
      expect(lib.spiele.length).toBeGreaterThan(0);
      expect(lib.konsole).toBe(false);
      expect(schlank('apps/web/src/console/screens.tsx').konsole).toBe(true);
      expect(umfang('apps/web/src/lib/gameCatalog.ts').spiele.length).toBeGreaterThan(12);
    });

    it('geändertes Spiel bleibt immer im Rauchtest; volle Prüfung bleibt voll', () => {
      expect(schlank('packages/games/go/src/ui/index.tsx').spiele).toContain('go');
      const v = schlank('package.json');
      expect(v.voll).toBe(true);
      expect(v.konsole).toBe(true);
      expect(v.spiele.length).toBeGreaterThan(12);
    });
  });
});
