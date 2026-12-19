import { describe, expect, it } from 'vitest';
import { learnPackFromText } from '../packages/engine/src';
import { MISCONCEPTIONS } from '../packages/engine/src/physics/misconceptions';
import { ERROR_RULES } from '../packages/engine/src/math/errors';

/*
 * Physik-Pakete (#1858, #1859; Plan `docs/spiele/physik-lehrplan-bw.md`, Abschnitt 4): Dateien unter `content/physik/` folgen den Regeln
 * des Plans. Zwei Arten:
 *  - Kataloge direkt unter `content/physik/<datei>.txt` (Formeln, Fehlvorstellungen): guid `bub:physik:…`, Stapel `Brett & Blatt::Physik::…`,
 *    Schlagwörter `fach::physik`, `klasse::7`–`13` und `niveau::g|m|e` je Notiz.
 *  - Stufenpakete `content/physik/<stufe>/<nn>-<thema>/<datei>.txt` (bnt5, bnt6, ph7–ph11, kst, bf): zusätzlich Paket-id `<stufe>-<nn>-…`,
 *    guid `bub:physik:<stufe>-<nn>:<art>-<kennung>` und Klasse passend zum Ordner; Gymnasium immer `niveau::e`, Sek I `g`/`m`/`e`
 *    (Klasse 10 ohne `g`, Akustik nur `e`), BNT und Kursstufe ohne Niveau.
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/physik/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);

/** Dateiname → Notiztyp der Stufenpakete. */
const FILES: Record<string, string> = {
  vorlagen: 'Brett & Blatt: Aufgabenvorlage',
  merkkaesten: 'Brett & Blatt: Merkkasten',
  fragen: 'Brett & Blatt: Quizfrage',
  begriffe: 'Brett & Blatt: Begriff',
  paare: 'Einfach',
  schaetzen: 'Brett & Blatt: Schätzfrage',
};

const STUFE = /^(bnt[56]|ph(?:[7-9]|1[01])|kst|bf)$/;
const THEMA = /^(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CATALOGS = ['formeln', 'fehlvorstellungen'];

const tagValues = (tags: readonly string[], name: string): string[] => tags.filter((t) => t.toLowerCase().startsWith(`${name}::`)).map((t) => t.slice(name.length + 2).toLowerCase());

const paths = Object.keys(TEXTS).sort();
const catalogs = paths.filter((p) => p.split('/').length === 2);
const packages = paths.filter((p) => p.split('/').length > 2);

describe('Physik-Pakete (#1858, #1859)', () => {
  it('die Kataloge sind da', () => {
    expect(catalogs.map((p) => p.split('/')[1]).sort()).toEqual([...CATALOGS].sort());
  });

  it('Paket-ids sind über alle Physik-Dateien eindeutig', () => {
    const seen = new Map<string, string>();
    for (const [path, text] of Object.entries(TEXTS)) {
      const id = (learnPackFromText(text, path).meta.paket as { id?: string } | undefined)?.id;
      expect(id, `${path}: #bub paket mit id`).toBeTruthy();
      expect(seen.get(id!), `Paket-id „${id}“ in ${path} und ${seen.get(id!)}`).toBeUndefined();
      seen.set(id!, path);
    }
  });

  for (const path of catalogs) {
    it(`${path}: Katalog folgt den Regeln`, () => {
      const data = learnPackFromText(TEXTS[path]!, path);
      const meta = data.meta.paket as { id?: string; name?: string; license?: string } | undefined;
      expect(meta?.name, `${path}: Paketname`).toMatch(/^Physik – /);
      expect(meta?.license, `${path}: Lizenz`).toBe('CC-BY-SA-4.0');
      expect(data.deck, `${path}: Stapel`).toMatch(/^Brett & Blatt::Physik::[^:]+/);
      expect(data.rows.length, `${path}: mindestens eine Notiz`).toBeGreaterThan(0);
      for (const row of data.rows) {
        const where = `${path}: ${row.guid}`;
        expect(row.guid, `${where}: guid bub:physik:<art>-<kennung>`).toMatch(/^bub:physik:[a-z]+-[a-z0-9-]+$/);
        expect(row.deck ?? data.deck, `${where}: Stapel`).toMatch(/^Brett & Blatt::Physik::[^:]+/);
        const tags = row.tags ?? [];
        expect(tagValues(tags, 'fach'), `${where}: fach::physik`).toEqual(['physik']);
        const klassen = tagValues(tags, 'klasse');
        expect(klassen.length, `${where}: klasse::`).toBeGreaterThan(0);
        for (const k of klassen) expect(k, `${where}: Klasse 5–13`).toMatch(/^(?:[5-9]|1[0-3])$/);
        const niveaus = tagValues(tags, 'niveau');
        expect(niveaus.length, `${where}: niveau::g|m|e`).toBeGreaterThan(0);
        for (const n of niveaus) expect(['g', 'm', 'e'], `${where}: Niveau`).toContain(n);
      }
    });
  }

  for (const path of packages) {
    it(`${path} folgt den Regeln der Stufenpakete`, () => {
      const parts = path.split('/');
      expect(parts.length, `${path}: genau content/physik/<stufe>/<nn>-<thema>/<datei>.txt`).toBe(4);
      const [, stufe, thema, datei] = parts as [string, string, string, string];
      expect(stufe, `${path}: Stufe bnt5, bnt6, ph7–ph11, kst oder bf`).toMatch(STUFE);
      expect(thema, `${path}: Themenordner „<nn>-<kurzname>“ in Kleinbuchstaben ohne Umlaute`).toMatch(THEMA);
      expect(Object.keys(FILES), `${path}: Dateiname`).toContain(datei);
      const nn = THEMA.exec(thema)![1]!;
      const klasse = stufe.startsWith('bnt') || stufe.startsWith('ph') ? stufe.replace(/\D/g, '') : null;

      const data = learnPackFromText(TEXTS[path]!, path);
      expect(data.notetype, `${path}: Notiztyp`).toBe(FILES[datei]);
      const meta = data.meta.paket as { id?: string; name?: string; license?: string } | undefined;
      expect(meta?.id, `${path}: #bub paket mit id`).toMatch(new RegExp(`^${stufe}-${nn}-`));
      expect(meta?.name, `${path}: Paketname`).toMatch(/^Physik /);
      expect(meta?.license, `${path}: Lizenz`).toBe('CC-BY-SA-4.0');
      expect(data.rows.length, `${path}: mindestens eine Notiz`).toBeGreaterThan(0);
      for (const row of data.rows) {
        const where = `${path}: ${row.guid}`;
        expect(row.guid, `${where}: guid beginnt mit bub:physik:${stufe}-${nn}:`).toMatch(new RegExp(`^bub:physik:${stufe}-${nn}:[a-z]+-[a-z0-9-]+$`));
        expect(row.deck ?? data.deck, `${where}: Stapel „Brett & Blatt::Physik::<Thema>“`).toMatch(/^Brett & Blatt::Physik::[^:]+/);
        const tags = row.tags ?? [];
        expect(tagValues(tags, 'fach'), `${where}: fach::physik`).toEqual(['physik']);
        const klassen = tagValues(tags, 'klasse');
        if (klasse) expect(klassen, `${where}: klasse::${klasse}`).toContain(klasse);
        else expect(klassen.length, `${where}: klasse::`).toBeGreaterThan(0);
        const niveaus = tagValues(tags, 'niveau');
        if (stufe.startsWith('bnt') || stufe === 'kst' || stufe === 'bf' || stufe === 'ph11') expect(niveaus, `${where}: ohne Niveau`).toEqual([]);
        else {
          expect(niveaus.length, `${where}: niveau::`).toBeGreaterThan(0);
          for (const n of niveaus) expect(['g', 'm', 'e'], `${where}: Niveau`).toContain(n);
          // Klasse 10 hat im Plan keine Standards für G.
          if (stufe === 'ph10') expect(niveaus, `${where}: Klasse 10 ohne G`).not.toContain('g');
        }
      }
    });
  }
  it('jede verwendete Fehler- und Fehlvorstellungs-Kennung ist registriert', () => {
    const fehler = new Set<string>();
    const fehlvorstellungen = new Set<string>();
    for (const [path, text] of Object.entries(TEXTS)) {
      const data = learnPackFromText(text, path);
      // Felder der Notiz = Spalten ohne guid, Stapel und Tags (`#columns:` der Datei).
      const header = /^#columns:(.*)$/m.exec(text)?.[1]?.split('\t') ?? [];
      const fieldNames = header.filter((c) => c !== 'guid' && c !== 'Stapel' && c !== 'Tags');
      const fehlerIndex = fieldNames.indexOf('Fehler');
      for (const row of data.rows) {
        const raw = fehlerIndex >= 0 ? (row.fields[fehlerIndex] ?? '') : '';
        for (const m of raw.matchAll(/(?:^|;|\n|<br\s*\/?>)\s*([a-zäöüß0-9-]+)\s*=/gi)) fehler.add(m[1]!.toLowerCase());
        for (const tag of row.tags ?? []) {
          const m = /^fehlvorstellung::\d+::(.+)$/i.exec(tag);
          if (m) fehlvorstellungen.add(m[1]!.toLowerCase());
        }
      }
    }
    expect(fehler.size + fehlvorstellungen.size, 'es gibt verwendete Kennungen').toBeGreaterThan(0);
    for (const id of fehler) expect(ERROR_RULES[id]?.label, `Fehlerkennung „${id}“ in errors.ts eintragen`).toBeTruthy();
    for (const id of fehlvorstellungen) {
      // Eine Kennung, die zugleich reine Rechenfehlerregel ist (z. B. Einheitenfehler), steht nur in errors.ts.
      if (!MISCONCEPTIONS[id] && fehler.has(id)) continue;
      expect(MISCONCEPTIONS[id]?.label, `Fehlvorstellung „${id}“ in misconceptions.ts eintragen (label)`).toBeTruthy();
      expect(MISCONCEPTIONS[id]?.explanation, `Fehlvorstellung „${id}“: Erklärung`).toBeTruthy();
    }
  });
});
