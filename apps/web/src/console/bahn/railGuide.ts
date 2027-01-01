/*
 * Mats führt zum eigenen Zug (D7): was als Nächstes zu tun ist, in einem Satz. Alles ergibt sich aus dem, was gerade steht und
 * abgesteckt ist; gemerkt wird nichts. Rein, ohne React, three und DOM. Die Sätze werden eingesprochen: Wer einen ändert, ändert
 * auch die Liste in `docs/spiele/bahnplanung.md`.
 */
import { CITY_NO_RAIL } from '@brett-und-blatt/fabrik-gelaende/stadtSperre';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { CELL_M, type LiveField } from '@brett-und-blatt/gelaende';
import type { StoreRef, Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { blockedBy, evenOut, issueText, type Peg, type Plan } from './railModel';

/** Was für den Zug noch fehlt. Die ersten vier heißen wie in der Starthilfe, damit dieselben Knöpfe blinken. */
export type RailNeed = 'quarry' | 'store' | 'belt' | 'valley' | 'rail' | 'running';

export function needOf(works: Works, rails: number): RailNeed {
  if (rails > 0) return 'running';
  const stores = works.stores();
  const filled = stores.some((s) => s.store.input.some((n) => n > 0));
  if (!filled && !works.hills.some((h) => [...h.site.buildings.values()].some((b) => b.type.id === BUILDING.quarry))) return 'quarry';
  // Ein Gleis verbindet zwei beliebige Plätze; die Schritte für den ersten Zug führen vom Hang ins Tal.
  const places = new Set(stores.map((s) => s.ref.area));
  if (places.size >= 2 && filled) return 'rail';
  if (!places.has(0)) return 'store';
  if (!filled && !works.hills.some((h) => h.site.lanes.some((lane) => lane !== 0))) return 'belt';
  return places.size < 2 ? 'valley' : 'rail';
}

export const NEED_LINES: Readonly<Record<Exclude<RailNeed, 'rail' | 'running'>, string>> = {
  quarry: 'Dein Zug braucht Ware. Tippe auf „Haus“ und „Steinbruch“, dann an die helle Fläche.',
  store: 'Stell am Hang einen „Stapelplatz“ auf. Dort wird dein Zug beladen.',
  belt: 'Wähle „Bahn“ und tippe erst den Steinbruch an, dann zweimal den Stapelplatz.',
  valley: 'Dein Zug braucht ein Ziel. Tippe auf „Talplatz“ und bau dort einen Stapelplatz.',
};
export const OPEN_RAIL_LINE = 'Hallo! Für deinen Zug fehlt noch etwas. Tippe auf „Bauen“, ich zeige dir, was.';
export const DONE_BUILDING_LINE = 'Alles da! Tippe auf „Fertig“ und dann auf „Gleise verlegen“.';
export const READY_LINE = 'Alles da! Tippe jetzt auf „Gleise verlegen“.';
export const RUNNING_LINE = 'Dein Zug fährt! Lauf zu den Gleisen und schau ihm zu.';
export const PROJECT_LINE = 'Dein Zug fährt! Jetzt etwas Großes: „Bauen“, „Mehr“, „Großprojekt“.';

/** `building`: in der Bauansicht. */
export function nearLine(need: RailNeed, building: boolean): string {
  if (need === 'running') return RUNNING_LINE;
  if (need === 'rail') return building ? DONE_BUILDING_LINE : READY_LINE;
  return building ? NEED_LINES[need] : OPEN_RAIL_LINE;
}

export const PANEL_LINES = {
  start: 'Tippe dicht neben einen gelben Pfeil. Dort beginnt dein Gleis.',
  away: 'Das ist zu weit weg. Tippe „Punkt weg“ und dann dichter an einen Pfeil.',
  empty: 'In diesem Lager gibt es keine Ware. Beginne bei einem anderen Pfeil.',
  onward: 'Sehr gut! Schieb die Karte und setze Punkte bis zum Pfeil am anderen Lager.',
  blocked: 'Da steht etwas im Weg. Tippe „Punkt weg“ und führ das Gleis daran vorbei.',
  steep: 'Zu steil für den Zug! Tippe auf „Zahnrad einbauen“.',
  detour: 'Auch mit Zahnrad zu steil. Nimm Punkte weg und fahr einen Umweg.',
  ready: 'Dein Gleis passt! Tippe auf „Gleis bauen“.',
  seeking: 'Ich suche einen Weg. Das kann ein paar Sekunden dauern.',
  none: 'Ich habe keinen Weg gefunden. Setz selbst Punkte, vielleicht geht es doch.',
} as const;

/** Führen Arbeiter den Erdbau aus: warum es nicht weitergeht oder noch kein Gleis liegt. */
export const EARTH_LINES = {
  working: 'Deine Arbeiter machen gerade den Boden für dein Gleis fertig.',
  missing: 'Es fehlt Erde für dein Gleis. Plane im Menü unter „Gelände planen“ eine tiefere Ebene, dort graben die Arbeiter sie aus.',
  spare: 'Beim Graben bleibt Erde übrig. Plane im Menü unter „Gelände planen“ eine Kippe, dort kommt sie hin.',
  far: 'Hier kommen deine Arbeiter nicht hin. Leg näher am Gleis einen Bauplatz an.',
  nobody: 'Hier gibt es keine Arbeiter, die den Boden für dein Gleis fertig machen.',
  stuck: 'Hier kann gerade niemand graben. Etwas steht im Weg, oder das Erz ist noch zu hart für dein Werkzeug.',
  paused: 'Der Auftrag für dein Gleis macht Pause. Im Menü unter „Gelände planen“ geht es weiter.',
  full: 'Der Boden ist fertig, aber mehr als 4 Gleise gehen nicht. Bau erst ein altes ab.',
  store: 'Der Boden ist fertig, aber an einem Ende fehlt das Lager. Stell dort wieder eins auf.',
  empty: 'Der Boden ist fertig, aber im Lager am Anfang gibt es keine Ware.',
  choose: 'Der Boden für dein Gleis ist fertig. Wähle unter „Gleise verlegen“ und „Mehr“, was der Zug fahren soll.',
  kept: 'Hier steht oder liegt etwas, das bleiben muss. Führ das Gleis daran vorbei oder nimm eine Brücke.',
  rail: 'Hier liegt schon ein Gleis, dessen Boden bleiben muss. Halte mehr Abstand oder bleib auf seiner Höhe.',
  closed: 'So viel Land lässt sich hier nicht umgraben. Nimm eine kürzere Strecke.',
  twice: 'Diese Strecke gibt es schon.',
} as const;

/** Bringen Träger das Material: wie weit es ist. Was genau fehlt, steht im Bedienfeld. */
export const GOODS_LINES = {
  working: 'Die Träger bringen das Material für dein Gleis.',
  missing: 'Für dein Gleis fehlt Material. Unter „Gleise verlegen“ und „Mehr“ steht, was.',
  order: 'Für dein Gleis ist noch kein Material bestellt. Tippe unter „Gleise verlegen“ und „Mehr“ auf „Material bestellen“.',
  back: 'Was für die alte Strecke schon da ist, kommt zurück ins Baulager.',
} as const;

/** So nah (Meter) an einem Lager zählt ein Antippen als „dorthin“: Der Pfeil darüber liegt im Bild etwas daneben. */
const SNAP = 20;
const TURNS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

/**
 * Wer am Anfang oder Ende auf ein Lager (oder seinen Pfeil) tippt, muss nicht zielen: Der Punkt rückt neben das Lager, auf die
 * Seite zum nächsten Ziel und so, dass dort kein Haus und kein Band im Weg liegt. `null`: Der Punkt bleibt, wo getippt wurde.
 * `blocked`: was im Weg liegt, wenn Arbeiter den Erdbau ausführen.
 */
export function dockAt(works: Works, pegs: readonly Peg[], x: number, z: number, blocked: (i: number, j: number) => unknown = blockedBy(works)): { x: number; z: number } | null {
  const stores = works.stores().map((s) => ({ ref: s.ref, ...works.centre(s.ref) }));
  const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
  const tapped = stores.filter((s) => dist(s, { x, z }) <= SNAP).sort((a, b) => dist(a, { x, z }) - dist(b, { x, z }))[0];
  if (!tapped) return null;
  const first = pegs[0] && stores.find((s) => dist(s, pegs[0]!) <= SNAP);
  // Unterwegs bleibt jeder Punkt, wo man tippt: Nur der Anfang und ein Lager auf einem anderen Platz ziehen ihn an.
  if (pegs.length > 0 && (!first || first.ref.area === tapped.ref.area)) return null;
  const toward = pegs.at(-1) ?? stores.filter((s) => s.ref.area !== tapped.ref.area).sort((a, b) => dist(a, tapped) - dist(b, tapped))[0] ?? { x, z };
  const ahead = Math.atan2(toward.z - tapped.z, toward.x - tapped.x);
  for (const radius of [6, 8, 11]) {
    for (const turn of TURNS) {
      const angle = ahead + (turn * Math.PI) / 180;
      const at = { x: tapped.x + Math.cos(angle) * radius, z: tapped.z + Math.sin(angle) * radius };
      // Frei sein muss der Punkt und das erste Stück des Gleises von ihm weg, in Gleisbreite.
      const length = Math.hypot(toward.x - at.x, toward.z - at.z) || 1;
      const [dx, dz] = [(toward.x - at.x) / length, (toward.z - at.z) / length];
      let free = true;
      for (let s = 0; free && s <= Math.min(20, length); s += CELL_M) {
        for (const side of [-1.6, 0, 1.6]) {
          if (blocked(Math.round((at.x + dx * s - dz * side) / CELL_M), Math.round((at.z + dz * s + dx * side) / CELL_M))) free = false;
        }
      }
      if (free) return at;
    }
  }
  return null;
}

/** Ist ein Abschnitt zu steil, für den es noch keine Zahnstange gibt? */
export const canEase = (plan: Plan, pegs: readonly Peg[]): boolean =>
  plan.to !== null && plan.survey.issues.some((i) => i.kind === 'grade') && pegs.slice(0, -1).some((p) => !p.rack);

/** „Zahnrad einbauen“: Zahnstange auf alle Abschnitte, und das Gleis steigt gleichmäßig. */
export function ease(works: Works, pegs: readonly Peg[], field?: LiveField): Peg[] {
  const racked = pegs.map((p) => ({ ...p, rack: true }));
  return racked.length > 2 ? evenOut(works, racked, field) : racked;
}

/** Dieselben Schritte, wenn die Figur mit dem Fadenkreuz absteckt. */
export const FIGUR_LINES: Partial<Record<string, string>> = {
  [PANEL_LINES.start]: 'Ziel auf einen gelben Pfeil und setz dort den ersten Punkt.',
  [PANEL_LINES.away]: 'Das ist zu weit weg. Nimm den Punkt weg und ziel auf einen Pfeil.',
  [PANEL_LINES.onward]: 'Sehr gut! Lauf weiter und setz Punkte bis zum Pfeil am anderen Lager.',
};

export function panelLine(works: Works, plan: Plan, pegs: readonly Peg[], seek: 'busy' | 'none' | null = null): string {
  if (seek) return seek === 'busy' ? PANEL_LINES.seeking : PANEL_LINES.none;
  if (pegs.length === 0) return PANEL_LINES.start;
  if (plan.problems[0] === CITY_NO_RAIL) return CITY_NO_RAIL;
  if (!plan.from) return PANEL_LINES.away;
  if (works.waresAt(plan.from).length === 0) return PANEL_LINES.empty;
  const other = plan.survey.issues.find((i) => i.kind !== 'grade' && i.kind !== 'too-few');
  if (other) return other.kind === 'protected' ? PANEL_LINES.blocked : issueText(other);
  if (!plan.to || plan.to.area === plan.from.area) return PANEL_LINES.onward;
  if (plan.survey.issues.some((i) => i.kind === 'grade')) return canEase(plan, pegs) ? PANEL_LINES.steep : PANEL_LINES.detour;
  return plan.problems[0] ?? PANEL_LINES.ready;
}

/** Wo gelbe Pfeile stehen: am Anfang an Lagern mit Ware, danach an den Lagern der anderen Plätze. Passt das Gleis, nirgends. */
export function arrowsAt(works: Works, plan: Plan): StoreRef[] {
  const from = plan.from;
  if (from && plan.to && plan.to.area !== from.area) return [];
  return works.stores().map((s) => s.ref).filter((ref) => (from && works.waresAt(from).length > 0 ? ref.area !== from.area : works.waresAt(ref).length > 0));
}
