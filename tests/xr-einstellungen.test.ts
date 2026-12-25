import { describe, expect, it } from 'vitest';
import { SETTINGS_TABS, settingsBlock, type SettingsContext, type SettingsTab } from '../apps/xr/src/scene/settings-tabs';
import { getMoveMode, setMoveMode } from '../apps/xr/src/ui-state';

const nothing = () => {};
const adjust = { up: nothing, down: nothing, closer: nothing, farther: nothing, reset: nothing, turnLeft: nothing, turnRight: nothing };
const mixed: SettingsContext = { adjust, placement: { placing: false, placed: false, percent: 100, start: nothing, cancel: nothing, release: nothing, bigger: nothing, smaller: nothing } };

describe('VR-Einstellungen in Reitern', () => {
  it('hält jeden Reiter kurz, auch in Mixed Reality', () => {
    for (const tab of SETTINGS_TABS) {
      // Reiterzeile und höchstens sechs Knopfreihen
      expect(settingsBlock(tab.id, nothing, mixed).rows.length, tab.id).toBeLessThanOrEqual(7);
    }
  });

  it('markiert den gewählten Reiter und wechselt per Knopf', () => {
    let tab: SettingsTab = 'table';
    const block = () => settingsBlock(tab, (next) => (tab = next), { adjust });
    expect(block().rows[0]!.map((b) => b.active)).toEqual([true, false, false, false]);
    block().rows[0]![1]!.press();
    expect(tab).toBe('move');
  });

  it('schaltet die Einstellungen', () => {
    const before = getMoveMode();
    settingsBlock('move', nothing, { adjust }).rows[1]![0]!.press();
    expect(getMoveMode()).not.toBe(before);
    setMoveMode(before);
  });
});
