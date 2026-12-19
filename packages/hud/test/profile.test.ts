import { describe, expect, it } from 'vitest';
import { HUD_VIOLENCE_WORDS, bindingsFor, hudContractChecks, type HudSpec } from '../src/light';
import { PROFILE_PAD_EXCEPTIONS, GENRE_PROFILES, PROFILE_AIM, PROFILE_JUMP, PROFILE_RTS } from './profile';

/*
 * Genre-Profile (Abschnitt 6, H5 #1808): Jedes Beispiel besteht die ganze Vertragsprüfung, dazu Eigenheiten je Genre.
 */

for (const { name, spec } of GENRE_PROFILES) {
  describe(`Genre-Profil ${name} (${spec.world})`, () => {
    for (const check of hudContractChecks(spec, { steps: 300, padExceptions: PROFILE_PAD_EXCEPTIONS })) it(check.name, check.run);
  });
}

describe('Genre-Profile: Eigenheiten', () => {
  it('decken alle sieben Profile aus Abschnitt 6 ab, jede Welt-id einmal', () => {
    expect(GENRE_PROFILES.map((p) => p.name)).toEqual(["Jump'n'Run", 'Bauen', 'Aufbau', 'Rollenspiel', 'Fabrik', 'Zielspiel', 'Echtzeitstrategie']);
    expect(new Set(GENRE_PROFILES.map((p) => p.spec.world)).size).toBe(GENRE_PROFILES.length);
  });

  it("Jump'n'Run zwingt nichts auf: kein Behälter, keine Leiste, ein Modus", () => {
    expect(PROFILE_JUMP.containers).toEqual([]);
    expect(PROFILE_JUMP.hotbars).toEqual([]);
    expect(PROFILE_JUMP.modes).toHaveLength(1);
  });

  it('Echtzeitstrategie: Auswahl mit fünf Kontrollgruppen nur im Modus befehlen, Teamvorrat bei der Raumleitung, keine Leiste', () => {
    expect(PROFILE_RTS.selection).toMatchObject({ groups: 5, modes: ['befehlen'] });
    expect(PROFILE_RTS.containers.every((c) => c.authority === 'host')).toBe(true);
    expect(PROFILE_RTS.hotbars).toEqual([]);
    const befehlen = PROFILE_RTS.modes.find((m) => m.id === 'befehlen')!;
    expect(befehlen).toMatchObject({ pointer: 'free', dpad: 'hud' });
    // Am Controller: Kreisauswahl auf RB statt Rahmen, Befehle auf Y und B.
    const pad = bindingsFor(PROFILE_RTS, 'befehlen', 'gamepad');
    expect(pad.find((b) => b.input === 'pad:rb')?.action).toBe('kreis');
    expect(pad.find((b) => b.input === 'pad:y')?.action).toBe('sammeln');
    expect(pad.find((b) => b.input === 'pad:b')?.action).toBe('bringen');
    // Ziffern gehören den Kontrollgruppen.
    expect(bindingsFor(PROFILE_RTS, 'befehlen', 'keyboard').some((b) => /Digit/.test(b.input))).toBe(false);
  });

  it('alle Profile bleiben gewaltfrei (Leitplanke 5)', () => {
    const texts = (spec: HudSpec) => [
      ...spec.actions.flatMap((a) => [a.label, a.verb]),
      ...spec.items.flatMap((i) => [i.name, i.plural ?? '', i.text ?? '']),
      ...spec.modes.map((m) => m.label),
      ...spec.containers.map((c) => c.label),
    ];
    for (const { spec } of GENRE_PROFILES) {
      for (const text of texts(spec)) for (const word of HUD_VIOLENCE_WORDS) expect(text.toLowerCase()).not.toContain(word);
    }
    expect(PROFILE_AIM.items.map((i) => i.id)).toContain('spritze');
  });

  it('die Vertragsprüfung lehnt Gewaltwörter, Ziffer-Konflikte und eine Auswahl ohne Baustein ab', () => {
    const run = (s: HudSpec, prefix: string) => () => hudContractChecks(s).find((c) => c.name.startsWith(prefix))!.run();
    const violent: HudSpec = { ...PROFILE_RTS, actions: PROFILE_RTS.actions.map((a) => (a.id === 'sammeln' ? { ...a, label: 'Angriff starten' } : a)) };
    expect(run(violent, 'HUD 2')).toThrow(/Gewaltwort/);
    const noWidget: HudSpec = { ...PROFILE_RTS, widgets: PROFILE_RTS.widgets.filter((w) => w !== 'selection') };
    expect(run(noWidget, 'HUD 4')).toThrow(/ohne Baustein selection/);
    const digits: HudSpec = { ...PROFILE_RTS, bindings: [...PROFILE_RTS.bindings, { action: 'sammeln', device: 'keyboard', input: 'key:Digit2', modes: ['befehlen'] }] };
    expect(run(digits, 'HUD 6')).toThrow(/Kontrollgruppe 2/);
    const tooMany: HudSpec = { ...PROFILE_RTS, selection: { ...PROFILE_RTS.selection!, groups: 12 } };
    expect(run(tooMany, 'HUD 4')).toThrow(/Kontrollgruppen/);
  });
});
