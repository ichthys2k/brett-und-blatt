/* Rundenserie, Regelpakete und die Raumleitung dazu (#2358). */
import { LocalSession, activeRulePack, inlineBotRunner, newRoundSeries, nextRound, resolveOptions, rotateSeats, ruleBadges, rulePackChanges, seriesTally, type AnyGameModule, type Result, type SessionConfig } from '../packages/engine/src';
import { describe, expect, it } from 'vitest';
import { gameModule as binokel } from '../packages/games/binokel/src';
import { gameModule as doppelkopf } from '../packages/games/doppelkopf/src';
import { gameModule as mauMau } from '../packages/games/mau-mau/src';
import { gameModule as schafkopf } from '../packages/games/schafkopf/src';
import { gameModule as skat } from '../packages/games/skat/src';
import { gameModule as uno } from '../packages/games/uno/src';

const win = (...winners: number[]): Result => ({ kind: 'win', winners });

describe('Rundenserie', () => {
  it('zählt je Person, auch wenn die Plätze weiterrücken', () => {
    let series = newRoundSeries(3, 3);
    // Sitzordnung A B C; A gewinnt Runde 1.
    let people = ['A', 'B', 'C'];
    series = nextRound(series, win(0));
    people = rotateSeats(people);
    expect(people).toEqual(['B', 'C', 'A']);
    expect(seriesTally(series, null)).toMatchObject({ round: 2, wins: [0, 0, 1], done: false, champions: [] });
    // Runde 2: B (Platz 0) gewinnt.
    series = nextRound(series, win(0));
    people = rotateSeats(people);
    expect(people).toEqual(['C', 'A', 'B']);
    // Runde 3: A (Platz 1) gewinnt und hat damit zwei.
    expect(seriesTally(series, win(1))).toEqual({ rounds: 3, round: 3, wins: [0, 2, 1], done: true, champions: [1] });
  });

  it('kennt Gleichstand und eine Serie ohne Sieger', () => {
    const last = { rounds: 3, round: 3, wins: [1, 1] };
    expect(seriesTally(last, { kind: 'draw' }).champions).toEqual([0, 1]);
    expect(seriesTally({ rounds: 3, round: 3, wins: [0, 0] }, { kind: 'draw' })).toMatchObject({ done: true, champions: [] });
  });

  it('die lokale Spielleitung liefert den Tischstand aus der Konfiguration', () => {
    const config: SessionConfig = { gameId: 'mau-mau', seats: [{ kind: 'human', name: 'A' }, { kind: 'human', name: 'B' }], options: resolveOptions(mauMau), seed: 's', time: { kind: 'none' }, series: newRoundSeries(3, 2) };
    const session = new LocalSession(mauMau, config, { botRunner: inlineBotRunner([mauMau]) });
    expect(session.tally()).toMatchObject({ round: 1, wins: [0, 0], done: false });
    session.resign(0);
    expect(session.tally()).toMatchObject({ wins: [0, 1], done: false });
    // Gespeicherte Partien behalten den Stand.
    expect(LocalSession.restore(mauMau, session.snapshot(), { botRunner: inlineBotRunner([mauMau]) }).tally()).toMatchObject({ wins: [0, 1] });
    session.dispose();
  });
});

describe('Regelpakete', () => {
  const modules: AnyGameModule[] = [mauMau, uno, skat, schafkopf, doppelkopf, binokel];

  it.each(modules.map((module) => [module.info.id, module] as const))('%s: nur vorhandene Optionen und Werte, Standard ohne Plakette', (_id, module) => {
    const { rules, badgesAlso = [], packs } = module.rulePacks!;
    for (const id of [...rules, ...badgesAlso]) expect(module.options.some((o) => o.id === id), id).toBe(true);
    for (const pack of packs) {
      for (const [id, value] of Object.entries(pack.options)) {
        expect(rules, `${pack.id}: ${id}`).toContain(id);
        expect(module.options.find((o) => o.id === id)!.choices.map((c) => c.value), `${pack.id}: ${id}`).toContain(value);
      }
      const applied = { ...resolveOptions(module), ...rulePackChanges(module, {}, pack) };
      expect(activeRulePack(module, applied)).toBe(pack.id);
    }
    expect(ruleBadges(module, {})).toEqual([]);
  });

  it('zeigt Abweichungen als Plaketten und erkennt eine eigene Auswahl', () => {
    expect(ruleBadges(mauMau, { sevenStack: 'off' })).toEqual(['7er stapeln: Aus']);
    expect(ruleBadges(uno, { variant: 'flip' })).toEqual(['Spielvariante: Wenden']);
    expect(activeRulePack(mauMau, { aceExtraTurn: 'on' })).toBe('eigene');
    expect(activeRulePack(skat, {})).toBe('kuechentisch');
    expect(activeRulePack(uno, {})).toBe('standard');
  });
});
