/*
 * Welcher Bauplan zu welchem Großprojekt gehört (#2577, Z3): Steht der genannte Abschnitt, darf man ihn selbst nachbauen. Das ist ein
 * Angebot; die Baustelle wächst auch ohne und der Stand bleibt unverändert.
 */
import { kindOf, type ProjectId } from '@brett-und-blatt/fabrik-gelaende/projects';
import { WORKS, type Work } from './plan';

const [gate, lift, tower] = WORKS;
const PLANS: Partial<Record<ProjectId, { work: Work; section: string }>> = {
  lift: { work: lift, section: 'Korb' },
  church: { work: tower, section: 'Turm' },
  wall: { work: gate, section: 'Tor' },
};

/** Der Bauplan zu diesem Projekt, wenn von `sections` genug stehen (`built` Abschnitte sind fertig). */
export function planFor(project: ProjectId, built: number): Work | null {
  const plan = PLANS[project];
  return plan && built > kindOf(project).sections.findIndex((s) => s.name === plan.section) ? plan.work : null;
}
