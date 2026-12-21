import { describe, expect, it } from 'vitest';
import { parseLevelNodeName, parseSwitchTag } from '../src/light';

describe('Level-Namen der Mechanik (#2109)', () => {
  it('erkennt Schalterflächen und Fahrer', () => {
    const sw = parseLevelNodeName('trigger_hebel_toggle_tor1');
    expect(sw).toMatchObject({ role: 'trigger', triggerKind: 'switch' });
    expect(parseSwitchTag('timer_gitter')).toEqual({ mode: 'timer', name: 'gitter' });
    expect(parseSwitchTag('platte')).toEqual({ mode: 'hold', name: 'platte' });
    expect(parseLevelNodeName('plat_lift_aufzug1')).toMatchObject({ role: 'platform', pathKind: 'lift', tag: 'aufzug1' });
    expect(parseLevelNodeName('plat_door_tor1')).toMatchObject({ role: 'platform', pathKind: 'door' });
  });
});
