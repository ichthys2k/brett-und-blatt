import { beforeAll, describe, expect, it } from 'vitest';

import { DEFAULT_SETUP, FrameReader, FrameWriter, RoundHost, type Ack, type Held } from '../src/net';
import { mapById } from '../src/karten';
import { Predictor, SNAP, createTrack, retarget, stepTrack } from '../src/predict';
import { stage } from '../src/lagen';
import { DT, WALK_SPEED } from '../src/tuning';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const roster = [
  { id: 'a', name: 'Ada' },
  { id: 'b', name: 'Ben' },
];

interface Sample {
  t: number;
  shown: { x: number; z: number };
  host: { x: number; z: number };
}

/** Spielt Gast und Leitung mit Laufzeit `delay` (s, je Richtung) gegeneinander; Bild alle 16 ms, Rahmen und Eingaben 10-mal je Sekunde. */
function play(seconds: number, delay: number, input: (t: number) => Held, disturb?: (host: RoundHost, t: number) => void): Sample[] {
  const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 2 }, roster, 'vorhersage');
  while (host.state.phase !== 'play') host.step();
  const map = mapById(DEFAULT_SETUP.map)!;
  // Alle Fremden weit weg, das Mitglied steht als Schneemann daneben.
  stage(host.state, 1, 'auftauen');
  const g = host.state.figures[1]!;
  const writer = new FrameWriter();
  const reader = new FrameReader();
  const predictor = new Predictor();
  const up: { at: number; held: Held; n: number }[] = [];
  const down: { at: number; f: string; a: Ack | undefined }[] = [];
  const out: Sample[] = [];
  const [ms, frame] = [16, 100];
  let n = 0;
  let acc = 0;
  for (let t = 0; t < seconds * 1000; t += ms) {
    const now = t / 1000;
    const held = input(now);
    if (t % frame < ms) {
      n += 1;
      predictor.sent(n);
      up.push({ at: now + delay, held, n });
    }
    while (up[0] && up[0].at <= now) {
      const m = up.shift()!;
      host.input('b', m.held, undefined, m.n);
    }
    acc += ms;
    while (acc >= DT * 1000) {
      acc -= DT * 1000;
      host.step();
      disturb?.(host, now);
    }
    if (t % frame < ms) down.push({ at: now + delay, f: writer.write(host.frameFor('b').view, 1), a: host.ackOf('b') });
    while (down[0] && down[0].at <= now) {
      const m = down.shift()!;
      const view = reader.read(m.f, map)!.view;
      predictor.correct({ map, walls: view.walls }, view.own.find((f) => f.id === 1)!, m.a);
    }
    predictor.advance({ map, walls: host.state.walls }, held, ms / 1000);
    const shown = predictor.spot();
    if (shown) out.push({ t: now, shown: { x: shown.x, z: shown.z }, host: { x: g.x, z: g.z } });
  }
  return out;
}

const gap = (s: Sample): number => Math.hypot(s.shown.x - s.host.x, s.shown.z - s.host.z);

describe('Schneegestöber: Vorhersage beim Gast', () => {
  it('läuft sofort los, bleibt der Leitung um höchstens die Laufzeit voraus und endet am selben Ort', () => {
    const delay = 0.1;
    const samples = play(5, delay, (t) => (t > 1 && t < 3.5 ? { move: { x: 0, z: 1 }, look: 0 } : { look: 0 }));
    const start = samples.find((s) => s.t >= 1)!;
    // 0,1 s nach dem Druck ist beim Gast schon Bewegung zu sehen, bei der Leitung noch nicht.
    const early = samples.find((s) => s.t >= 1.12)!;
    expect(Math.hypot(early.shown.x - start.shown.x, early.shown.z - start.shown.z)).toBeGreaterThan(0.1);
    expect(Math.hypot(early.host.x - start.host.x, early.host.z - start.host.z)).toBeLessThan(0.05);
    expect(Math.max(...samples.map(gap))).toBeLessThan((2 * delay + 0.15) * WALK_SPEED * 1.5);
    expect(gap(samples.at(-1)!)).toBeLessThan(0.05);
  });

  it('zeigt gleichmäßige Schritte ohne Ruck, auch am Hang und um Bäume', () => {
    const samples = play(8, 0.12, (t) => (t < 0.5 ? {} : { move: { x: Math.sin(t * 0.7), z: Math.cos(t * 0.7) }, look: t }));
    const steps = samples.slice(1).map((s, i) => Math.hypot(s.shown.x - samples[i]!.shown.x, s.shown.z - samples[i]!.shown.z));
    // Schnellster Lauf (Weg und bergab) legt in 16 ms etwa 0,12 m zurück; dazu die Heilung kleiner Fehler.
    expect(Math.max(...steps)).toBeLessThan(0.2);
  });

  it('gibt der Leitung recht: Ein Stoß dort wird übernommen, klein gleitend, weit springend', () => {
    let done = false;
    const samples = play(4, 0.1, () => ({}), (host, t) => {
      if (done || t < 2) return;
      done = true;
      host.state.figures[1]!.x += 1.5;
    });
    expect(gap(samples.at(-1)!)).toBeLessThan(0.1);
    const steps = samples.slice(1).map((s, i) => Math.abs(s.shown.x - samples[i]!.shown.x));
    expect(Math.max(...steps)).toBeLessThan(0.35);
    expect(SNAP).toBeGreaterThan(1.5);
  });

  it('sagt nichts voraus, wo der Rahmen gilt (Gleitflug, ohne Bestätigung)', () => {
    const host = RoundHost.create(DEFAULT_SETUP, roster, 'flug');
    const map = mapById(DEFAULT_SETUP.map)!;
    const p = new Predictor();
    const f = host.state.figures[0]!;
    p.sent(1);
    p.correct({ map, walls: [] }, { ...f, state: 'gliding' }, [1, 0]);
    expect(p.spot()).toBeNull();
    p.correct({ map, walls: [] }, { ...f, state: 'up' }, undefined);
    expect(p.spot()).toBeNull();
    p.correct({ map, walls: [] }, { ...f, state: 'up' }, [1, 0]);
    expect(p.spot()).not.toBeNull();
  });
});

describe('Schneegestöber: Zwischenwerte fremder Figuren', () => {
  it('bewegt gleichmäßig zwischen Rahmen und kommt am Ziel an', () => {
    const track = createTrack({ x: 0, y: 0, z: 0, yaw: 0 });
    const steps: number[] = [];
    for (let i = 1; i <= 90; i += 1) {
      if (i % 6 === 0 && i <= 60) retarget(track, { x: (i / 6) * 0.5, y: 0, z: 0, yaw: 0 }, 0.1);
      const x = track.x;
      stepTrack(track, 1 / 60);
      if (i > 12 && i < 60) steps.push(track.x - x);
    }
    expect(track.x).toBeCloseTo(5, 5);
    // 5 m/s sind 0,083 m je Bild; kein Bild steht und keines springt.
    expect(Math.min(...steps)).toBeGreaterThan(0.05);
    expect(Math.max(...steps)).toBeLessThan(0.12);
  });

  it('dreht über den kurzen Weg und ändert sich bei gleichem Ziel nicht', () => {
    const track = createTrack({ x: 0, y: 0, z: 0, yaw: 3 });
    retarget(track, { x: 0, y: 0, z: 0, yaw: -3 }, 0.1);
    stepTrack(track, 0.055);
    expect(Math.abs(track.yaw)).toBeGreaterThan(3);
    const { t } = track;
    retarget(track, { x: 0, y: 0, z: 0, yaw: -3 }, 0.1);
    expect(track.t).toBe(t);
  });
});
