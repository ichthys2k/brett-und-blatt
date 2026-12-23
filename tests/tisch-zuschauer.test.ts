/// <reference types="vite/client" />
/*
 * Zuschauen am Tisch in Mutschelbach: Jedes Spiel mit `tisch.ts` lässt sich aus der Zuschauersicht einer begonnenen
 * Partie zeigen (`table(view, [], null)`), ohne Handlungen, ohne fremde Hände und ohne Anrede an eine Spielerin.
 */
import { describe, expect, it } from 'vitest';
import { isCard, resolveOptions, Rng, type AnyGameModule, type TableOf } from '../packages/engine/src';
import { fitExtent, spectatorExtent } from '../packages/tisch3d/src/spectatorExtent';
import { showsBoard, signLines } from '../apps/web/src/console/stadt/tischSzeneInhalt';
import tischSpiele from '../packages/worlds/dorf/src/tischSpiele.json';

const modules = import.meta.glob<AnyGameModule>('../packages/games/*/src/index.ts', { eager: true, import: 'gameModule' });
const tables = import.meta.glob<TableOf>('../packages/games/*/src/tisch.ts', { eager: true, import: 'table' });
const games = Object.entries(tables).map(([path, table]) => ({ id: path.split('/')[3]!, table }));

/** Offen liegende Karten in fremden Händen, die zum Spiel gehören: Bei „Wer bin ich?“ sehen alle die Begriffe der anderen. */
const OPEN_HANDS = new Set(['who-am-i']);

/** Skat Ouvert: Das Blatt des Alleinspielers liegt beim Ausspielen nach den Regeln offen. */
function isOuvertHand(id: string, view: unknown, seat: number | undefined): boolean {
  const v = view as { phase?: string; declarerSeat?: number | null; declaration?: { ouvert?: boolean } | null };
  return id === 'skat' && v.phase === 'play' && v.declaration?.ouvert === true && seat === v.declarerSeat;
}

describe('Zuschauertisch', () => {
  it('kennt jedes Spiel der Dorftische', () => {
    for (const s of tischSpiele) expect(games.some((g) => g.id === s.id), s.id).toBe(true);
  });

  it.each(games)('$id: aus der Zuschauersicht, nichts Verdecktes', ({ id, table }) => {
    const module = modules[`../packages/games/${id}/src/index.ts`]!;
    const { min, max } = module.info.players;
    for (const seats of new Set([min, Math.min(max, 6)])) {
      let state = module.setup(seats, resolveOptions(module, {}), `zuschauen-${seats}`);
      const rng = Rng.fromSeed(`zuschauen-${seats}`, 'züge');
      for (let step = 0; step < 60; step++) {
        const view = module.playerView(state, 'spectator');
        const spec = table(view, [], null);
        expect(spec.actions).toEqual([]);
        const zones = new Map(spec.zones.map((z) => [z.id, z]));
        for (const z of spec.zones) expect(['hand', 'bench', 'entry']).not.toContain(z.kind);
        for (const o of spec.objects) {
          const kind = zones.get(o.spot.zone)!.kind;
          if (isCard(o) && o.face && (kind === 'seat-hand' || kind === 'stock') && !OPEN_HANDS.has(id) && !isOuvertHand(id, view, (zones.get(o.spot.zone) as { seat?: number }).seat) && !module.result(state)) throw new Error(`${id}: offene Karte in ${o.spot.zone}`);
        }
        expect(spec.hint ?? '').not.toMatch(/\b(Du|Dein\w*|[Dd]ich|[Dd]ir)\b/);
        const fit = fitExtent(spectatorExtent(spec), 2);
        expect(Number.isFinite(fit.scale) && fit.scale > 0).toBe(true);
        if (!showsBoard(spec)) expect(signLines(module.info.name, spec, { names: ['A'], turn: [0], finished: false })[0]).toBe(module.info.name);
        const actors = module.currentPlayers(state);
        if (module.result(state) || actors.length === 0) break;
        const actor = rng.pick(actors);
        const moves = module.legalMoves(state, actor);
        if (moves.length === 0) break;
        state = module.applyMove(state, actor, actor === 'system' ? moves[0] : rng.pick(moves)).state;
      }
    }
  });
});
