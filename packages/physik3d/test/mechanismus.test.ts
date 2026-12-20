import { describe, expect, it } from 'vitest';
import { sampleMovingPlatform } from '../src/characterLight';
import {
  MechanismLog,
  SwitchTracker,
  isValidMechEvent,
  mechanismPlatforms,
  moverOpenness,
  moverPositionAt,
  switchActiveAt,
  validateMechanism,
  type MechanismSpec,
} from '../src/mechanismLight';

const spec: MechanismSpec = {
  switches: [
    { id: 'plate', pos: [0, 0, 0], half: [1, 0.4, 1], mode: 'hold', holdSec: 1 },
    { id: 'btn', pos: [5, 0, 0], half: [0.5, 0.4, 0.5], mode: 'timer', holdSec: 4 },
    { id: 'lever', pos: [9, 0, 0], half: [0.5, 0.4, 0.5], mode: 'toggle' },
  ],
  movers: [
    { id: 'door', kind: 'door', size: [1, 3, 1], closed: [3, 1.5, 0], open: [3, -1.5, 0], moveSec: 2, switches: ['plate'] },
    { id: 'lift', kind: 'lift', size: [2, 0.4, 2], closed: [7, 0, 0], open: [7, 6, 0], moveSec: 3, switches: ['btn', 'lever'], logic: 'any' },
    { id: 'both', kind: 'door', size: [1, 1, 1], closed: [0, 0, 0], open: [0, 1, 0], moveSec: 1, switches: ['plate', 'btn'], logic: 'all' },
  ],
};
const ev = (switchId: string, t: number, press: boolean, by = 'a') => ({ switchId, t, press, by });
const [door, lift, both] = spec.movers as [(typeof spec.movers)[0], (typeof spec.movers)[0], (typeof spec.movers)[0]];

describe('Level-Mechanik (#2109)', () => {
  it('Beschreibung ist in Ordnung und Fehler werden gemeldet', () => {
    expect(validateMechanism(spec)).toEqual([]);
    expect(validateMechanism({ switches: [], movers: [{ ...door, switches: ['x'] }] }).length).toBeGreaterThan(0);
  });

  it('Druckplatte: aktiv beim Draufstehen plus Nachlauf, mit zwei Personen erst nach beiden', () => {
    const log = new MechanismLog();
    log.add(ev('plate', 1, true, 'a'));
    log.add(ev('plate', 2, true, 'b'));
    log.add(ev('plate', 3, false, 'a'));
    const sw = spec.switches[0]!;
    const e = log.forSwitch('plate');
    expect(switchActiveAt(sw, e, 0.5)).toBe(false);
    expect(switchActiveAt(sw, e, 3.5)).toBe(true);
    log.add(ev('plate', 4, false, 'b'));
    const e2 = log.forSwitch('plate');
    expect(switchActiveAt(sw, e2, 4.9)).toBe(true);
    expect(switchActiveAt(sw, e2, 5.1)).toBe(false);
  });

  it('Knopf (Zeitschalter) läuft ab, erneuter Druck verlängert; Hebel wechselt mit Prellschutz', () => {
    const btn = spec.switches[1]!;
    const e = [ev('btn', 10, true), ev('btn', 13, true)];
    expect(switchActiveAt(btn, e, 13.9)).toBe(true);
    expect(switchActiveAt(btn, e, 16.9)).toBe(true);
    expect(switchActiveAt(btn, e, 17.1)).toBe(false);
    const lev = spec.switches[2]!;
    const l = [ev('lever', 1, true), ev('lever', 1.2, true), ev('lever', 5, true)];
    expect(switchActiveAt(lev, l.slice(0, 2), 2)).toBe(true);
    expect(switchActiveAt(lev, l, 6)).toBe(false);
  });

  it('Tür fährt gleichmäßig auf und wieder zu, auch mitten in der Fahrt umgekehrt', () => {
    const log = new MechanismLog();
    expect(moverOpenness(spec, door, log, 100)).toBe(0);
    log.add(ev('plate', 10, true));
    log.add(ev('plate', 11, false));
    expect(moverOpenness(spec, door, log, 10)).toBe(0);
    expect(moverOpenness(spec, door, log, 11)).toBeCloseTo(0.5, 6);
    expect(moverOpenness(spec, door, log, 11.5)).toBeCloseTo(0.75, 6); // Nachlauf 1 s hält den Schalter bis 12 aktiv
    expect(moverOpenness(spec, door, log, 12)).toBeCloseTo(1, 6);
    expect(moverOpenness(spec, door, log, 12.5)).toBeCloseTo(0.75, 6);
    expect(moverOpenness(spec, door, log, 13)).toBeCloseTo(0.5, 6);
    expect(moverOpenness(spec, door, log, 14.5)).toBe(0);
    expect(moverPositionAt(spec, door, log, 12)).toEqual([3, -1.5, 0]);
  });

  it('Aufzug hat mehrere Schalter (any), `all` braucht alle gleichzeitig', () => {
    const log = new MechanismLog();
    log.add(ev('btn', 0, true));
    expect(moverOpenness(spec, lift, log, 1.5)).toBeCloseTo(0.5, 6);
    expect(moverOpenness(spec, lift, log, 4)).toBeCloseTo(1, 6);
    expect(moverOpenness(spec, both, log, 3)).toBe(0);
    log.add(ev('plate', 1, true));
    expect(moverOpenness(spec, both, log, 3)).toBe(1);
  });

  it('gleiche Ereignisse in anderer Reihenfolge ergeben dieselbe Lage; Wiederholungen zählen einmal', () => {
    const events = [ev('plate', 5, true), ev('plate', 7, false), ev('btn', 6, true, 'b')];
    const a = new MechanismLog();
    const b = new MechanismLog();
    for (const e of events) a.add(e);
    for (const e of [...events].reverse()) b.add(e);
    expect(b.add(events[0]!)).toBe(false);
    for (const t of [4, 5.5, 6, 8, 9.9, 20]) {
      for (const m of spec.movers) expect(moverPositionAt(spec, m, a, t)).toEqual(moverPositionAt(spec, m, b, t));
    }
  });

  it('als Plattform: Physik liest die Lage aus dem Protokoll', () => {
    const log = new MechanismLog();
    const plats = mechanismPlatforms(spec, log);
    const p = plats.find((x) => x.id === 'door')!;
    expect(sampleMovingPlatform(p, 5)).toEqual([3, 1.5, 0]);
    log.add(ev('plate', 5, true));
    expect(sampleMovingPlatform(p, 6)).toEqual([3, 0, 0]);
  });

  it('Spurfolger: Betreten und Verlassen je einmal', () => {
    const tr = new SwitchTracker(spec, 'me');
    expect(tr.update([20, 0, 0], 1)).toEqual([]);
    expect(tr.update([0.2, 0, 0.1], 2)).toEqual([{ switchId: 'plate', t: 2, press: true, by: 'me' }]);
    expect(tr.update([0.3, 0.05, 0.1], 2.1)).toEqual([]);
    expect(tr.update([0.3, 3, 0.1], 2.5)).toEqual([{ switchId: 'plate', t: 2.5, press: false, by: 'me' }]);
  });

  it('Netzereignisse werden geprüft', () => {
    expect(isValidMechEvent(spec, ev('plate', 1, true))).toBe(true);
    expect(isValidMechEvent(spec, ev('nein', 1, true))).toBe(false);
    expect(isValidMechEvent(spec, { ...ev('plate', 1, true), t: NaN })).toBe(false);
    expect(isValidMechEvent(spec, null)).toBe(false);
  });
});
