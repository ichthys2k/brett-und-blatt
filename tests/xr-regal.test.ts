import { describe, expect, it } from 'vitest';
import { GAME_CHOICES } from '../apps/xr/src/catalog';
import { PAGE_SIZE, SHELF_H, SHELF_TABS, SHELF_W, addRecent, hitRect, loadFavorites, loadRecent, nextPlayerCount, shelfGames, shelfHit, shelfPage, starRect, tileRect, toggleFavorite, type ShelfFilter } from '../apps/xr/src/game-shelf';

const filter = (patch: Partial<ShelfFilter> = {}): ShelfFilter => ({ tab: 'all', players: null, favorites: [], recent: [], ...patch });
const ids = (patch: Partial<ShelfFilter>, ranges = {}) => shelfGames(GAME_CHOICES, filter(patch), ranges).map((g) => g.id);

describe('VR-Spielregal', () => {
  it('verteilt jedes Spiel in eine Rubrik, die Fragen-Fassungen in eine eigene', () => {
    const rubrics = ['board', 'cards', 'family', 'math'] as const;
    const spread = rubrics.flatMap((tab) => ids({ tab }));
    expect(spread.sort()).toEqual(ids({ tab: 'all' }).sort());
    expect(ids({ tab: 'board' })).toContain('chess');
    expect(ids({ tab: 'all' }).some((id) => id.startsWith('quiz-'))).toBe(false);
    expect(ids({ tab: 'quiz' })).toContain('quiz-chess');
  });

  it('filtert nach Spielerzahl, auch die Fragen-Fassung', () => {
    const ranges = { chess: { min: 2, max: 2 }, skat: { min: 3, max: 3 } };
    expect(ids({ players: 3 }, ranges)).not.toContain('chess');
    expect(ids({ players: 3 }, ranges)).toContain('skat');
    expect(ids({ tab: 'quiz', players: 3 }, ranges)).not.toContain('quiz-chess');
    expect(nextPlayerCount(null)).toBe(1);
    expect(nextPlayerCount(30)).toBeNull();
  });

  it('merkt Favoriten und zuletzt Gespieltes in Reihenfolge', () => {
    toggleFavorite('chess');
    toggleFavorite('skat');
    toggleFavorite('chess');
    expect(loadFavorites()).toEqual(['skat']);
    addRecent('chess');
    addRecent('skat');
    addRecent('chess');
    expect(loadRecent()).toEqual(['chess', 'skat']);
    expect(ids({ tab: 'recent', recent: ['skat', 'gibt-es-nicht', 'chess'] })).toEqual(['skat', 'chess']);
  });

  it('blättert und bleibt im Bereich', () => {
    const all = ids({});
    const first = shelfPage(all, 0);
    expect(first.items).toHaveLength(PAGE_SIZE);
    expect(shelfPage(all, 99).page).toBe(first.pages - 1);
    expect(shelfPage([], 3)).toMatchObject({ items: [], page: 0, pages: 1 });
  });

  it('trifft Kacheln, Stern und Reiter, alles innerhalb der Leinwand', () => {
    const middle = (r: { x: number; y: number; w: number; h: number }) => [r.x + r.w / 2, r.y + r.h / 2] as const;
    expect(shelfHit(...middle(tileRect(7)), 15)).toEqual({ kind: 'game', index: 7 });
    expect(shelfHit(...middle(starRect(7)), 15)).toEqual({ kind: 'star', index: 7 });
    expect(shelfHit(...middle(tileRect(7)), 3)).toBeNull();
    for (const tab of SHELF_TABS) {
      const r = hitRect({ kind: 'tab', tab: tab.id });
      expect(shelfHit(...middle(r), 0)).toEqual({ kind: 'tab', tab: tab.id });
    }
    const last = tileRect(PAGE_SIZE - 1);
    expect(last.x + last.w).toBeLessThanOrEqual(SHELF_W);
    expect(last.y + last.h).toBeLessThan(hitRect({ kind: 'next' }).y);
    expect(hitRect({ kind: 'next' }).y + hitRect({ kind: 'next' }).h).toBeLessThanOrEqual(SHELF_H);
  });
});
