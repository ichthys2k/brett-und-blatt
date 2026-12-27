/**
 * Sammelt die festen Vorlesetexte der Mathe-Stufen (#1444, #1506).
 *
 * Grundlage ist `mathToSpeech` aus der Engine: Der Sprechtext ist zugleich der Schlüssel der
 * Audiodatei (FNV-1a über Stimme + Text). Aufgabenvorlagen mit Zufallszahlen werden bewusst
 * übersprungen (`SKIP_NOTETYPES`) – ihre Aufgaben entstehen erst zur Laufzeit (#1505).
 *
 * Wird von `texte-sammeln.mjs` (Manifest/Arbeitsliste schreiben) und `pruefen.mjs`
 * (Bestand gegen R2 prüfen) genutzt, damit beide dieselben Hashes und Stufen sehen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// mathToSpeech und fieldText aus der Engine bündeln, damit das Skript ohne TS-Loader läuft.
// fieldText gehört dazu: die Web-App spricht den sauberen Text (ohne `<br>`/`&lt;`), also muss der
// Sprechtext hier aus derselben Eingabe entstehen – sonst passen die Hashes nicht.
const bundlePath = path.join(root, 'scripts/vorleser/_speech.mjs');

export const VOICE = 'vorleser-kind';
/** Standard: alle Mathe-Stufen. */
export const MATHE_STUFEN = ['gs1', 'gs2', 'gs3', 'gs4', 'sek5', 'sek6', 'sek7', 'gym5', 'gym6', 'gym7', 'sek8', 'sek9', 'sek10', 'gym11', 'kst'];
/**
 * Weitere Lernstoffe über Mathe hinaus (#1508): Name der Gruppe → Dateien/Ordner unter `content/`.
 * Nicht dabei: `paare/englisch.txt` (englische Wörter, die deutsche Stimme läse sie falsch) und
 * Quartett-Sets (Kartenwerte, keine Fragen). Ordner werden rekursiv gelesen.
 */
export const EXTRA_GRUPPEN = {
  kompendium: ['kompendium'],
  bibelquiz: ['bibelquiz'],
  paare: ['paare'],
  wortspiele: ['wortspiele'],
  klostergarten: ['klostergarten'],
  klassenspiele: ['klassenspiele'],
  physik: ['physik'],
  biologie: ['biologie'],
  chemie: ['chemie'],
  deutsch: ['deutsch'],
  erdkunde: ['erdkunde'],
  geschichte: ['geschichte'],
  musik: ['musik'],
  'mathe-lose': ['mathe/begriffe.txt', 'mathe/fragen.txt', 'mathe/merkkaesten.txt', 'mathe/paare.txt', 'mathe/schaetzen.txt', 'mathe/aufgabenarten.txt'],
};
/** Dateien, die trotz Ordner nicht vorgelesen werden (andere Sprache). */
export const NOT_SPOKEN = new Set(['content/paare/englisch.txt']);
/** Standard: alle Mathe-Stufen und alle weiteren Lernstoffe. */
/**
 * Fremdsprachige Fächer: Die Texte enthalten englische, französische und lateinische Sätze. Sie stehen erst nach einer
 * Sprachprobe in `ALL_STUFEN` (#1444). Einzeln erreichbar: `texte-sammeln.mjs fremd-englisch`.
 */
export const FREMD_GRUPPEN = {
  'fremd-englisch': ['englisch'],
  'fremd-franzoesisch': ['franzoesisch'],
  'fremd-latein': ['latein'],
};
Object.assign(EXTRA_GRUPPEN, FREMD_GRUPPEN);
export const ALL_STUFEN = [...MATHE_STUFEN, ...Object.keys(EXTRA_GRUPPEN).filter((k) => !(k in FREMD_GRUPPEN))];

// Spalten, die vorgelesen werden (Frage/Antwort/Inhalt), keine Metadaten.
export const SPEAKABLE = new Set([
  'Frage', 'Richtig', 'Falsch 1', 'Falsch 2', 'Falsch 3', 'Erklärung',
  'Vorderseite', 'Rückseite', 'Text', 'Extra',
  'Begriff', 'Erklärung', 'Hinweise', 'Auch richtig',
  'Merksatz', 'Titel', 'Beispiel',
  'Antwort', 'Hinweis', 'Aufgabe', 'Lösung', 'Kontext',
  'Ereignis', 'Antworten', // Zeitstrahl-Ereignisse, Umfrage-Antworten (eine je <br>)
]);
// Aufgabenvorlagen mit Zufallszahlen werden bewusst übersprungen (Issue #1444, offen in #1505).
export const SKIP_NOTETYPES = new Set(['Brett & Blatt: Aufgabenvorlage']);
// Feste Bausteine der Oberfläche (Quiz-Hülle, withQuizUi): Antwortbuchstaben und Rückmeldungen.
// Sie stehen in keinem Inhalt, werden aber genauso gesprochen – ohne Eintrag fiele die App auf die Browserstimme zurück.
export const FIXED_TEXTS = ['A', 'B', 'C', 'D', 'Richtig.', 'Falsch.', 'Richtig war:'];
/** Stufe für Texte, die in keinem Inhalt stehen (Oberfläche). */
export const FIXED_STUFE = 'Oberfläche';

let speechPromise = null;

async function loadSpeech() {
  speechPromise ??= (async () => {
    const { build } = await import(
      path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js')
    );
    await build({
      stdin: {
        contents:
          "export { mathToSpeech } from './packages/engine/src/anki/speech';\nexport { fieldText } from './packages/engine/src/anki/learnItems';",
        resolveDir: root,
        sourcefile: 'sprech-einstieg.ts',
        loader: 'ts',
      },
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: bundlePath,
      logLevel: 'error',
    });
    return import(bundlePath);
  })();
  return speechPromise;
}

export function fnv1a64(input) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

function parseAnkiTxt(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split(/\r?\n/);
  let columns = [];
  let notetype = '';
  const rows = [];
  for (const line of lines) {
    if (line.startsWith('#columns:')) columns = line.slice('#columns:'.length).split('\t').map((s) => s.trim());
    else if (line.startsWith('#notetype:')) notetype = line.slice('#notetype:'.length).trim();
    else if (line.startsWith('#') || line.trim() === '') continue;
    else {
      const cells = line.split('\t');
      const row = {};
      columns.forEach((c, i) => { row[c] = cells[i] ?? ''; });
      rows.push(row);
    }
  }
  return { notetype, columns, rows };
}

function collectFiles(stufen) {
  const files = [];
  const walk = (p, stufe) => {
    const rel = path.relative(root, p).split(path.sep).join('/');
    if (fs.statSync(p).isDirectory()) {
      for (const e of fs.readdirSync(p)) walk(path.join(p, e), stufe);
    } else if (p.endsWith('.txt') && !NOT_SPOKEN.has(rel)) files.push({ file: p, stufe });
  };
  for (const stufe of stufen) {
    const targets = EXTRA_GRUPPEN[stufe]?.map((t) => path.join(root, 'content', t)) ?? [path.join(root, 'content/mathe', stufe)];
    for (const t of targets) if (fs.existsSync(t)) walk(t, stufe);
  }
  return files.sort((a, b) => a.file.localeCompare(b.file));
}

/** Texte, die im Code stehen: die eingebauten Rätsel je Klassenstufe und „So wird gespielt“ jedes Spiels. */
async function collectCodeTexts() {
  const { build } = await import(path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js'));
  const games = fs.readdirSync(path.join(root, 'packages/games')).filter((g) => fs.existsSync(path.join(root, 'packages/games', g, 'src/meta.ts'))).sort();
  const outfile = path.join(root, 'scripts/vorleser/_speech-texte.mjs');
  await build({
    stdin: {
      contents: [
        "export { classRiddles } from './packages/engine/src/raetsel';",
        "export { STORY_CHAPTERS } from './packages/quests/src/chapters/all';",
        "export { chapterAtLevel, chapterLevels } from './packages/quests/src/story';",
        ...games.map((g, i) => `import * as m${i} from './packages/games/${g}/src/meta';`),
        `export const metas = [${games.map((g, i) => `['${g}', m${i}]`).join(', ')}];`,
      ].join('\n'),
      resolveDir: root,
      sourcefile: 'texte-einstieg.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'error',
  });
  const { classRiddles, metas, STORY_CHAPTERS, chapterAtLevel, chapterLevels } = await import(outfile);
  const texts = [];
  for (let level = 0; level <= 13; level++) {
    for (const r of classRiddles(level)) for (const value of [r.question, r.correct, ...r.wrong]) texts.push({ value, stufe: 'raetsel', source: r.id });
  }
  for (const [game, meta] of metas) {
    const info = Object.values(meta).find((v) => v?.howToPlay);
    if (!info || info.draft) continue;
    for (const value of info.howToPlay) texts.push({ value, stufe: 'anleitung', source: `packages/games/${game}/src/meta.ts#howToPlay` });
  }
  // Aufgaben, Hinweise und Antworten der Geschichten in allen Stufen (die Zeilen der Figuren haben eigene Stimmen).
  for (const base of STORY_CHAPTERS) {
    for (const level of chapterLevels(base)) {
      for (const step of chapterAtLevel(base, level).steps) {
        if (step.choice) for (const value of [step.choice.question, ...step.choice.options.map((o) => o.label)]) texts.push({ value, stufe: 'quests', source: `${base.id}/${step.id}` });
        for (const task of step.tasks ?? []) {
          const values = [task.prompt, task.hint, ...Object.values(task.wrong ?? {}), ...(task.options ?? []).map((o) => o.label)];
          for (const value of values) texts.push({ value, stufe: 'quests', source: `${base.id}/${step.id}/${task.id}` });
        }
      }
    }
  }
  return texts;
}

/** Alle festen hörbaren Texte der gewählten Stufen, je Sprechtext-Hash einmal. */
export async function collectEntries({ stufen = ALL_STUFEN } = {}) {
  const extra = stufen.length === ALL_STUFEN.length ? await collectCodeTexts() : [];
  const { mathToSpeech, fieldText } = await loadSpeech();
  const speechText = (text) => mathToSpeech(fieldText(text)).replace(/\s+/g, ' ').trim();

  const entries = new Map();
  let skippedTemplates = 0;
  let scannedNotes = 0;
  let scannedFiles = 0;

  for (const { file, stufe } of collectFiles(stufen)) {
    scannedFiles++;
    const { notetype, columns, rows } = parseAnkiTxt(file);
    if (SKIP_NOTETYPES.has(notetype)) { skippedTemplates += rows.length; continue; }
    const speakCols = columns.filter((c) => SPEAKABLE.has(c));
    for (const row of rows) {
      scannedNotes++;
      for (const col of speakCols) {
        // `Antworten` (Umfragen) ist eine <br>-Liste; die Spiele sprechen jede Antwort einzeln.
        const cells = col === 'Antworten' ? (row[col] ?? '').split(/<br\s*\/?>/i) : [row[col] ?? ''];
        for (const cell of cells) {
        const value = cell.trim();
        if (!value) continue;
        const spoken = speechText(value);
        // Nur Emojis o. Ä. ohne Buchstaben (Paare, Wortspiele): nichts zu sprechen.
        if (!spoken || !/\p{L}/u.test(spoken)) continue;
        const hash = fnv1a64(`${VOICE}\n${spoken}`);
        const entry = entries.get(hash) ?? { hash, text: spoken, stufen: new Set(), sources: [] };
        entry.stufen.add(stufe);
        if (entry.sources.length < 3) entry.sources.push(path.relative(root, file) + '#' + col);
        entries.set(hash, entry);
        }
      }
    }
  }

  for (const { value, stufe, source } of extra) {
    const spoken = speechText(value);
    if (!spoken || !/\p{L}/u.test(spoken)) continue;
    const hash = fnv1a64(`${VOICE}\n${spoken}`);
    const entry = entries.get(hash) ?? { hash, text: spoken, stufen: new Set(), sources: [] };
    entry.stufen.add(stufe);
    if (entry.sources.length < 3) entry.sources.push(source);
    entries.set(hash, entry);
  }

  for (const value of FIXED_TEXTS) {
    const spoken = speechText(value);
    if (!spoken) continue;
    const hash = fnv1a64(`${VOICE}\n${spoken}`);
    if (!entries.has(hash)) {
      entries.set(hash, { hash, text: spoken, stufen: new Set([FIXED_STUFE]), sources: ['<feste Oberfläche>'] });
    }
  }

  return {
    entries: [...entries.values()].sort((a, b) => a.hash.localeCompare(b.hash)),
    stufen,
    scannedFiles,
    scannedNotes,
    skippedTemplates,
  };
}
