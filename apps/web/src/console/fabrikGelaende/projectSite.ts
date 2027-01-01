/*
 * Das Großprojekt eines Bauplatzes, wie es in der Welt steht (#2577, Z5). Im Fabrikspiel (`aufbau=1`) gehört es dazu; in den
 * gemeinsamen Städten nur mit `?grossprojekt=1`, sonst bleibt ein begonnenes im Stand liegen. Regeln in `projects.ts`. Ohne
 * three und React.
 */
import { counted } from '@brett-und-blatt/fabrik-gelaende/projectWork';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { CITY_CLOSED, cityBars } from '@brett-und-blatt/fabrik-gelaende/stadtSperre';
import { STADT_NEU } from '@brett-und-blatt/world-mutschelbach/stadt-neu';
import { STEPS, cellsAt, findPlace, kindOf, newProject, padsAt, progressOf, type Place, type Progress, type ProjectId } from '@brett-und-blatt/fabrik-gelaende/projects';
import { occupiedAt, onVillage } from './village';

/** Der Adressteil wird jedes Mal gelesen: Er kann sich ohne Neuladen ändern. */
export const projectsAsked = (): boolean => /[?&]grossprojekt=1\b/.test(globalThis.location?.hash ?? '');
export const projectsOn = (): boolean => projectsAsked() || /[?&]aufbau=1\b/.test(globalThis.location?.hash ?? '');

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
  const place = newPlace(hill, kind);
  if (typeof place === 'string') return place;
  hill.project = newProject(kind, place, hill.site.delivered);
  return null;
}

/** Eine freie Stelle, an der weder Siedlung noch `barred` stört. */
const search = (hill: Hill, kind: ProjectId, barred: (x: number, z: number) => boolean = () => false): Place | null => {
  const occupied = occupiedAt(hill);
  return findPlace(hill, kind, (x, z) => occupied?.(x, z) === true || barred(x, z), (cell) => onVillage(hill, cell));
};

/** Wo ein neues Projekt beginnt; sonst der Grund. In der neuen Stadt nicht in der neuen Stadt, außer der Kirche. */
export function newPlace(hill: Hill, kind: ProjectId): Place | string {
  const place = search(hill, kind, STADT_NEU ? cityBars(kind) : undefined);
  if (place) return place;
  return STADT_NEU && search(hill, kind) ? CITY_CLOSED : NO_ROOM;
}

/** Wohin eine begonnene Baustelle ausweicht: lieber vor die Stadt, sonst wie bisher überallhin, damit keine verloren geht. */
export const placeFor = (hill: Hill, kind: ProjectId): Place | null => (STADT_NEU ? search(hill, kind, cityBars(kind)) : null) ?? search(hill, kind);

/** `counted` fürs Alleinspiel: Baut jemand auf die Baustelle, zieht sie gleich ein Stück weiter, statt zu sperren. */
export const countedHere = (hills: readonly Hill[], act: () => string | null): string | null => counted(hills, act, (hill, { kind }) => placeFor(hill, kind));
