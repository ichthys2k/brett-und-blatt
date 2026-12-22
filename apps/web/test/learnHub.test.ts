import { contentPackCollection, readContentPack, type GameLearn } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import orteText from '../../../content/kompendium/orte.txt';
import einmaleinsText from '../../../content/paare/einmaleins.txt';
import { filterTopics, fitText, gameFit, kindBadges, NO_FILTER, topicEntries } from '../src/lib/learnHub';

const source = (key: string, text: string) => ({ key, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, key)) });

/** Alle Mathe-Pakete (#1188), wie sie die Seite „Stoffe“ lädt. */
const MATHE = Object.entries(import.meta.glob<string>('../../../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, text]) => {
  const pfad = path.replace('../../../content/', '').replace(/\.txt$/, '');
  return source(`bub:${pfad}`, text);
});

/** Alle Physik-Pakete (#1862): müssen unter „Physik“ mit Klasse erscheinen, nicht unter „Ohne Fach“. */
const PHYSIK = Object.entries(import.meta.glob<string>('../../../content/physik/**/*.txt', { eager: true, import: 'default' })).map(([path, text]) => {
  const pfad = path.replace('../../../content/', '').replace(/\.txt$/, '');
  return source(`bub:${pfad}`, text);
});

/** Ordner der neun weiteren Fächer (#2007) und ihr Name im Hub; ein Paket erscheint dort ohne weitere Code-Änderung. */
const FAECHER = { geschichte: 'Geschichte', erdkunde: 'Erdkunde', biologie: 'Biologie', chemie: 'Chemie', englisch: 'Englisch', franzoesisch: 'Französisch', latein: 'Latein', deutsch: 'Deutsch', musik: 'Musik' };

describe('Lernen-Hub (#794)', () => {
  it('zeigt Pakete jedes Fachs unter seinem Namen mit Klasse, Thema und Niveau (#2007)', () => {
    for (const [ordner, name] of Object.entries(FAECHER)) {
      const text = ['#separator:tab', '#html:true', '#notetype:Einfach', `#deck:Brett & Blatt::${name}`, '#columns:guid\tStapel\tVorderseite\tRückseite\tTags', '#guid column:1', '#deck column:2', '#tags column:5', `#bub paket:{"id":"${ordner}-kl7-01-paare"}`, `bub:${ordner}:kl7-01:p-a\tBrett & Blatt::${name}::Probe\teins\tzwei\tfach::${ordner} klasse::7 niveau::e`, ''].join('\n');
      const [entry, ...rest] = topicEntries([source(`bub:${ordner}/kl7/01-probe/paare`, text)], {});
      expect(rest).toEqual([]);
      expect(entry, ordner).toMatchObject({ subject: name, grade: '7', topic: 'Probe' });
    }
  });

  it('zeigt die Physik-Pakete unter Physik mit Klasse (#1862)', () => {
    const entries = topicEntries(PHYSIK, {});
    expect(entries.length).toBeGreaterThan(50);
    expect(entries.every((e) => e.subject === 'Physik')).toBe(true);
    expect(entries.some((e) => e.grade === '8')).toBe(true);
  }, 60_000);

  it('zählt die Lernarten aller Mathe-Pakete in kurzer Zeit (#1358)', () => {
    // Große Zahlen (Milliarden) erzeugten früher Millionen Falschantwort-Kandidaten: „Stoffe“ fror ein, der Speicher lief voll.
    expect(MATHE.length).toBeGreaterThan(100);
    const start = performance.now();
    for (const level of [null, 'g', 'e'] as const) expect(topicEntries(MATHE, {}, level).length).toBeGreaterThan(20);
    expect(performance.now() - start).toBeLessThan(10_000);
  }, 30_000);

  it('zeigt je Thema die Lernarten, direkt und abgeleitet (#1186)', () => {
    const orteCount = readContentPack(orteText, 'kompendium/orte').notes.length;
    const entries = topicEntries([source('bub:kompendium/orte', orteText), source('bub:paare/einmaleins', einmaleinsText)], {});
    // Mitgelieferte Pakete bleiben als Ganzes ein Thema (ihre Schlagwörter fach:: und klasse:: zählen nur bei Mathe).
    const orte = entries.find((e) => e.topic === 'Kompendium: Länder & Orte')!;
    expect(orte.subject).toBe('Allgemeinwissen');
    expect(orteCount).toBeGreaterThanOrEqual(20);
    expect(kindBadges(orte.direct)).toBe(`${orteCount} Auswahlfragen`);
    expect(orte.derived.choice).toBe(orteCount);
    expect(orte.derived.pair).toBe(orteCount);
    const times = entries.find((e) => e.topic === 'Kleines Einmaleins')!;
    expect(times.subject).toBe('Mathe');
    expect(kindBadges(times.direct)).toBe('30 Paare');
    expect(times.derived.choice).toBe(30);
    // Filter nach Fach, Klasse („-“ = ohne Angabe) und Suche
    expect(filterTopics(entries, { ...NO_FILTER, subject: 'Mathe' }).map((e) => e.topic)).toEqual(['Kleines Einmaleins']);
    expect(filterTopics(entries, { ...NO_FILTER, grade: '-' })).toHaveLength(entries.filter((e) => !e.grade).length);
    expect(filterTopics(entries, { ...NO_FILTER, grade: '6' }).every((e) => e.grade === '6')).toBe(true);
    expect(filterTopics(entries, { ...NO_FILTER, query: 'einmaleins' }).map((e) => e.topic)).toContain('Kleines Einmaleins');
  });

  it('sagt, ob ein Stapel zu einem Spiel passt und was fehlt', () => {
    const ladder: GameLearn = { kinds: ['choice'], min: 15 };
    const derived = { pair: 8, choice: 8, cloze: 0, estimate: 0, event: 0, term: 0, profile: 0, poll: 0, task: 0, hotspot: 0, sentence: 0 };
    expect(fitText(gameFit(ladder, derived))).toBe('braucht 15 Auswahlfragen, hat 8');
    expect(gameFit({ kinds: ['choice'], min: 5 }, derived)).toEqual({ fits: true, kind: 'choice', count: 8 });
    expect(fitText(gameFit({ kinds: ['choice'], min: 5 }, derived))).toBe('passt: 8 Auswahlfragen');
  });
});
