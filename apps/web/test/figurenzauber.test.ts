import { RADIAL_MAX_ITEMS, bindingsFor, hudContractChecks, legendEntries } from '@brett-und-blatt/hud/light';
import { emoteById } from '@brett-und-blatt/welt3d/sozial/emotes';
import { MechanismLog, moverOpenness } from '@brett-und-blatt/physik3d/mechanism';
import { FZ_SAYINGS, FZ_SAY_GROUPS, TEST_MAP } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FIGUR_HUD } from '../src/console/figurenzauber/hud';
import { mechanismSpec, openNow, pickTarget, syncMechanism, walls } from '../src/console/figurenzauber/logic';
import { ladderNormal } from '@brett-und-blatt/world-figurenzauber';

describe('Figurenzauber: HUD', () => {
  for (const check of hudContractChecks(FIGUR_HUD, { world: 'figurenzauber' })) it(check.name, check.run);
});

describe('Figurenzauber: Sätze und Gesten', () => {
  it('G und Steuerkreuz runter öffnen sie in jeder Rolle', () => {
    for (const { id } of FIGUR_HUD.modes) {
      expect(bindingsFor(FIGUR_HUD, id, 'gamepad').find((b) => b.input === 'pad:dpad-down')?.action).toBe('radial');
      expect(bindingsFor(FIGUR_HUD, id, 'keyboard').find((b) => b.input === 'key:KeyG')?.action).toBe('radial');
    }
  });
  it('jede Gruppe passt ins Rad, Gesten sind Emotes der Welten, kein Satz nennt eine Rolle', () => {
    for (const g of FZ_SAY_GROUPS) expect(FZ_SAYINGS.filter((s) => s.group === g.id).length).toBeLessThanOrEqual(RADIAL_MAX_ITEMS);
    for (const s of FZ_SAYINGS) {
      if (s.gesture) expect(emoteById(s.gesture)).not.toBeNull();
      expect(s.text).not.toMatch(/Verwandl|Wächter|Gast/i);
    }
    expect(new Set(FZ_SAYINGS.map((s) => s.id)).size).toBe(FZ_SAYINGS.length);
  });
});

describe('Figurenzauber: Client-Logik', () => {
  it('Leiter zeigt vom Podest weg', () => {
    expect(ladderNormal(TEST_MAP, TEST_MAP.ladders![0]!)).toEqual([-1, 0, 0]);
  });

  it('Tore fahren nach dem Stand des Servers auf und zu', () => {
    const log = new MechanismLog();
    const spec = mechanismSpec(TEST_MAP);
    const before = new Set<string>();
    syncMechanism(log, TEST_MAP, before, openNow(TEST_MAP, { doors: ['platte'], gateOpen: false }, 9000), 9000);
    const plate = spec.movers.find((m) => m.id === 'platte')!;
    expect(moverOpenness(spec, plate, log, 10)).toBe(1);
    syncMechanism(log, TEST_MAP, before, openNow(TEST_MAP, { doors: [], gateOpen: false }, 12_000), 12_000);
    expect(moverOpenness(spec, plate, log, 13)).toBe(0);
  });

  it('Zielwahl: Wände und Blickrichtung zählen', () => {
    const boxes = walls(TEST_MAP, new Set());
    const others = [{ id: 'vorn', pos: [-8, 0, 8] as [number, number, number] }, { id: 'hinten', pos: [-8, 0, 13] as [number, number, number] }];
    expect(pickTarget('card', [-8, 0, 11], 0, others, boxes)).toBe('vorn');
    expect(pickTarget('card', [0, 0, 1], 0, [{ id: 'mauer', pos: [0, 0, -2] }], boxes)).toBeNull();
  });
});

describe('Figurenzauber: Vollbild und Maus wie in den übrigen Welten', () => {
  it('die Bühne liegt ohne App-Rahmen über der Seite, auch die Leisten weichen', () => {
    const css = readFileSync(new URL('../src/console/console.css', import.meta.url), 'utf8');
    expect(css.match(/\.fzb-shell, \.sng-shell/g)).toHaveLength(2);
  });
  it('die Tastenleiste nennt Zauber, Laterne, Benutzen und den Tisch', () => {
    const keys = (mode: string) => legendEntries(FIGUR_HUD, mode, 'keyboard', 7).map((e) => `${e.key} ${e.verb}`);
    expect(keys('verwandler')).toEqual(expect.arrayContaining(['F Berühren', 'R Karte']));
    expect(keys('waechter')).toEqual(expect.arrayContaining(['E Benutzen', 'F Leuchten']));
    expect(keys('gast')).toContain('E Benutzen');
    expect(keys('warten')).toContain('T Tisch');
  });
});
