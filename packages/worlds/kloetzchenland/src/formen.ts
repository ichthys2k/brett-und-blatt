import {
  BLOCK_AIR,
  BLOCK_WERKBANK,
  BLOCK_BRENNOFEN,
  BLOCK_BACKOFEN,
  META_OPEN,
  META_TOP,
  isContainerBlock,
  isSignBlock,
  isUsableBlock,
  metaOpen,
  metaTop,
  neighborQueryAt,
  placementMeta,
  shapeCollisionBoxes,
  shapeOf,
  type VoxelBlockQuery,
} from '@brett-und-blatt/welt3d/light';
import { nextSchildMeta, schildLabel } from './schilder';

/*
 * Blockformen im Klötzchenland (Welten-Ausbau 3.C, #1843): Setzen mit Ausrichtung, Benutzen (Tür, Zauntor, Falltür auf
 * und zu) und Abbauen der zweiteiligen Tür. Reine Logik ohne three, React und DOM; die Bühne setzt die Zellen nur.
 * Kinderregel: Eine Tür klemmt niemanden ein – steht jemand im Weg, bleibt sie offen.
 *
 * Schalter (Leitplanke „Schalter zuerst“): Baukasten und Bastelbuch zeigen die Formblöcke seit 19.12.2026 standardmäßig; aus mit `?formen=0` oder
 * gespeichert `0` unter `brett-und-blatt:formen`. Formblöcke, die schon in einer Welt stehen, zeigt und bedient jedes Gerät.
 */

export const FORMEN_SWITCH_KEY = 'brett-und-blatt:formen';

export function formenEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('formen');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** Fundstücke der Formblöcke (für den Schalter). */
export const FORM_ITEM_KEYS: readonly string[] = [
  'halbstufe-planken',
  'treppe-planken',
  'halbstufe-pflaster',
  'treppe-pflaster',
  'halbstufe-dunkelholz',
  'treppe-dunkelholz',
  'halbstufe-backstein',
  'treppe-backstein',
  'zaun-holz',
  'zauntor-holz',
  'tuer-holz',
  'falltuer-holz',
  'kiste',
];

export function isFormItem(key: string): boolean {
  return FORM_ITEM_KEYS.includes(key);
}

/** Was die Rechnung von der Welt braucht (erfüllt `VoxelWorldGrid`). */
export interface FormWorld {
  getBlock(x: number, y: number, z: number): number;
  getMeta(x: number, y: number, z: number): number;
  isInsideWorld(x: number, y: number, z: number): boolean;
}

export interface FormCell {
  x: number;
  y: number;
  z: number;
  block: number;
  meta: number;
}

export type FormPlan = { ok: true; cells: FormCell[] } | { ok: false; reason: string };

/** Maße der Spielfigur (wie `VOXEL_MOTION_CONFIG`, `BODY_HEIGHT`). */
const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.65;

export const FORM_NOTICE_DOOR_ROOM = 'Für eine Tür braucht es zwei Blöcke Platz übereinander.';
export const FORM_NOTICE_BLOCKED = 'Da steht jemand – die Tür bleibt offen.';

function queryOf(world: FormWorld): VoxelBlockQuery {
  const q = ((x: number, y: number, z: number) => world.getBlock(x, y, z)) as VoxelBlockQuery;
  q.meta = (x, y, z) => world.getMeta(x, y, z);
  return q;
}

/**
 * Zellen zum Setzen eines Blocks an `cell`: Formblöcke bekommen ihren Zustand aus Blick und Trefferstelle (`placementMeta`),
 * eine Tür belegt zwei Zellen (untere und obere Hälfte). Ganze Würfel bleiben eine Zelle mit Zustand 0.
 */
export function planPlacement(
  world: FormWorld,
  cell: readonly [number, number, number],
  blockId: number,
  yaw: number,
  hit?: { normal: readonly [number, number, number]; point: readonly [number, number, number] } | null,
): FormPlan {
  const [x, y, z] = cell;
  const shape = shapeOf(blockId);
  const meta = placementMeta(shape, yaw, hit);
  if (shape !== 'door') return { ok: true, cells: [{ x, y, z, block: blockId, meta }] };
  if (!world.isInsideWorld(x, y + 1, z) || world.getBlock(x, y + 1, z) !== BLOCK_AIR) return { ok: false, reason: FORM_NOTICE_DOOR_ROOM };
  return {
    ok: true,
    cells: [
      { x, y, z, block: blockId, meta },
      { x, y: y + 1, z, block: blockId, meta: meta | META_TOP },
    ],
  };
}

/** Die andere Hälfte einer Tür (oder `null`). */
export function doorPartner(world: FormWorld, x: number, y: number, z: number): [number, number, number] | null {
  const id = world.getBlock(x, y, z);
  if (shapeOf(id) !== 'door') return null;
  const py = metaTop(world.getMeta(x, y, z)) ? y - 1 : y + 1;
  return world.getBlock(x, py, z) === id ? [x, py, z] : null;
}

/** Zellen, die beim Abbauen mitgehen: die zweite Türhälfte wird Luft (ein Fund für die ganze Tür). */
export function planBreakExtras(world: FormWorld, x: number, y: number, z: number): FormCell[] {
  const partner = doorPartner(world, x, y, z);
  return partner ? [{ x: partner[0], y: partner[1], z: partner[2], block: BLOCK_AIR, meta: 0 }] : [];
}

function bodyOverlaps(
  feet: readonly [number, number, number],
  box: readonly [number, number, number, number, number, number],
): boolean {
  const e = 1e-4;
  return (
    feet[0] + BODY_RADIUS - e > box[0] &&
    feet[0] - BODY_RADIUS + e < box[3] &&
    feet[1] + BODY_HEIGHT - e > box[1] &&
    feet[1] + e < box[4] &&
    feet[2] + BODY_RADIUS - e > box[2] &&
    feet[2] - BODY_RADIUS + e < box[5]
  );
}

/**
 * Benutzen eines Blocks (Tür, Zauntor, Falltür): schaltet „offen“ um, bei der Tür beide Hälften. Beim Schließen prüft es die
 * Figuren in `bodies` (Fußpunkte): ragt eine in die neue Hülle, bleibt alles offen (`FORM_NOTICE_BLOCKED`).
 */
export function planUse(world: FormWorld, x: number, y: number, z: number, bodies: readonly (readonly [number, number, number])[] = []): FormPlan | null {
  const id = world.getBlock(x, y, z);
  // Schild (3.W2): „Benutzen“ schaltet zum nächsten Textbaustein aus der festen Liste weiter (`schilder.ts`).
  if (isSignBlock(id)) return { ok: true, cells: [{ x, y, z, block: id, meta: nextSchildMeta(world.getMeta(x, y, z)) }] };
  if (!isUsableBlock(id)) return null;
  const cells: [number, number, number][] = [[x, y, z]];
  const partner = doorPartner(world, x, y, z);
  if (partner) cells.push(partner);
  const opening = !metaOpen(world.getMeta(x, y, z));
  const out: FormCell[] = cells.map(([cx, cy, cz]) => {
    const meta = world.getMeta(cx, cy, cz);
    return { x: cx, y: cy, z: cz, block: id, meta: opening ? meta | META_OPEN : meta & ~META_OPEN };
  });
  if (!opening) {
    const q = queryOf(world);
    const shape = shapeOf(id);
    for (const c of out) {
      for (const b of shapeCollisionBoxes(shape, c.meta, neighborQueryAt(q, c.x, c.y, c.z))) {
        const box = [c.x + b.min[0], c.y + b.min[1], c.z + b.min[2], c.x + b.max[0], c.y + b.max[1], c.z + b.max[2]] as const;
        if (bodies.some((feet) => bodyOverlaps(feet, box))) return { ok: false, reason: FORM_NOTICE_BLOCKED };
      }
    }
  }
  return { ok: true, cells: out };
}

/** Kurzer Text fürs Ereignisband beim Blick auf einen benutzbaren Block. */
export function operateLabel(world: FormWorld, x: number, y: number, z: number): string | null {
  const id = world.getBlock(x, y, z);
  if (isContainerBlock(id)) return 'Kiste: öffnen';
  if (id === BLOCK_WERKBANK) return 'Werkbank: basteln';
  if (id === BLOCK_BRENNOFEN) return 'Brennofen: öffnen';
  if (id === BLOCK_BACKOFEN) return 'Backofen: öffnen';
  if (isSignBlock(id)) return schildLabel(world.getMeta(x, y, z));
  if (!isUsableBlock(id)) return null;
  const open = metaOpen(world.getMeta(x, y, z));
  const shape = shapeOf(id);
  const what = shape === 'door' ? 'Tür' : shape === 'gate' ? 'Zauntor' : 'Falltür';
  return `${what}: ${open ? 'schließen' : 'öffnen'}`;
}
