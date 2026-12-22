import { unzipSync, zipSync } from 'fflate';
import { decompress } from 'fzstd';
import initSqlJs from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  adoptContentPack,
  buildApkg,
  cardsOf,
  COMPENDIUM_CATEGORIES,
  COMPENDIUM_SPECIAL_CATEGORIES,
  compendiumDifficultyOf,
  compendiumFromText,
  contentFormatOf,
  contentPackCollection,
  emptyCollection,
  importTextFile,
  learnItemsOf,
  parseTextFile,
  readApkg,
  readContentPack,
  suggestImport,
  type ApkgDeps,
  type LearnKind,
} from '../packages/engine/src';
import { sqlDeps } from '../apps/web/src/lib/ankiSql';

/*
 * Die mitgelieferten Inhalte als Anki-Text (#792): Jede Datei unter `content/` liest fehlerfrei, die guids sind eindeutig, Lesen und
 * Schreiben ergeben wieder genau dieselbe Datei (beim Umstellen wurde geprüft, dass jede Datei genau das frühere JSON ergibt), die
 * Lernschicht versteht jede Notiz, ein erneuter Import aktualisiert statt zu verdoppeln, und das `.apkg` liest sich wieder ein.
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);
const files = Object.keys(TEXTS).sort();
const text = (path: string): string => TEXTS[path]!;

/** Notizen je Datei und Lernart: damit beim Umstellen oder später nichts verloren geht. */
const EXPECTED: Record<string, { notes: number; kind: LearnKind }> = {
  'bibelquiz/fragen': { notes: 168, kind: 'choice' },
  'kompendium/orte': { notes: 20, kind: 'choice' },
  'kompendium/geschichte': { notes: 20, kind: 'choice' },
  'kompendium/natur': { notes: 20, kind: 'choice' },
  'kompendium/kunst': { notes: 20, kind: 'choice' },
  'kompendium/sport': { notes: 20, kind: 'choice' },
  'kompendium/alltag': { notes: 20, kind: 'choice' },
  'kompendium/star-trek': { notes: 400, kind: 'choice' },
  'kompendium/star-wars': { notes: 400, kind: 'choice' },
  'klassenspiele/schaetzen': { notes: 60, kind: 'estimate' },
  'klassenspiele/mehrheit': { notes: 35, kind: 'poll' },
  'klassenspiele/zeitstrahl': { notes: 141, kind: 'event' },
  'wortspiele/begriffe': { notes: 94, kind: 'term' },
  'wortspiele/wer-bin-ich': { notes: 94, kind: 'term' },
  'wortspiele/kategorien': { notes: 27, kind: 'pair' },
  'quartett/bibel': { notes: 32, kind: 'profile' },
  'quartett/dinosaurier': { notes: 32, kind: 'profile' },
  'quartett/geometrie': { notes: 32, kind: 'profile' },
  'quartett/tiere': { notes: 32, kind: 'profile' },
  'quartett/weltraum': { notes: 32, kind: 'profile' },
  'klostergarten/pflanzen': { notes: 15, kind: 'term' },
  'mathe/aufgabenarten': { notes: 8, kind: 'task' },
  'mathe/vorlagen': { notes: 44, kind: 'task' },
  'mathe/merkkaesten': { notes: 38, kind: 'cloze' },
  'mathe/fragen': { notes: 44, kind: 'choice' },
  'mathe/begriffe': { notes: 30, kind: 'term' },
  'mathe/paare': { notes: 43, kind: 'pair' },
  'mathe/schaetzen': { notes: 12, kind: 'estimate' },
  'biologie/bildzonen/zellen': { notes: 2, kind: 'hotspot' },
  'chemie/bildzonen/periodensystem': { notes: 3, kind: 'hotspot' },
  'erdkunde/bildzonen/deutschland': { notes: 6, kind: 'hotspot' },
  'erdkunde/bildzonen/europa': { notes: 18, kind: 'hotspot' },
  'erdkunde/bildzonen/welt-erdteile': { notes: 1, kind: 'hotspot' },
  'erdkunde/bildzonen/welt-staaten': { notes: 6, kind: 'hotspot' },
};

describe('Inhalte als Anki-Text (#792)', () => {
  it('es gibt keine JSON-Kataloge mehr unter content/, jede Textdatei hat einen Leser', () => {
    const json = Object.keys(import.meta.glob('../content/**/*.json')).filter((p) => !p.endsWith('/lizenzen.json'));
    expect(json).toEqual([]);
    expect(files.length).toBeGreaterThanOrEqual(27);
    for (const f of files) expect(contentFormatOf(f), f).toBeDefined();
  });

  it.each(files)('%s liest fehlerfrei und ergibt beim Schreiben wieder dieselbe Datei', (path) => {
    const format = contentFormatOf(path)!;
    const data = format.read(text(path), path);
    expect((format.write as (d: unknown) => string)(data)).toBe(text(path));
  });

  it('die guids sind über alle Dateien eindeutig und tragen den Präfix bub:', () => {
    const seen = new Map<string, string>();
    for (const path of files) {
      for (const note of readContentPack(text(path), path).notes) {
        expect(note.guid, path).toMatch(/^bub:[a-z]+:/);
        expect(seen.get(note.guid), `${note.guid} in ${path}`).toBeUndefined();
        seen.set(note.guid, path);
      }
    }
  });

  it('jede Datei ist im Kopf eine gültige Anki-Textdatei (Notiztyp, Stapel, Spalten, guid-Spalte)', () => {
    for (const path of files) {
      const parsed = parseTextFile(text(path));
      expect(parsed.headers.separator, path).toBe('tab');
      expect(parsed.headers.html, path).toBe(true);
      expect(parsed.headers.notetype, path).toBeTruthy();
      expect(parsed.headers.deck, path).toMatch(/^Brett & Blatt::/);
      expect(parsed.headers.guidColumn, path).toBe(1);
      expect(parsed.headers.columns?.length, path).toBe(parsed.columnCount);
      for (const row of parsed.rows) expect(row.length, path).toBe(parsed.columnCount);
    }
  });

  it.each(Object.entries(EXPECTED))('%s: alle Notizen sind da und die Lernschicht liest jede als Lernart', (path, { notes, kind }) => {
    const pack = readContentPack(text(path), path);
    expect(pack.notes.length).toBeGreaterThanOrEqual(notes);
    const items = learnItemsOf(contentPackCollection(pack));
    expect(items.map((i) => i.kind)).toEqual(Array.from({ length: pack.notes.length }, () => kind));
  });

  it('Paare: jede Datei ergibt Paare', () => {
    for (const path of files.filter((f) => f.startsWith('paare/'))) {
      const pack = readContentPack(text(path), path);
      const items = learnItemsOf(contentPackCollection(pack));
      expect(items.length, path).toBe(pack.notes.length);
      expect(items.every((i) => i.kind === 'pair'), path).toBe(true);
    }
  });

  it('ein erneuter Import aktualisiert die Fragen statt sie zu verdoppeln, Notizen und Karten behalten ihre Kennung', () => {
    const pack = readContentPack(text('kompendium/orte'), 'kompendium/orte');
    const total = pack.notes.length;
    const first = adoptContentPack(emptyCollection(), pack, 1_800_000_000_000);
    expect(first.log).toEqual({ new: total, updated: 0, unchanged: 0 });
    const again = adoptContentPack(first.col, pack, 1_800_000_100_000);
    expect(again.log).toEqual({ new: 0, updated: 0, unchanged: total });
    expect(again.col.notes).toHaveLength(total);
    // Eine geänderte Frage wird aktualisiert; ihre Karten (und damit der Lernstand) bleiben dieselben.
    const changed = readContentPack(text('kompendium/orte').replace('Welcher Fluss fließt durch Köln?', 'Welcher Strom fließt durch Köln?'), 'kompendium/orte');
    const cardsBefore = cardsOf(first.col).map((c) => c.id);
    const third = adoptContentPack(again.col, changed, 1_800_000_200_000);
    expect(third.log).toEqual({ new: 0, updated: 1, unchanged: total - 1 });
    expect(third.col.notes.map((n) => n.id)).toEqual(first.col.notes.map((n) => n.id));
    expect(cardsOf(third.col).map((c) => c.id)).toEqual(cardsBefore);
    expect(third.col.notes.find((n) => n.guid === 'bub:wissensrad:1')!.fields[0]).toBe('Welcher Strom fließt durch Köln?');
  });

  it('auch der Text-Import im Stil von Anki erkennt die Fragen an der guid wieder', () => {
    const file = parseTextFile(text('klassenspiele/schaetzen'));
    const { col } = adoptContentPack(emptyCollection(), readContentPack(text('klassenspiele/schaetzen')), 1_800_000_000_000);
    const options = suggestImport(col, file);
    const { log } = importTextFile(col, file, options, 1_800_000_100_000);
    expect(log.new).toBe(0);
    expect(log.updated + log.duplicate).toBe(60);
  });
});

describe('Kompendium (#1088)', () => {
  const normalizeQuestion = (q: string): string =>
    q
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  it('hat alle sechs Kategorie-Dateien mit gültigen Fragen, Tags, Stufen und ohne Dubletten', () => {
    const seenQuestions = new Map<string, string>();
    for (const { id, name } of COMPENDIUM_CATEGORIES) {
      const path = `kompendium/${id}`;
      expect(TEXTS[path], path).toBeDefined();
      const pack = compendiumFromText(text(path), path);
      expect(pack.deck, path).toBe(`Brett & Blatt::Kompendium::${name}`);
      expect(pack.questions.length, path).toBeGreaterThanOrEqual(20);
      for (const q of pack.questions) {
        const at = `${path} ${q.guid}`;
        expect(q.category, at).toBe(id);
        expect(q.question.trim().length, at).toBeGreaterThan(0);
        expect(q.options, at).toHaveLength(4);
        for (const opt of q.options) expect(opt.trim().length, at).toBeGreaterThan(0);
        expect(new Set(q.options.map((o) => o.trim())).size, at).toBe(4);
        expect(q.info.trim().length, at).toBeGreaterThan(0);
        expect(q.source, at).toMatch(/^https?:\/\/\S+$/);
        expect(Number.isInteger(q.level) && q.level >= 1 && q.level <= 5, at).toBe(true);
        expect(q.difficulty, at).toBe(compendiumDifficultyOf(q.level));
        const klasseTags = q.tags.filter((t) => /^klasse::[3-7]$/.test(t));
        expect(klasseTags, `${at}: genau ein klasse::-Tag`).toHaveLength(1);
        expect(
          q.tags.filter((t) => t.startsWith('klasse::')),
          `${at}: nur gültige klasse::-Tags`,
        ).toEqual(klasseTags);
        expect(
          q.tags.some((t) => t.startsWith(`thema::${id}::`)),
          `${at}: Thema-Tag fehlt`,
        ).toBe(true);
        expect(
          q.tags.filter((t) => /^quelle::(eigen|wikidata|opentdb)$/.test(t)),
          `${at}: genau ein quelle::-Tag`,
        ).toHaveLength(1);
        expect(
          q.tags.filter((t) => /^typ::(auswahl|wahr-falsch|aussenseiter|emoji|bild)$/.test(t)),
          `${at}: genau ein typ::-Tag`,
        ).toHaveLength(1);
        const norm = normalizeQuestion(q.question);
        expect(seenQuestions.get(norm), `doppelte Frage: „${q.question}“ (${at} und ${seenQuestions.get(norm)})`).toBeUndefined();
        seenQuestions.set(norm, at);
      }
    }
  });

  it('hat alle Sonderkategorien mit je 400 gültigen Fragen (80 je Stufe 1–5), Tags und ohne Dubletten', () => {
    const seenQuestions = new Map<string, string>();
    for (const { id, name } of COMPENDIUM_SPECIAL_CATEGORIES) {
      const path = `kompendium/${id}`;
      expect(TEXTS[path], path).toBeDefined();
      const pack = compendiumFromText(text(path), path);
      expect(pack.deck, path).toBe(`Brett & Blatt::Kompendium::${name}`);
      expect(pack.questions.length, path).toBe(400);
      for (const level of [1, 2, 3, 4, 5]) {
        expect(pack.questions.filter((q) => q.level === level).length, `${path} Stufe ${level}`).toBe(80);
      }
      for (const q of pack.questions) {
        const at = `${path} ${q.guid}`;
        expect(q.category, at).toBe(id);
        expect(q.question.trim().length, at).toBeGreaterThan(0);
        expect(q.options, at).toHaveLength(4);
        for (const opt of q.options) expect(opt.trim().length, at).toBeGreaterThan(0);
        expect(new Set(q.options.map((o) => o.trim())).size, at).toBe(4);
        expect(q.info.trim().length, at).toBeGreaterThan(0);
        expect(q.source, at).toMatch(/^https?:\/\/\S+$/);
        expect(Number.isInteger(q.level) && q.level >= 1 && q.level <= 5, at).toBe(true);
        expect(q.difficulty, at).toBe(compendiumDifficultyOf(q.level));
        expect(
          q.tags.some((t) => t.startsWith(`thema::${id}::`)),
          `${at}: Thema-Tag fehlt`,
        ).toBe(true);
        expect(
          q.tags.filter((t) => /^quelle::(eigen|wikidata|opentdb)$/.test(t)),
          `${at}: genau ein quelle::-Tag`,
        ).toHaveLength(1);
        expect(
          q.tags.filter((t) => /^typ::(auswahl|wahr-falsch|aussenseiter|emoji|bild)$/.test(t)),
          `${at}: genau ein typ::-Tag`,
        ).toHaveLength(1);
        const norm = normalizeQuestion(q.question);
        expect(seenQuestions.get(norm), `doppelte Frage: „${q.question}“ (${at} und ${seenQuestions.get(norm)})`).toBeUndefined();
        seenQuestions.set(norm, at);
      }
    }
  });
});

describe('Kompendium: Antwortlänge (#1102)', () => {
  // Die richtige Antwort darf nicht an ihrer Länge zu erraten sein: Reiner Zufall ergäbe 25 % Fragen, in denen sie die
  // längste ist. Ziel sind höchstens 30 %; der Test lässt 33 % zu, damit neue Fragen nicht sofort scheitern.
  it.each([...COMPENDIUM_CATEGORIES, ...COMPENDIUM_SPECIAL_CATEGORIES].map(({ id, name }) => [id, name] as const))(
    '%s (%s): richtige Antwort höchstens in 33 % der Fragen strikt die längste',
    (id) => {
      const pack = compendiumFromText(text(`kompendium/${id}`), `kompendium/${id}`);
      const longest = pack.questions.filter((q) => q.options[0]!.length > Math.max(...q.options.slice(1).map((o) => o.length))).length;
      const share = longest / pack.questions.length;
      expect(share, `${longest} von ${pack.questions.length} Fragen (${Math.round(share * 100)} %)`).toBeLessThanOrEqual(0.33);
    },
  );
});

describe('Anki-Pakete der Inhalte', () => {
  let deps: ApkgDeps;
  beforeAll(async () => {
    const SQL = await initSqlJs();
    deps = sqlDeps(SQL, decompress, () => {
      throw new Error('zstd nicht nötig');
    });
  });

  it.each(['kompendium/orte', 'klassenspiele/zeitstrahl', 'paare/einmaleins'])('%s als .apkg liest sich mit allen Notizen und dem Notiztyp wieder ein', (path) => {
    const pack = readContentPack(text(path), path);
    const files = buildApkg({ collection: contentPackCollection(pack) }, { scheduling: false, media: true, now: 1_764_000_000_000 }, deps);
    const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([n, d]) => [n, [d, { level: 0 }]])));
    const data = readApkg(unzipSync(zipped), deps);
    expect(data.collection.notes.map((n) => n.guid).sort()).toEqual(pack.notes.map((n) => n.guid).sort());
    expect(data.collection.notetypes.map((nt) => nt.name)).toContain(pack.notetype.name);
    const nt = data.collection.notetypes.find((x) => x.name === pack.notetype.name)!;
    expect(nt.flds.map((f) => f.name)).toEqual(pack.notetype.flds.map((f) => f.name));
    expect(nt.tmpls[0]!.qfmt).toBe(pack.notetype.tmpls[0]!.qfmt);
  });
});

describe('Spiele mit Lernstoff (#793)', () => {
  const modules = import.meta.glob<import('../packages/engine/src').AnyGameModule>('../packages/games/*/src/index.ts', { import: 'gameModule' });

  it('jedes Spiel mit GameInfo.learn nimmt die verborgene Option lern an und verbirgt sie online', async () => {
    const withLearn: string[] = [];
    for (const load of Object.values(modules)) {
      const module = await load();
      if (!module.info.learn) continue;
      withLearn.push(module.info.id);
      const spec = module.options.find((o) => o.id === 'lern');
      expect(spec?.hidden, module.info.id).toBe(true);
      expect(spec?.validate, module.info.id).toBeTypeOf('function');
      expect(spec?.redact, module.info.id).toBeTypeOf('function');
      expect(module.info.learn.min, module.info.id).toBeGreaterThan(0);
    }
    expect(withLearn.sort()).toEqual([
      'bible-quiz',
      'button-quiz',
      'category-sprint',
      'describe-duel',
      'dominoes',
      'drachenspiel',
      'duck-rally',
      'einer-gegen-alle',
      'estimate',
      'hangman',
      'knowledge-wheel',
      'majority',
      'quiz-battleship',
      'quiz-four-in-a-row',
      'quiz-tic-tac-toe',
      'scrabble',
      'symbol-match',
      'tafelrunde',
      'team-relay',
      'timeline',
      'tower-climb',
      'treasure-ladder',
      'whisper-wood',
      'who-am-i',
      'who-has',
      'word-salad',
    ]);
  });
});
