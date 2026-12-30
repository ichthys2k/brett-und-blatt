import { expect, it, vi } from 'vitest';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

const init = vi.hoisted(() => vi.fn());
vi.mock('@dimforge/rapier3d-compat', async (original) => {
  const real = await original<typeof import('@dimforge/rapier3d-compat')>();
  init.mockImplementation(() => real.default.init());
  return { ...real, default: { ...real.default, init } };
});

/**
 * Setzt sich eine Welt neu auf, während Rapier noch lädt, laufen zwei Starts zugleich. Holte sich jeder seinen eigenen Wasm-Speicher,
 * arbeitete die erste Welt im Speicher der zweiten, und die Seite stürzte ab.
 */
it('zwei Welten, die zugleich entstehen, teilen sich ein Rapier', async () => {
  const sims = await Promise.all([WorldPhysicsSimulation.create({}), WorldPhysicsSimulation.create({})]);
  expect(init).toHaveBeenCalledTimes(1);
  for (const sim of sims) sim.dispose();
});
