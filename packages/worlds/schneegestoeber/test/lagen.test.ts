import { figureClip } from '@brett-und-blatt/engine';
import { HUD_PREF_VARIANTS, LAYOUT_PROBES, layoutFor, placeWidgets } from '@brett-und-blatt/hud/light';
import { beforeAll, describe, expect, it } from 'vitest';

import { nearestFire } from '../src/bot';
import { SNOW_HUD } from '../src/hud';
import { mapById } from '../src/karten';
import { LAGEN, stage, type Lage } from '../src/lagen';
import { DEFAULT_SETUP, RoundHost } from '../src/net';
import * as T from '../src/tuning';
import type { FigureInput } from '../src/types';
import { barOf, returnMarks, ringOf } from '../src/ui/progress';
import { ClientStore } from '../src/ui/store';
import { viewFor } from '../src/view';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

/** Runde mit einem Menschen „a“ (Figur 0) und einem Bot im Squad, in der gewünschten Lage. */
function start(lage: Lage) {
  const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 2 }, [{ id: 'a', name: 'Ada' }], 'lagen');
  while (host.state.phase !== 'flight') host.step();
  const me = host.frameFor('a').me;
  stage(host.state, me, lage);
  host.step();
  const run = (seconds: number, input: FigureInput = {}, each?: () => void): void => {
    for (let i = 0; i < seconds * T.TICK_HZ; i += 1) {
      host.input('a', input);
      host.step();
      each?.();
    }
  };
  return { host, me, run, mine: () => host.state.figures[me]!, mate: () => host.state.figures.find((f) => f.squad === host.state.figures[me]!.squad && f.id !== me)!, view: () => host.frameFor('a').view };
}

describe('Schneegestöber: Testlagen spielen die Lage wirklich durch', () => {
  it('kennt jede Lage', () => {
    for (const lage of LAGEN) expect(() => start(lage)).not.toThrow();
  });

  it('auftauen: der Ring wächst und das Mitglied ist nach fünf Sekunden wieder da', () => {
    const g = start('auftauen');
    expect(g.mate().state).toBe('snowed');
    expect(barOf(g.mate()).good).toBe(false);
    g.run(2, { thaw: true });
    const ring = ringOf(g.view(), g.mine());
    expect(ring?.word).toBe('Auftauen');
    expect(ring!.share).toBeGreaterThan(0.3);
    expect(barOf(g.mate()).good).toBe(true);
    g.run(T.THAW_SECONDS - 1.5, { thaw: true });
    expect(g.mate().state).toBe('up');
  });

  it('eingeschneit: Restzeit im Ring, danach scheidet die Figur aus', () => {
    const g = start('eingeschneit');
    expect(ringOf(g.view(), g.mine())).toMatchObject({ tone: 'cold' });
    // Der Bot soll nicht helfen: er steht weit weg.
    g.mate().x += 150;
    g.mine().snowT = 0.5;
    g.run(1);
    expect(g.mine().state).toBe('out');
  });

  it('muetze und feuer: aufheben, zum markierten Feuer, einlösen bringt das Mitglied zurück', () => {
    const cap = start('muetze');
    expect(returnMarks(cap.view(), cap.me)).toHaveLength(1);
    cap.host.input('a', {}, { pickup: true });
    cap.host.step();
    expect(cap.mine().caps).toHaveLength(1);
    expect(returnMarks(cap.view(), cap.me)).toEqual([nearestFire(cap.view(), cap.mine())]);

    const fire = start('feuer');
    fire.run(1, { thaw: true });
    expect(ringOf(fire.view(), fire.mine())?.word).toBe('Einlösen');
    fire.run(T.REDEEM_SECONDS, { thaw: true });
    expect(fire.mate().state).not.toBe('out');
  });

  it('ende: nur das eigene Squad ist übrig, die Runde ist vorbei', () => {
    const g = start('ende');
    g.run(1);
    expect(g.host.state.phase).toBe('over');
    expect(g.view().place).toBe(1);
  });

  it('fangen: der Hinweis kommt rechtzeitig vor dem Ball', () => {
    const g = start('fangen');
    let cue = false;
    g.run(1.5, {}, () => {
      cue ||= ringOf(g.view(), g.mine())?.tone === 'catch';
    });
    expect(cue).toBe(true);
  });
});

describe('Schneegestöber: Bewegungen', () => {
  it('hat die Clips für Wurf und Helfen', () => {
    for (const id of ['schneewurf', 'warmreiben']) expect(figureClip(id), id).toBeDefined();
  });

  it('zeigt die Wurfbewegung bei der Figur, neben der der Ball auftaucht, und das Reiben beim Helfen', () => {
    const g = start('auftauen');
    const store = new ClientStore();
    store.apply(g.view(), g.me);
    g.host.input('a', { look: 0 }, { throw: { yaw: 0, pitch: 0.3, power: 1 } });
    g.host.step();
    store.apply(g.view(), g.me);
    expect(store.actors.get(g.me)!.throwT).toBeGreaterThan(0);
    expect([...store.actors.values()].filter((a) => a.throwT > 0)).toHaveLength(1);
    g.run(1, { thaw: true });
    store.apply(g.view(), g.me);
    expect(store.actors.get(g.me)!.busy).toBe(1);
  });

  it('auch fremde Figuren melden, dass sie beschäftigt sind', () => {
    const g = start('auftauen');
    const foe = g.host.state.figures.find((f) => f.squad !== g.mine().squad)!;
    Object.assign(foe, { x: g.mine().x + 6, z: g.mine().z + 4, y: g.mine().y, packT: 0.5 });
    expect(viewFor(g.host.state, g.mine().squad).others.find((o) => o.id === foe.id)?.busy).toBe(2);
  });
});

describe('Schneegestöber: Lagerfeuer und Leiste', () => {
  it('bis zum nächsten Lagerfeuer sind es im Mittel höchstens 270 m', () => {
    const map = mapById('uracher-kessel')!;
    const ways: number[] = [];
    for (let x = -2900; x < 2900; x += 100) for (let z = -2400; z < 2400; z += 100) ways.push(Math.min(...map.campfires.map((c) => Math.hypot(c.x - x, c.z - z))));
    expect(ways.reduce((a, b) => a + b, 0) / ways.length).toBeLessThan(270);
  });

  it('nearestFire meidet Feuer im Sturm', () => {
    const g = start('feuer');
    const view = g.view();
    const at = nearestFire(view, g.mine())!;
    const storm = { ...view.storm, x: at.x + 300, z: at.z, r: 290 };
    expect(nearestFire({ ...view, storm }, g.mine())).not.toEqual(at);
  });

  it('Handy hochkant (390 × 844): alle sechs Plätze sind sichtbar, „Formen“ und „Beutel“ haben eigene Knöpfe', () => {
    const probe = LAYOUT_PROBES.find((p) => p.form === 'phone-portrait' && p.width >= 375 && p.width < 420)!;
    for (const prefs of HUD_PREF_VARIANTS.filter((v) => v.size !== 'gross')) {
      const placed = placeWidgets(layoutFor(SNOW_HUD, 'phone-portrait'), 366, probe.height, probe.safe, 1, { widgets: SNOW_HUD.widgets, hotbarSlots: T.BAR_SLOTS + 2, touch: true, prefs, touchButtons: 3, statusBars: SNOW_HUD.statusBars ?? 1 });
      const bar = placed.rects.find((r) => r.widget === 'hotbar')!;
      expect(bar.slots, prefs.size).toBeGreaterThanOrEqual(T.BAR_SLOTS);
      for (const w of ['modeButton', 'bagButton', 'radialButton'] as const) expect(placed.missing).not.toContain(w);
    }
  });

  it('Handy quer (784 × 300 nutzbar): alle sechs Plätze bleiben sichtbar', () => {
    const probe = LAYOUT_PROBES.find((p) => p.form === 'phone-landscape')!;
    const placed = placeWidgets(layoutFor(SNOW_HUD, 'phone-landscape'), 784, 300, probe.safe, 1, { widgets: SNOW_HUD.widgets, hotbarSlots: T.BAR_SLOTS + 2, touch: true, touchButtons: 3, statusBars: SNOW_HUD.statusBars ?? 1 });
    expect(placed.rects.find((r) => r.widget === 'hotbar')!.slots).toBeGreaterThanOrEqual(T.BAR_SLOTS);
  });
});
