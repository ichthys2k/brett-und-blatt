/**
 * Feste Kollisionskörper aus Tischmaßen und einer `TableSpec` (ohne three.js / ohne Rapier).
 * Dient sowohl der Web-3D-Ansicht (`PhysicsTable`) als auch als gemeinsamer Typ für `apps/xr`.
 */
import type { TableSpec } from '@brett-und-blatt/engine';

export type Vec3 = [number, number, number];

export type ColliderSpec =
  | { kind: 'cuboid'; id: string; position: Vec3; half: Vec3; yaw?: number }
  | { kind: 'cylinder'; id: string; position: Vec3; halfHeight: number; radius: number };

export interface TableBoundsOptions {
  /** Radius der runden Tischplatte (m), Standard 0.62 wie in `Table3D`. */
  radius?: number;
  /** Oberkante der Tischplatte (y, m), Standard 0. */
  topY?: number;
  /** Dicke des Tisch-Colliders nach unten (m), Standard 0.04 gegen Durchtunneln. */
  thickness?: number;
  /** Höhe eines unsichtbaren Tischrands (m), Standard 0.024; 0 = kein Rand. */
  rimHeight?: number;
  /** Anzahl Segmente für den runden Tischrand, Standard 16. */
  rimSegments?: number;
  /** Optionaler Fangboden unter dem Tisch (y, m), Standard -0.74; `null` = keiner. */
  floorY?: number | null;
}

const RACK_Z = -0.05;
const RACK_BASE = 0.03;

/**
 * Leitet feste Körper für Tischplatte, optionalen Tischrand, Fangboden sowie Spielbretter, Gestelle
 * und Schalen aus einer `TableSpec` ab.
 */
export function tableColliders(spec?: TableSpec | null, options: TableBoundsOptions = {}): ColliderSpec[] {
  const radius = Math.max(0.1, options.radius ?? 0.62);
  const topY = options.topY ?? 0;
  const thickness = Math.max(0.01, options.thickness ?? 0.04);
  const rimHeight = Math.max(0, options.rimHeight ?? 0.024);
  const rimSegments = Math.max(4, Math.round(options.rimSegments ?? 16));
  const floorY = options.floorY === undefined ? -0.74 : options.floorY;

  const out: ColliderSpec[] = [
    {
      kind: 'cylinder',
      id: 'tisch-platte',
      position: [0, topY - thickness / 2, 0],
      halfHeight: thickness / 2,
      radius,
    },
  ];

  if (rimHeight > 0) {
    const rimThickness = 0.016;
    const rimRadius = radius + rimThickness / 2;
    const segLength = 2 * radius * Math.tan(Math.PI / rimSegments) + 0.01;
    const y = topY + rimHeight / 2;
    for (let i = 0; i < rimSegments; i += 1) {
      const a = (i / rimSegments) * Math.PI * 2;
      out.push({
        kind: 'cuboid',
        id: `tisch-rand-${i}`,
        position: [Math.sin(a) * rimRadius, y, Math.cos(a) * rimRadius],
        half: [segLength / 2, rimHeight / 2, rimThickness / 2],
        yaw: a,
      });
    }
  }

  if (floorY !== null) {
    out.push({
      kind: 'cuboid',
      id: 'fangboden',
      position: [0, floorY - 0.05, 0],
      half: [2.5, 0.05, 2.5],
    });
  }

  if (!spec) return out;

  const seen = new Set(out.map((c) => c.id));
  const pushUnique = (c: ColliderSpec) => {
    let id = c.id;
    let n = 1;
    while (seen.has(id)) {
      n += 1;
      id = `${c.id}-${n}`;
    }
    seen.add(id);
    out.push({ ...c, id });
  };

  for (const zone of spec.zones) {
    if (zone.kind === 'grid') {
      if (zone.plate[0] > 0 && zone.plate[1] > 0) {
        pushUnique({
          kind: 'cuboid',
          id: `zone-${zone.id}-platte`,
          position: [zone.at?.[0] ?? 0, topY + 0.008, zone.at?.[1] ?? 0],
          half: [Math.max(0.004, zone.plate[0] / 2), 0.008, Math.max(0.004, zone.plate[1] / 2)],
        });
      }
    } else if (zone.kind === 'points') {
      if (zone.plate[0] > 0 && zone.plate[1] > 0) {
        if (zone.shape === 'round' || zone.shape === 'hex') {
          pushUnique({
            kind: 'cylinder',
            id: `zone-${zone.id}-platte`,
            position: [0, topY + 0.008, 0],
            halfHeight: 0.008,
            radius: Math.max(0.004, zone.plate[0] / 2),
          });
        } else {
          pushUnique({
            kind: 'cuboid',
            id: `zone-${zone.id}-platte`,
            position: [0, topY + 0.008, 0],
            half: [Math.max(0.004, zone.plate[0] / 2), 0.008, Math.max(0.004, zone.plate[1] / 2)],
          });
        }
      }
    } else if (zone.kind === 'rack') {
      const width = zone.cols * zone.cell;
      const height = zone.rows * zone.cell;
      pushUnique({
        kind: 'cuboid',
        id: `zone-${zone.id}-sockel`,
        position: [0, topY + 0.015, RACK_Z],
        half: [Math.max(0.004, (width + 0.08) / 2), 0.015, 0.04],
      });
      pushUnique({
        kind: 'cuboid',
        id: `zone-${zone.id}-wand`,
        position: [0, topY + RACK_BASE + height / 2, RACK_Z - 0.012],
        half: [Math.max(0.004, (width + 0.03) / 2), Math.max(0.004, (height + 0.03) / 2), 0.004],
      });
    } else if (zone.kind === 'supply') {
      if (zone.style === 'bowl') {
        pushUnique({
          kind: 'cylinder',
          id: `zone-${zone.id}-schale`,
          position: [zone.at[0], topY + 0.02, zone.at[1]],
          halfHeight: 0.006,
          radius: 0.04,
        });
      } else if (zone.style === 'lid') {
        pushUnique({
          kind: 'cylinder',
          id: `zone-${zone.id}-deckel`,
          position: [zone.at[0], topY + 0.006, zone.at[1]],
          halfHeight: 0.006,
          radius: 0.07,
        });
      }
    }
  }

  return out;
}
