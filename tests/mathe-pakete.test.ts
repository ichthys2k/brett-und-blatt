import { describe, expect, it } from 'vitest';
import { learnPackFromText } from '../packages/engine/src';

/*
 * Mathe-Pakete je Klasse und Thema (#1189, Vorhaben #1188): Jede Datei unter `content/mathe/<stufe>/<nn>-<thema>/` folgt den Regeln in
 * `docs/spiele/mathe-lehrplan-bw.md`, Abschnitt 3 – Ordner, Dateiname passend zum Notiztyp, guid-Präfix, Stapel, Schlagwörter
 * (Klasse passend zum Ordner, Niveau passend zur Schulart) und eindeutige Paket-id. Die Dateien direkt unter `content/mathe/` (#1132)
 * sind davon ausgenommen.
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);

/** Dateiname → Notiztyp. */
const FILES: Record<string, string> = {
  vorlagen: 'Brett & Blatt: Aufgabenvorlage',
  merkkaesten: 'Brett & Blatt: Merkkasten',
  fragen: 'Brett & Blatt: Quizfrage',
  begriffe: 'Brett & Blatt: Begriff',
  paare: 'Einfach',
  schaetzen: 'Brett & Blatt: Schätzfrage',
};

/** Stufen: Grundschule 1–4, Sekundarstufe I (G/M) 5–10, Gymnasium (E) 5–11, Kursstufe (E, Klasse 12/13). */
const STUFE = /^(gs[1-4]|sek(?:[5-9]|10)|gym(?:[5-9]|1[0-3])|kst)$/;
const THEMA = /^(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const tagValues = (tags: readonly string[], name: string): string[] => tags.filter((t) => t.toLowerCase().startsWith(`${name}::`)).map((t) => t.slice(name.length + 2).toLowerCase());

const paths = Object.keys(TEXTS)
  .filter((p) => p.split('/').length > 2)
  .sort();

describe('Mathe-Pakete je Klasse und Thema (#1189)', () => {
  it('die Regeln greifen (Testdaten vorhanden)', () => {
    expect(paths.length).toBeGreaterThan(0);
  });

  it('Paket-ids sind über alle Mathe-Dateien eindeutig', () => {
    const ids = Object.entries(TEXTS).map(([path, text]) => [path, (learnPackFromText(text, path).meta.paket as { id?: string } | undefined)?.id] as const);
    const seen = new Map<string, string>();
    for (const [path, id] of ids) {
      if (!id) continue;
      expect(seen.get(id), `Paket-id „${id}“ in ${path} und ${seen.get(id)}`).toBeUndefined();
      seen.set(id, path);
    }
  });

  it('das Feld „Bild“ enthält nur Bilder oder Zeichnungen (keinen verrutschten Text)', () => {
    // Gegenprüfung 5.12.2026 (#1188): In Begriffen war „Auch richtig“ in die Spalte „Bild“ gerutscht.
    for (const path of paths) {
      const text = TEXTS[path]!;
      const columns = /^#columns:(.*)$/m.exec(text)?.[1]?.split('\t') ?? [];
      const at = columns.indexOf('Bild');
      if (at < 0) continue;
      for (const line of text.split('\n')) {
        if (!line.trim() || line.startsWith('#')) continue;
        const cells = line.split('\t');
        const value = cells[at] ?? '';
        expect(!value || /<img\b/.test(value) || /^[a-z]+\(.*\)$/.test(value), `${path}: ${cells[0]} hat im Feld „Bild“ „${value}“`).toBe(true);
      }
    }
  });

  for (const path of paths) {
    it(`${path} folgt den Regeln`, () => {
      const parts = path.split('/');
      expect(parts.length, `${path}: genau content/mathe/<stufe>/<nn>-<thema>/<datei>.txt`).toBe(4);
      const [, stufe, thema, datei] = parts as [string, string, string, string];
      expect(stufe, `${path}: Stufe gs1–gs4, sek5–sek10, gym5–gym13 oder kst`).toMatch(STUFE);
      expect(thema, `${path}: Themenordner „<nn>-<kurzname>“ in Kleinbuchstaben ohne Umlaute`).toMatch(THEMA);
      expect(Object.keys(FILES), `${path}: Dateiname`).toContain(datei);
      const nn = THEMA.exec(thema)![1]!;
      const klasse = stufe === 'kst' ? '12' : stufe.replace(/\D/g, '');
      const art = stufe.replace(/\d/g, '');

      const data = learnPackFromText(TEXTS[path]!, path);
      expect(data.notetype, `${path}: Notiztyp`).toBe(FILES[datei]);
      const meta = data.meta.paket as { id?: string; name?: string; license?: string } | undefined;
      expect(meta?.id, `${path}: #bub paket mit id`).toMatch(new RegExp(`^${stufe}-${nn}-`));
      expect(meta?.name, `${path}: Paketname`).toMatch(new RegExp(stufe === 'kst' ? '^Mathe Kursstufe – ' : `^Mathe Klasse ${klasse} – `));
      expect(meta?.license, `${path}: Lizenz`).toBe('CC-BY-SA-4.0');
      expect(data.rows.length, `${path}: mindestens eine Notiz`).toBeGreaterThan(0);

      for (const row of data.rows) {
        const where = `${path}: ${row.guid}`;
        expect(row.guid, `${where}: guid beginnt mit bub:mathe:${stufe}-${nn}:`).toMatch(new RegExp(`^bub:mathe:${stufe}-${nn}:[a-z]+-[a-z0-9-]+$`));
        expect(row.deck ?? data.deck, `${where}: Stapel „Brett & Blatt::Mathe::<Thema>“`).toMatch(/^Brett & Blatt::Mathe::[^:]+/);
        const tags = row.tags ?? [];
        expect(tagValues(tags, 'fach'), `${where}: fach::mathe`).toEqual(['mathe']);
        expect(tagValues(tags, 'klasse'), `${where}: klasse::${klasse}`).toContain(klasse);
        const niveaus = tagValues(tags, 'niveau');
        if (art === 'gs') expect(niveaus, `${where}: Grundschule ohne Niveau`).toEqual([]);
        if (art === 'sek') {
          expect(niveaus.length, `${where}: niveau::g und/oder niveau::m`).toBeGreaterThan(0);
          // Klasse 5–7: E kommt aus den Gymnasialpaketen; ab Klasse 8 gemeinsame Pakete mit allen drei Niveaus (Plan #1726).
          const erlaubt = Number(klasse) >= 8 ? ['g', 'm', 'e'] : ['g', 'm'];
          for (const n of niveaus) expect(erlaubt, `${where}: Sekundarstufe nur ${erlaubt.join('/')}`).toContain(n);
        }
        if (art === 'gym' || art === 'kst') expect(niveaus, `${where}: Gymnasium niveau::e`).toEqual(['e']);
      }
    });
  }
});
