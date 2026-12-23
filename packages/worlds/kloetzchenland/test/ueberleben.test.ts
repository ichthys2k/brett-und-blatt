import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KLOETZCHEN_SEED, MODE_RULES, SURVIVAL_DAY_MS, WORLD_MODE_NAMES, appendDeltaToDoc, applyKloetzchenEvent, canHit, cloneKloetzchenDoc, createStarterKloetzchenDoc,
  mergeKloetzchenSnapshot, modeOfDoc, parseKloetzchenDoc, resetEventOf, serializeKloetzchenDoc, snapshotFromKloetzchenDoc, survivalEnabled, withModeInDoc,
} from '../src';
import { appendDeltasToDoc, withKisteInDoc } from '../src/storage';
import { DaySync, dayPhase } from '../src/tageszeit';

/* Überlebensmodus, Etappe 0 (#2230): Schalter, Regeln und das Feld `modus` im Weltstand. */
const loc = (search = '', hash = '') => ({ search, hash });

describe('Überleben: Schalter und Regeln', () => {
  it('ist für alle an, die Notbremse schaltet ab', () => {
    for (const l of [undefined, loc(), loc('', '#/welten/kloetzchenland?tag=1')]) expect(survivalEnabled(l)).toBe(true);
    expect(survivalEnabled(loc('?ueberleben=1'))).toBe(true);
    expect(survivalEnabled(loc('', '#/welten/kloetzchenland?ueberleben=1'))).toBe(true);
    expect(survivalEnabled(loc(), '1')).toBe(true);
    expect(survivalEnabled(loc(), '0')).toBe(false);
    expect(survivalEnabled(loc('', '#/welt/kloetzchenland?ueberleben=0'))).toBe(false);
    expect(survivalEnabled(loc('?ueberleben=0'), '1')).toBe(false);
  });

  it('erlaubt Treffer nur auf Monster und nur im Überlebensmodus', () => {
    expect(canHit('ueberleben', 'monster')).toBe(true);
    expect(canHit('friedlich', 'monster')).toBe(false);
    for (const t of ['mitspieler', 'tier', 'bewohner', 'block'] as const) for (const m of ['friedlich', 'ueberleben'] as const) expect(canHit(m, t)).toBe(false);
    expect(MODE_RULES.friedlich).toEqual({ mobsCalm: true, courage: false, hunger: false, hitMobs: false });
    expect(WORLD_MODE_NAMES.ueberleben).toBe('Überleben');
  });
});

describe('Überleben: Weltstand', () => {
  const old = '{"v":1,"rev":7,"seed":"alt","allowGuestsBuild":true,"deltas":[[0,0,0,517,3]]}';

  it('lädt alte Welten friedlich und schreibt sie zeichengleich zurück', () => {
    const doc = parseKloetzchenDoc(old);
    expect(modeOfDoc(doc)).toBe('friedlich');
    expect('modus' in doc).toBe(false);
    expect(serializeKloetzchenDoc(doc)).toBe(old);
    expect(modeOfDoc(createStarterKloetzchenDoc(DEFAULT_KLOETZCHEN_SEED))).toBe('friedlich');
    expect(modeOfDoc(parseKloetzchenDoc(old.replace('"v":1', '"v":1,"modus":"quatsch"')))).toBe('friedlich');
  });

  it('wechselt hin und her, ohne Blöcke, Kisten oder Gelände zu verlieren', () => {
    const base = withKisteInDoc({ ...parseKloetzchenDoc(old), gen: 2 as const }, '1,9,1', [{ item: 'holz', count: 3 }]);
    const on = withModeInDoc(base, 'ueberleben');
    expect(on).toMatchObject({ modus: 'ueberleben', gen: 2, deltas: base.deltas, kisten: base.kisten });
    expect(withModeInDoc(on, 'ueberleben')).toBe(on);
    expect(withModeInDoc(on, 'friedlich')).toEqual({ ...base, rev: base.rev + 2 });
  });

  it('behält den Modus beim Speichern, Kopieren und Bauen', () => {
    const on = withModeInDoc(parseKloetzchenDoc(old), 'ueberleben');
    for (const doc of [parseKloetzchenDoc(serializeKloetzchenDoc(on)), cloneKloetzchenDoc(on), appendDeltaToDoc(on, [0, 0, 0, 6, 3]), appendDeltasToDoc(on, [[0, 0, 0, 7, 3]]), withKisteInDoc(on, '1,9,1', [])]) expect(modeOfDoc(doc)).toBe('ueberleben');
  });

  it('übernimmt den Modus nicht aus fremden Schnappschüssen; eine neue Welt ist friedlich', () => {
    const on = withModeInDoc(parseKloetzchenDoc(old), 'ueberleben');
    const guest = parseKloetzchenDoc(old.replace('"rev":7', '"rev":1'));
    expect(modeOfDoc(mergeKloetzchenSnapshot(guest, snapshotFromKloetzchenDoc(on)))).toBe('friedlich');
    expect(modeOfDoc(mergeKloetzchenSnapshot(on, { ...snapshotFromKloetzchenDoc(guest), rev: 99 }))).toBe('ueberleben');
    expect(modeOfDoc(applyKloetzchenEvent(on, resetEventOf({ seed: 'neu' }, 'a'), 'a'))).toBe('friedlich');
  });
});

describe('Überleben: Tageslänge', () => {
  it('wechselt auf zwölf Minuten ohne Sprung am Himmel und zurück', () => {
    const day = new DaySync();
    const now = 1_234_567;
    const before = day.phase(now);
    expect(before).toBe(dayPhase(now));
    day.setLength(SURVIVAL_DAY_MS, now);
    expect(day.phase(now)).toBeCloseTo(before, 9);
    expect(day.phase(now + SURVIVAL_DAY_MS / 2)).toBeCloseTo((before + 0.5) % 1, 9);
    day.receive(0.25, now);
    expect(day.phase(now + SURVIVAL_DAY_MS / 4)).toBeCloseTo(0.5, 9);
  });
});
