import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isoWeek, parseNewsFile, planNews, readNews, weekRange, type NewsEntry } from '../src/lib/news';
import { parseRoute } from '../src/lib/router';

const root = fileURLToPath(new URL('../../../content/neuigkeiten', import.meta.url));
const read = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .map((f) => ({ name: f, source: readFileSync(join(dir, f), 'utf8') }));
const entries = read(root);
const weeks = read(join(root, 'wochen'));

const entry = (date: string, id: string, extra: Partial<NewsEntry> = {}): NewsEntry => ({ date, id: `${date}-${id}`, title: id, text: id, important: false, ...extra });

describe('Bündeln nach Alter', () => {
  it('rechnet Kalenderwochen nach ISO', () => {
    expect(isoWeek('2026-12-25')).toBe('2026-KW52');
    expect(isoWeek('2027-01-01')).toBe('2026-KW53');
    expect(weekRange('2026-KW51')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  });

  it('zeigt heute einzeln, gestern und diese Woche je Tag, Älteres je Woche', () => {
    const plan = planNews({ entries: [entry('2026-12-25', 'a'), entry('2026-12-24', 'b'), entry('2026-12-21', 'c'), entry('2026-12-18', 'd')], weeks: [] }, '2026-12-25');
    expect(plan.today?.entries.map((e) => e.title)).toEqual(['a']);
    expect(plan.days.map((d) => d.date)).toEqual(['2026-12-24', '2026-12-21']);
    expect(plan.weeks.map((w) => w.week)).toEqual(['2026-KW51']);
  });

  it('nimmt am Montag den Sonntag als gestern', () => {
    const plan = planNews({ entries: [entry('2026-12-27', 'sonntag')], weeks: [] }, '2026-12-28');
    expect(plan.days.map((d) => d.date)).toEqual(['2026-12-27']);
    expect(plan.weeks).toEqual([]);
  });

  it('kürzt Tage auf die wichtigsten Punkte', () => {
    const many = Array.from({ length: 8 }, (_, i) => entry('2026-12-24', `p${i}`, { important: i === 7 }));
    const [day] = planNews({ entries: many, weeks: [] }, '2026-12-25').days;
    expect(day!.entries).toHaveLength(5);
    expect(day!.entries[0]!.title).toBe('p7');
    expect(day!.more).toBe(3);
  });

  it('nimmt die Wochen-Zusammenfassung erst, wenn die Woche vorbei ist', () => {
    const weeksOf = (today: string) => planNews({ entries: [], weeks: [{ week: '2026-KW52', title: 'x', points: [] }] }, today).weeks.map((w) => w.week);
    expect(weeksOf('2026-12-25')).toEqual([]);
    expect(weeksOf('2026-12-28')).toEqual(['2026-KW52']);
  });
});

/** Ankunftsorte in Mutschelbach (`content/neuigkeiten/README.md`). */
const ZIELE = /^(golf-1|ort-graben|turmplatz|ruebenacker|schule|stocherkahn|schoenbergturm|feldflur|muehle|markt|glocke|auen|fest|mehlsaecke|wortkisten|froschlaich|stadtpost|holzbiber|faehrdienst|schrittmass|botschaft|echazweg|spuren|winkelbahn|ernte|saeckchen|primfische|paketwaage|zahlensteine|lichtspiegel|schafgatter|blumentoepfe|satzglocken|wegweisung|schatzkarte|trennstation|turmuhr|steinmaennchen|gipfelblick|wetterfrosch|hoehenstufen|versteinert|rucksack|schlittenbahn|schlittenrennen|reise-(markt|brettgasse|abenteuer|gelehrte|kirche|tor|betzingen|pfullingen|metzingen|eningen|wannweil|rommelsbach|sondelfingen|ohmenhausen|goenningen|altenburg|mittelstadt|lichtenstein|hohbuch|orschelhagen|oferdingen|sickenhausen|degerschlacht|reicheneck|bronnweiler|glems|echaz-auen|buchenwald|sonnensteine|streuobstwiese|achalm|schieferberg|kalkberg|steinberg|erzberg|tuebingen|entringen|pfaeffingen|roseck|poltringen|reusten|altingen|breitenholz|albpass|savanne|bambusberge|regenwald|wueste|tor-hoehlen|tor-miniatur))$/;

/** Ein Link führt zu einer echten Seite der App, nicht still auf den Start. */
function checkLink(link: string, file: string) {
  expect(link.startsWith('#/'), `${file}: ${link}`).toBe(true);
  const route = parseRoute(link);
  expect(route.name, `${file}: ${link}`).not.toBe('home');
  const ziel = /[?&]ziel=([^&]+)/.exec(link)?.[1];
  if (ziel) expect(ziel, `${file}: ${link}`).toMatch(ZIELE);
  const [, gameId] = /^#\/neu\/([^?/]+)/.exec(link) ?? [];
  if (gameId) expect(readdirSync(join(root, '../../packages/games')), `${file}: ${link}`).toContain(gameId);
  const [, worldId] = /^#\/welt\/([^?/]+)/.exec(link) ?? [];
  if (worldId) expect(readdirSync(join(root, '../../packages/worlds')), `${file}: ${link}`).toContain(worldId);
}

const FORBIDDEN = /Refs|#\d{2,}|packages\/|apps\/|\.tsx?\b|FREIGABEN/;

describe('Texte unter content/neuigkeiten', () => {
  it.each(entries)('$name', ({ name, source }) => {
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/);
    const { head, body } = parseNewsFile(source);
    for (const key of Object.keys(head)) expect(['titel', 'wichtig', 'link', 'auftrag', 'technik', 'brauchst']).toContain(key);
    expect(head.titel?.length).toBeGreaterThan(0);
    expect(head.titel!.length).toBeLessThanOrEqual(70);
    expect(body.length).toBeGreaterThan(0);
    expect(body.length).toBeLessThanOrEqual(320);
    expect((head.auftrag ?? '').length).toBeLessThanOrEqual(160);
    expect((head.technik ?? '').length).toBeLessThanOrEqual(200);
    if (head.auftrag) expect(head.link, `${name}: Auftrag ohne Link`).toBeTruthy();
    if (head.link) checkLink(head.link, name);
    expect(source.replace(/^link:.*$/m, '')).not.toMatch(FORBIDDEN);
  });

  it.each(weeks)('wochen/$name', ({ name, source }) => {
    expect(name).toMatch(/^\d{4}-KW\d{2}\.md$/);
    const { head, body } = parseNewsFile(source);
    expect(head.titel?.length).toBeGreaterThan(0);
    const points = body.split('\n').filter(Boolean);
    expect(points.length).toBeGreaterThan(0);
    expect(points.length).toBeLessThanOrEqual(5);
    for (const point of points) {
      expect(point).toMatch(/^- /);
      expect(point.length).toBeLessThanOrEqual(202);
    }
    if (head.auftrag) expect(head.link, `${name}: Auftrag ohne Link`).toBeTruthy();
    if (head.link) checkLink(head.link, name);
    expect(source.replace(/^link:.*$/m, '')).not.toMatch(FORBIDDEN);
  });

  it('wird von der App gelesen', () => {
    const files = Object.fromEntries([...entries.map((e) => [e.name, e.source]), ...weeks.map((w) => [`wochen/${w.name}`, w.source])]);
    const news = readNews(files);
    expect(news.entries).toHaveLength(entries.length);
    expect(news.weeks).toHaveLength(weeks.length);
  });
});
