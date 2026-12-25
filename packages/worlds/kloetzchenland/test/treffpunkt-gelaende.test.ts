import { describe, expect, it } from 'vitest';
import { changesFixedGround } from '../src/net';

describe('Festes Gelände im Treffpunkt', () => {
  it('nennt alle Ereignisse, die Blöcke, Startwert oder Baurecht ändern', () => {
    for (const type of ['reset', 'setRights', 'delta', 'bau', 'deltas']) expect(changesFixedGround({ type })).toBe(true);
    for (const type of ['wetter', 'tag', 'mobs', 'kiste']) expect(changesFixedGround({ type })).toBe(false);
    expect(changesFixedGround(null)).toBe(false);
  });
});
