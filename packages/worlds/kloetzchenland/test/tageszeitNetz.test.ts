import { describe, expect, it } from 'vitest';
import { DAY_LENGTH_MS, DaySync, dayPhase, isDayPhase } from '../src/tageszeit';
import { EMOTE_ANIM_MS, RemoteEmotes } from '../src/emotes';
import { applyKloetzchenEvent, isValidKloetzchenEvent } from '../src/net';
import { createStarterKloetzchenDoc } from '../src/storage';
import { WetterSync } from '../src/wetter';

describe('Tageszeit vom Host (#1714)', () => {
  it('ohne Nachricht gilt die Uhr wie bisher (Solo)', () => {
    const d = new DaySync();
    expect(d.synced).toBe(false);
    expect(d.phase(123456)).toBe(dayPhase(123456));
  });

  it('Gast folgt der Phase des Hosts, auch bei falsch gehender eigener Uhr, und läuft weiter', () => {
    const host = new DaySync();
    const hostNow = 10 * DAY_LENGTH_MS + 90_000;
    const guestNow = hostNow + 7 * 60_000 + 1234; // Gastuhr geht falsch
    const guest = new DaySync();
    expect(guest.receive(host.phase(hostNow), guestNow)).toBe(true);
    expect(guest.synced).toBe(true);
    expect(guest.phase(guestNow)).toBeCloseTo(host.phase(hostNow), 6);
    expect(guest.phase(guestNow + 30_000)).toBeCloseTo(host.phase(hostNow + 30_000), 6);
  });

  it('Nachzügler bekommt dieselbe Phase wie alle anderen', () => {
    const host = new DaySync();
    const a = new DaySync();
    const late = new DaySync();
    const t = 5_000_000;
    a.receive(host.phase(t), t + 111);
    late.receive(host.phase(t + 60_000), t + 60_000 + 999);
    expect(late.phase(t + 90_000 + 999)).toBeCloseTo(a.phase(t + 90_000 + 111), 6);
  });

  it('neuer Host läuft nahtlos weiter und gibt dieselbe Phase weiter', () => {
    const oldHost = new DaySync();
    const guest = new DaySync();
    const t = 1_000_000;
    guest.receive(oldHost.phase(t), t + 5000);
    const before = guest.phase(t + 9000);
    // Gast wird Host: derselbe Versatz, kein Sprung
    expect(guest.phase(t + 9000)).toBe(before);
    const other = new DaySync();
    other.receive(guest.phase(t + 20_000), t + 20_000 + 400);
    expect(other.phase(t + 25_000 + 400)).toBeCloseTo(guest.phase(t + 25_000), 6);
  });

  it('ungültige Phasen werden ignoriert', () => {
    const d = new DaySync();
    for (const bad of [-0.1, 1, 2, NaN, Infinity, '0.5', null, undefined]) {
      expect(isDayPhase(bad)).toBe(false);
      expect(d.receive(bad, 1000)).toBe(false);
    }
    expect(d.synced).toBe(false);
  });

  it('Ereignis „tag“ gilt nur vom Host und ändert das Dokument nicht', () => {
    const ev = { type: 'tag', phase: 0.4, by: 'h' } as const;
    expect(isValidKloetzchenEvent(ev, 'h', 'h', true)).toBe(true);
    expect(isValidKloetzchenEvent({ ...ev, by: 'g' }, 'g', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent(ev, 'h', null, true)).toBe(true);
    expect(isValidKloetzchenEvent({ ...ev, phase: 1.5 }, 'h', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, phase: 'x' }, 'h', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, by: 'x' }, 'h', 'h', true)).toBe(false);
    const doc = createStarterKloetzchenDoc('s');
    expect(applyKloetzchenEvent(doc, ev, 'h')).toBe(doc);
  });
});

describe('Emote-Animation fremder Figuren (#1714)', () => {
  it('zeigt die Aktion nur während der Dauer und nur für bekannte Emotes', () => {
    const r = new RemoteEmotes();
    expect(r.start('a', 'unbekannt', 0)).toBe(false);
    expect(r.actionFor('a', 0)).toBeNull();
    expect(r.start('a', 'jubeln', 1000)).toBe(true);
    expect(r.actionFor('a', 1000 + EMOTE_ANIM_MS - 1)).toBe('werfen');
    expect(r.actionFor('b', 1500)).toBeNull();
    expect(r.actionFor('a', 1000 + EMOTE_ANIM_MS)).toBeNull();
    expect(r.actionFor('a', 1500)).toBeNull();
  });

  it('ein neues Emote ersetzt das laufende', () => {
    const r = new RemoteEmotes();
    r.start('a', 'jubeln', 0);
    r.start('a', 'winken', 500);
    expect(r.actionFor('a', 600)).toBe('zeigen');
    r.forget('a');
    expect(r.actionFor('a', 600)).toBeNull();
  });
});

describe('Wetteruhr vom Host (3.H, #1849)', () => {
  it('Ereignis „wetter“ gilt nur vom Host, nur mit gültiger Uhr, und ändert das Dokument nicht', () => {
    const ev = { type: 'wetter', uhr: 1_800_000_000_000, by: 'h' } as const;
    expect(isValidKloetzchenEvent(ev, 'h', 'h', true)).toBe(true);
    expect(isValidKloetzchenEvent({ ...ev, by: 'g' }, 'g', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent(ev, 'h', null, true)).toBe(true);
    expect(isValidKloetzchenEvent({ ...ev, uhr: -5 }, 'h', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, uhr: 'x' }, 'h', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, uhr: Infinity }, 'h', 'h', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, by: 'x' }, 'h', 'h', true)).toBe(false);
    const doc = createStarterKloetzchenDoc('s');
    expect(applyKloetzchenEvent(doc, ev, 'h')).toBe(doc);
  });

  it('Nachzügler bekommt dieselbe Wetteruhr wie alle anderen', () => {
    const host = new WetterSync();
    const a = new WetterSync();
    const late = new WetterSync();
    const t = 9_000_000;
    a.receive(host.uhr(t), t + 111);
    late.receive(host.uhr(t + 60_000), t + 60_000 + 999);
    expect(late.uhr(t + 90_000 + 999)).toBe(a.uhr(t + 90_000 + 111));
  });
});
