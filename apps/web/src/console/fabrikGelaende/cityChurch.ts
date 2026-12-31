/*
 * Die Marienkirche in der neuen Stadt (#2577, nur mit `stadt=neu` und `grossprojekt=1`): Der Kirchplatz bleibt leer, bis jemand
 * an seinem Bauplatz das Großprojekt „church“ beliefert; die Kirche wächst dann auf dem Kirchberg statt auf der Baustelle. Nur
 * die Anzeige ändert sich, Regeln und Spielstand bleiben. Ohne three und React.
 */
import { PROJECTS, progressOf, type Progress } from '@brett-und-blatt/fabrik-gelaende/projects';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { projectAt, projectsOn, type ProjectView } from './projectSite';

/** Vorläufig, bis der Kirchberg steht (dann von dort): Mitte des Plateaus in Metern, das Langhaus läuft nach +x (Osten). */
export const KIRCHPLATZ = { x: 56, y: 0, z: -70 } as const;
/** So viel größer als auf der Baustelle: rund 25 m lang und 27 m hoch. */
export const CHURCH_SCALE = 1.5;
/** Mitte zwischen Westwand und Ostende des Turms, in den Maßen der Zeichnung. */
const MIDDLE = 5.5;

export const cityChurchOn = (): boolean => projectsOn() && /[?&]stadt=neu(&|$)/.test(globalThis.location?.hash ?? '');

const sum = (parts: readonly number[]): number => parts.reduce((a, b) => a + b, 0);

/** Wie weit die Kirche ist: die am weitesten gebaute aller eigenen Baustellen; `null`: Der Platz ist leer. */
export function churchProgress(hills: readonly Hill[]): Progress | null {
  let best: Progress | null = null;
  for (const { project, site } of hills) {
    if (project?.kind !== 'church') continue;
    const now = progressOf(project, site.delivered);
    if (!best || sum(now.parts) > sum(best.parts)) best = now;
  }
  return best;
}

/** Die Kirche als Bild für die Zeichnung der Großprojekte, um den Nullpunkt mittig. */
export const churchView = (progress: Progress): ProjectView => ({
  kind: 'church',
  place: { x: -MIDDLE, y: 0, turn: 0 },
  progress,
  pads: PROJECTS.church.pads.map(({ along, size }) => ({ x: along - MIDDLE, y: 0, size, level: 0, low: -40 })),
});

/** Was auf der Baustelle selbst zu sehen ist: Steht die Kirche in der Stadt, bleibt dort die abgesteckte Fläche. */
export function sitePicture(hill: Hill): ProjectView | null {
  const view = projectAt(hill);
  if (!view || view.kind !== 'church' || !cityChurchOn()) return view;
  return { ...view, progress: { ...view.progress, section: 0, done: false, parts: view.progress.parts.map(() => 0) } };
}

/** Die festen Körper (Mitte und halbe Kanten in Metern): Langhaus ab dem Fundament, Turm ab dem Dach. */
export function churchSolids(hills: readonly Hill[]): { id: string; position: [number, number, number]; half: [number, number, number] }[] {
  // Nach fertigen Abschnitten, damit sich die Körper nur mit ihnen ändern.
  const section = cityChurchOn() ? churchProgress(hills)?.section ?? 0 : 0;
  const box = (id: string, x: number, halfX: number, halfZ: number): ReturnType<typeof churchSolids>[number] =>
    ({ id, position: [KIRCHPLATZ.x + (x - MIDDLE) * CHURCH_SCALE, KIRCHPLATZ.y + 3, KIRCHPLATZ.z], half: [halfX * CHURCH_SCALE, 3, halfZ * CHURCH_SCALE] });
  return [...(section >= 1 ? [box('kirche-langhaus', 4.35, 6.65, 2.65)] : []), ...(section >= 3 ? [box('kirche-turm', 12.4, 1.6, 1.6)] : [])];
}
