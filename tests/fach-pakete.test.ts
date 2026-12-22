import { describe, expect, it } from 'vitest';
import { contentPackCollection, fieldList, fieldText, learnItemsOf, learnPackFromText, parseEventYear, parseNumber, parseOcclusion, readContentPack, sentenceProblem, sentenceSourceOf, TYPING_RULES, wordFormProblem, wordFormSourceOf, ZONE_BOARDS, type LearnPackData } from '../packages/engine/src';
import { findClozes, replaceClozes } from '../packages/engine/src/anki/clozeParse';
import { ERROR_RULES } from '../packages/engine/src/math/errors';
import { rowProblems, trapProblems } from './lib/paketPruefung';

/*
 * Lernpakete der neun weiteren Fächer (#2007; Anleitung `docs/spiele/fach-pakete-bauen.md`, Themenpläne `docs/spiele/lehrplan-<fach>.md`):
 * eine Paketreihe je Fach `content/<fach>/kl<n>/<nn>-<thema>/<datei>.txt` (n = 5…10), je Notiztyp eine Datei. Bildtafeln ohne Klasse liegen
 * unter `content/<fach>/bildzonen/` und haben eigene Tests. Mit `FACH_PFAD=geschichte/kl5/03` nur Dateien, deren Pfad das enthält.
 */

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const ONLY = env.FACH_PFAD ?? '';

const ALL_TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);

/** Ordner → Fachname und erlaubte Niveaus. */
const SUBJECTS: Record<string, { name: string; levels: readonly string[] }> = {
  geschichte: { name: 'Geschichte', levels: ['g', 'm', 'e'] },
  erdkunde: { name: 'Erdkunde', levels: ['g', 'm', 'e'] },
  biologie: { name: 'Biologie', levels: ['g', 'm', 'e'] },
  chemie: { name: 'Chemie', levels: ['g', 'm', 'e'] },
  englisch: { name: 'Englisch', levels: ['g', 'm', 'e'] },
  franzoesisch: { name: 'Französisch', levels: ['g', 'm', 'e'] },
  latein: { name: 'Latein', levels: ['e'] },
  deutsch: { name: 'Deutsch', levels: ['g', 'm', 'e'] },
  musik: { name: 'Musik', levels: ['g', 'm', 'e'] },
};

/** Dateiname → Notiztyp und Pflichtfelder (Nummern ohne guid und Stapel); `min` = Notizen je Datei. */
const FILES: Record<string, { notetype: string; required: readonly number[]; min: number }> = {
  fragen: { notetype: 'Brett & Blatt: Quizfrage', required: [0, 1, 2, 3, 4, 5], min: 5 },
  begriffe: { notetype: 'Brett & Blatt: Begriff', required: [0, 1], min: 5 },
  paare: { notetype: 'Einfach', required: [0, 1], min: 5 },
  merkkaesten: { notetype: 'Brett & Blatt: Merkkasten', required: [0, 1], min: 5 },
  schaetzen: { notetype: 'Brett & Blatt: Schätzfrage', required: [0, 1, 3, 4, 5], min: 5 },
  ereignisse: { notetype: 'Brett & Blatt: Ereignis', required: [0, 1, 4], min: 5 },
  steckbriefe: { notetype: 'Brett & Blatt: Quartettkarte', required: [0, 1, 4, 6, 7], min: 5 },
  vorlagen: { notetype: 'Brett & Blatt: Aufgabenvorlage', required: [0, 1, 2, 6, 7, 9, 10], min: 5 },
  // Formentabellen der Sprachen (`docs/spiele/werkzeuge-wortformen.md`): je Notiz viele Fragen.
  wortformen: { notetype: 'Brett & Blatt: Wortformen', required: [0, 1], min: 1 },
  // Es gibt je Thema nur wenige Tafeln.
  bildzonen: { notetype: 'Brett & Blatt: Bildzonen', required: [0, 1, 2, 3, 4], min: 1 },
  // Im Satz markieren (`docs/spiele/werkzeuge-satz.md`); „Karte vorn/hinten“ prüft und füllt `tests/satz-inhalte.test.ts`.
  saetze: { notetype: 'Brett & Blatt: Satz', required: [0, 1, 2], min: 5 },
};

/** Altbestand (#2011): Pakete, deren Notizen ihre frühere guid behalten, damit Lernstände stimmen. */
const LEGACY_GUIDS: Record<string, string> = {
  'englisch/kl5/01-family-friends-school': 'gym5-01',
  'englisch/kl5/02-irregular-verbs': 'gym5-02',
  'englisch/kl6/01-present-perfect-irregular-verbs': 'gym6-01',
};

const THEMA = /^(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const tagValues = (tags: readonly string[], name: string): string[] => tags.filter((t) => t.startsWith(`${name}::`)).map((t) => t.slice(name.length + 2));

const paths = Object.keys(ALL_TEXTS)
  .filter((p) => p.split('/')[0]! in SUBJECTS && p.split('/')[1] !== 'bildzonen')
  .filter((p) => !ONLY || p.includes(ONLY))
  .sort();

/** Fachliche und formale Fehler einer Notiz je Notiztyp (leere Liste: in Ordnung). */
function noteProblems(data: LearnPackData, fields: readonly string[], guid: string): string[] {
  const out: string[] = [];
  const text = (i: number) => fieldText(fields[i] ?? '').trim();
  switch (data.notetype) {
    case 'Brett & Blatt: Merkkasten': {
      if (!findClozes(fields[0] ?? '').length) out.push('keine Lücke {{c1::…}}');
      if (/\}\}\}/.test(fields[0] ?? '') || /\{\{|\}\}/.test(replaceClozes(fields[0] ?? '', (c) => c.answer))) out.push('Lücke nicht sauber geschlossen (vor }} ein Leerzeichen, wenn die Lösung mit } endet)');
      break;
    }
    case 'Brett & Blatt: Schätzfrage': {
      const [value, min, max] = [1, 3, 4].map((i) => parseNumber(text(i)));
      if (value === null || min === null || max === null || value === undefined || min === undefined || max === undefined) out.push('Zahl, Min und Max müssen Zahlen sein');
      else if (!(min < max && min <= value && value <= max)) out.push('es muss Min ≤ Zahl ≤ Max gelten');
      break;
    }
    case 'Brett & Blatt: Ereignis': {
      if (parseEventYear(text(1)) === null) out.push(`Jahr „${text(1)}“ ist keine Jahreszahl (vor Christus negativ: -753; ein Jahr 0 gibt es nicht)`);
      if (new RegExp(`(^|\\D)${text(1).replace(/\D/g, '')}(\\D|$)`).test(text(0))) out.push('das Ereignis verrät seine Jahreszahl');
      break;
    }
    case 'Brett & Blatt: Aufgabenvorlage': {
      if (/\{[a-zäöü]\w*\}/i.test(text(6).replace(/\\\(.*?\\\)/gs, ''))) out.push('Platzhalter in der Erklärung werden nicht eingesetzt');
      break;
    }
    case 'Brett & Blatt: Satz': {
      const problem = sentenceProblem(sentenceSourceOf(fields));
      if (problem) out.push(problem);
      break;
    }
    case 'Brett & Blatt: Wortformen': {
      const problem = wordFormProblem(wordFormSourceOf(fields));
      if (problem) out.push(problem);
      break;
    }
    case 'Brett & Blatt: Bildzonen': {
      const board = /^<img src="figur-([a-z0-9-]+)\.svg">$/.exec((fields[1] ?? '').trim())?.[1];
      if (!board || !ZONE_BOARDS[board]) return [`Bild ist keine eingebaute Tafel: ${fields[1]}`];
      if (fields[0] !== ZONE_BOARDS[board]!.occlusion) out.push(`Occlusion weicht von der Tafel „${board}“ ab`);
      const labels = fieldList(fields[4] ?? '');
      if (labels.length !== parseOcclusion(fields[0] ?? '').length) out.push('eine Beschriftung je Zone');
      if (new Set(labels).size !== labels.length) out.push('Beschriftungen doppelt');
      break;
    }
  }
  return out.map((p) => `${guid}: ${p}`);
}

describe('Fachpakete (#2007)', () => {
  it('guids sind über alle Inhaltsdateien eindeutig, Paket-ids über alle Dateien', () => {
    const guids = new Map<string, string>();
    const ids = new Map<string, string>();
    const twice: string[] = [];
    for (const [path, text] of Object.entries(ALL_TEXTS)) {
      const data = learnPackFromText(text, path);
      const id = (data.meta.paket as { id?: string } | undefined)?.id;
      if (id) {
        if (ids.has(id)) twice.push(`Paket-id „${id}“ in ${path} und ${ids.get(id)}`);
        ids.set(id, path);
      }
      for (const row of data.rows) {
        if (guids.has(row.guid)) twice.push(`guid „${row.guid}“ in ${path} und ${guids.get(row.guid)}`);
        guids.set(row.guid, path);
      }
    }
    // Nur melden, was ein Fachpaket betrifft.
    expect(twice.filter((t) => Object.keys(SUBJECTS).some((s) => t.includes(` ${s}/`)))).toEqual([]);
  });

  for (const path of paths) {
    it(`${path} folgt den Regeln`, () => {
      const parts = path.split('/');
      expect(parts.length, `${path}: genau content/<fach>/kl<n>/<nn>-<thema>/<datei>.txt`).toBe(4);
      const [fach, klasse, thema, datei] = parts as [string, string, string, string];
      const subject = SUBJECTS[fach]!;
      expect(klasse, `${path}: Klassenordner kl5 bis kl10`).toMatch(/^kl(?:[5-9]|10)$/);
      expect(thema, `${path}: Themenordner „<nn>-<kurzname>“ in Kleinbuchstaben ohne Umlaute`).toMatch(THEMA);
      expect(Object.keys(FILES), `${path}: erlaubte Dateinamen`).toContain(datei);
      const nn = THEMA.exec(thema)![1]!;
      const spec = FILES[datei]!;

      const text = ALL_TEXTS[path]!;
      const data = learnPackFromText(text, path);
      expect(data.notetype, `${path}: Notiztyp`).toBe(spec.notetype);
      const meta = data.meta.paket as { id?: string; name?: string; license?: string; hinweis?: string } | undefined;
      expect(meta?.id, `${path}: Paket-id`).toBe(`${fach}-${klasse}-${nn}-${datei}`);
      expect(meta?.name, `${path}: Paketname „${subject.name} Klasse ${klasse.slice(2)} – <Thema> (<Art>)“`).toMatch(new RegExp(`^${subject.name} Klasse ${klasse.slice(2)} – .+ \\(.+\\)$`));
      expect(meta?.license, `${path}: Lizenz`).toBe('CC-BY-SA-4.0');
      expect(meta?.hinweis, `${path}: Hinweis`).toMatch(/^Von Claude erstellt \(.+\) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen\.$/);
      expect(data.deck, `${path}: #deck`).toBe(`Brett & Blatt::${subject.name}`);
      expect(data.rows.length, `${path}: mindestens ${spec.min} Notizen`).toBeGreaterThanOrEqual(spec.min);

      const guidStart = LEGACY_GUIDS[`${fach}/${klasse}/${thema}`] ?? `${klasse}-${nn}`;
      const names = /^#columns:(.*)$/m.exec(text)?.[1]?.split('\t').filter((c) => c !== 'guid' && c !== 'Stapel' && c !== 'Tags') ?? [];
      const problems: string[] = [];
      const seen = new Map<string, string>();
      for (const row of data.rows) {
        const { guid } = row;
        const bad = (condition: boolean, message: string) => void (condition && problems.push(`${guid}: ${message}`));
        bad(!new RegExp(`^bub:${fach}:${guidStart}:[a-z]+-[a-z0-9-]+$`).test(guid), `guid muss bub:${fach}:${guidStart}:<art>-<kennung> heißen`);
        bad(!new RegExp(`^Brett & Blatt::${subject.name}::[^:]+$`).test(row.deck ?? data.deck), `Stapel muss Brett & Blatt::${subject.name}::<Thema> heißen`);
        const tags = row.tags ?? [];
        bad(tagValues(tags, 'fach').join() !== fach, `genau ein Schlagwort fach::${fach}`);
        bad(tagValues(tags, 'klasse').join() !== klasse.slice(2), `genau ein Schlagwort klasse::${klasse.slice(2)}`);
        const levels = tagValues(tags, 'niveau');
        bad(!levels.length || levels.some((n) => !subject.levels.includes(n)), `mindestens ein niveau:: aus ${subject.levels.join(', ')}`);
        const typing = tagValues(tags, 'tippen');
        bad(typing.length > 1 || typing.some((t) => t !== 'nachsichtig' && !(TYPING_RULES as readonly string[]).includes(t)), 'höchstens eins von tippen::genau, tippen::akzente, tippen::nachsichtig');
        for (const i of spec.required) bad(!(row.fields[i] ?? '').replace(/&nbsp;/g, ' ').trim(), `Feld „${names[i] ?? i + 1}“ ist leer`);
        // Doppelte Fragen zählen genau; ein Steckbrief ist erst mit seinem Namen eindeutig, die übrigen dürfen das erste Feld teilen.
        if (datei !== 'steckbriefe' && datei !== 'vorlagen' && datei !== 'bildzonen' && datei !== 'saetze' && datei !== 'wortformen') {
          const first = fieldText(row.fields[0] ?? '').trim();
          bad(seen.has(first), `gleicher Inhalt wie ${seen.get(first)}`);
          seen.set(first, guid);
        }
        problems.push(...noteProblems(data, row.fields, guid));
        if (datei === 'vorlagen') problems.push(...trapProblems(row.fields, guid).filter((p) => !p.endsWith('keine Fehlerregeln')));
      }
      problems.push(...rowProblems(data, true));
      expect(problems, problems.join('\n')).toEqual([]);

      // Die Lernschicht liest jede Notiz.
      const items = learnItemsOf(contentPackCollection(readContentPack(text, path)));
      expect(items.length, `${path}: die Lernschicht liest jede Notiz`)[datei === 'saetze' || datei === 'wortformen' ? 'toBeGreaterThanOrEqual' : 'toBe'](data.rows.length);
    });
  }

  it('jede Fehlerkennung der Vorlagen ist in errors.ts registriert', () => {
    const missing = new Set<string>();
    for (const path of paths) {
      const data = learnPackFromText(ALL_TEXTS[path]!, path);
      if (data.notetype !== 'Brett & Blatt: Aufgabenvorlage') continue;
      for (const row of data.rows)
        for (const m of fieldText(row.fields[5] ?? '').matchAll(/(?:^|;|\n)\s*([a-zäöüß0-9-]+)\s*=/gi)) if (!ERROR_RULES[m[1]!.toLowerCase()]?.label) missing.add(`${m[1]} (${row.guid})`);
    }
    expect([...missing]).toEqual([]);
  });
});
