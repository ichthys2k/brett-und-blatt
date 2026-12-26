import { describe, expect, it } from 'vitest';
import { pickHeraldNews } from '../src/lib/heraldNews';
import type { NewsEntry } from '../src/lib/news';

// Neuigkeiten als Tagesquests beim Ausrufer.
const entry = (id: string, date: string, extra: Partial<NewsEntry> = {}): NewsEntry => ({ id, date, title: id, text: id, important: false, link: `#/neu/${id}`, ...extra });

const OLD = entry('alt-gross', '2026-12-01', { important: true });
const BASE = [OLD, entry('a', '2026-12-22'), entry('b', '2026-12-23', { important: true }), entry('c', '2026-12-24'), entry('d', '2026-12-25', { important: true }), entry('e', '2026-12-25')];

describe('pickHeraldNews', () => {
  it('nimmt beim ersten Mal die größten der letzten Woche', () => {
    const state = pickHeraldNews(null, BASE, '2026-12-26');
    expect(state.picks).toEqual(['d', 'b', 'e']);
    expect(state.announce).toBe(false);
  });

  it('nennt jeden Ort nur einmal, Ziele in Mutschelbach zählen einzeln', () => {
    const at = (id: string, link: string) => entry(id, '2026-12-25', { link });
    const state = pickHeraldNews(null, [at('a', '#/welt/arena'), at('b', '#/welt/arena?karte=kugel'), at('c', '#/welt/mutschelbach?ziel=markt'), at('d', '#/welt/mutschelbach?ziel=glocke')], '2026-12-26');
    expect(state.picks).toEqual(['a', 'c', 'd']);
  });

  it('zeigt nur Besuchbares', () => {
    const state = pickHeraldNews(null, [entry('ohne', '2026-12-25', { link: undefined as never }), entry('brille', '2026-12-25', { needs: 'VR-Brille' }), entry('seite', '2026-12-25', { link: '#/neuigkeiten' })], '2026-12-26');
    expect(state.picks).toEqual([]);
  });

  it('stellt das Neue seit dem letzten Besuch nach vorn, auch vom selben Tag', () => {
    const first = pickHeraldNews(null, BASE, '2026-12-25');
    const more = [...BASE, entry('spaet', '2026-12-25'), entry('neu', '2026-12-26')];
    const next = pickHeraldNews(first, more, '2026-12-27');
    expect(next.picks.slice(0, 2)).toEqual(['neu', 'spaet']);
    expect(next.picks).toHaveLength(3);
    expect(next.announce).toBe(true);
  });

  it('findet nach langer Pause alles Neue, auch wenn es älter als eine Woche ist', () => {
    const first = pickHeraldNews(null, [OLD], '2026-12-01');
    expect(pickHeraldNews(first, BASE, '2027-02-01').picks).toEqual(['d', 'e', 'c']);
  });

  it('behält die Auswahl am selben Tag', () => {
    const first = pickHeraldNews(null, BASE, '2026-12-26');
    expect(pickHeraldNews(first, [...BASE, entry('neu', '2026-12-26')], '2026-12-26')).toBe(first);
  });

  it('bringt Besuchtes nicht wieder und bleibt ohne Neues leer', () => {
    const first = pickHeraldNews(null, BASE, '2026-12-26');
    const next = pickHeraldNews({ ...first, done: first.picks }, BASE, '2026-12-27');
    expect(next.picks).toEqual(['c', 'a']);
    expect(pickHeraldNews(next, BASE, '2027-03-01').picks).toEqual([]);
  });
});
