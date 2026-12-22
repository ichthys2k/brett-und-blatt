import type { HeroDef, HeroId } from './types';

const times = (count: number, id: string): string[] => Array.from({ length: count }, () => id);

export const HEROES: Record<HeroId, HeroDef> = {
  bear: {
    id: 'bear',
    name: 'Bär',
    courage: 40,
    energy: 3,
    reserve: { name: 'Honigvorrat', cap: 3 },
    starterDeck: [...times(4, 'paw-nudge'), ...times(4, 'thick-fur'), 'deep-hum', 'broad-back'],
  },
};
