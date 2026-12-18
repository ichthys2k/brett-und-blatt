import { describe, expect, it } from 'vitest';
import {
  KLOETZCHEN_BLOCK_FORMAT,
  applyKloetzchenEvent,
  isNewerKloetzchenEvent,
  isValidKloetzchenEvent,
  snapshotFromKloetzchenDoc,
  type KloetzchenNetEvent,
} from '../src/net';
import { KLOETZCHEN_NEARLY_FULL_DELTAS, createStarterKloetzchenDoc, kloetzchenNearlyFull, MAX_KLOETZCHEN_DELTAS } from '../src/storage';

describe('Stapel mit dem Weltstand (#1672)', () => {
  const ev = (by: string, n = 3): KloetzchenNetEvent => ({
    type: 'deltas',
    by,
    deltas: Array.from({ length: n }, (_, i) => [0, 1, 0, 10 + i, 3] as const),
  });

  it('gilt nur von der Raumleitung und nur mit gültigen Änderungen', () => {
    expect(isValidKloetzchenEvent(ev('host'), 'host', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(ev('gast'), 'gast', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'deltas', by: 'host', deltas: [[999, 1, 0, 1, 3]] }, 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(ev('host', 251), 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'deltas', by: 'host', deltas: [] }, 'host', 'host', true)).toBe(false);
  });

  it('fügt alle Änderungen dem Dokument hinzu', () => {
    const doc = createStarterKloetzchenDoc('x');
    const next = applyKloetzchenEvent(doc, ev('host'), 'host');
    expect(next.deltas.length).toBe(doc.deltas.length + 3);
  });
});

describe('Bau-Stapel und Blockformat (WA-N)', () => {
  const bau = (by: string, n: number, extra: Record<string, unknown> = {}) =>
    ({ type: 'bau', by, deltas: Array.from({ length: n }, (_, i) => [0, 1, 0, 10 + i, 3] as const), ...extra }) as unknown as KloetzchenNetEvent;

  it('nimmt 1 bis 64 gültige Änderungen von Berechtigten an', () => {
    expect(isValidKloetzchenEvent(bau('a', 1), 'a', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(bau('a', 64, { v: 1 }), 'a', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(bau('a', 65), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(bau('a', 0), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(bau('a', 2), 'a', 'host', false)).toBe(false);
    expect(isValidKloetzchenEvent(bau('host', 2), 'host', 'host', false)).toBe(true);
    expect(isValidKloetzchenEvent(bau('b', 2), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'bau', by: 'a', deltas: [[999, 1, 0, 1, 3]] }, 'a', 'host', true)).toBe(false);
  });

  it('wendet den Stapel auf das Dokument an, auch mit Zustand', () => {
    const doc = createStarterKloetzchenDoc('x');
    const ev = { type: 'bau', by: 'a', deltas: [[0, 1, 0, 10, 3], [0, 1, 0, 11, 3, 5]] } as unknown as KloetzchenNetEvent;
    const next = applyKloetzchenEvent(doc, ev, 'host');
    expect(next.deltas.length).toBe(doc.deltas.length + 2);
    expect(next.deltas.at(-1)).toEqual([0, 1, 0, 11, 3, 5]);
    expect(next.deltas.at(-2)).toEqual([0, 1, 0, 10, 3]);
    expect(snapshotFromKloetzchenDoc(next).deltas.at(-1)).toEqual([0, 1, 0, 11, 3, 5]);
  });

  it('ein neueres Blockformat wird erkannt und nicht still angewendet', () => {
    const neuer = bau('a', 2, { v: KLOETZCHEN_BLOCK_FORMAT + 1 });
    expect(isNewerKloetzchenEvent(neuer)).toBe(true);
    expect(isNewerKloetzchenEvent(bau('a', 2, { v: KLOETZCHEN_BLOCK_FORMAT }))).toBe(false);
    expect(isNewerKloetzchenEvent(bau('a', 2))).toBe(false);
    expect(isValidKloetzchenEvent(neuer, 'a', 'host', true)).toBe(false);
    const doc = createStarterKloetzchenDoc('x');
    expect(applyKloetzchenEvent(doc, neuer, 'host')).toBe(doc);
  });

  it('ungültige Versionsangaben gelten nicht', () => {
    expect(isValidKloetzchenEvent(bau('a', 2, { v: 'x' }), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(bau('a', 2, { v: 0 }), 'a', 'host', true)).toBe(false);
  });
});

describe('Hinweis bei fast voller Welt (WA-N)', () => {
  it('beginnt bei 90 % der Änderungen', () => {
    expect(KLOETZCHEN_NEARLY_FULL_DELTAS).toBe(Math.floor(MAX_KLOETZCHEN_DELTAS * 0.9));
    expect(kloetzchenNearlyFull(KLOETZCHEN_NEARLY_FULL_DELTAS - 1)).toBe(false);
    expect(kloetzchenNearlyFull(KLOETZCHEN_NEARLY_FULL_DELTAS)).toBe(true);
    expect(kloetzchenNearlyFull(MAX_KLOETZCHEN_DELTAS)).toBe(true);
  });
});
