import { DEFAULT_FIGURE, figureFromSeed, type FigureSpec } from '@brett-und-blatt/engine';
import { AvatarRig3D, type AvatarPoseRefState, type MeshHostTransport } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  createIslandGuests,
  refreshIslandGuests,
  stepIslandGuests,
  type IslandGuests,
} from '../gaeste';
import type { Brezel3dNetEvent, Brezel3dNetSnapshot, GuestPoseTuple } from '../net';
import type { PlacedBuilding } from '../village';

/*
 * Dorfgäste (#2110) auf der Insel: Die Raumleitung (oder wer allein spielt) rechnet Wandern, Folgen und Ausweichen
 * und schickt fünfmal je Sekunde die Posen; alle anderen zeichnen nur und gleichen die Bewegung an.
 */

const SEND_INTERVAL = 0.2;
const GUEST_COUNT = 3;
const GROUND_Y = 0.2;

interface GuestsLayerProps {
  items: readonly PlacedBuilding[];
  transportRef: RefObject<MeshHostTransport<Brezel3dNetEvent, Brezel3dNetSnapshot> | null>;
  /** Mit Raumverbindung rechnet nur die Leitung; ohne Raum rechnet das eigene Gerät. */
  online: boolean;
  /** Eigene Pose (Inselkoordinaten) und die der Mitspieler. */
  playerPoseRef: RefObject<AvatarPoseRefState>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  remoteIds: readonly string[];
  /** Vom Netz geschriebene Posen der Leitung. */
  netPosesRef: RefObject<readonly GuestPoseTuple[] | null>;
  seed: string;
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

export function GuestsLayer({ items, transportRef, online, playerPoseRef, getRemotePoseRef, remoteIds, netPosesRef, seed }: GuestsLayerProps) {
  const randRef = useRef<() => number>(lcg(1));
  const guestsRef = useRef<IslandGuests | null>(null);
  const poseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const sendClock = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const ids = useMemo(() => Array.from({ length: GUEST_COUNT }, (_, i) => `gast-${i + 1}`), []);
  const specs = useMemo<FigureSpec[]>(() => ids.map((id, i) => figureFromSeed(`${seed}:gast${i}`) ?? DEFAULT_FIGURE), [ids, seed]);

  const refFor = (id: string): RefObject<AvatarPoseRefState> => {
    let r = poseRefs.current.get(id);
    if (!r) {
      r = { current: { pos: [0, GROUND_Y, 0], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
      poseRefs.current.set(id, r);
    }
    return r;
  };

  useEffect(() => {
    randRef.current = lcg(Array.from(seed).reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7));
    guestsRef.current = null;
  }, [seed]);

  useEffect(() => {
    const g = guestsRef.current;
    if (g) refreshIslandGuests(g, items);
  }, [items]);

  useFrame((_, rawDt) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    const transport = transportRef.current;
    const simulate = !online || Boolean(transport?.isHost);
    if (simulate) {
      if (!guestsRef.current) guestsRef.current = createIslandGuests(itemsRef.current, GUEST_COUNT, randRef.current);
      const guests = guestsRef.current;
      const players: [number, number, number][] = [[...playerPoseRef.current.pos] as [number, number, number]];
      for (const id of remoteIds) players.push([...getRemotePoseRef(id).current.pos] as [number, number, number]);
      const poses = stepIslandGuests(guests, dt, randRef.current, players, players[0] ?? null);
      const tuples: GuestPoseTuple[] = [];
      for (const p of poses) {
        const ref = refFor(p.id);
        ref.current = {
          pos: [p.pos[0], GROUND_Y, p.pos[2]],
          vel: [0, 0, 0],
          yaw: p.yaw,
          grounded: true,
          action: null,
          clip: p.moving ? 'gehen' : 'stehen',
        };
        tuples.push([p.id, Math.round(p.pos[0] * 100) / 100, Math.round(p.pos[2] * 100) / 100, Math.round(p.yaw * 100) / 100, p.moving ? 1 : 0]);
      }
      sendClock.current += dt;
      if (transport && transport.isHost && sendClock.current >= SEND_INTERVAL) {
        sendClock.current = 0;
        transport.sendEvent({ type: 'guests', by: transport.localMemberId, poses: tuples });
      }
      return;
    }
    // Nicht-Leitung: Posen der Leitung übernehmen und glätten.
    const net = netPosesRef.current;
    if (!net) return;
    const a = Math.min(1, dt * 10);
    for (const [id, x, z, yaw, moving] of net) {
      const ref = refFor(id);
      const cur = ref.current;
      const first = cur.pos[0] === 0 && cur.pos[2] === 0;
      const nx = first ? x : cur.pos[0] + (x - cur.pos[0]) * a;
      const nz = first ? z : cur.pos[2] + (z - cur.pos[2]) * a;
      ref.current = { ...cur, pos: [nx, GROUND_Y, nz], yaw, clip: moving ? 'gehen' : 'stehen' };
    }
  });

  return (
    <>
      {ids.map((id, i) => (
        <AvatarRig3D key={id} spec={specs[i]!} poseRef={refFor(id)} quality="einfach" showPet={false} outline={false} seed={i + 101} />
      ))}
    </>
  );
}
