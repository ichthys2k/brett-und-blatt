import { soundCatalog } from '@brett-und-blatt/ui';
import { TEST_MAP, type FzPlayerState, type FzRole, type FzView } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { FIGUR_SOUNDS, GLIDE_LOOP, SOUNDS, cueEvent, directionName, effectEvent, hear, timeEvent, timedOpen, viewEvents, walkEvent, type Walker } from '../src/console/figurenzauber/sounds';

const view = (over: Partial<FzView> = {}, role: FzRole = 'gast', states: Record<string, FzPlayerState> = {}): FzView => ({
  map: 'testkarte',
  phase: 'play',
  round: 1,
  until: 100_000,
  running: true,
  present: 3,
  minPlayers: 2,
  you: { id: 'm1', state: states.m1 ?? 'alive', role, pos: [0, 0, 0] },
  players: ['m1', 'm2', 'm3'].map((id, i) => ({ id, state: states[id] ?? 'alive', pos: [i, 0, 0] })),
  revealed: {},
  lanterns: [],
  seals: [],
  gateOpen: false,
  winches: [],
  winchLatches: false,
  doors: [],
  ...over,
});
const kinds = (prev: FzView | null, next: FzView) => viewEvents(prev, next, TEST_MAP).map((e) => e.kind);

describe('Figurenzauber: Klänge', () => {
  it('das Fallgatter im Takt folgt der Uhr', () => {
    const takt = { openMs: 9000, closedMs: 7000 };
    expect([0, 8999, 9000, 15_999, 16_000].map((t) => timedOpen(takt, t))).toEqual([true, true, false, false, true]);
  });

  it('nutzt nur Klänge aus dem Katalog', () => {
    for (const name of [...FIGUR_SOUNDS, GLIDE_LOOP]) expect(soundCatalog[name], name).toBeDefined();
  });

  it('ordnet Wirkungen und nur Gehörtes zu; verdeckt klingen Berühren und Karte gleich', () => {
    expect(effectEvent({ kind: 'card', from: [1, 1, 1], to: [2, 1, 1] })).toEqual({ kind: 'card', at: [1, 1, 1] });
    expect(cueEvent({ kind: 'spell', at: [4, 0, 8] })).toEqual({ kind: 'spell', at: [4, 0, 8] });
    expect(SOUNDS.spell.sounds).toEqual(SOUNDS.touch.sounds);
    expect(SOUNDS.lantern.sounds).not.toEqual(SOUNDS.spell.sounds);
  });

  it('die erste Sicht und der Warteraum bleiben still; neue Runde und Start klingen für alle Rollen gleich', () => {
    expect(kinds(null, view({ seals: ['eule'] }))).toEqual([]);
    expect(kinds(view(), view({ phase: 'waiting', players: [] }))).toEqual([]);
    for (const role of ['gast', 'waechter', 'verwandler'] as const) {
      expect(kinds(view({ phase: 'waiting' }, role), view({ phase: 'head' }, role))).toEqual(['head']);
      expect(kinds(view({ phase: 'head' }, role), view({}, role))).toEqual(['play']);
    }
  });

  it('Siegel, Tor, Verwandlung und Enttarnung', () => {
    expect(viewEvents(view(), view({ seals: ['eule'] }), TEST_MAP)).toEqual([{ kind: 'seal', at: TEST_MAP.seals[0]!.pos }]);
    expect(kinds(view(), view({ gateOpen: true }))).toEqual(['gateOpen']);
    expect(kinds(view({ gateOpen: true }), view())).toEqual(['gateClose']);
    expect(kinds(view(), view({}, 'gast', { m2: 'figure' }))).toEqual(['figure']);
    expect(kinds(view(), view({}, 'gast', { m1: 'figure' }))).toEqual(['self']);
    expect(kinds(view(), view({}, 'gast', { m2: 'unmasked' }))).toEqual(['unmasked']);
    expect(kinds(view(), view({}, 'gast', { m2: 'gone' }))).toEqual([]);
  });

  it('gewonnen oder verloren erst mit der Auflösung', () => {
    const ending = { winner: 'gaeste', reason: 'time', revealAt: 1 } as const;
    const revealed: Record<string, FzRole> = { m1: 'verwandler', m2: 'gast', m3: 'waechter' };
    for (const role of ['gast', 'verwandler'] as const) {
      expect(kinds(view({}, role), view({ phase: 'end', ending }, role))).toEqual(['timeUp']);
    }
    expect(kinds(view({ phase: 'end', ending }, 'verwandler'), view({ phase: 'end', ending, revealed }, 'verwandler'))).toEqual(['reveal', 'lost']);
    expect(kinds(view({ phase: 'end', ending }), view({ phase: 'end', ending, revealed }))).toEqual(['reveal', 'won']);
  });

  it('warnt bei 30 Sekunden und tickt in den letzten zehn', () => {
    expect(timeEvent(null, 20_000)).toBeNull();
    expect(timeEvent(30_050, 29_950)).toEqual({ kind: 'soon' });
    expect(timeEvent(29_950, 29_850)).toBeNull();
    expect(timeEvent(9_050, 8_950)).toEqual({ kind: 'tick' });
    expect(timeEvent(8_950, 8_850)).toBeNull();
  });

  it('Richtung und Entfernung: nah gleich laut, fern leiser, außer Hörweite still', () => {
    // Blickrichtung 0 schaut nach -z, rechts ist +x.
    const right = hear('spell', [10, 0, 0], [0, 0, 0], 0);
    expect(directionName(right.angle)).toBe('rechts');
    expect(right.pan).toBeGreaterThan(0);
    expect(directionName(hear('spell', [0, 0, -10], [0, 0, 0], 0).angle)).toBe('vorn');
    expect(directionName(hear('spell', [0, 0, -10], [0, 0, 0], Math.PI).angle)).toBe('hinten');
    expect(hear('spell', [0, 0, 0], [0, 0, 0], 0).volume).toBe(hear('spell', [5, 0, 0], [0, 0, 0], 0).volume);
    expect(right.volume).toBeGreaterThan(hear('spell', [25, 0, 0], [0, 0, 0], 0).volume);
    expect(hear('spell', [40, 0, 0], [0, 0, 0], 0).volume).toBe(0);
    expect(hear('step', [14, 0, 0], [0, 0, 0], 0).volume).toBe(0);
    expect(hear('gateOpen', [80, 0, 0], [0, 0, 0], 0).volume).toBeGreaterThan(0);
  });

  it('Schritte nach Strecke; Ducken und Kriechen lautlos; Gleitschirm einmal beim Öffnen', () => {
    const run = (clip: string) => {
      const walkers = new Map<string, Walker>();
      return Array.from({ length: 30 }, (_, i) => walkEvent(walkers, 'a', [i * 0.4, 0, 0], clip)).filter(Boolean);
    };
    expect(run('rennen').length).toBeGreaterThan(3);
    // Computerspieler schicken keine Bewegung mit.
    expect(run('')).toContain('step');
    expect(run('ducken')).toEqual([]);
    expect(run('kriechen')).toEqual([]);
    expect(run('gleiten')).toEqual([]);
    const walkers = new Map<string, Walker>();
    walkEvent(walkers, 'a', [0, 5, 0], 'fallen');
    expect(walkEvent(walkers, 'a', [1, 5, 0], 'gleiten')).toBe('glide');
    expect(walkEvent(walkers, 'a', [2, 5, 0], 'gleiten')).toBeNull();
  });
});
