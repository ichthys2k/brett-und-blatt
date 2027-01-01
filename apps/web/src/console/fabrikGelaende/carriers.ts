/*
 * Wo die Träger, Esel und Ochsenwagen der Linien gerade sind (#2577, Verkehr T4). Nur fürs Bild und nur gelesen: Alles folgt aus
 * den Fahrten im Kern (Abfahrts- und Ankunftstakt), darum zeigen alle Geräte einer Gruppe dasselbe. Dazu die Träger der
 * Baustellen aus ihren Fuhren. Rein, ohne three und DOM.
 */
import { VEHICLE_LOADS, WARE, type TrainMessage, type WareKey } from '@brett-und-blatt/fabrik';
import type { StufeNr } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import type { LineVehicle, Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M, materialOf } from '@brett-und-blatt/gelaende';

export interface Carrier {
  vehicle: LineVehicle;
  /** Meter in der Welt. */
  x: number;
  z: number;
  /** Drehung um die Hochachse; 0 schaut nach +x. */
  heading: number;
  /** Geladene Ware, `-1` = leer. */
  ware: number;
  walking: boolean;
  /** Zurückgelegte Meter dieser Richtung, für den Schritt der Beine. */
  way: number;
  /** Meter über dem Boden, nur beim fliegenden Greif. */
  lift?: number;
  /** Holz treibt flussab als Floß. */
  raft?: true;
  /** Nur bei Arbeitern der Baustellen: ihre Stufe, danach richtet sich der Körper. */
  stufe?: StufeNr;
}

/** Abstand vom Mittelpunkt der Lager, an dem die Wege beginnen und enden. */
export const MARGIN = 2.8;
/** Hin und zurück geht jeder rechts, so laufen sie nicht durcheinander hindurch. */
const RIGHT = 0.6;
/** Höchste Flughöhe des Greifs in Metern. */
const FLIGHT = 14;

const TRAIN = VEHICLE_LOADS.findIndex((v) => v.key === 'train') + 1;
const drawn = (vehicle: number): LineVehicle => {
  const key = VEHICLE_LOADS[vehicle - 1]?.key;
  return key === 'porter' || key === 'ox-cart' || key === 'barge' || key === 'griffin' ? key : 'donkey';
};

/** Welche Figur ein Arbeiter der Baustellen bekommt. Die Tierart ist nur Darstellung. */
const FIGURE: Readonly<Record<StufeNr, LineVehicle>> = { 1: 'porter', 3: 'donkey', 4: 'donkey', 6: 'ox-cart' };

/** Wartende stehen Seite an Seite neben dem Baulager, je vier in einer Reihe. In Metern, der größte Karren ist 4,4 lang und 1,5 breit. */
const YARD = { first: 2.6, beside: 2.2, row: 5.6 };
/** Abstand zweier Wege, damit auch Karren aneinander vorbeikommen. */
const LANE = 1.7;

/** Träger und Lasttiere der Baustellen (`fuhren.ts`) und Geländeaufträge (`erdarbeit.ts`): unterwegs geradeaus, ohne Auftrag beim Baulager. */
function workers({ fuhrwerk, erdarbeit }: Works, tick: number, moving: Carrier[], standing: Carrier[]): void {
  if (!fuhrwerk) return;
  /** Jeder hat seinen Platz, auch wenn er unterwegs ist: So rückt niemand nach. */
  const spots = new Map<string, number>();
  for (const { id, stufe, heim, ort, fuhre } of erdarbeit?.arbeiter ?? fuhrwerk.arbeiter) {
    const vehicle = FIGURE[stufe];
    const key = `${heim.i},${heim.j}`;
    const n = spots.get(key) ?? 0;
    spots.set(key, n + 1);
    if (!fuhre && erdarbeit?.draussen(id)) {
      standing.push({ vehicle, stufe, x: ort.i * CELL_M, z: ort.j * CELL_M, heading: 0, ware: -1, walking: false, way: 0 });
      continue;
    }
    if (!fuhre) {
      standing.push({ vehicle, stufe, x: heim.i * CELL_M + Math.floor(n / 4) * YARD.row, z: heim.j * CELL_M + YARD.first + (n % 4) * YARD.beside, heading: 0, ware: -1, walking: false, way: 0 });
      continue;
    }
    const [dx, dz] = [(fuhre.zu.i - ort.i) * CELL_M, (fuhre.zu.j - ort.j) * CELL_M];
    const length = Math.hypot(dx, dz);
    const part = Math.max(0, Math.min(1, (tick - fuhre.ab) / Math.max(1, fuhre.an - fuhre.ab)));
    // Nebeneinander, damit zwei mit demselben Weg nicht ineinander laufen.
    const side = ((id % 4) - 1.5) * LANE;
    const [rx, rz] = length > 0 ? [-dz / length, dx / length] : [1, 0];
    const soil = erdarbeit?.traegt(id) ?? null;
    const order = fuhre.phase === 'bringen' ? fuhrwerk.auftraege.find((a) => a.id === fuhre.auftrag) : undefined;
    moving.push({
      vehicle, stufe, x: ort.i * CELL_M + dx * part + rx * side, z: ort.j * CELL_M + dz * part + rz * side, heading: Math.atan2(-dz, dx),
      ware: soil !== null ? WARE[(materialOf(soil).ware ?? 'soil') as WareKey] : order?.art === 'tragen' && 'ware' in order.last ? order.last.ware : -1, walking: length > 0 && part < 1, way: length * part,
    });
  }
}

/** Alle Fahrzeuge aller Linien und die Arbeiter der Baustellen zum Takt `tick` (mit Nachkommastellen): zuerst die fahrenden, dann die wartenden. */
export function carriersOf(works: Works, tick: number): Carrier[] {
  const moving: Carrier[] = [];
  const standing: Carrier[] = [];
  const messages: TrainMessage[] = works.factory.sites.flatMap((s) => [...s.inbox, ...s.outbox, ...s.waiting]);
  messages.sort((a, b) => a.depart - b.depart);
  // Gezählt wie die Pfeile am Boden (`coursesOf`), damit jeder neben seiner Linie geht.
  let lane = 0;
  works.hills.forEach((hill, area) => {
    for (const route of hill.site.routes.values()) {
      // Züge fahren auf ihrer eigenen Bahn (`bahn/`), nicht neben der Linie. Übergaben (`bandScene.ts`) sind keine Lager.
      if (route.from === undefined || !works.store({ area, id: route.from }) || route.vehicle === TRAIN) continue;
      const goal = works.hills.findIndex((h) => h.site.id === route.to);
      if (goal < 0) continue;
      const beside = !route.closed && route.stop !== undefined && works.store({ area: goal, id: route.stop }) ? (lane++ % 4) * 1.1 : 0;
      const vehicle = drawn(route.vehicle ?? 0);
      /** Stelle `s` Meter nach dem Start, `side` Meter rechts der Linie (in Richtung Ziel). */
      const path = (stop: number | undefined) => {
        if (stop === undefined || !works.store({ area: goal, id: stop })) return null;
        const [from, to] = [{ area, id: route.from! }, { area: goal, id: stop }];
        // Kähne fahren dem Fluss nach, alle anderen gerade von Lager zu Lager.
        const way = vehicle === 'barge' ? works.voyage(from, to) : null;
        const points = way?.points ?? [works.centre(from), works.centre(to)];
        const marks = [0];
        for (let i = 1; i < points.length; i++) marks.push(marks[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
        const length = marks[marks.length - 1]! || 1;
        const margin = Math.min(MARGIN, length / 4);
        /** Stück und Richtung an der Wegstelle `d`. */
        const part = (d: number) => {
          let i = 1;
          while (i < points.length - 1 && marks[i]! < d) i++;
          const [a, b] = [points[i - 1]!, points[i]!];
          const long = marks[i]! - marks[i - 1]! || 1;
          return { a, dx: (b.x - a.x) / long, dz: (b.z - a.z) / long, on: d - marks[i - 1]! };
        };
        return {
          run: length - 2 * margin,
          downstream: !!way && way.there < way.back,
          heading: (s: number): number => { const { dx, dz } = part(margin + s); return Math.atan2(-dz, dx); },
          at: (s: number, side: number) => {
            const { a, dx, dz, on } = part(margin + s);
            return { x: a.x + dx * on - dz * (beside + side), z: a.z + dz * on + dx * (beside + side) };
          },
        };
      };
      /** Wartende stehen neben dem Lager, je vier in einer Reihe. */
      // Greife brauchen für ihre Schwingen mehr Platz.
      const room = vehicle === 'griffin' ? 2.3 : 1;
      const queue = (n: number) => ({ back: Math.floor(n / 4) * 1.8 * room, side: RIGHT + 0.6 + (n % 4) * 1.1 * room });
      let arrived = 0;
      for (const m of messages) {
        if (m.owner !== hill.site.id || m.route !== route.id) continue;
        const p = path(m.stop);
        if (!p) continue;
        if (m.kind === 'cargo' && tick >= m.arrive) {
          const q = queue(arrived++);
          standing.push({ vehicle, ...p.at(p.run - q.back, q.side), heading: p.heading(p.run - q.back), ware: m.ware, walking: false, way: 0 });
          continue;
        }
        const done = Math.max(0, Math.min(1, (tick - m.depart) / Math.max(1, m.arrive - m.depart))) * p.run;
        const out = m.kind === 'cargo';
        moving.push({
          vehicle, ...p.at(out ? done : p.run - done, out ? RIGHT : -RIGHT),
          heading: out ? p.heading(done) : p.heading(p.run - done) + Math.PI, ware: out ? m.ware : -1, walking: true, way: done,
          // Der Greif steigt vom Horst auf, fliegt im Bogen und landet wieder.
          ...(vehicle === 'griffin' ? { lift: FLIGHT * Math.sin((Math.PI * done) / Math.max(1, p.run)) } : {}),
          ...(p.downstream && out && m.ware === WARE.wood ? { raft: true as const } : {}),
        });
      }
      const home = route.closed ? null : path(route.stop);
      if (!home) continue;
      for (let n = 0; n < route.docked; n++) {
        const q = queue(n);
        standing.push({ vehicle, ...home.at(q.back, -q.side), heading: home.heading(q.back), ware: -1, walking: false, way: 0 });
      }
    }
  });
  workers(works, tick, moving, standing);
  return [...moving, ...standing];
}
