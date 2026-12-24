// Prüfumfang der CI (#1117): leitet aus den geänderten Dateien ab, was geprüft werden muss.
//
//   node scripts/ci-umfang.mjs                       # gegen origin/main (Zusammenfassung lesbar)
//   node scripts/ci-umfang.mjs --basis <rev> [--ziel <rev>] [--json]
//   node scripts/ci-umfang.mjs --voll                # alles prüfen
//   node scripts/ci-umfang.mjs --json --dateien <datei> …   # Umfang für eine feste Liste (Tests)
//
// In der CI schreibt das Skript seine Ergebnisse nach $GITHUB_OUTPUT (siehe .github/workflows/ci.yml).
//
// Regeln (bewusst vorsichtig: Was das Skript nicht einordnen kann, löst die volle Prüfung aus):
// - Ein Spiel (`packages/games/<id>`) betrifft sich selbst und alle Pakete, die davon abhängen
//   (z. B. `quiz-<id>`, der Spieleserver). Geprüft werden dann nur diese Spiele: ihre Tests und der
//   Browser-Rauchtest.
// - Ein gemeinsames Paket (`packages/engine`, `packages/ui`, …) betrifft alle Pakete, die es
//   (auch über Umwege) nutzen – bei Engine und Baukasten also alle Spiele.
//   Der HUD-Kern (`packages/hud`, #1803) betrifft so die Welten mit HUD und die Web-App (Pass-Block `inventar`).
// - Abhängigkeiten sind die aus `package.json` und die Importe im Quelltext (`@brett-und-blatt/…` und relative Pfade
//   in andere Pakete). Importe aus `test/` reichen nicht weiter: Sie lassen nur die Tests des Pakets mitlaufen.
// - Die Web-App (`apps/web`) betrifft den Rauchtest aller Spiele und die Konsolen-Proben.
// - Inhalte (`content/<ordner>`) betreffen jedes Paket, dessen Quelltext den Ordner nennt.
// - Doku (`docs/`, `*.md`, Issue-Vorlagen, `.agent/`) betrifft nur die Repo-Tests unter `tests/`.
// - Wurzel-Dateien (package.json, Lockfile, tsconfig, vitest.config.ts), `scripts/` und der
//   Workflow selbst lösen die volle Prüfung aus.
// - Das SNES-ROM wird nur geprüft, wenn sich `apps/snes`, die Engine oder die Regeln eines Spiels
//   ändern, das das ROM nachbildet (dann nur diese Spiele über SNES_SPIELE).
// - Schlank (PR und Push auf main, `CI_SCHLANK=true`/`--schlank`): Der Rauchtest läuft nur für die direkt betroffenen
//   Spiele, bei vielen betroffenen Spielen für eine feste Stichprobe (höchstens `STICHPROBE`), die Konsolen-Proben
//   nur bei Änderungen an der Konsolen-Oberfläche selbst. Alles Übrige prüft der nächtliche Lauf mit `voll`.
// Die Repo-Tests unter `tests/` (lesen viele Dateien direkt, ohne Import) und die Typprüfung laufen immer.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

// ---------------------------------------------------------------------------
// Argumente

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const voll = args.includes('--voll') || process.env.CI_VOLL === 'true';
// Auf main: Derselbe Stand (gleicher Baum) hat im PR schon alle Prüfungen bestanden.
const geprueft = process.env.CI_GEPRUEFT === 'true';
const schlank = args.includes('--schlank') || process.env.CI_SCHLANK === 'true';
const json = args.includes('--json');
const ziel = arg('--ziel') ?? 'HEAD';
const basis = arg('--basis') ?? (process.env.CI_BASIS || 'origin/main');

// ---------------------------------------------------------------------------
// Pakete des Workspace mit ihren Abhängigkeiten

/** @type {Map<string, { name: string, dir: string, deps: string[], testDeps?: Set<string> }>} Verzeichnis → Paket */
const packages = new Map();
const workspaceDirs = ['apps', 'packages', 'packages/games', 'packages/worlds'];
for (const parent of workspaceDirs) {
  if (!existsSync(join(root, parent))) continue;
  for (const entry of readdirSync(join(root, parent))) {
    const dir = `${parent}/${entry}`;
    const file = join(root, dir, 'package.json');
    if (!existsSync(file)) continue;
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }).filter((d) =>
      d.startsWith('@brett-und-blatt/'),
    );
    packages.set(dir, { name: pkg.name, dir, deps });
  }
}
const byName = new Map([...packages.values()].map((p) => [p.name, p]));
// apps/snes ist kein pnpm-Paket, gehört aber hier wie eins behandelt.
if (!packages.has('apps/snes')) packages.set('apps/snes', { name: 'apps/snes', dir: 'apps/snes', deps: [] });

/** Paketverzeichnis einer Datei (das längste passende) oder null. */
function packageOf(file) {
  let best = null;
  for (const dir of packages.keys()) {
    if ((file === dir || file.startsWith(`${dir}/`)) && (!best || dir.length > best.length)) best = dir;
  }
  return best;
}

/** Alle Pakete, die (auch über Umwege) von einem der gegebenen abhängen, einschließlich ihrer selbst. */
function dependents(dirs) {
  const result = new Set(dirs);
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of packages.values()) {
      if (result.has(pkg.dir)) continue;
      if (pkg.deps.some((d) => result.has(byName.get(d)?.dir))) {
        result.add(pkg.dir);
        grew = true;
      }
    }
  }
  return result;
}

/** Quelltext-Dateien eines Pakets (ohne node_modules und dist). */
function sourceFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const entry of readdirSync(join(root, d))) {
      if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
      const path = `${d}/${entry}`;
      if (statSync(join(root, path)).isDirectory()) walk(path);
      else if (/\.(ts|tsx|mjs|js)$/.test(entry)) out.push(path);
    }
  };
  walk(dir);
  return out;
}

// Importe aus dem Quelltext: `from '…'`, `import '…'`, `import('…')`, `require('…')` und `vi.mock('…')`.
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bvi\.mock\s*\(\s*)['"]([^'"\n]+)['"]/g;

/** Ergänzt `deps` (Quelltext) und `testDeps` (nur Tests) um das, was die Dateien wirklich importieren. */
function addImports(pkg) {
  const deps = new Set(pkg.deps);
  pkg.testDeps = new Set();
  for (const file of sourceFiles(pkg.dir)) {
    const test = file.slice(pkg.dir.length).includes('/test/');
    for (const [, spec] of readFileSync(join(root, file), 'utf8').matchAll(IMPORT)) {
      let name = null;
      if (spec.startsWith('@brett-und-blatt/')) name = spec.split('/').slice(0, 2).join('/');
      else if (spec.startsWith('.')) {
        const target = packageOf(posix.join(posix.dirname(file), spec));
        if (target && target !== pkg.dir) name = packages.get(target).name;
      }
      if (!name || name === pkg.name || !byName.has(name)) continue;
      if (test) pkg.testDeps.add(name);
      else deps.add(name);
    }
  }
  pkg.deps = [...deps];
}
for (const pkg of packages.values()) if (pkg.dir !== 'apps/snes') addImports(pkg);

const playable = (id) => {
  try {
    return !/\bdraft:\s*true\b/.test(readFileSync(join(root, 'packages/games', id, 'src/meta.ts'), 'utf8'));
  } catch {
    return false;
  }
};
const allGames = [...packages.keys()].filter((d) => d.startsWith('packages/games/')).map((d) => d.slice('packages/games/'.length));

/** Spiele, die das SNES-ROM nachbildet (Adapter in apps/snes/test/spiele). */
const snesGames = (() => {
  const ids = new Set();
  const dir = join(root, 'apps/snes/test/spiele');
  if (!existsSync(dir)) return ids;
  for (const file of readdirSync(dir)) {
    for (const m of readFileSync(join(dir, file), 'utf8').matchAll(/packages\/games\/([a-z0-9-]+)\/src/g)) ids.add(m[1]);
  }
  return ids;
})();

// ---------------------------------------------------------------------------
// Geänderte Dateien

/** @returns {string[] | null} null, wenn der Vergleich nicht möglich ist (dann alles prüfen). */
function changedFiles() {
  if (voll) return null;
  const listed = args.indexOf('--dateien');
  if (listed >= 0) return args.slice(listed + 1);
  if (!basis || /^0+$/.test(basis)) return null;
  try {
    git('cat-file', '-e', `${basis}^{commit}`);
  } catch {
    return null;
  }
  // Drei Punkte: nur, was auf dem Zweig seit der gemeinsamen Basis geändert wurde.
  return git('diff', '--name-only', `${basis}...${ziel}`).split('\n').filter(Boolean);
}

const DOC = [/^docs\//, /\.md$/, /^\.agent\//, /^\.github\/ISSUE_TEMPLATE\//, /^\.github\/workflows\/projekt-abgleich\.yml$/, /^LICENSE/, /^\.gitignore$/];
const VOLL = [/^package\.json$/, /^pnpm-lock\.yaml$/, /^pnpm-workspace\.yaml$/, /^tsconfig[^/]*\.json$/, /^vitest\.config\.ts$/, /^scripts\//, /^\.github\//, /^\.npmrc$/, /^\.node-version$/];

function scope(files) {
  if (files === null) return { voll: true, grund: voll ? 'volle Prüfung verlangt' : 'kein Vergleichsstand' };
  /** Direkt geänderte Pakete */
  const changed = new Set();
  /** Spiele, deren Regeln (src ohne ui) sich geändert haben – für das SNES-ROM */
  const rulesChanged = new Set();
  let docOnly = true;
  let webContent = false;
  for (const file of files) {
    if (DOC.some((re) => re.test(file))) continue;
    docOnly = false;
    if (file.startsWith('tests/')) continue; // laufen immer
    if (VOLL.some((re) => re.test(file))) return { voll: true, grund: `${file} betrifft alles` };
    const content = /^content\/([^/]+)\//.exec(file);
    if (content) {
      const needle = `content/${content[1]}`;
      for (const dir of packages.keys()) {
        if (dir === 'apps/snes') continue;
        if (!sourceFiles(dir).some((f) => readFileSync(join(root, f), 'utf8').includes(needle))) continue;
        // Die Web-App liest Inhalte nur im Lernen-Hub: Konsolen-Proben ja, Rauchtest aller Spiele nein.
        if (dir === 'apps/web') webContent = true;
        else changed.add(dir);
      }
      continue;
    }
    const dir = packageOf(file);
    if (!dir) return { voll: true, grund: `${file} lässt sich keinem Bereich zuordnen` };
    changed.add(dir);
    const game = /^packages\/games\/([^/]+)\/src\/(?!ui\/)/.exec(file);
    if (game) rulesChanged.add(game[1]);
  }
  return { voll: false, docOnly, changed, webContent, rulesChanged, grund: docOnly ? 'nur Doku' : `${changed.size} Bereich(e) geändert` };
}

const files = geprueft && !voll ? [] : changedFiles();
const s = scope(files);

// ---------------------------------------------------------------------------
// Ergebnis

// Schlanker Rauchtest: höchstens so viele Spiele (eine Rauchtest-Gruppe), gleichmäßig aus allen gewählt.
const STICHPROBE = 12;
// Änderungen, die die Konsolen-Proben im PR rechtfertigen (sonst nur im nächtlichen Lauf).
const KONSOLE_KERN = [/^apps\/web\/src\/console\//, /^apps\/web\/src\/(App|main)\.tsx?$/, /^apps\/web\/src\/lib\/(shell|controller)/, /^packages\/ui\/src\/konsole\//];
const stichprobe = (ids, n) => (ids.length <= n ? ids : Array.from({ length: n }, (_, i) => ids[Math.floor((i * ids.length) / n)]));

const TEST_DIRS = { 'apps/xr': 'apps/xr/test', 'apps/server': 'apps/server/test', 'apps/web': 'apps/web/test', 'apps/erweiterung': 'apps/erweiterung/test', 'apps/plasma': 'apps/plasma/test' };

let result;
if (geprueft && !voll) {
  result = {
    voll: false,
    grund: 'derselbe Stand ist im PR schon geprüft',
    pruefen: false,
    spiele: [],
    tests: [],
    server: false,
    browser: false,
    konsole: false,
    xr: false,
    snes: false,
    snesSpiele: [],
  };
} else if (s.voll) {
  result = {
    voll: true,
    grund: s.grund,
    pruefen: true,
    spiele: allGames.filter(playable),
    tests: [],
    server: true,
    browser: true,
    konsole: true,
    xr: true,
    snes: true,
    snesSpiele: [],
  };
} else {
  const affected = dependents(s.changed);
  const web = s.changed.has('apps/web');
  const gamesAffected = allGames.filter((id) => affected.has(`packages/games/${id}`));
  const alleSpiele = (web ? allGames : gamesAffected).filter(playable);
  // Schlank: direkt geänderte Spiele immer, sonst eine Stichprobe (auch bei Änderungen an der Web-App oder Engine).
  const direkt = alleSpiele.filter((id) => s.changed.has(`packages/games/${id}`));
  const spiele = !schlank || alleSpiele.length <= STICHPROBE ? alleSpiele : [...new Set([...direkt, ...stichprobe([...alleSpiele].sort(), STICHPROBE)])];
  const konsoleKern = !schlank || (files ?? []).some((f) => KONSOLE_KERN.some((re) => re.test(f)));
  // Gemeinsame Pakete, die die Web-App nutzt (Engine, Baukasten, …), verändern auch die Menüs.
  const webDeps = dependents([...s.changed].filter((d) => !d.startsWith('packages/games/') && !d.startsWith('packages/worlds/') && !d.startsWith('apps/')));
  if (s.webContent) affected.add('apps/web');
  // Pakete, deren Tests Betroffenes importieren.
  const testet = [...packages.values()].filter((p) => [...(p.testDeps ?? [])].some((d) => affected.has(byName.get(d).dir))).map((p) => p.dir);
  const tests = [...new Set([...affected, ...testet])]
    .map((dir) => TEST_DIRS[dir] ?? (dir.startsWith('packages/') ? `${dir}/test` : null))
    .filter((dir) => dir && existsSync(join(root, dir)))
    .sort();
  const snesAll = s.changed.has('apps/snes') || s.changed.has('packages/engine');
  const snesSpiele = [...s.rulesChanged].filter((id) => snesGames.has(id)).sort();
  result = {
    voll: false,
    grund: s.grund,
    pruefen: true,
    spiele,
    tests,
    server: affected.has('apps/server') || affected.has('apps/cli'),
    browser: spiele.length > 0,
    konsole: (web || s.webContent || webDeps.has('apps/web')) && konsoleKern,
    xr: affected.has('apps/xr'),
    snes: snesAll || snesSpiele.length > 0,
    snesSpiele: snesAll ? [] : snesSpiele,
  };
}

// Rauchtest auf mehrere Läufer verteilen: etwa 20 s je Spiel, Ziel unter 6 min je Läufer.
const shards = result.browser ? Math.min(4, Math.max(1, Math.ceil(result.spiele.length / 15))) : 0;
result.rauchtestTeile = Array.from({ length: shards }, (_, i) => i + 1);
// Alle Tests dauern etwa 10 min: dann auf drei Läufer verteilen (vitest --shard).
result.testTeile = !result.pruefen ? [] : result.voll ? [1, 2, 3] : [1];

if (json) {
  console.log(JSON.stringify({ basis, ziel, dateien: files, ...result }, null, 2));
} else {
  const ja = (b) => (b ? 'ja' : 'nein');
  console.log(`Prüfumfang ${basis}...${ziel}: ${result.grund}`);
  if (files) console.log(`  geänderte Dateien: ${files.length}`);
  console.log(`  Tests:     ${!result.pruefen ? 'keine' : result.voll ? 'alle' : ['tests/', ...result.tests].join(' ')}`);
  console.log(`  Rauchtest: ${result.browser ? `${result.spiele.length} Spiel(e) auf ${shards} Läufer(n)` : 'nein'}`);
  console.log(`  Server-Rauchtest: ${ja(result.server)}, Konsolen-Proben: ${ja(result.konsole)}, VR-Build: ${ja(result.xr)}`);
  console.log(`  SNES-Prüfung: ${result.snes ? (result.snesSpiele.length ? result.snesSpiele.join(' ') : 'alle Spiele') : 'nein'}`);
}

if (process.env.GITHUB_OUTPUT) {
  const out = {
    voll: result.voll,
    pruefen: result.pruefen,
    spiele: result.spiele.join(' '),
    tests: result.voll ? '' : ['tests/', ...result.tests].join(' '),
    server: result.server,
    browser: result.browser,
    konsole: result.konsole,
    xr: result.xr,
    snes: result.snes,
    snes_spiele: result.snesSpiele.join(','),
    rauchtest_teile: JSON.stringify(result.rauchtestTeile),
    test_teile: JSON.stringify(result.testTeile),
  };
  appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(out).map(([k, v]) => `${k}=${v}\n`).join(''));
}
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Prüfumfang\n\n${result.grund}\n\n- Tests: ${!result.pruefen ? '–' : result.voll ? 'alle' : ['tests/', ...result.tests].join(', ')}\n- Rauchtest: ${result.browser ? `${result.spiele.length} Spiel(e)` : '–'}\n- Konsolen-Proben: ${result.konsole ? 'ja' : '–'}\n- SNES: ${result.snes ? result.snesSpiele.join(', ') || 'alle' : '–'}\n`,
  );
}
