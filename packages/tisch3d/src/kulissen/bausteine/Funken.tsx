/**
 * Spiel-Reaktionen für Kulissen (#1482, allgemein seit #1498): goldener Funkenstoß, wenn ein Stein
 * gekrönt wird, und Staubstoß, wenn Steine vom Brett verschwinden (Schlagen). Gilt für jedes Brett
 * (`grid` und `points`), nicht nur für Dame; respektiert `prefers-reduced-motion`.
 */
import { isPiece, type TableSpec } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Matrix4, Object3D, type InstancedMesh } from 'three';
import { BOARD_TOP, spotPosition, zoneOf, type Vec3 } from '../../layout';
import { reducedMotion } from './licht';

/** Steine auf den Brettern: Kennung → Lage und Krone. */
export type BoardPieces = Map<string, { pos: Vec3; crowned: boolean }>;

/** Liest die Steine auf allen Brettern (Raster und Punktbretter) einer Tischbeschreibung. */
export function boardPieces(spec: TableSpec): BoardPieces {
  const out: BoardPieces = new Map();
  for (const o of spec.objects) {
    if (!isPiece(o)) continue;
    const zone = zoneOf(spec.zones, o.spot);
    if (!zone || (zone.kind !== 'grid' && zone.kind !== 'points')) continue;
    const p = spotPosition(zone, o.spot.at);
    out.set(o.id, { pos: [p[0], BOARD_TOP, p[2]], crowned: Boolean(o.crowned) });
  }
  return out;
}

/**
 * Vergleicht zwei Brettstände: neue gekrönte Steine geben Funken; sind weniger Steine auf dem Brett,
 * gibt es Staub an den frei gewordenen Stellen (höchstens 4).
 */
export function detectBursts(prev: BoardPieces, next: BoardPieces): { kind: 'crown' | 'capture'; at: Vec3 }[] {
  const out: { kind: 'crown' | 'capture'; at: Vec3 }[] = [];
  for (const [id, info] of next) if (info.crowned && !prev.has(id)) out.push({ kind: 'crown', at: info.pos });
  if (next.size < prev.size) {
    const occupied = new Set([...next.values()].map((v) => `${v.pos[0].toFixed(4)},${v.pos[2].toFixed(4)}`));
    let dust = 0;
    for (const [id, info] of prev) {
      if (next.has(id) || occupied.has(`${info.pos[0].toFixed(4)},${info.pos[2].toFixed(4)}`)) continue;
      out.push({ kind: 'capture', at: info.pos });
      if (++dust >= 4) break;
    }
  }
  return out;
}

interface BurstEvent {
  id: string;
  at: Vec3;
  kind: 'crown' | 'capture';
  bornAt: number;
}

function ArenaBurst({ burst, onDone }: { burst: BurstEvent; onDone: (id: string) => void }) {
  const instRef = useRef<InstancedMesh>(null);
  const doneRef = useRef(false);
  const count = burst.kind === 'crown' ? 18 : 10;
  const mat = useMemo(() => new Matrix4(), []);
  const dummy = useMemo(() => new Object3D(), []);
  const dirs = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return {
          dx: Math.cos(a) * (burst.kind === 'crown' ? 0.045 : 0.032),
          dz: Math.sin(a) * (burst.kind === 'crown' ? 0.045 : 0.032),
          vy: burst.kind === 'crown' ? 0.095 + (i % 3) * 0.025 : 0.045 + (i % 2) * 0.018,
        };
      }),
    [burst.kind, count],
  );
  const durationMs = burst.kind === 'crown' ? 950 : 520;

  useFrame(() => {
    if (doneRef.current) return;
    const inst = instRef.current;
    if (!inst) return;
    const elapsed = performance.now() - burst.bornAt;
    if (elapsed >= durationMs) {
      doneRef.current = true;
      onDone(burst.id);
      return;
    }
    const k = elapsed / durationMs;
    const fade = Math.max(0, 1 - k);
    for (let i = 0; i < count; i++) {
      const d = dirs[i]!;
      dummy.position.set(
        burst.at[0] + d.dx * k,
        burst.at[1] + 0.015 + d.vy * k - 0.06 * k * k,
        burst.at[2] + d.dz * k,
      );
      dummy.scale.setScalar((burst.kind === 'crown' ? 0.0055 : 0.0042) * fade);
      dummy.updateMatrix();
      mat.copy(dummy.matrix);
      inst.setMatrixAt(i, mat);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color={burst.kind === 'crown' ? '#ffe078' : '#d6c3a5'} transparent opacity={0.9} toneMapped={false} />
    </instancedMesh>
  );
}
/** Zeigt Funken und Staub zu den Änderungen der Tischbeschreibung (Koordinaten wie der Tisch). */
export function TableBursts({ spec }: { spec?: TableSpec }) {
  const [bursts, setBursts] = useState<BurstEvent[]>([]);
  const prev = useRef<BoardPieces | null>(null);
  useEffect(() => {
    if (!spec) return;
    const next = boardPieces(spec);
    if (prev.current !== null && !reducedMotion()) {
      const now = performance.now();
      const added = detectBursts(prev.current, next).map((b, i) => ({ ...b, id: `${b.kind}-${now}-${i}`, bornAt: now }));
      if (added.length > 0) setBursts((cur) => [...cur, ...added]);
    }
    prev.current = next;
  }, [spec]);
  return (
    <>
      {bursts.map((b) => (
        <ArenaBurst key={b.id} burst={b} onDone={(id) => setBursts((cur) => cur.filter((x) => x.id !== id))} />
      ))}
    </>
  );
}
