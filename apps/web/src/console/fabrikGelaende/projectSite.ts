/*
 * Das Großprojekt eines Bauplatzes, wie es in der Welt steht (#2577, Z5). Bis zur Probe mit Kindern nur mit `?grossprojekt=1` zu
 * sehen; ohne den Link bleibt ein begonnenes im Stand liegen. Regeln in `projects.ts`. Ohne three und React.
 */
import { NO_PURSE, available, withdraw } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { STEPS, cellsAt, findPlace, isClear, kindOf, newProject, padsAt, progressOf, type Place, type Progress, type Project, type ProjectId } from '@brett-und-blatt/fabrik-gelaende/projects';
import { occupiedAt, onVillage } from './village';

/** Der Adressteil wird jedes Mal gelesen: Er kann sich ohne Neuladen ändern. */
export const projectsOn = (): boolean => /[?&]grossprojekt=1\b/.test(globalThis.location?.hash ?? '');

export interface ProjectPad {
  x: number;
  y: number;
  size: number;
  /** Höchste und tiefste Stelle darunter in Zentimetern. */
  level: number;
  low: number;
}

export interface ProjectView {
  kind: ProjectId;
  place: Place;
  progress: Progress;
  pads: ProjectPad[];
}

/** Was vom Großprojekt dieses Platzes zu sehen ist. */
export function projectAt(hill: Hill): ProjectView | null {
  const { project, site } = hill;
  if (!project?.place || !projectsOn()) return null;
  const { kind, place } = project;
  const pads = padsAt(kind, place).map((pad) => {
    const heights = Array.from({ length: pad.size * pad.size }, (_, n) => site.heights?.[(pad.y + Math.floor(n / pad.size)) * hill.area.side + pad.x + (n % pad.size)] ?? 0);
    return { ...pad, level: Math.max(...heights), low: Math.min(...heights) };
  });
  return { kind, place, progress: progressOf(project, site.delivered), pads };
}

export function onProject(hill: Hill, cell: number): boolean {
  const { project } = hill;
  return projectsOn() && project?.place != null && cellsAt(hill, project.kind, project.place).includes(cell);
}

/** Mitte der Baustelle in Baufeldern. */
export function middleOf(kind: ProjectId, { x, y, turn }: Place): [x: number, y: number] {
  const [dx, dy] = STEPS[turn]!;
  const half = kindOf(kind).pads.at(-1)!.along / 2;
  return [x + dx * half, y + dy * half];
}

export const NO_ROOM = 'Hier ist kein Platz mehr für die Baustelle. Lass am Hang einen Streifen frei, oder nimm einen anderen Bauplatz.';

/** Beginnt das Projekt; der Grund, wenn es nicht geht. */
export function startProject(hill: Hill, kind: ProjectId): string | null {
  if (hill.project) return 'Hier gibt es schon ein Großprojekt.';
  const place = findPlace(hill, kind, occupiedAt(hill), (cell) => onVillage(hill, cell));
  if (!place) return NO_ROOM;
  hill.project = newProject(kind, place, hill.site.delivered);
  return null;
}

/** Was der laufende Abschnitt gleich aus dem Vorrat des Platzes (Baulager und Lager) bekommen könnte. */
export const inStock = ({ project, site }: Hill): { ware: number; n: number }[] => (project ? progressOf(project, site.delivered).needs : [])
  .map(({ ware, have, want }) => ({ ware, n: Math.min(want - have, available(site, NO_PURSE, ware)) })).filter(({ n }) => n > 0);

/** Bringt es zur Baustelle. */
export function bringStock(hill: Hill): string | null {
  const goods = inStock(hill);
  if (goods.length === 0) return 'Im Vorrat ist gerade nichts, was die Baustelle braucht.';
  // `counted` rechnet heraus, was der Kern beim Holen als geliefert zählt; hier kommt die Ware wirklich an.
  for (const { ware, n } of goods) {
    withdraw(hill.site, ware, n);
    hill.project!.since[ware]! -= n;
  }
  return null;
}

/**
 * Führt einen Umbau aus und hält die Baustelle dabei richtig: Der Kern zählt auch als geliefert, was beim Bauen aus einem Lager
 * bezahlt wird; das soll hier nicht zählen. Und baut jemand auf die Baustelle, zieht sie ein Stück weiter, statt zu sperren.
 */
export function counted(hills: readonly Hill[], act: () => string | null): string | null {
  const before = new Map<Project, number[]>();
  for (const { project, site } of hills) if (project) before.set(project, [...site.delivered]);
  const reason = act();
  for (const hill of hills) {
    const { project, site } = hill;
    const old = project && before.get(project);
    if (!old) continue;
    for (const ware of Object.keys(project.since).map(Number)) project.since[ware]! += site.delivered[ware]! - old[ware]!;
    if (!project.place || !isClear(hill, project.kind, project.place)) project.place = findPlace(hill, project.kind, occupiedAt(hill), (cell) => onVillage(hill, cell));
  }
  return reason;
}
