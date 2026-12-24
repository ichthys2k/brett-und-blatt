import { bindingsFor, hintFor, hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BASE_RADIUS, CARRY_CAP, buildField } from '../src/field';
import { SAMMEL_COMMANDS, SAMMEL_HUD } from '../src/hud';
import { applyBotWire, botsToWire, isAcceptableSammelEvent, isValidBotWire, isValidSammelEvent, type BotGhost } from '../src/net';
import { applyBotOrders, applySammelEvent, createSammelState, itemSpot, ORDER_AREA, worldModule, type SammelState } from '../src/world';

describe('HUD-Vertrag von Sammelfieber (#1808)', () => {
  for (const check of hudContractChecks(SAMMEL_HUD, { world: 'sammelfieber' })) it(check.name, check.run);
});

const none = new Map();
function runFor(state: SammelState, seconds: number): SammelState {
  let s = state;
  for (let i = 0; i < Math.round(seconds * 60); i += 1) s = worldModule.step(s, none, 1 / 60).state;
  return s;
}
const bot = (s: SammelState, id: string) => s.players.find((p) => p.id === id)!;

describe('HudSpec von Sammelfieber', () => {
  it('Korb mit vier Plätzen, Befehlen nur im Modus „befehlen“, vier Kontrollgruppen', () => {
    expect(SAMMEL_HUD.containers).toEqual([expect.objectContaining({ id: 'korb', form: 'grid', size: CARRY_CAP })]);
    expect(SAMMEL_HUD.selection).toEqual(expect.objectContaining({ groups: 4, modes: ['befehlen'] }));
    expect(SAMMEL_HUD.modes.find((m) => m.id === 'befehlen')?.commandCard).toBe('befehle');
    expect(SAMMEL_HUD.modes.find((m) => m.id === 'laufen')?.commandCard).toBeUndefined();
  });

  it('Befehle auf allen Eingaben: Tastatur, Controller, Karte für Maus und Finger', () => {
    // Tastatur: Befehle liegen auf dem Raster der Fußleiste (Q W E / A S D nach Position), nicht mehr als einzelne Bindungen.
    expect(bindingsFor(SAMMEL_HUD, 'befehlen', 'keyboard').some((b) => b.action === SAMMEL_COMMANDS.korb)).toBe(false);
    expect(SAMMEL_HUD.deck?.modes[0]?.grid.slice(0, 6).map((c) => c?.id)).toEqual([SAMMEL_COMMANDS.auto, SAMMEL_COMMANDS.korb, SAMMEL_COMMANDS.hierher, SAMMEL_COMMANDS.alle, SAMMEL_COMMANDS.kreis, SAMMEL_COMMANDS.gruppe]);
    expect(hintFor(SAMMEL_HUD, 'mode', 'keyboard')).toBe('Drücke C');
    expect(bindingsFor(SAMMEL_HUD, 'befehlen', 'gamepad').find((b) => b.action === SAMMEL_COMMANDS.korb)?.input).toBe('pad:b');
    expect(bindingsFor(SAMMEL_HUD, 'befehlen', 'gamepad').find((b) => b.action === 'mode')?.input).toBe('pad:lb');
    expect(bindingsFor(SAMMEL_HUD, 'laufen', 'gamepad').find((b) => b.action === 'mode')?.input).toBe('pad:lb');
    // Im Laufen bewegt das Steuerkreuz die Figur: keine Befehle darauf.
    expect(bindingsFor(SAMMEL_HUD, 'laufen', 'gamepad').some((b) => b.input.startsWith('pad:dpad'))).toBe(false);
    // Ziffern gehören den Gruppen, die Kamera liegt auf V.
    expect(bindingsFor(SAMMEL_HUD, 'befehlen', 'keyboard').some((b) => /Digit/.test(b.input))).toBe(false);
    expect(bindingsFor(SAMMEL_HUD, 'laufen', 'keyboard').find((b) => b.input === 'key:KeyV')?.action).toBe('secondary');
  });
});

describe('Aufträge an Bots (H5 #1808)', () => {
  it('„Zum Korb“ führt einen Bot mit Mutscheln sofort heim und endet dort', () => {
    let s = runFor(createSammelState(1, { bots: '1' }, 'auftrag'), 6);
    expect(bot(s, 'b0').carry.length).toBeGreaterThan(0);
    s = applyBotOrders(s, ['b0'], 'korb');
    expect(bot(s, 'b0').order).toEqual({ kind: 'korb' });
    const before = s.teamScore;
    for (let i = 0; i < 30 * 60 && bot(s, 'b0').order; i += 1) s = worldModule.step(s, none, 1 / 60).state;
    expect(bot(s, 'b0').order).toBeUndefined();
    expect(s.teamScore).toBeGreaterThan(before);
    expect(Math.hypot(bot(s, 'b0').pos[0], bot(s, 'b0').pos[2])).toBeLessThanOrEqual(BASE_RADIUS + 0.5);
  });

  it('„Sammeln am Punkt“ holt nur Mutscheln aus dem Umkreis; „frei“ löscht den Auftrag', () => {
    const field = buildField('punkt');
    let s = createSammelState(1, { bots: '1' }, 'punkt');
    const target = field.items.find((i) => i.spot === 'wiese' && Math.hypot(i.x, i.z) > 10)!;
    s = applyBotOrders(s, ['b0'], 'sammeln', [target.x, target.z]);
    expect(bot(s, 'b0').order?.at).toEqual([target.x, target.z]);
    const picked: string[] = [];
    for (let i = 0; i < 25 * 60; i += 1) {
      const r = worldModule.step(s, none, 1 / 60);
      s = r.state;
      for (const ev of r.events) if (ev.type === 'pickup' && ev.by === 'b0') picked.push(ev.itemId);
    }
    expect(picked.length).toBeGreaterThan(0);
    for (const id of picked) {
      const it = field.items.find((i) => i.id === id)!;
      expect(Math.hypot(it.x - target.x, it.z - target.z)).toBeLessThanOrEqual(ORDER_AREA + 1e-6);
    }
    s = applyBotOrders(s, ['b0'], 'auto');
    expect(bot(s, 'b0').order).toBeUndefined();
    void itemSpot;
  });

  it('Menschen und unbekannte Kennungen bleiben unberührt; ohne Bots ändert sich nichts', () => {
    const s = createSammelState(1, { bots: '2' }, 'egal');
    const t = applyBotOrders(s, ['p0', 'b7'], 'korb');
    expect(t).toBe(s);
    const guest = createSammelState(1, {}, 'gast');
    expect(applySammelEvent(guest, { type: 'command', by: 'm1', bots: ['b0'], order: 'korb' }, 'm2')).toBe(guest);
  });

  it('Befehl über das Netz: Form, Absender und Auftrag in der Bot-Meldung', () => {
    const ev = { type: 'command', by: 'm2', bots: ['b0', 'b1'], order: 'sammeln', at: [3, -4] };
    expect(isValidSammelEvent(ev)).toBe(true);
    expect(isAcceptableSammelEvent('m2', ev, 'm1')).toBe(true);
    // Unter fremdem Namen nicht.
    expect(isAcceptableSammelEvent('m3', ev, 'm1')).toBe(false);
    expect(isValidSammelEvent({ ...ev, bots: ['p0'] })).toBe(false);
    expect(isValidSammelEvent({ ...ev, bots: ['b0', 'b0'] })).toBe(false);
    expect(isValidSammelEvent({ ...ev, order: 'kaempfen' })).toBe(false);
    expect(isValidSammelEvent({ ...ev, at: [99, 0] })).toBe(false);
    const host = applySammelEvent(createSammelState(1, { bots: '2' }, 'n'), ev as never, 'm1');
    expect(bot(host, 'b1').order).toEqual({ kind: 'sammeln', at: [3, -4] });
    const wire = botsToWire(host);
    expect(wire[1]).toHaveLength(8);
    expect(wire[1]![7]).toBe(1);
    expect(wire.every(isValidBotWire)).toBe(true);
    // Ältere Hosts schicken sieben Werte.
    expect(isValidBotWire([0, 1, 2, 0, 0, 0, 1])).toBe(true);
    expect(isValidBotWire([0, 1, 2, 0, 0, 0, 1, 5])).toBe(false);
    const ghosts = new Map<string, BotGhost>();
    applyBotWire(ghosts, wire, 0);
    expect(ghosts.get('b1')?.order).toBe(1);
    expect(ghosts.get('b0')?.order).toBe(1);
    applyBotWire(ghosts, [[0, 1, 2, 0, 0, 0, 1]], 10);
    expect(ghosts.get('b0')?.order).toBe(0);
  });
});
