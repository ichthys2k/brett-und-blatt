import { applyReward, createBrezelbach, dayKey, WINTER_ORDERS } from '@brett-und-blatt/brezelbach';
import { describe, expect, it } from 'vitest';
import { heraldPopupDue, heraldToday } from '../src/lib/heraldToday';

// Ausrufer auf dem Startbildschirm (#1430).
const NOW = Date.UTC(2026, 11, 6, 9, 0, 0);
const played = () => applyReward(createBrezelbach(), 'a', { sessionId: 's1', gameId: 'chess', outcome: 'win', durationMs: 600_000, opponent: 'none' }, NOW).state;

describe('heraldToday', () => {
  it('fehlt, solange der Ausrufer nicht freigeschaltet ist', () => {
    expect(heraldToday(createBrezelbach(), NOW, null)).toBeNull();
  });

  it('zeigt nach der ersten Partie den Auftrag des Tages mit Fortschritt', () => {
    const today = heraldToday(played(), NOW, null);
    expect(today?.day).toBe(dayKey(NOW));
    expect(today?.progress.need).toBeGreaterThan(0);
    expect(today?.progress.done).toBeLessThanOrEqual(today!.progress.need);
  });

  it('nimmt in der Weihnachtsbäckerei die Weihnachtsaufträge', () => {
    const today = heraldToday(played(), NOW, 'weihnacht');
    expect(WINTER_ORDERS.map((o) => o.id)).toContain(today?.order.id);
  });
});

describe('heraldPopupDue', () => {
  const today = heraldToday(played(), NOW, null)!;
  const open = { ...today, paid: false, progress: { done: 0, need: 3, complete: false } };

  it('erscheint einmal am Tag', () => {
    expect(heraldPopupDue(open, null)).toBe(true);
    expect(heraldPopupDue(open, '2026-12-05')).toBe(true);
    expect(heraldPopupDue(open, open.day)).toBe(false);
  });

  it('erscheint nicht mehr, wenn der Auftrag schon erfüllt oder abgeholt ist', () => {
    expect(heraldPopupDue({ ...open, progress: { done: 3, need: 3, complete: true } }, null)).toBe(false);
    expect(heraldPopupDue({ ...open, paid: true }, null)).toBe(false);
  });
});
