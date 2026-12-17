import { describe, expect, it } from 'vitest';
import { applyKloetzchenEvent, isValidKloetzchenEvent, type KloetzchenNetEvent } from '../src/net';
import { createStarterKloetzchenDoc } from '../src/storage';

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
