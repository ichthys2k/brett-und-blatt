// Zählt Emoji im Quellcode je Bereich (Vorhaben Emoji-Unabhängigkeit, #1520).
//
//   node scripts/emoji-zaehlen.mjs              # Tabelle je Bereich
//   node scripts/emoji-zaehlen.mjs --schreiben  # tests/emoji-baseline.json neu schreiben
//
// `tests/emoji-frei.test.ts` vergleicht die Zählung mit der Baseline: sie darf nur sinken.
// Gezählt werden nur Emoji, die KEINE unserer Schriften (Symbole und Bilder, `apps/web/src/assets/schrift/bub-emoji.json`)
// zeichnet – also die Stellen, an denen noch die Systemglyphe erscheint. Die 16 Raumcode-Emoji zählen nicht. Nicht gezählt: Tests, Skripte, Doku, `content/`
// (Lernstoff) und die Ausnahmen in `AUSNAHMEN`. Mit `--alle` zählt auch, was die Schrift schon abdeckt.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Gleich `EMOJI_PATTERN` in `packages/ui/src/icons/glyphs.ts` (der Test `icons.test.ts` prüft das). */
export const EMOJI_PATTERN =
  /[\u{1F000}-\u{1FAFF}][\uFE0F]?(?:\u200D[\u{1F000}-\u{1FAFF}\u2640\u2642\u2695-\u2708][\uFE0F]?)*|[\u2600-\u27BF\u2B50\u2B55\u2B1B\u2B1C\u231A\u231B\u23E9-\u23F3\u23F8-\u23FA\u2705\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u2764\u2934\u2935]\uFE0F?/gu;

/** Textsymbole, die der Bereich 2600–27BF mitfängt, die aber keine Emoji sind (✓ ✕ ★ ♥ …); sie folgen im Block „Kleine Symbole“. */
const TEXT_SYMBOLS = new Set([...'✓✕✗✘✔✖★☆♥♦♣♠♪♫☰✦✧✚✂✎✏☐☑☒♟♞♝♜♛♚♙♘♗♖♕♔☀☁☂☃❄❤✴'].map((c) => c));

/**
 * Dateien, in denen Emoji erlaubt bleiben, mit Grund:
 * - Raumcode und Kopplungs-Prüfzeichen: die 16 Emoji, die Cornelius ausdrücklich behält.
 * - Schlüssellisten: das Emoji ist ein gespeicherter Schlüssel, gezeigt wird das Bild (Block „Vorhandene Bilder“).
 */
export const AUSNAHMEN = new Set([
  'packages/online/src/codes.ts',
  // Das Suchmuster für Emoji selbst.
  'packages/ui/src/icons/glyphs.ts',
  'packages/online/src/pairing-crypto.ts',
  'packages/online/src/avatars.ts',
  'packages/engine/src/player-figure-pets.ts',
  'apps/web/src/lib/avatarMap.json',
  'apps/web/src/lib/avatarGuests.ts',
  'apps/web/src/lib/seatIdentity.ts',
  'packages/games/symbol-match/src/ui/symbole.json',
  'packages/games/drachenspiel/src/ui/symbole.json',
  'packages/brezelbach/src/symbole.json',
  'packages/games/color-sorter/src/ui/symbole.json',
]);

const SKIP_DIRS = new Set(['node_modules', 'dist', '.wrangler', 'test', 'tests', '.git', 'content', 'build']);
const EXT = /\.(ts|tsx|css|json|qml|html|mjs)$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) yield* walk(path);
    else if (EXT.test(name) && !/\.test\./.test(name) && info.size < 2_000_000) yield path;
  }
}

/** Bereich einer Datei: `games/<id>`, `packages/<name>`, `apps/<name>`. */
export function bereichOf(rel) {
  const s = rel.split('/');
  if (s[0] === 'packages' && s[1] === 'games') return `games/${s[2]}`;
  if (s[0] === 'packages' && s[1] === 'worlds') return `worlds/${s[2]}`;
  return `${s[0]}/${s[1]}`;
}

export function countEmoji(base = root, alle = false) {
  const counts = {};
  const abgedeckt = new Set();
  if (!alle) {
    // Die 16 Raumcode-Emoji bleiben echte Emoji, wo immer sie vorkommen (Raumcode, Kopplung, Platzhalter, Schlüssel).
    const codes = readFileSync(join(base, 'packages/online/src/codes.ts'), 'utf8');
    for (const [, g] of (/ROOM_EMOJIS = \[([\s\S]*?)\] as const/.exec(codes)?.[1] ?? '').matchAll(/'([^']+)'/g)) abgedeckt.add(g.codePointAt(0));
    const daten = JSON.parse(readFileSync(join(base, 'apps/web/src/assets/schrift/bub-emoji.json'), 'utf8'));
    for (const p of [...daten.zeichen, ...daten.bilder]) abgedeckt.add(p);
  }
  for (const top of ['apps', 'packages']) {
    for (const file of walk(join(base, top))) {
      const rel = relative(base, file).split('\\').join('/');
      if (AUSNAHMEN.has(rel)) continue;
      const n = [...readFileSync(file, 'utf8').matchAll(EMOJI_PATTERN)].filter((m) => {
        const z = m[0].replace(/\uFE0F/g, '');
        return !TEXT_SYMBOLS.has(z) && !([...z].length === 1 && abgedeckt.has(z.codePointAt(0)));
      }).length;
      if (n) counts[bereichOf(rel)] = (counts[bereichOf(rel)] ?? 0) + n;
    }
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const counts = countEmoji(root, process.argv.includes('--alle'));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (process.argv.includes('--schreiben')) {
    writeFileSync(join(root, 'tests/emoji-baseline.json'), `${JSON.stringify(counts, null, 2)}\n`);
    console.log(`tests/emoji-baseline.json geschrieben (${total} Emoji in ${Object.keys(counts).length} Bereichen).`);
  } else {
    for (const [bereich, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(6), bereich);
    console.log(String(total).padStart(6), 'gesamt');
  }
}
