import { RESIDENTS } from './residents';
import { DISCOVERIES } from './tree';
import { hasDiscovery, sourdoughActive, type BrezelbachState } from './state';

/*
 * Der Ausrufer verkündet wichtige Schritte genau einmal (#953): Sauerteig angestellt, Hinze eingezogen, die erste Entdeckung.
 * Rein: Der Stand nennt, was erreicht ist; welche Meldungen schon gesehen sind, merkt die Seite je Gerät.
 */

export interface Milestone {
  id: string;
  title: string;
  text: string;
}

export const MILESTONES: readonly (Milestone & { reached(state: BrezelbachState): boolean })[] = [
  {
    id: 'sauerteig',
    title: 'Hört, hört! Der erste Sauerteig ist angestellt.',
    text: 'Er reift etwa 20 Stunden. Im Topf warten bis zu drei Ansätze, nichts verdirbt – mit ihnen steigen deine Gebäude um Stufen.',
    reached: sourdoughActive,
  },
  {
    id: 'hinze',
    title: 'Hört, hört! Hinze der Kater ist eingezogen.',
    text: 'Er hütet das Mehl und zählt jeden Strich in deinem Stempelbuch mit.',
    reached: (s) => RESIDENTS.find((r) => r.id === 'hinze')?.arrived(s) === true,
  },
  {
    id: 'entdeckung',
    title: 'Hört, hört! Du hast deine erste Entdeckung gemacht.',
    text: 'Im Entdeckungsbaum wartet noch viel: Holz für die Öfen, Zunfttage, Sauerteig und mehr.',
    reached: (s) => DISCOVERIES.some((d) => hasDiscovery(s, d.id)),
  },
];

/** Kennungen aller erreichten Schritte. */
export const reachedMilestones = (state: BrezelbachState): string[] => MILESTONES.filter((m) => m.reached(state)).map((m) => m.id);

export const milestoneById = (id: string): Milestone | undefined => MILESTONES.find((m) => m.id === id);
