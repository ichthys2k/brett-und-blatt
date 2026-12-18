import { describe, expect, it } from 'vitest';
import { WORLD_PUSH_MAX_STRENGTH, worldEventAllowed } from '../src';

/* Welt-Räume prüfen Stöße (#1763 M4) nur auf Form, Stärke und gerichtetes Ziel; Abstand und Wirkung prüft das Opfer. */
describe('Welt-Raum: Stoß-Ereignisse (#1763)', () => {
  const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });
  const push = { t: 'push', to: 'm2', d: [0, 1], s: 6, q: 1 };

  it('lässt einen wohlgeformten, gerichteten Stoß durch', () => {
    expect(worldEventAllowed(wire(push), 'm1', null, true, true)).toBe(true);
  });

  it('lehnt Stöße an alle, an sich selbst, zu starke und kaputte ab', () => {
    expect(worldEventAllowed(wire(push), 'm1', null, true, false)).toBe(false);
    expect(worldEventAllowed(wire({ ...push, to: 'm1' }), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ ...push, s: WORLD_PUSH_MAX_STRENGTH + 0.1 }), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ ...push, s: 0 }), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ ...push, d: [3, 4] }), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ ...push, d: [1] }), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ ...push, q: 1.5 }), 'm1', null, true, true)).toBe(false);
  });
});
