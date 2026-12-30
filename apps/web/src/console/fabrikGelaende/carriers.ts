/*
 * Wo die Träger, Esel und Ochsenwagen der Linien gerade sind (#2577, Verkehr T4). Nur fürs Bild und nur gelesen: Alles folgt aus
 * den Fahrten im Kern (Abfahrts- und Ankunftstakt), darum zeigen alle Geräte einer Gruppe dasselbe. Rein, ohne three und DOM.
 */
import { VEHICLE_LOADS, type TrainMessage } from '@brett-und-blatt/fabrik';
import type { LineVehicle, Works } from '@brett-und-blatt/fabrik-gelaende/works';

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
}

/** Abstand vom Mittelpunkt der Lager, an dem die Wege beginnen und enden. */
export const MARGIN = 2.8;
/** Hin und zurück geht jeder rechts, so laufen sie nicht durcheinander hindurch. */
const RIGHT = 0.6;

const TRAIN = VEHICLE_LOADS.findIndex((v) => v.key === 'train') + 1;
const drawn = (vehicle: number): LineVehicle => {
  const key = VEHICLE_LOADS[vehicle - 1]?.key;
  return key === 'porter' || key === 'ox-cart' ? key : 'donkey';
};

/** Alle Fahrzeuge aller Linien zum Takt `tick` (mit Nachkommastellen): zuerst die fahrenden, dann die wartenden. */
export function carriersOf(works: Works, tick: number): Carrier[] {
  const moving: Carrier[] = [];
  const standing: Carrier[] = [];
  const messages: TrainMessage[] = works.factory.sites.flatMap((s) => [...s.inbox, ...s.outbox, ...s.waiting]);
  messages.sort((a, b) => a.depart - b.depart);
  // Gezählt wie die Pfeile am Boden (`coursesOf`), damit jeder neben seiner Linie geht.
  let lane = 0;
  works.hills.forEach((hill, area) => {
    for (const route of hill.site.routes.values()) {
      // Züge fahren auf ihrer eigenen Bahn (`bahn/`), nicht neben der Linie.
      if (route.from === undefined || !works.store({ area, id: route.from }) || route.vehicle === TRAIN) continue;
      const goal = works.hills.findIndex((h) => h.site.id === route.to);
      if (goal < 0) continue;
      const beside = !route.closed && route.stop !== undefined && works.store({ area: goal, id: route.stop }) ? (lane++ % 4) * 1.1 : 0;
      const vehicle = drawn(route.vehicle ?? 0);
      /** Stelle `s` Meter nach dem Start, `side` Meter rechts der Linie (in Richtung Ziel). */
      const path = (stop: number | undefined) => {
        if (stop === undefined || !works.store({ area: goal, id: stop })) return null;
        const [a, b] = [works.centre({ area, id: route.from! }), works.centre({ area: goal, id: stop })];
        const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [dx, dz] = [(b.x - a.x) / length, (b.z - a.z) / length];
        const margin = Math.min(MARGIN, length / 4);
        return {
          run: length - 2 * margin,
          heading: Math.atan2(-dz, dx),
          at: (s: number, side: number) => ({ x: a.x + dx * (margin + s) - dz * (beside + side), z: a.z + dz * (margin + s) + dx * (beside + side) }),
        };
      };
      /** Wartende stehen neben dem Lager, je vier in einer Reihe. */
      const queue = (n: number) => ({ back: Math.floor(n / 4) * 1.8, side: RIGHT + 0.6 + (n % 4) * 1.1 });
      let arrived = 0;
      for (const m of messages) {
        if (m.owner !== hill.site.id || m.route !== route.id) continue;
        const p = path(m.stop);
        if (!p) continue;
        if (m.kind === 'cargo' && tick >= m.arrive) {
          const q = queue(arrived++);
          standing.push({ vehicle, ...p.at(p.run - q.back, q.side), heading: p.heading, ware: m.ware, walking: false, way: 0 });
          continue;
        }
        const done = Math.max(0, Math.min(1, (tick - m.depart) / Math.max(1, m.arrive - m.depart))) * p.run;
        const out = m.kind === 'cargo';
        moving.push({
          vehicle, ...p.at(out ? done : p.run - done, out ? RIGHT : -RIGHT),
          heading: out ? p.heading : p.heading + Math.PI, ware: out ? m.ware : -1, walking: true, way: done,
        });
      }
      const home = route.closed ? null : path(route.stop);
      if (!home) continue;
      for (let n = 0; n < route.docked; n++) {
        const q = queue(n);
        standing.push({ vehicle, ...home.at(q.back, -q.side), heading: home.heading, ware: -1, walking: false, way: 0 });
      }
    }
  });
  return [...moving, ...standing];
}
