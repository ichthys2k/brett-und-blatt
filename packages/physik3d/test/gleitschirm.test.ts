import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CHARACTER_CONFIG as CFG,
  createCharacterMotionState,
  stepCharacterVelocity,
  type CharacterMotionState,
} from '../src/characterLight';

const DT = 1 / 60;

/** `steps` Schritte im freien Fall; `height` ist die gemeldete Höhe über dem Boden. */
function fall(state: CharacterMotionState, steps: number, jumpHeld: boolean, height: number | null): CharacterMotionState {
  let s = state;
  for (let i = 0; i < steps; i += 1) {
    s = stepCharacterVelocity(s, { moveX: 0, moveZ: 1, jumpHeld, jumpPressed: false }, DT, {}, { paraglider: height }).state;
    s = { ...s, grounded: false };
  }
  return s;
}

const airborne = (): CharacterMotionState => ({ ...createCharacterMotionState([0, 50, 0]), grounded: false, coyoteMs: 0, vel: [0, -1, 0] });

describe('Gleitschirm', () => {
  it('öffnet sich hoch über dem Boden bei gehaltener Sprungtaste und bremst den Fall', () => {
    const s = fall(airborne(), 120, true, 40);
    expect(s.glide).toEqual({ mode: 'glide', chute: true });
    expect(s.vel[1]).toBeGreaterThan(-CFG.paragliderFallSpeed - 0.05);
    expect(Math.hypot(s.vel[0], s.vel[2])).toBeGreaterThan(CFG.paragliderSpeed - 0.1);
  });

  it('bleibt knapp über dem Boden zu', () => {
    const s = fall(airborne(), 30, true, CFG.paragliderMinHeight - 1);
    expect(s.glide).toBeUndefined();
  });

  it('bleibt beim Sinken offen, auch wenn die Öffnungshöhe unterschritten ist', () => {
    const s = fall(fall(airborne(), 10, true, 20), 30, true, 1);
    expect(s.glide?.chute).toBe(true);
  });

  it('klappt beim Loslassen ein und lässt sich wieder öffnen', () => {
    const offen = fall(airborne(), 60, true, 40);
    const zu = fall(offen, 60, false, 30);
    expect(zu.glide).toBeUndefined();
    expect(zu.vel[1]).toBeLessThan(-CFG.paragliderFallSpeed * 2);
    const wieder = fall(zu, 60, true, 20);
    expect(wieder.glide?.chute).toBe(true);
    expect(wieder.vel[1]).toBeGreaterThan(-CFG.paragliderFallSpeed - 0.05);
  });

  it('ohne Schirm ändert sich nichts', () => {
    expect(fall(airborne(), 30, true, null).glide).toBeUndefined();
  });
});
