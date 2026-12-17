import { describe, expect, it } from 'vitest';
import { DEFAULT_FIGURE, PASS_PETS, figureBlocks, petIdForAvatar, withPassPet } from '../packages/engine/src';
import { AVATARS } from '../packages/online/src/avatars';
import { figureSvg } from '../packages/ui/src/figure/figureSvg';

// Der Tierbegleiter ist immer das Passtier (#1587, Wunsch vom 14.12.2026): Jedes Passbild braucht seinen Begleiter.
describe('Begleiter = Passtier', () => {
  it('jedes Passbild hat einen Begleiter, jeder Begleiter mit Bild ist ein Passbild', () => {
    for (const avatar of AVATARS) expect(petIdForAvatar(avatar), avatar).not.toBeNull();
    const avatars = new Set<string>(AVATARS);
    for (const pet of PASS_PETS) for (const emoji of pet.emoji) expect(avatars.has(emoji), `${pet.id}: ${emoji}`).toBe(true);
  });

  it('setzt die Art nach dem Passbild und lässt alles andere stehen', () => {
    const own = { ...DEFAULT_FIGURE, pet: { ...DEFAULT_FIGURE.pet, fur: 3, pattern: 'punkte' as const } };
    const elephant = withPassPet(own, '🐘');
    expect(elephant.pet).toMatchObject({ kind: 'elefant', fur: 3, pattern: 'punkte' });
    expect(withPassPet(own, '🕊')).toMatchObject({ pet: { kind: 'taube' } });
    expect(withPassPet(own, '🎲')).toBe(own);
    expect(withPassPet(own, null)).toBe(own);
  });

  it('zeichnet jedes Passtier in 2D und als Klötzchen', () => {
    for (const avatar of AVATARS) {
      const spec = withPassPet(DEFAULT_FIGURE, avatar);
      const svg = figureSvg(spec, { person: false });
      expect(svg, avatar).not.toMatch(/undefined|NaN|null/);
      expect(svg).toContain('data-who="pet"');
      const model = figureBlocks(spec, 'pet');
      expect(model?.plan, avatar).toBe(PASS_PETS.find((pet) => pet.id === spec.pet.kind)!.plan);
      for (const block of model!.blocks) for (const n of [...block.size, ...block.at]) expect(Number.isFinite(n), `${avatar} ${block.id}`).toBe(true);
    }
  });
});
