import type { HeroDef, HeroId } from './types';

const times = (count: number, id: string): string[] => Array.from({ length: count }, () => id);

export const HEROES: Record<HeroId, HeroDef> = {
  bear: {
    id: 'bear',
    name: 'Bär',
    about: 'Kräftig und gemütlich. Ungenutzter Tatendrang wird zu Honig für große Züge.',
    courage: 40,
    energy: 3,
    reserve: { name: 'Honigvorrat', unit: 'Honig', cap: 3, gain: 'leftover' },
    starterDeck: [...times(4, 'paw-nudge'), ...times(4, 'thick-fur'), 'deep-hum', 'broad-back'],
  },
  fox: {
    id: 'fox',
    name: 'Fuchs',
    about: 'Listig. Wer Gegenüber kichern lässt oder ablenkt, sammelt Schläue für die Pointe.',
    courage: 34,
    energy: 3,
    reserve: { name: 'Schläue', unit: 'Schläue', cap: 4, gain: 'status' },
    starterDeck: [...times(4, 'fox-nudge'), ...times(4, 'fox-dodge'), 'fox-riddle', 'fox-punchline'],
  },
  hare: {
    id: 'hare',
    name: 'Hase',
    about: 'Flink. Jede Karte gibt Anlauf für den großen Sprung; am Rundenende ist er weg.',
    courage: 32,
    energy: 3,
    reserve: { name: 'Anlauf', unit: 'Anlauf', cap: 5, gain: 'card' },
    starterDeck: [...times(4, 'hare-hop'), ...times(4, 'hare-duck'), 'hare-tap', 'hare-leap'],
  },
  beaver: {
    id: 'beaver',
    name: 'Biber',
    about: 'Baut Schutz für alle. Jede Haltung bringt Holz, das im Wasserrad Schwung macht.',
    courage: 40,
    energy: 3,
    reserve: { name: 'Holzvorrat', unit: 'Holz', cap: 4, gain: 'stance' },
    starterDeck: [...times(4, 'beaver-slap'), ...times(4, 'beaver-wall'), 'beaver-shelter', 'beaver-wheel'],
  },
};
