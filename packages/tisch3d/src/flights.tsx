/**
 * Kartenflüge auf dem 3D-Tisch (Etappe 1 „Übergänge“): Der Bewegungsplan der Engine sagt, was von wo nach wo
 * fliegt; hier wird daraus eine Karte im Bogen. Das Ziel bleibt leer, bis die Karte gelandet ist.
 */
import { planCardMotion, spotKey, type CardFlight, type GameEvent, type Spot, type TableSpec } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useCallback, useRef, useState } from 'react';
import { Euler, Quaternion, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { CardMesh, HAND_RADIUS, aroundTable, cardSpotPosition, seatAngle, trickSlot } from './cards';
import type { Vec3 } from './layout';

interface Pose {
  position: Vec3;
  /** Quaternion [x, y, z, w]. */
  rotation: [number, number, number, number];
}

export interface ActiveFlight extends CardFlight {
  key: string;
  start: Pose;
  end: Pose;
}

/** Neigung der aufgestellten Handkarten, wie in `fanSlot`. */
const HAND_TILT = 0.9;
/** Höhe des Bogens (m). */
const ARC = 0.07;
/** So lange breitet sich der Lichtring einer Sonderkarte aus (ms). */
const BURST_MS = 500;

const quat = (tilt: number, yaw: number, roll = 0) => new Quaternion().setFromEuler(new Euler(tilt, yaw, roll, 'YXZ')).toArray() as Pose['rotation'];

/** Lage und Drehung einer Stelle; die Zone stammt aus `spec` (ein abgeräumter Stich steht nur noch im alten). */
function pose(spot: Spot, spec: TableSpec, other: TableSpec, seat: number | undefined, passive: boolean): Pose | null {
  const own = spec.zones.some((z) => z.id === spot.zone) ? spec : other;
  const zone = own.zones.find((z) => z.id === spot.zone);
  if (!zone) return null;
  const me = own.seating?.me ?? null;
  const count = own.seating?.count ?? 1;
  if (zone.kind === 'trick') {
    const card = own.objects.find((o) => o.kind === 'card' && o.spot.zone === spot.zone && o.spot.at === spot.at);
    const from = seat ?? (card && card.kind === 'card' ? card.from : undefined) ?? 0;
    return { position: trickSlot(own, from, spot.at), rotation: quat(0, seatAngle(from, me, count)) };
  }
  const position = cardSpotPosition(zone, spot.at, own);
  if (!position) return null;
  if (zone.kind === 'hand') return { position, rotation: quat(HAND_TILT, 0) };
  if (zone.kind === 'seat-hand') return { position, rotation: passive ? quat(0, 0) : quat(HAND_TILT, seatAngle(zone.seat, me, count)) };
  return { position, rotation: quat(0, 0) };
}

/** Mitte der Hand eines Platzes: dorthin wird ein Stich eingezogen. */
function handCenter(spot: Spot, spec: TableSpec): Pose | null {
  const zone = spec.zones.find((z) => z.id === spot.zone);
  if (!zone || (zone.kind !== 'hand' && zone.kind !== 'seat-hand')) return null;
  const me = spec.seating?.me ?? null;
  const count = spec.seating?.count ?? 1;
  const angle = zone.kind === 'seat-hand' ? seatAngle(zone.seat, me, count) : 0;
  return { position: aroundTable([0, 0.03, HAND_RADIUS], angle), rotation: quat(0, angle) };
}

function resolve(flight: CardFlight, key: string, prev: TableSpec, next: TableSpec, passive: boolean): ActiveFlight | null {
  const start = pose(flight.from, prev, next, flight.seat, passive);
  const end = flight.kind === 'collect' ? handCenter(flight.to, next) : pose(flight.to, next, prev, flight.seat, passive);
  if (!start || !end) return null;
  // Vom Stapel gezogene offene Karten drehen sich im Flug um.
  const fromStock = prev.zones.find((z) => z.id === flight.from.zone)?.kind === 'stock';
  const turned = fromStock && flight.face ? { ...start, rotation: quat(0, 0, Math.PI) } : start;
  return { ...flight, key, start: turned, end };
}

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Laufende Flüge zu einer Tischbeschreibung. Der Plan entsteht noch während des Zeichnens, damit die Karte nie
 * für ein Bild schon am Ziel liegt.
 */
export function useCardFlights(spec: TableSpec, events: readonly GameEvent[] | undefined, passive: boolean) {
  const [state, setState] = useState<{ spec: TableSpec; flights: ActiveFlight[]; n: number }>({ spec, flights: [], n: 0 });
  if (state.spec !== spec) {
    const planned = reducedMotion() ? [] : planCardMotion(state.spec, spec, events);
    const n = state.n + 1;
    const fresh = planned.flatMap((f, i) => resolve(f, `${n}-${i}`, state.spec, spec, passive) ?? []);
    // Eine Karte, die schon wieder weiterzieht, fliegt nur noch den neuen Weg.
    const moved = new Set(fresh.flatMap((f) => (f.card ? [f.card] : [])));
    const flights = fresh.length ? [...state.flights.filter((f) => !f.card || !moved.has(f.card)), ...fresh] : state.flights;
    setState({ spec, flights, n });
  }
  const done = useCallback((key: string) => setState((s) => ({ ...s, flights: s.flights.filter((f) => f.key !== key) })), []);
  /** Liegt die Karte dieser Stelle noch in der Luft? */
  const pending = (spot: Spot, card: string | undefined) => state.flights.some((f) => f.arrives && (card ? f.card === card : !f.card && spotKey(f.to) === spotKey(spot)));
  return { flights: state.flights, done, pending };
}

function Flight({ flight, onDone }: { flight: ActiveFlight; onDone: (key: string) => void }) {
  const group = useRef<Group>(null);
  const elapsed = useRef(0);
  const finished = useRef(false);
  const [from, to] = [useRef(new Quaternion().fromArray(flight.start.rotation)), useRef(new Quaternion().fromArray(flight.end.rotation))];
  const ring = useRef<Mesh>(null);
  const burst = flight.kind === 'play' && flight.face?.special ? BURST_MS : 0;
  useFrame((_, delta) => {
    const g = group.current;
    if (!g || finished.current) return;
    // Nach einem Ruckler oder Hintergrund-Tab springt die Karte nicht über den Flug hinweg.
    elapsed.current += Math.min(delta, 0.1) * 1000;
    const t = elapsed.current - flight.delayMs;
    g.visible = t >= 0 || !flight.hiddenBefore;
    const k = Math.min(1, Math.max(0, t / flight.durationMs));
    const ease = 1 - Math.pow(1 - k, 3);
    g.position.lerpVectors(new Vector3(...flight.start.position), new Vector3(...flight.end.position), ease);
    g.position.y += Math.sin(ease * Math.PI) * (flight.kind === 'hold' ? 0 : ARC);
    g.quaternion.slerpQuaternions(from.current, to.current, ease);
    g.scale.setScalar(flight.kind === 'collect' ? 1 - 0.4 * ease : 1);
    const r = ring.current;
    if (r) {
      const b = Math.min(1, Math.max(0, (t - flight.durationMs) / BURST_MS));
      r.visible = b > 0 && b < 1;
      r.scale.setScalar(1 + 2.2 * b);
      (r.material as MeshBasicMaterial).opacity = 0.8 * (1 - b);
    }
    if (t >= flight.durationMs + Math.max(flight.restMs ?? 0, burst)) {
      finished.current = true;
      onDone(flight.key);
    }
  });
  return (
    <>
      <group ref={group} position={flight.start.position} quaternion={flight.start.rotation} visible={!flight.hiddenBefore}>
        <CardMesh face={flight.face} position={[0, 0, 0]} />
      </group>
      {burst > 0 && (
        <mesh ref={ring} position={[flight.end.position[0], flight.end.position[1] + 0.004, flight.end.position[2]]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
          <ringGeometry args={[0.034, 0.042, 40]} />
          <meshBasicMaterial color="#ffd66b" transparent depthWrite={false} toneMapped={false} />
        </mesh>
      )}
    </>
  );
}

export function CardFlights({ flights, onDone }: { flights: readonly ActiveFlight[]; onDone: (key: string) => void }) {
  return flights.map((f) => <Flight key={f.key} flight={f} onDone={onDone} />);
}
