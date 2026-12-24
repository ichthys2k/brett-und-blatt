// @vitest-environment node
/** Laufleiste und Ergebniskarte (Vorhaben #1964, G3 #1968): Zeit, Sterne, Teamsumme, Bestzeit, Lage und Markup. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultCard } from '../src/ResultCard';
import { RunTrack } from '../src/RunTrack';
import { BEST_TIMES_KEY, DEFAULT_LAYOUTS, formatRunClock, formatRunDelta, parseBestBook, placeWidgets, recordBest, resultCardSpeech, runProgressFraction, runTrackSpeech, spokenRunTime, starsForTime, teamTotal } from '../src/light';

const EMOJI = /\p{Extended_Pictographic}/u;
const noop = () => undefined;

describe('Lauf: Zeit und Sterne', () => {
  it('formatiert Zeiten mit Zehntel', () => {
    expect(formatRunClock(7430)).toBe('7,4');
    expect(formatRunClock(67_450)).toBe('1:07,4');
    expect(formatRunClock(0)).toBe('0,0');
    expect(formatRunClock(null)).toBe('–');
    expect(formatRunClock(-5)).toBe('–');
    expect(formatRunDelta(-1300)).toBe('−1,3 s');
    expect(formatRunDelta(800)).toBe('+0,8 s');
    expect(spokenRunTime(67_400)).toBe('1 Minute 7,4 Sekunden');
    expect(spokenRunTime(1000)).toBe('1 Sekunde');
  });

  it('vergibt Sterne nur gegen die Richtzeit der Strecke', () => {
    expect([starsForTime(40_000, 45_000), starsForTime(60_000, 45_000), starsForTime(90_000, 45_000), starsForTime(1, 0)]).toEqual([3, 2, 1, 1]);
  });

  it('zeigt eine Restzeit und den Stand zweier Teams in Worten', () => {
    const run = { phase: 'running' as const, timeMs: 42_000, countdown: true, versus: 'Kirsche 12 : 9 Blaubeere', bestMs: null, stars: null };
    expect(runTrackSpeech(run)).toContain('Noch 42 Sekunden');
    expect(runTrackSpeech(run)).toContain('Kirsche 12 : 9 Blaubeere');
    expect(renderToStaticMarkup(createElement(RunTrack, run))).toContain('Kirsche 12 : 9 Blaubeere');
  });

  it('rechnet den Fortschritt als Anteil', () => {
    expect(runProgressFraction({ done: 1, total: 4, noun: 'Fahnen' })).toBe(0.25);
    expect(runProgressFraction(null)).toBe(0);
  });
});

describe('Lauf: Teamsumme statt Rangliste', () => {
  it('summiert erst, wenn alle im Ziel sind, und ordnet nichts', () => {
    const members = [
      { name: 'Zoe', timeMs: 30_000, stars: 2 },
      { name: 'Ali', timeMs: null, stars: 1 },
    ];
    expect(teamTotal(members)).toEqual({ members: 2, finished: 1, sumMs: null, stars: 3 });
    const done = teamTotal([members[0]!, { name: 'Ali', timeMs: 20_000, stars: 1 }]);
    expect(done.sumMs).toBe(50_000);
    expect(teamTotal([]).sumMs).toBeNull();
  });

  it('spricht die Karte ohne Platzangabe', () => {
    const speech = resultCardSpeech({ title: 'Gipfel erreicht', timeMs: 41_000, bestMs: 41_000, newBest: true, stars: { have: 2, total: 5 }, team: { total: teamTotal([{ name: 'A', timeMs: 41_000 }]), members: [{ name: 'A', timeMs: 41_000 }] } });
    expect(speech).toBe('Gipfel erreicht. Deine Zeit 41 Sekunden. Neue Bestzeit. Sterne 2 von 5. Teamsumme 41 Sekunden.');
    expect(speech).not.toMatch(/Platz|Rang/);
  });
});

describe('Bestzeiten auf dem Gerät', () => {
  it('behält die kürzere Zeit und die meisten Sterne', () => {
    const first = recordBest({}, 'rumpelpfad', 50_000, 1, 1);
    expect(first.newBest).toBe(true);
    const slower = recordBest(first.book, 'rumpelpfad', 60_000, 3, 2);
    expect(slower.newBest).toBe(false);
    expect(slower.best).toEqual({ ms: 50_000, stars: 3, at: 1 });
    const faster = recordBest(slower.book, 'rumpelpfad', 45_000, 2, 3);
    expect(faster.newBest).toBe(true);
    expect(faster.best).toEqual({ ms: 45_000, stars: 3, at: 3 });
  });

  it('liest nur gültige Einträge und wirft nie', () => {
    expect(BEST_TIMES_KEY).toBe('brett-und-blatt:bestzeiten');
    expect(parseBestBook('kaputt')).toEqual({});
    expect(parseBestBook(JSON.stringify({ gut: { ms: 5, stars: 1, at: 2 }, 'BÖSE KEY': { ms: 5 }, neg: { ms: -1 }, text: { ms: 'x' } }))).toEqual({ gut: { ms: 5, stars: 1, at: 2 } });
    expect(recordBest({}, 'Ungültig!', 5, 0).book).toEqual({});
  });
});

describe('Lauf: Lage', () => {
  for (const form of ['desktop', 'tv', 'phone-portrait', 'phone-landscape'] as const) {
    it(`${form}: Laufleiste oben in der Mitte, Karte in der Mitte darunter`, () => {
      const size = form === 'phone-portrait' ? [390, 844] : form === 'phone-landscape' ? [844, 390] : form === 'tv' ? [1920, 1080] : [1280, 800];
      const result = placeWidgets(DEFAULT_LAYOUTS[form]!, size[0]!, size[1]!, {}, 1, { widgets: ['menuButton', 'people', 'run', 'result'] });
      expect(result.missing).toEqual([]);
      const run = result.rects.find((r) => r.widget === 'run')!;
      const card = result.rects.find((r) => r.widget === 'result')!;
      expect(run.y).toBeLessThan(130);
      expect(Math.abs(run.x + run.width / 2 - size[0]! / 2)).toBeLessThan(3);
      expect(card.y).toBeGreaterThan(run.y);
      expect(card.targetSize).toBeGreaterThanOrEqual(44);
    });
  }
});

describe('Lauf: Markup', () => {
  const track = renderToStaticMarkup(createElement(RunTrack, { phase: 'running', timeMs: 12_340, progress: { done: 1, total: 3, noun: 'Fahnen' }, bestMs: 40_000, stars: { have: 2, total: 5 }, deltaMs: -900, label: 'Gipfel Wiesenpfad' }));

  it('zeigt Zeit, Fortschritt, Sterne, Bestzeit und Abstand, alles auch als Wort', () => {
    expect(track).toContain('12,3');
    expect(track).toContain('Fahnen 1/3');
    expect(track).toContain('2/5');
    expect(track).toContain('Bestzeit 40,0');
    expect(track).toContain('−0,9 s');
    expect(track).toContain('aria-label="Gipfel Wiesenpfad. Zeit 12,3 Sekunden. Fahnen 1 von 3. Sterne 2 von 5. Eigene Bestzeit 40 Sekunden."');
    expect(EMOJI.test(track)).toBe(false);
    expect(runTrackSpeech({ phase: 'ready', timeMs: null })).toBe('Bereit, die Uhr startet beim Loslaufen.');
  });

  it('zeigt die Ergebniskarte mit Nochmal und Zurück und ohne Rangfolge', () => {
    const html = renderToStaticMarkup(
      createElement(ResultCard, { title: 'Im Ziel', timeMs: 41_000, bestMs: 41_000, newBest: true, stars: { have: 3, total: 5 }, team: { total: teamTotal([{ name: 'Ali', timeMs: 41_000 }, { name: 'Bo', timeMs: null }]), members: [{ name: 'Ali', timeMs: 41_000 }, { name: 'Bo', timeMs: null }] }, onAgain: noop, onBack: noop }),
    );
    expect(html).toContain('data-hud-result-again');
    expect(html).toContain('data-hud-result-back');
    expect(html).toContain('Nochmal');
    expect(html).toContain('Neue Bestzeit');
    expect(html).toContain('3 von 5');
    expect(html).toContain('1 von 2 im Ziel');
    expect(html).toContain('Bo: läuft noch');
    expect(html).not.toMatch(/Platz|Rang/);
    expect(EMOJI.test(html)).toBe(false);
  });
});

describe('Entwicklerwerte', () => {
  it('erscheinen nur mit technik=1 in der Adresse', async () => {
    const { technikOn } = await import('../src/technik');
    expect(technikOn({ search: '', hash: '#/rumpelpfad' })).toBe(false);
    expect(technikOn({ search: '?technik=1', hash: '#/rumpelpfad' })).toBe(true);
    expect(technikOn({ search: '', hash: '#/rumpelpfad/ABC?technik=1' })).toBe(true);
    expect(technikOn({ search: '?technik=0', hash: '' })).toBe(false);
  });
});
