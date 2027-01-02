import { HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { AREA_POINTS, HINT_AGAIN, HINT_GAP, HINT_HOLD, HINT_START, Hinter, bottlenecks, pushArea, type TeamStand } from '../src/ui/hints';

const OK: TeamStand = { color: 100, wood: 100, used: 5, supply: 8, idle: 0, carryColor: 1, carryWood: 1, hutComing: false, faded: null };
const BAD: TeamStand = { color: 0, wood: 0, used: 8, supply: 8, idle: 3, carryColor: 0, carryWood: 0, hutComing: false, faded: 'brunnen' };

describe('Engpasshinweise', () => {
  it('schweigt, wenn nichts fehlt', () => expect(bottlenecks(OK)).toEqual([]));
  it('nennt jeden Engpass mit Abhilfe und ohne Gewaltwörter', () => {
    const all = bottlenecks(BAD);
    expect(all.map((h) => h.kind)).toEqual(['ausbessern', 'plaetze', 'frei', 'holz', 'farbe']);
    for (const h of all) for (const w of HUD_VIOLENCE_WORDS) expect(h.text.toLowerCase()).not.toContain(w);
  });
  it('meldet Holz nicht, solange jemand Holz trägt, und Plätze nicht, solange eine Hütte wächst', () => {
    expect(bottlenecks({ ...BAD, carryWood: 1, hutComing: true }).map((h) => h.kind)).toEqual(['ausbessern', 'frei', 'farbe']);
  });
  it('wartet, hält Abstand und wiederholt erst spät', () => {
    const h = new Hinter();
    const low = { ...OK, used: 8 };
    expect(h.next(low, 0)).toBeNull();
    expect(h.next(low, HINT_START - 1)).toBeNull();
    expect(h.next(low, HINT_START)?.kind).toBe('plaetze');
    expect(h.next(low, HINT_START + HINT_GAP)).toBeNull();
    expect(h.next(low, HINT_START + HINT_AGAIN)?.kind).toBe('plaetze');
  });
  it('meldet kurze Engpässe nicht', () => {
    const h = new Hinter();
    expect(h.next({ ...OK, idle: 2 }, 100)).toBeNull();
    expect(h.next(OK, 101)).toBeNull();
    expect(h.next({ ...OK, idle: 2 }, 100 + HINT_HOLD)).toBeNull();
    expect(h.next({ ...OK, idle: 2 }, 100 + 2 * HINT_HOLD)?.kind).toBe('frei');
  });
  it('sammelt die Flächenkurve in Abständen und begrenzt', () => {
    const history = { t: 0, values: [] as number[] };
    for (let t = 0; t < 1000; t += 1) pushArea(history, t, t);
    expect(history.values).toHaveLength(AREA_POINTS);
    expect(history.values.at(-1)).toBe(995);
  });
});
