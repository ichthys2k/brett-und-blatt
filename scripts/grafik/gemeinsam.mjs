// Gemeinsame Hilfen für die Bilderzeugung (scripts/grafik).
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const ROH = resolve(WURZEL, 'grafik-roh');

export function ladeManifest(pfad) {
  const datei = resolve(pfad);
  const manifest = JSON.parse(readFileSync(datei, 'utf8'));
  manifest.name = basename(datei, '.json');
  manifest.motive ??= [];
  return manifest;
}

export function ordner(...teile) {
  const pfad = resolve(ROH, ...teile);
  if (!existsSync(pfad)) mkdirSync(pfad, { recursive: true });
  return pfad;
}

export function argumente(argv) {
  const positionen = [];
  const optionen = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [schluessel, wert] = a.slice(2).split('=');
      optionen[schluessel] = wert ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true);
    } else positionen.push(a);
  }
  return { positionen, optionen };
}

/*
 * Originale-Archiv (G0, #307): Die Originale in voller Auflösung liegen im privaten Repo
 * `ichthys2k/brett-und-blatt-grafik` unter `originale/<Zielordner im öffentlichen Repo>/<name>.png`,
 * nie im öffentlichen Repo. Ort überschreibbar mit GRAFIK_ORIGINALE_DIR.
 */
export const ORIGINALE = resolve(process.env.GRAFIK_ORIGINALE_DIR ?? resolve(WURZEL, '../brett-und-blatt-grafik/originale'));
/** Dateiendungen, die als Original zählen (die alten Drachenspiel-Master sind JPG). */
export const ORIGINAL_ENDUNGEN = ['png', 'jpg', 'jpeg', 'webp'];

/**
 * Archiv aller erzeugten Varianten (auch der nicht gewählten) im privaten Repo, neben `originale/`:
 * varianten/<manifest>/<motiv-id>/v<n>.webp (verlustfrei, volle Auflösung). So lässt sich später
 * eine andere Variante wählen, auch wenn `grafik-roh/` gelöscht wurde.
 */
export const VARIANTEN = resolve(ORIGINALE, '..', 'varianten');

/**
 * Kopiert die Varianten v<n>.png eines Manifests aus grafik-roh/ als verlustfreies WebP ins Archiv.
 * Bereits archivierte werden übersprungen. `ids` begrenzt auf bestimmte Motive. Gibt die Zahl neuer Dateien zurück.
 */
export function archiviereVarianten(manifestName, ids = null) {
  const basis = resolve(ROH, manifestName);
  if (!existsSync(basis)) return 0;
  const im = magick();
  let neu = 0;
  for (const id of readdirSync(basis)) {
    if (ids && !ids.includes(id)) continue;
    const quellDir = resolve(basis, id);
    if (!statSync(quellDir).isDirectory()) continue;
    for (const datei of readdirSync(quellDir)) {
      const treffer = /^v(\d+)\.png$/.exec(datei);
      if (!treffer) continue;
      const ziel = resolve(VARIANTEN, manifestName, id, `v${treffer[1]}.webp`);
      if (existsSync(ziel)) continue;
      mkdirSync(dirname(ziel), { recursive: true });
      execFileSync(im, [resolve(quellDir, datei), '-define', 'webp:lossless=true', '-quality', '100', ziel]);
      neu++;
    }
  }
  return neu;
}

/** Bricht mit klarer Meldung ab, wenn das private Repo mit den Originalen fehlt. */
export function originaleOrdnerOderAbbruch() {
  if (!existsSync(ORIGINALE)) {
    console.error(`Abbruch: Ordner für die Originale fehlt: ${ORIGINALE}
Die Originale gehören ins private Repo ichthys2k/brett-und-blatt-grafik (siehe docs/grafik/STILBIBEL.md, Abschnitt Archiv).
  gh repo clone ichthys2k/brett-und-blatt-grafik ${resolve(WURZEL, '../brett-und-blatt-grafik')}
oder einen anderen Ort angeben: GRAFIK_ORIGINALE_DIR=/pfad/zu/originale node …`);
    process.exit(1);
  }
  return ORIGINALE;
}

/** Pfad des Originals zu einer WebP-Datei (relativ zur Repo-Wurzel), falls im Archiv vorhanden. */
export function originalZu(webpRelativ) {
  const ohneEndung = webpRelativ
    .replace(/\.webp$/, '')
    .replace(/@2x$/, '') // @2x-Fassungen teilen das Original
    .replace(/\/gross\/([^/]+)$/, '/$1'); // Großfassungen (gross/) ebenso
  for (const endung of ORIGINAL_ENDUNGEN) {
    const pfad = resolve(ORIGINALE, `${ohneEndung}.${endung}`);
    if (existsSync(pfad)) return pfad;
  }
  return null;
}

/** ImageMagick 7 heißt `magick`, Version 6 nur `convert`; beide werden unterstützt. */
let magickBefehl;
export function magick() {
  if (magickBefehl) return magickBefehl;
  for (const befehl of ['magick', 'convert']) {
    try {
      execFileSync(befehl, ['-version'], { stdio: 'ignore' });
      return (magickBefehl = befehl);
    } catch {
      /* nächsten versuchen */
    }
  }
  console.error('Abbruch: ImageMagick fehlt (weder `magick` noch `convert` gefunden).');
  process.exit(1);
}

/**
 * Bildordner im öffentlichen Repo: Ordner unter apps/, packages/ und content/, die WebP-Dateien enthalten.
 * Unterordner `gross/` (Großfassungen, #419) zählen nicht als eigener Bildordner; sie stehen in `grossOrdner()`.
 */
export function bildordner() {
  return sammleBilder(false);
}

/** Großfassungen: Map Elternordner → WebP-Dateinamen im Unterordner `gross/`. */
export function grossOrdner() {
  return sammleBilder(true);
}

function sammleBilder(nurGross) {
  const ausgelassen = new Set(['node_modules', 'dist', '.wrangler']);
  // Keine KI-Bilder (30.11.2026, Entscheidung Cornelius): Texturen von Poly Haven (CC0, Nachweis apps/xr/texturen.json),
  // Vorschauen der CC0-Figuren und der in Blender gebackene Lichtatlas der VR-App.
  const ausgelassenePfade = new Set(['apps/xr/public']);
  const treffer = new Map();
  const gehe = (relativ) => {
    for (const eintrag of readdirSync(resolve(WURZEL, relativ), { withFileTypes: true })) {
      if (eintrag.isDirectory()) {
        if (!ausgelassen.has(eintrag.name) && !eintrag.name.startsWith('.') && !ausgelassenePfade.has(`${relativ}/${eintrag.name}`)) gehe(`${relativ}/${eintrag.name}`);
      } else if (eintrag.name.endsWith('.webp')) {
        const istGross = basename(relativ) === 'gross';
        if (istGross !== nurGross) continue;
        const schluessel = istGross ? dirname(relativ) : relativ;
        if (!treffer.has(schluessel)) treffer.set(schluessel, []);
        treffer.get(schluessel).push(eintrag.name);
      }
    }
  };
  for (const wurzel of ['apps', 'packages', 'content']) if (existsSync(resolve(WURZEL, wurzel))) gehe(wurzel);
  for (const liste of treffer.values()) liste.sort();
  return new Map([...treffer].sort(([a], [b]) => a.localeCompare(b)));
}

/** Ausnahmeliste der Bilder, deren Original bekannt verloren ist. */
export const AUSNAHMEN_DATEI = resolve(WURZEL, 'scripts/grafik/originale-fehlen.json');
export function ladeAusnahmen() {
  if (!existsSync(AUSNAHMEN_DATEI)) return new Set();
  return new Set(JSON.parse(readFileSync(AUSNAHMEN_DATEI, 'utf8')).dateien);
}

/** Alle Manifeste unter scripts/grafik/manifeste. */
export function alleManifeste() {
  const dir = resolve(WURZEL, 'scripts/grafik/manifeste');
  return readdirSync(dir).filter((d) => d.endsWith('.json')).sort().map((d) => ladeManifest(resolve(dir, d)));
}

/** Standardqualität der Großfassungen (Manifest-Option `grossQualitaet`). */
export const GROSS_QUALITAET = 80;

/*
 * Freistellen (grüner Grund #00B140): Grün durchsichtig machen, die Kante des Alphakanals
 * leicht weichzeichnen und wieder straffen (glatter Rand ohne Treppen), danach grünen
 * Farbsaum dämpfen (Grün nie heller als der hellere von Rot und Blau).
 */
const gruenSaumDaempfen = ['-channel', 'G', '-fx', 'min(g,max(r,b))', '+channel'];

/**
 * Schreibt ein Bild als WebP in Zielgröße (zuschneiden auf das Seitenverhältnis, nie verzerren).
 * Gemeinsam für die kleine Fassung (uebernehmen.mjs) und die Großfassung (gross-erzeugen.mjs).
 * `rand`: Anteil, der ringsum abgeschnitten wird; `frei`: grünen Grund freistellen (`fuzz` in %);
 * `saum: false` lässt den Grünsaum-Filter weg (nötig, wenn das Motiv selbst grün ist, z. B. die grüne Ente).
 */
export function schreibeWebp({ quelle, ziel, breite, hoehe, qualitaet = 80, rand = 0, frei = false, fuzz = 22, saum = true, grund = null, trimmen = false }) {
  const zuschnitt = rand ? ['-gravity', 'center', '-crop', `${Math.round((1 - 2 * rand) * 100)}%x${Math.round((1 - 2 * rand) * 100)}%+0+0`, '+repage'] : [];
  // `grund: 'gemessen'`: Schlüsselfarbe ist das tatsächliche Grün aus der linken oberen Ecke statt #00B140 (lokale
  // Modelle malen eher #0BDC0B); mit kleinerer Toleranz bleiben olivgrüne Blätter im Motiv heil.
  const schluessel = frei && grund === 'gemessen' ? grundFarbe(quelle) : '#00B140';
  const freistellen = ['-alpha', 'set', '-fuzz', `${fuzz}%`, '-transparent', schluessel, '-channel', 'A', '-blur', '0x0.8', '-level', '50%,100%', '+channel'];
  // `saum: 'rand'`: Grünsaum nur in halbdurchsichtigen Randpixeln dämpfen, grüne Flächen im Motiv bleiben grün.
  const saumFilter = saum === 'rand' ? ['-channel', 'G', '-fx', 'a<0.98 ? min(g,max(r,b)) : g', '+channel'] : gruenSaumDaempfen;
  execFileSync(magick(), [
    quelle,
    ...zuschnitt,
    ...(frei ? freistellen : []),
    ...(frei ? ['-background', 'none'] : []),
    // `trimmen` (nur mit `frei`): durchsichtigen Rand abschneiden und das Motiv mit 4 % Luft einpassen, statt zu beschneiden.
    ...(frei && trimmen
      ? ['-trim', '+repage', '-resize', `${Math.round(breite * 0.92)}x${Math.round(hoehe * 0.92)}`, '-gravity', 'center', '-extent', `${breite}x${hoehe}`]
      : ['-resize', `${breite}x${hoehe}^`, '-gravity', 'center', '-extent', `${breite}x${hoehe}`]),
    ...(frei && saum ? saumFilter : []),
    '-quality', String(qualitaet),
    ...(frei ? ['-define', 'webp:alpha-quality=95', '-define', 'webp:exact=false'] : []),
    ziel,
  ]);
}

/** Mittlere Farbe der linken oberen Ecke (24 × 24 px) als #RRGGBB: der grüne Grund eines Rohbilds. */
export function grundFarbe(datei) {
  return execFileSync(magick(), [datei, '-crop', '24x24+0+0', '-resize', '1x1!', '-format', '#%[hex:p{0,0}]', 'info:'], { encoding: 'utf8' }).trim().slice(0, 7);
}

/** Pixelgröße eines Bildes als [Breite, Höhe]. */
export function bildGroesse(datei) {
  const [b, h] = execFileSync(magick(), [datei, '-ping', '-format', '%w %h', 'info:'], { encoding: 'utf8' }).trim().split(' ').map(Number);
  return [b, h];
}

/**
 * Schreibt die Großfassung (Manifest-Option `gross: [Breite, Höhe]`, `grossQualitaet`) aus dem Original.
 * Wird nie vergrößert: Ist das Original (nach dem Rand-Zuschnitt) kleiner als die Zielgröße, bekommt die
 * Datei die größtmögliche Größe im gleichen Seitenverhältnis. Gibt `{ breite, hoehe, verkleinert }` zurück;
 * `verkleinert` ist wahr, wenn die Zielgröße unterschritten wurde.
 */
export function schreibeGross({ quelle, ziel, manifest, motiv, rand = 0, frei = false, fuzz = 22 }) {
  const [zielB, zielH] = motiv?.gross ?? manifest.gross;
  const [ob, oh] = bildGroesse(quelle);
  const nutzB = ob * (1 - 2 * rand);
  const nutzH = oh * (1 - 2 * rand);
  const faktor = Math.min(1, nutzB / zielB, nutzH / zielH);
  const breite = Math.floor(zielB * faktor);
  const hoehe = Math.floor(zielH * faktor);
  schreibeWebp({ quelle, ziel, breite, hoehe, qualitaet: manifest.grossQualitaet ?? GROSS_QUALITAET, rand, frei, fuzz, saum: motiv?.saumDaempfen !== false });
  return { breite, hoehe, verkleinert: faktor < 1 };
}
