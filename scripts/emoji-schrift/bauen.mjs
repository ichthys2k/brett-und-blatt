// Baut die Emoji-Schrift „Brett und Blatt Emoji“ aus den Symbolen des Katalogs (Vorhaben #1520).
//
//   node scripts/emoji-schrift/bauen.mjs
//
// Quelle: `packages/ui/src/icons/sprite.ts` (SVG je Symbol) und `catalog.ts` (welche Emoji ein Symbol ersetzt).
// Jedes Emoji (ohne Variantenwähler) wird zu einem Farbglyphen in COLRv0 (Chrome, Edge, Firefox, Safari/iOS): `currentColor` folgt der
// Textfarbe, das Gold ist fest. Ergebnis (wird eingecheckt, gut 20 KB):
//   apps/web/src/assets/schrift/bub-emoji.woff2 – die Schrift
//   apps/web/src/assets/schrift/bub-emoji.css   – @font-face mit unicode-range (nur diese Zeichen)
//   apps/web/src/assets/schrift/bub-emoji.json  – Liste der abgedeckten Zeichen (prüft `tests/emoji-schrift.test.ts`)
// Werkzeug: nanoemoji und fonttools in einer eigenen Python-Umgebung unter ~/.cache/brett-und-blatt-schrift (einmalig, Netz nötig).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ziel = join(root, 'apps/web/src/assets/schrift');
const venv = join(homedir(), '.cache/brett-und-blatt-schrift');
const bin = (name) => join(venv, 'bin', name);

/** Liest `name: 'svg'` bzw. `'name': 'svg'` aus dem Sprite und `glyphs: [...]` je Symbol aus dem Katalog. */
export function leseKatalog() {
  const sprite = readFileSync(join(root, 'packages/ui/src/icons/sprite.ts'), 'utf8');
  const katalog = readFileSync(join(root, 'packages/ui/src/icons/catalog.ts'), 'utf8');
  const svgs = new Map();
  for (const m of sprite.matchAll(/^ {2}'?([\w-]+)'?: '(.*)',$/gm)) svgs.set(m[1], m[2]);
  const glyphen = new Map();
  for (const m of katalog.matchAll(/^ {2}'?([\w-]+)'?: \{ label: '[^']*', glyphs: \[(.*)\] \},$/gm)) {
    glyphen.set(m[1], [...m[2].matchAll(/'([^']+)'/g)].map((g) => g[1]));
  }
  return { svgs, glyphen };
}

/** Zeichen, die die Schrift abdeckt: nur Einzelzeichen, ohne Variantenwähler, ohne Raumcode-Emoji, die echte Emoji bleiben. */
export function zeichenListe({ svgs, glyphen }, behalten = []) {
  const liste = new Map();
  for (const [name, gl] of glyphen) {
    if (!svgs.has(name)) continue;
    for (const g of gl) {
      const punkte = [...g.replace(/️/g, '')];
      if (punkte.length !== 1) continue;
      if (behalten.includes(punkte[0])) continue;
      liste.set(punkte[0].codePointAt(0), name);
    }
  }
  return liste;
}

/** Die 16 Raumcode-Emoji (bleiben echte Emoji, auch nicht als Bild). */
export function raumEmoji() {
  const quelle = readFileSync(join(root, 'packages/online/src/codes.ts'), 'utf8');
  const block = /ROOM_EMOJIS = \[([\s\S]*?)\] as const/.exec(quelle)?.[1] ?? '';
  return [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

/**
 * Emoji, für die es ein gemaltes Bild gibt: zuerst die freigestellten Symbole der Spiele (`symbole.json`), dann die gemalten Avatare.
 * Ohne die Zeichen der Vektorschrift (`vektor`) und ohne Raumcode-Emoji; nur Einzelzeichen.
 */
export function bildListe(vektor, raum) {
  const einzel = (g) => {
    const punkte = [...g.replace(/\uFE0F/g, '')];
    return punkte.length === 1 ? punkte[0] : null;
  };
  const liste = new Map();
  // Jedes Spiel darf unter `src/ui/symbole.json` (Emoji → Dateiname ohne Endung) und `src/ui/symbole/<name>.webp` eigene Bilder ablegen.
  for (const spiel of readdirSync(join(root, 'packages/games')).sort()) {
    const karte = join(root, 'packages/games', spiel, 'src/ui/symbole.json');
    if (!existsSync(karte)) continue;
    for (const [g, datei] of Object.entries(JSON.parse(readFileSync(karte, 'utf8')))) {
      const z = einzel(g);
      if (z && !liste.has(z.codePointAt(0))) liste.set(z.codePointAt(0), join(root, 'packages/games', spiel, `src/ui/symbole/${datei}.webp`));
    }
  }
  // Dasselbe für das Paket Brezelbach (`packages/brezelbach/src/symbole.json`).
  const brezel = join(root, 'packages/brezelbach/src/symbole.json');
  if (existsSync(brezel)) {
    for (const [g, datei] of Object.entries(JSON.parse(readFileSync(brezel, 'utf8')))) {
      const z = einzel(g);
      if (z && !liste.has(z.codePointAt(0))) liste.set(z.codePointAt(0), join(root, `packages/brezelbach/src/symbole/${datei}.webp`));
    }
  }
  const avatare = JSON.parse(readFileSync(join(root, 'apps/web/src/lib/avatarMap.json'), 'utf8'));
  for (const [g, slug] of Object.entries(avatare)) {
    const z = einzel(g);
    const punkt = z?.codePointAt(0);
    if (punkt && !liste.has(punkt)) liste.set(punkt, join(root, `apps/web/src/assets/avatare/avatar-${slug}.webp`));
  }
  // Zuletzt die feste Zuordnung zu Bildern, die es an anderer Stelle schon gibt (`bilder-zuordnung.json`: Emoji → Pfad im Repo).
  for (const [g, datei] of Object.entries(JSON.parse(readFileSync(join(root, 'scripts/emoji-schrift/bilder-zuordnung.json'), 'utf8')))) {
    const z = einzel(g);
    if (z && !liste.has(z.codePointAt(0))) liste.set(z.codePointAt(0), join(root, datei));
  }
  const gesperrt = new Set([...vektor.keys(), ...raum.map((g) => einzel(g)?.codePointAt(0))]);
  return new Map([...liste].filter(([punkt, datei]) => !gesperrt.has(punkt) && existsSync(datei)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(bin('nanoemoji'))) {
    console.log('Richte die Python-Umgebung ein …');
    execFileSync('python3', ['-m', 'venv', venv], { stdio: 'inherit' });
    execFileSync(bin('pip'), ['install', '-q', 'nanoemoji', 'fonttools', 'brotli'], { stdio: 'inherit' });
  }
  const katalog = leseKatalog();
  const liste = zeichenListe(katalog);
  const arbeit = join(tmpdir(), `bub-schrift-${process.pid}`);
  rmSync(arbeit, { recursive: true, force: true });
  mkdirSync(join(arbeit, 'svg'), { recursive: true });
  for (const [punkt, name] of liste) {
    const innen = katalog.svgs.get(name).replaceAll('var(--bub-icon-gold,#c9962b)', '#c9962b');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${innen}</svg>`;
    writeFileSync(join(arbeit, 'svg', `emoji_u${punkt.toString(16)}.svg`), svg);
  }
  const env = { ...process.env, PATH: `${join(venv, 'bin')}:${process.env.PATH}` };
  const dateien = [...liste.keys()].map((p) => join(arbeit, 'svg', `emoji_u${p.toString(16)}.svg`));
  execFileSync(bin('nanoemoji'), ['--color_format', 'glyf_colr_0', '--family', 'Brett und Blatt Emoji', '--output_file', 'bub-emoji.ttf', '--build_dir', join(arbeit, 'build'), ...dateien], { env, stdio: 'inherit', cwd: arbeit });
  mkdirSync(ziel, { recursive: true });
  execFileSync(bin('python'), ['-c', `from fontTools.ttLib import TTFont; f=TTFont(${JSON.stringify(join(arbeit, 'build/bub-emoji.ttf'))}); f.flavor='woff2'; f.save(${JSON.stringify(join(ziel, 'bub-emoji.woff2'))})`], { stdio: 'inherit' });
  const punkte = [...liste.keys()].sort((a, b) => a - b);
  const bereich = punkte.map((p) => `U+${p.toString(16).toUpperCase()}`).join(', ');
  const kopf = '/* Erzeugt von scripts/emoji-schrift/bauen.mjs – nicht von Hand bearbeiten. */\n';
  const face = (family) => `@font-face {\n  font-family: '${family}';\n  src: url('./bub-emoji.woff2') format('woff2');\n  unicode-range: ${bereich};\n  font-display: swap;\n}\n`;
  // Bitmap-Schrift mit gemalten Bildern (sbix: Chrome, Edge, Safari)
  const bilder = bildListe(liste, raumEmoji());
  mkdirSync(join(arbeit, 'bilder'), { recursive: true });
  writeFileSync(join(arbeit, 'bilder.json'), JSON.stringify([...bilder].map(([punkt, datei]) => ({ punkt, datei }))));
  execFileSync(bin('python'), [join(root, 'scripts/emoji-schrift/bilder.py'), join(arbeit, 'bilder.json'), join(arbeit, 'bilder')], { stdio: 'inherit' });
  const bildDateien = readdirSync(join(arbeit, 'bilder')).map((d) => join(arbeit, 'bilder', d));
  execFileSync(bin('nanoemoji'), ['--color_format', 'sbix', '--family', 'Brett und Blatt Emoji Bilder', '--output_file', 'bub-emoji-bilder.ttf', '--build_dir', join(arbeit, 'build-bilder'), ...bildDateien], { env, stdio: 'inherit', cwd: arbeit });
  execFileSync(bin('python'), ['-c', `from fontTools.ttLib import TTFont; f=TTFont(${JSON.stringify(join(arbeit, 'build-bilder/bub-emoji-bilder.ttf'))}); f.flavor='woff2'; f.save(${JSON.stringify(join(ziel, 'bub-emoji-bilder.woff2'))})`], { stdio: 'inherit' });
  const bildPunkte = [...bilder.keys()].sort((a, b) => a - b);
  writeFileSync(join(ziel, 'bub-emoji.css'), kopf + face('Brett und Blatt Emoji') + `@font-face {\n  font-family: 'Brett und Blatt Emoji';\n  src: url('./bub-emoji-bilder.woff2') format('woff2');\n  unicode-range: ${bildPunkte.map((p) => `U+${p.toString(16).toUpperCase()}`).join(', ')};\n  font-display: swap;\n}\n`);
  writeFileSync(join(ziel, 'bub-emoji.json'), `${JSON.stringify({ zeichen: punkte, symbol: Object.fromEntries(punkte.map((p) => [p, liste.get(p)])), bilder: bildPunkte }, null, 2)}\n`);
  rmSync(arbeit, { recursive: true, force: true });
  console.log(`Schrift mit ${punkte.length} Symbolen und ${bildPunkte.length} Bildern geschrieben nach ${ziel}`);
}
