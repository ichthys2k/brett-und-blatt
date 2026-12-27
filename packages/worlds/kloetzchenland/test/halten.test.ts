import { describe, expect, it } from 'vitest';
import { BLOCK_DIRT } from '@brett-und-blatt/welt3d/light';
import { BREAK_PAUSE, createKreislaufState, stepMining } from '../src/kreislauf';
import { FINGER_HOLD_MS, FingerHold, PLACE_REPEAT, idlePlaceRepeat, stepPlaceRepeat } from '../src/ui/halten';

describe('Halten zum Abbauen', () => {
  it('der Finger zählt erst nach kurzem ruhigem Liegen und darf dann wandern', () => {
    const f = new FingerHold();
    f.down(1, 100, 100, 0);
    expect(f.at(FINGER_HOLD_MS - 1)).toBeNull();
    expect(f.at(FINGER_HOLD_MS)).toEqual({ x: 100, y: 100 });
    f.move(1, 160, 100, FINGER_HOLD_MS + 10);
    expect(f.at(FINGER_HOLD_MS + 20)).toEqual({ x: 160, y: 100 });
    f.up(1);
    expect(f.at(FINGER_HOLD_MS + 30)).toBeNull();
  });

  it('frühes Wischen ist Umsehen, ein zweiter Finger bricht ab', () => {
    const f = new FingerHold();
    f.down(1, 100, 100, 0);
    f.move(1, 140, 100, 50);
    expect(f.at(1000)).toBeNull();
    f.down(1, 100, 100, 0);
    f.down(2, 200, 100, 10);
    expect(f.at(1000)).toBeNull();
  });

  it('nach einem Bruch wartet der nächste Schlag kurz, danach geht es von selbst weiter', () => {
    const target = { key: 'a', blockId: BLOCK_DIRT };
    let m = createKreislaufState().mining;
    let t = 0;
    const broken: number[] = [];
    while (broken.length < 2 && t < 5) {
      const r = stepMining(m, { target, held: true, tap: false }, 0.05);
      m = r.mining;
      t += 0.05;
      if (r.broken) broken.push(t);
    }
    expect(broken).toHaveLength(2);
    expect(broken[1]! - broken[0]!).toBeGreaterThanOrEqual(0.32 + BREAK_PAUSE - 1e-9);
  });

  it('gehaltenes Setzen wiederholt im festen Takt', () => {
    const r = idlePlaceRepeat();
    let placed = 0;
    for (let i = 0; i < 100; i += 1) if (stepPlaceRepeat(r, true, PLACE_REPEAT / 10)) placed += 1;
    expect(placed).toBeGreaterThanOrEqual(9);
    expect(r.placed).toBe(true);
  });
});
