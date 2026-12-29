import type { Pose } from '../types';
import { figureBlocks, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { AvatarRig3D, ComfortShade, WorldVrBridge, prefersReducedMotion, useWorldVrPresenting, useWorldVrWalk, type AvatarPoseRefState, type WorldVrStore, type WorldVrWalkApi } from '@brett-und-blatt/welt3d';
import { SNOWBALL, THROW_DT, decayVrPulse, rotateY, stepThrow, type VrLocomotionSettings } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Himmel } from '@brett-und-blatt/welt3d/himmel';
import { Niederschlag } from '@brett-und-blatt/welt3d/niederschlag';
import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';

import { SICHT } from '../gelaende';
import { inPart } from '../bau/teile';
import { Stand, carriedShade, type StandKind } from '../brille';
import { areaOf, boxesOf, ceilingAt, firstPart, floorAt, footOf, heightAt, treeAt, inArea, insideBox, isFlat, obstaclesNear, partsNear, slopeAt, treesNear, type Area, type MapSpec } from '../map';
import type { RosterEntry } from '../net';
import { BALL, LIFT, itemHeight, launchFrom } from '../sim';
import * as T from '../tuning';
import { Arena } from './Arena';
import { Schatten } from './Schatten';
import { SONNE, WEG, schneeAus } from './schatten';
import { Haufen } from './Haufen';
import { Voelkerfeld } from './Voelkerfeld';
import { VOELKER_ID, arena, voelkerwiese } from '../karten/arena';
import { Bauten } from './Bauten';
import { Funde, stickerCell } from './Funde';
import { isParcours } from '../bau/saetze';
import type { Building } from '../bau/orte';
import type { VrProps, VrRig } from './Brille';
import { forwardOf, type Controller } from './controller';
import { cutMaterial, type Cut } from './schnitt';
import { barOf, returnMarks } from './progress';
import { SEAT_HEIGHT, Schlitten, lieOn } from './Schlitten';
import { FLASH_SECONDS, PUFF_SECONDS, type ClientStore } from './store';
import { Terrain } from './Terrain';
import { Stadt } from './Stadt';
import { isMutschelbach } from '../karten/mutschelbach';
import { schattenKarte } from '@brett-und-blatt/welt3d/stoffe';
import { standflecken } from '@brett-und-blatt/welt3d/standschatten';
import { GrafikRegler, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';

const courseOnly = (b: Building): boolean => isParcours(b.kit);

/*
 * Die Winterkarte aus Grundkörpern: Gelände (`Terrain.tsx`), Häuserklötze mit Schneehaube, Orte mit Namensschild, Lagerfeuer, Funde nach
 * Seltenheit, Figuren, Bälle, Luftschiff, Sturmwand und eigene Verfolgerkamera. Keine Modelle oder Bilder aus Dateien.
 */

export const RARITY_COLORS = ['#8a96a3', '#3f9d55', '#2f6fd0', '#e08a1e'] as const;
const SQUAD_OWN = '#2f8f4f';
const SQUAD_OTHER = '#c2562f';
const MAX_ITEMS = 128;
/** Aufkleber-Instanzen: die Funde und dazu die liegenden Mützen. */
const MAX_STICKERS = MAX_ITEMS + 16;
const MAX_BALLS = 64;
const MAX_BOXES = 24;
const MAX_PUFFS = 160;
/** Punkte der Bahnvorschau: reichen für den längsten Flug, auch weit ins Tal hinunter. */
const AIM_DOTS = 90;

export interface SceneProps {
  map: MapSpec;
  store: ClientStore;
  controller: Controller;
  roster: readonly RosterEntry[];
  seed: string;
  own: FigureSpec;
}

const dummy = new THREE.Object3D();
const color = new THREE.Color();
const FORWARD = new THREE.Vector3(0, 0, 1);
const normal = new THREE.Vector3();

function place(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, ry = 0): void {
  dummy.position.set(x, y, z);
  dummy.scale.set(sx, sy, sz);
  dummy.rotation.set(0, ry, 0);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

function finish(mesh: THREE.InstancedMesh, count: number): void {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

const signs = new Map<string, THREE.CanvasTexture>();
/** Bild eines Schilds, je Text nur einmal (Dutzende Lagerfeuer teilen sich eines); die Zahl der Texte ist klein, deshalb bleiben sie liegen. */
function signTexture(text: string): THREE.CanvasTexture {
  let t = signs.get(text);
  if (t) return t;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = 'rgba(30, 45, 65, 0.82)';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#ffffff';
    g.font = 'bold 34px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 34, 244);
  }
  t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  signs.set(text, t);
  return t;
}

/** Namensschild als gemaltes Schild im Raum; weiter weg als `range` und näher als `from` Meter wird es nicht gezeichnet. */
function Label({ text, y, scale = 10, range, from = 0 }: { text: string; y: number; scale?: number; range: number; from?: number }) {
  const sprite = useRef<THREE.Sprite>(null);
  useFrame(({ camera }) => {
    const m = sprite.current;
    if (!m) return;
    const d2 = m.getWorldPosition(normal).distanceToSquared(camera.position);
    m.visible = d2 < range * range && d2 >= from * from;
  });
  const texture = useMemo(() => signTexture(text), [text]);
  return (
    <sprite ref={sprite} position={[0, y, 0]} scale={[scale, scale / 4, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

/** Flammen eines Lagerfeuers: Farbe, Höhe der Mitte, Radius und Höhe des Kegels. */
const FLAMES = [
  ['#ff8c2a', 1.1, 0.6, 1.6],
  ['#ffd54a', 0.9, 0.35, 1],
] as const;

/** Kästen, Orte und Lagerfeuer; gezeichnet wird nur, was im Ausschnitt der Runde oder nah daran liegt. */
const Fixed = memo(function Fixed({ map, area }: { map: MapSpec; area: Area }) {
  const flat = isFlat(map);
  const fires = useMemo(() => map.campfires.filter((c) => inArea(area, c, -500)), [map, area]);
  // In Mutschelbach sind die Kästen nur Kollision; zu sehen sind die Bausteine selbst (`Stadt.tsx`).
  const obstacles = useMemo(() => (isMutschelbach(map.id) ? [] : boxesOf(map).filter((b) => inArea(area, b, -250))), [map, area]);
  const near = (p: { x: number; z: number }): boolean => inArea(area, p, -500);
  const boxes = useRef<THREE.InstancedMesh>(null);
  const trees = useRef<THREE.InstancedMesh>(null);
  const pits = useRef<THREE.InstancedMesh>(null);
  const flames = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const out: [number, number, number][] = [];
    // Auf Karten mit Höhen steht der Wald an den Hängen (`Terrain.tsx`).
    if (map.relief) return out;
    const span = map.size - 20;
    for (let i = 0; out.length < 420 && i < 1500; i += 1) {
      const x = ((i * 0.754877666) % 1) * span - span / 2;
      const z = ((i * 0.569840291) % 1) * span - span / 2;
      if (map.places.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 8) || map.obstacles.some((b) => insideBox(b, x, z, 3))) continue;
      out.push([x, z, 0.7 + (i % 7) * 0.1]);
    }
    return out;
  }, [map]);
  useEffect(() => {
    const body = boxes.current!;
    obstacles.forEach((b, i) => {
      const y = heightAt(map, b.x, b.z);
      // Am Hang reicht der Sockel bis unter die tiefste Ecke, damit nichts schwebt.
      const foot = flat ? y : Math.min(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => heightAt(map, b.x + (sx * b.w) / 2, b.z + (sz * b.d) / 2)))) - 0.6;
      const tall = y + b.h - Math.min(y, foot);
      place(body, i, b.x, y + b.h - tall / 2, b.z, b.w, tall, b.d);
      color.set(b.h >= 3 ? (i % 3 === 0 ? '#a9664a' : i % 3 === 1 ? '#8c7a66' : '#7d8ea3') : '#c9a24b');
      body.setColorAt(i, color);
      // Die Schneehaube ist ein weiterer Kasten im selben Netz.
      place(body, obstacles.length + i, b.x, y + b.h + 0.18, b.z, b.w + 0.3, 0.36, b.d + 0.3);
      body.setColorAt(obstacles.length + i, color.set('#ffffff'));
    });
    finish(body, obstacles.length * 2);
    // Tannen sind nur Schmuck außerhalb der Orte; sie verdecken nichts in den Regeln, deshalb bleiben sie niedrig und schmal.
    spots.forEach(([x, z, s], i) => place(trees.current!, i, x, heightAt(map, x, z) + s, z, s * 0.5, s * 2, s * 0.5));
    finish(trees.current!, spots.length);
  }, [map, flat, obstacles, spots]);
  useEffect(() => {
    fires.forEach((c, n) => {
      const y = heightAt(map, c.x, c.z);
      place(pits.current!, n, c.x, y + 0.2, c.z);
      FLAMES.forEach(([tint, up, wide, tall], k) => {
        const i = n * FLAMES.length + k;
        place(flames.current!, i, c.x, y + up, c.z, wide, tall, wide);
        flames.current!.setColorAt(i, color.set(tint));
      });
    });
    finish(pits.current!, fires.length);
    finish(flames.current!, fires.length * FLAMES.length);
  }, [map, fires]);
  return (
    <>
      <instancedMesh ref={boxes} args={[undefined, undefined, obstacles.length * 2]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={trees} args={[undefined, undefined, 420]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 7]} />
        <meshLambertMaterial color="#4f7a68" />
      </instancedMesh>
      {map.places.filter(near).map((p, i) => (
        <group key={p.id} position={[p.x, heightAt(map, p.x, p.z), p.z]}>
          {flat && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
              <circleGeometry args={[p.r, 48]} />
              <meshBasicMaterial color={['#d9a066', '#7fb3d5', '#9fcf8e', '#c9a0dc'][i % 4]} transparent opacity={0.28} depthWrite={false} />
            </mesh>
          )}
          {/* Über den Dächern; wer schon am Ort ist, soll das Schild nicht vor der Nase haben. */}
          <Label text={p.name} y={map.sites ? 19 : 11} scale={18} range={600} from={map.sites ? 45 : 0} />
        </group>
      ))}
      <instancedMesh ref={pits} args={[undefined, undefined, Math.max(1, fires.length)]} frustumCulled={false}>
        <cylinderGeometry args={[1.1, 1.3, 0.4, 10]} />
        <meshLambertMaterial color="#6d6a66" />
      </instancedMesh>
      <instancedMesh ref={flames} args={[undefined, undefined, Math.max(1, fires.length * FLAMES.length)]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 8]} />
        <meshBasicMaterial userData={{ glut: 1.7 }} />
      </instancedMesh>
      {fires.map((c, i) => (
        <group key={i} position={[c.x, heightAt(map, c.x, c.z), c.z]}>
          <Label text="Lagerfeuer" y={3.4} scale={5} range={90} from={11} />
        </group>
      ))}
    </>
  );
});

/** Funde, Mützen, Bälle, Puffs, gebaute Wälle, Wolken, Ballons, Marken und Glöckchen: je ein fester Vorrat an Instanzen. */
function Things({ store, map }: { store: ClientStore; map: MapSpec }) {
  const items = useRef<THREE.InstancedMesh>(null);
  const balls = useRef<THREE.InstancedMesh>(null);
  const puffs = useRef<THREE.InstancedMesh>(null);
  const blocks = useRef<THREE.InstancedMesh>(null);
  const clouds = useRef<THREE.InstancedMesh>(null);
  const balloons = useRef<THREE.InstancedMesh>(null);
  const beams = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  useFrame(({ clock }) => {
    const view = store.view;
    if (!view) return;
    const t = clock.elapsedTime;
    let n = 0;
    let h = 0;
    let r = 0;
    const cells = items.current!.geometry.getAttribute('cell') as THREE.InstancedBufferAttribute;
    for (const item of view.items) {
      const cap = item.type === 'cap';
      if (stickerCell(item.type) < 0 || (cap ? h >= 16 : n - h >= MAX_ITEMS)) continue;
      const y = itemHeight(map, item);
      // Dicker Aufkleber, der sich dreht und leicht schwebt; aus der Ferne an Form und Farbe zu erkennen.
      place(items.current!, n, item.x, y + 0.85 + Math.sin(t * 2 + item.id) * 0.08, item.z, 1, 1, 1, t * 1.5 + item.id);
      cells.setX(n, stickerCell(item.type));
      n += 1;
      if (cap) {
        h += 1;
        continue;
      }
      // Seltenheit: ein Lichtring am Boden in der Seltenheitsfarbe.
      place(rings.current!, r, item.x, y + 0.09, item.z, 0.55 + item.rarity * 0.08, 1, 0.55 + item.rarity * 0.08);
      rings.current!.setColorAt(r++, color.set(RARITY_COLORS[item.rarity - 1]!));
    }
    cells.needsUpdate = true;
    for (const bell of view.bells) {
      if (r >= MAX_ITEMS + 8) break;
      const s = 1 + ((t * 2) % 3);
      place(rings.current!, r, bell.x, heightAt(map, bell.x, bell.z) + 0.3, bell.z, s, 1, s);
      rings.current!.setColorAt(r, color.set('#d4a017'));
      r += 1;
    }
    finish(items.current!, n);
    finish(rings.current!, r);

    const age = Math.min(0.2, (performance.now() - store.at) / 1000);
    let b = 0;
    for (const ball of view.balls) {
      if (b >= MAX_BALLS) break;
      place(balls.current!, b, ball.x + ball.vx * age, ball.y + ball.vy * age - 4.9 * age * age, ball.z + ball.vz * age, 0.17);
      balls.current!.setColorAt(b, color.set(ball.kind === 'ice' ? '#8fd8ff' : ball.kind === 'slush' ? '#9b8c78' : '#ffffff'));
      b += 1;
    }
    finish(balls.current!, b);
    let p = 0;
    for (const puff of store.puffs) {
      for (let k = 0; k < 5 && p < MAX_PUFFS; k += 1) {
        const a = (k / 5) * Math.PI * 2;
        const spread = 0.2 + puff.age * 1.8;
        place(puffs.current!, p++, puff.x + Math.cos(a) * spread, puff.y + 0.1 + puff.age * (k % 2 ? 0.8 : 0.3), puff.z + Math.sin(a) * spread, 0.2 * (1 - puff.age / PUFF_SECONDS) + 0.03);
      }
    }
    finish(puffs.current!, p);
    // Wälle und Pakete teilen sich ein Netz aus Kästen.
    let w = 0;
    for (const wall of view.walls) {
      if (w >= MAX_BOXES) break;
      place(blocks.current!, w, wall.x, footOf(map, wall) + wall.h / 2, wall.z, wall.w, wall.h, wall.d);
      blocks.current!.setColorAt(w++, color.set('#dcebf5'));
    }
    let c = 0;
    for (const cloud of view.clouds) if (c < 16) place(clouds.current!, c++, cloud.x, (cloud.y ?? heightAt(map, cloud.x, cloud.z)) + 1.5, cloud.z, T.CLOUD_RADIUS);
    finish(clouds.current!, c);
    let d = 0;
    for (const drop of view.drops) {
      if (d >= 4) break;
      const y = heightAt(map, drop.x, drop.z) + (drop.state === 'falling' ? (drop.t / T.DROP_FALL_SECONDS) * 60 : 0);
      place(blocks.current!, w, drop.x, y + 0.6, drop.z, 1.2);
      blocks.current!.setColorAt(w++, color.set('#b07a3c'));
      place(balloons.current!, d, drop.x, y + (drop.state === 'falling' ? 5 : 30), drop.z, 2);
      d += 1;
    }
    finish(blocks.current!, w);
    finish(balloons.current!, d);
    let q = 0;
    const beam = (i: number, at: { x: number; z: number }, tint: string): void => {
      place(beams.current!, i, at.x, heightAt(map, at.x, at.z) + 12, at.z, 0.25, 24, 0.25);
      beams.current!.setColorAt(i, color.set(tint));
    };
    for (const ping of view.pings) {
      if (q >= 8) break;
      beam(q++, ping, ping.kind === 'hilfe' ? '#e0444a' : ping.kind === 'gesehen' ? '#e8731c' : '#2f8fe0');
    }
    for (const at of returnMarks(view, store.me)) if (q < 14) beam(q++, at, '#ffb347');
    finish(beams.current!, q);
  });
  const cap = MAX_ITEMS + 8;
  // Der Ring liegt flach auf dem Boden (einmal gedreht, nicht bei jedem Aufbau).
  const lying = useMemo(() => new THREE.TorusGeometry(1, 0.09, 6, 20).rotateX(Math.PI / 2), []);
  useEffect(() => () => lying.dispose(), [lying]);
  return (
    <>
      <Funde ref={items} max={MAX_STICKERS} />
      <instancedMesh ref={rings} args={[lying, undefined, cap]} frustumCulled={false}>
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh ref={balls} args={[undefined, undefined, MAX_BALLS]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshLambertMaterial emissive="#8899aa" />
      </instancedMesh>
      <instancedMesh ref={puffs} args={[undefined, undefined, MAX_PUFFS]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={blocks} args={[undefined, undefined, MAX_BOXES + 4]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={clouds} args={[undefined, undefined, 16]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={balloons} args={[undefined, undefined, 4]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshLambertMaterial color="#d8432f" />
      </instancedMesh>
      <instancedMesh ref={beams} args={[undefined, undefined, 14]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshBasicMaterial transparent opacity={0.6} depthWrite={false} />
      </instancedMesh>
    </>
  );
}

/** Platz eines Mitglieds an Deck des Luftschiffs. */
const deckSpot = (id: number): [number, number] => [((id % 4) - 1.5) * 1.3, (Math.floor(id / 4) % 2) * 1.4 - 0.7];

/** So viele Figuren werden ausführlich gezeichnet (die nächsten zur Kamera, die eigene immer); alle übrigen als schlichte Klötzchen. */
export const FULL_RIGS = 5;
const SEATS = T.MAX_SLOTS;

/** Wo eine Figur gerade gezeichnet wird: an Deck auf festem Platz, sonst wo der Zwischenspeicher sie hat. */
function spotOf(store: ClientStore, id: number): { x: number; y: number; z: number; aboard: boolean } | null {
  const a = store.actors.get(id);
  if (!a) return null;
  const view = store.view;
  if (a.state !== 'ship' || !view) return { x: a.x, y: a.y, z: a.z, aboard: false };
  // An Deck: feste Plätze, mit dem Schiff gedreht.
  const [dx, dz] = deckSpot(id);
  const turn = Math.atan2(view.ship.tx - view.ship.fx, view.ship.tz - view.ship.fz);
  return { x: store.ship.x + Math.cos(turn) * dx + Math.sin(turn) * dz, y: view.ship.y, z: store.ship.z - Math.sin(turn) * dx + Math.cos(turn) * dz, aboard: true };
}

/** Höhe der Hüfte im Sitzen über den Füßen der stehenden Figur. */
const HIP = 0.42;

/** Haltung beim Klettern, Hechten, Rollen und Rutschen für die Bewegungsclips der Figur. */
function poseMotion(pose: Pose, vel: AvatarPoseRefState['vel'], vy: number): NonNullable<AvatarPoseRefState['motion']> {
  if (pose === 'hang' || pose === 'mantle') return { vel: [0, 0, 0], grounded: false, ledge: { mode: pose } };
  if (pose === 'ladder') return { vel: [0, vy, 0], grounded: false, ladder: { active: true } };
  if (pose === 'roll') return { vel, grounded: true, crouch: { ducking: true, rollMs: 300 } };
  // Bauchrutschen nutzt die gestreckte Haltung des Hechts.
  return { vel, grounded: false, dive: { active: true } };
}

/** Zwei kurze Lichtblitze gleich nach dem Treffer (nie mehr als zwei je Sekunde). `rest`: Restzeit des Belags (s). */
export function hitBlink(rest: number): number {
  const age = rest > 0 ? FLASH_SECONDS - rest : 1;
  return age < 0.12 ? 1 : age >= 0.22 && age < 0.34 ? 0.7 : 0;
}

/** So lange (s) taut der Raureif nach dem Einschneien sichtbar ab. */
const THAW_FADE = 2.4;

/**
 * Raureif einer Figur: ganz vereist, solange sie eingeschneit ist, danach taut er von oben ab; mit der letzten Wärmestufe
 * (nur beim eigenen Team bekannt) bleiben Beine und Bauch bereift.
 */
export function stepFrost(frost: number, snowed: boolean, warmth: number | undefined, dt: number): number {
  if (snowed) return 1;
  const floor = warmth !== undefined && warmth <= 1 ? 0.45 : 0;
  return Math.max(floor, frost - dt / THAW_FADE);
}

/** Die ausführliche Figur; sichtbar nur, solange sie zu den nächsten gehört. */
const FigureView = memo(function FigureView({ id, spec, store, map, near }: { id: number; spec: FigureSpec; store: ClientStore; map: MapSpec; near: RefObject<Set<number>> }) {
  const root = useRef<THREE.Group>(null);
  const pose = useRef<AvatarPoseRefState>({ pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true });
  const frost = useRef(0);
  useFrame((_, dt) => {
    const g = root.current;
    const a = store.actors.get(id);
    const at = spotOf(store, id);
    if (!g) return;
    if (a) {
      const mate = a.own ? (store.view?.own.find((o) => o.id === id) ?? store.view?.friends.find((o) => o.id === id)) : undefined;
      frost.current = stepFrost(frost.current, a.state === 'snowed', a.state === 'up' ? mate?.warmth : undefined, Math.min(dt, 0.1));
    }
    g.visible = Boolean(a && at) && !((store.inside || store.firstPerson) && id === store.me) && a!.state !== 'snowed' && near.current.has(id);
    if (!g.visible) return;
    const sled = a!.ride ? store.sleds.get(a!.ride.sled) : undefined;
    g.position.set(at!.x, at!.y, at!.z);
    if (sled) {
      // Sitzend: Der Clip senkt die Hüfte nicht, deshalb rückt die Figur bis auf die Sitzfläche herunter; am Hang neigt sie sich mit.
      lieOn(map, sled.x, sled.z, Math.PI, g.quaternion);
      g.position.add(normal.set(0, SEAT_HEIGHT[sled.kind] - HIP, 0).applyQuaternion(g.quaternion));
    } else g.quaternion.identity();
    const p = pose.current;
    p.pos = [0, 0, 0];
    p.blitz = a!.busy === 3 ? 0 : hitBlink(a!.flash);
    p.frost = frost.current;
    // Im Sprung oder Fall: spürbar senkrecht unterwegs und über dem Boden.
    const air = !at!.aboard && !sled && a!.state === 'up' && Math.abs(a!.vy) > 1.2 && a!.y - floorAt(map, a!.x, a!.z, a!.y) > 0.2;
    p.vel = at!.aboard || sled ? [0, 0, 0] : [a!.vx, air ? a!.vy : 0, a!.vz];
    p.yaw = Math.PI - a!.yaw;
    p.grounded = a!.state !== 'gliding' && !air;
    // Am Gleitschirm hängt die Figur wie im Gleitflug.
    p.motion = a!.pose === 'chute' ? null : a!.pose ? poseMotion(a!.pose, p.vel, a!.vy) : a!.duck && !air ? { vel: p.vel, grounded: true, crouch: { ducking: true } } : null;
    if (a!.pose && a!.pose !== 'roll' && a!.pose !== 'slide') p.grounded = false;
    // Werfen geht vor; Helfen, Einlösen und Formen reiben die Hände (Clips in `FIGURE_WORLD_CLIPS`).
    p.action = a!.throwT > 0 ? 'schneewurf' : sled ? 'sitzen' : (a!.busy === 1 || a!.busy === 2) && a!.state === 'up' ? 'warmreiben' : null;
  });
  return (
    <group ref={root}>
      <AvatarRig3D spec={spec} poseRef={pose} quality="einfach" showPet={false} outline={false} seed={id} />
    </group>
  );
});

/** Farben der schlichten Figur aus demselben Bauplan: je Körperteil die Farbe des größten Klötzchens. */
function farColors(spec: FigureSpec): { legs: string; torso: string; head: string; top: string } {
  const blocks = figureBlocks(spec, 'person').blocks.filter((b) => !b.shows);
  const biggest = (match: (b: (typeof blocks)[number]) => boolean, fallback: string): string =>
    blocks.filter(match).sort((a, b) => b.size[0] * b.size[1] * b.size[2] - a.size[0] * a.size[1] * a.size[2])[0]?.paint.color ?? fallback;
  const head = biggest((b) => Boolean(b.paint.face), '#e8b894');
  return {
    legs: biggest((b) => b.bone.startsWith('shin') || b.bone.startsWith('leg'), '#44566b'),
    torso: biggest((b) => b.bone === 'body', '#7d8ea3'),
    head,
    top: biggest((b) => b.bone === 'head' && !b.paint.face, head),
  };
}

const local = new THREE.Object3D();
const world = new THREE.Object3D();
const matrix = new THREE.Matrix4();

/** Setzt Instanz `i` an die Stelle `(x, y, z)` in der um `yaw` gedrehten Lage der Figur (`world`). */
function part(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0): void {
  local.position.set(x, y, z);
  local.scale.set(sx, sy, sz);
  local.rotation.set(rx, 0, rz);
  local.updateMatrix();
  mesh.setMatrixAt(i, matrix.multiplyMatrices(world.matrix, local.matrix));
}

/** Breite des Balkens über einem eingeschneiten Mitglied. */
const BAR_WIDTH = 1.5;

/** Schneemann: Kugeln von unten nach oben (Höhe, Radius). */
const SNOW_BALLS = [
  [0.55, 0.55],
  [1.3, 0.4],
  [1.9, 0.28],
] as const;

/**
 * Alles um die Figuren in je einem Satz Instanzen, damit auch 32 Figuren wenige Zeichenaufrufe kosten: Ringe, Schneemänner,
 * Gleitschirme, Regenschirme, Treffer-Belag und die schlichten Figuren jenseits der nächsten. Legt fest, wer ausführlich ist.
 */
function Crowd({ store, map, specOf, near }: { store: ClientStore; map: MapSpec; specOf: (id: number) => FigureSpec; near: RefObject<Set<number>> }) {
  const rings = useRef<THREE.InstancedMesh>(null);
  const snow = useRef<THREE.InstancedMesh>(null);
  const noses = useRef<THREE.InstancedMesh>(null);
  const eyes = useRef<THREE.InstancedMesh>(null);
  const scarves = useRef<THREE.InstancedMesh>(null);
  const bars = useRef<THREE.InstancedMesh>(null);
  const chutes = useRef<THREE.InstancedMesh>(null);
  const cords = useRef<THREE.InstancedMesh>(null);
  const brollies = useRef<THREE.InstancedMesh>(null);
  const flashes = useRef<THREE.InstancedMesh>(null);
  /** Klötzchen der schlichten Figuren: Beine, Rumpf, Kopf und Haube je Figur. */
  const bodies = useRef<THREE.InstancedMesh>(null);
  const colors = useMemo(() => new Map<FigureSpec, ReturnType<typeof farColors>>(), []);
  const calm = useMemo(() => prefersReducedMotion(), []);
  useFrame(({ camera }) => {
    const list = [...store.actors.values()].filter((a) => a.id < SEATS).map((a) => ({ a, at: spotOf(store, a.id)! }));
    const d2 = (at: { x: number; y: number; z: number }): number => camera.position.distanceToSquared(normal.set(at.x, at.y + 1, at.z));
    const full = near.current;
    full.clear();
    full.add(store.me);
    for (const e of list.filter((e) => e.a.id !== store.me && e.a.state !== 'snowed').sort((p, q) => d2(p.at) - d2(q.at))) {
      if (full.size >= FULL_RIGS) break;
      full.add(e.a.id);
    }
    let r = 0;
    let s = 0;
    let n = 0;
    let c = 0;
    let b = 0;
    let f = 0;
    let p = 0;
    let k = 0;
    for (const { a, at } of list) {
      // Mit der Brille steckt man selbst in der Figur; nur der Gleitschirm über einem bleibt.
      const self = (store.inside || store.firstPerson) && a.id === store.me;
      world.position.set(at.x, at.y, at.z);
      const sled = a.ride ? store.sleds.get(a.ride.sled) : undefined;
      if (sled) lieOn(map, sled.x, sled.z, sled.yaw, world.quaternion);
      else world.rotation.set(0, Math.PI - a.yaw, 0);
      world.scale.set(1, a.duck ? DUCK_SCALE : 1, 1);
      world.updateMatrix();
      // Der Ring liegt am Hang schräg auf dem Boden.
      const lean = (a.state === 'up' || a.state === 'snowed') && at.y < heightAt(map, at.x, at.z) + 0.1 ? slopeAt(map, at.x, at.z) : { gx: 0, gz: 0 };
      // Auf dem Schlitten liegt ein größerer Ring um beide; der Mitfahrer braucht keinen eigenen.
      dummy.position.set(sled?.x ?? at.x, at.y + 0.14, sled?.z ?? at.z);
      dummy.scale.setScalar(self ? 0.001 : sled ? (a.ride!.seat > 0 ? 0.001 : 1.8) : 1);
      dummy.quaternion.setFromUnitVectors(FORWARD, normal.set(-lean.gx, 1, -lean.gz).normalize());
      dummy.updateMatrix();
      rings.current!.setMatrixAt(r, dummy.matrix);
      rings.current!.setColorAt(r, color.set(a.own ? SQUAD_OWN : SQUAD_OTHER));
      r += 1;
      if (a.state === 'snowed') {
        if (self) continue;
        for (const [y, radius] of SNOW_BALLS) part(snow.current!, s++, 0, y, 0, radius);
        part(noses.current!, n, 0, 1.9, 0.38, 1, 1, 1, Math.PI / 2);
        for (const [e, x] of [-0.1, 0.1].entries()) part(eyes.current!, n * 2 + e, x, 2, 0.24);
        // Schal in der Squad-Farbe: hebt den Schneemann vom Schnee ab und sagt, zu wem er gehört.
        part(scarves.current!, n, 0, 1.62, 0, 1, 1, 1, Math.PI / 2);
        scarves.current!.setColorAt(n, color.set(a.own ? SQUAD_OWN : SQUAD_OTHER));
        n += 1;
        const mate = a.own && a.id !== store.me ? (store.view?.own.find((o) => o.id === a.id) ?? store.view?.friends.find((o) => o.id === a.id)) : undefined;
        if (mate && k < 6) {
          // Balken über dem Kopf, zur Kamera gedreht: links gefüllt, rechts dunkel.
          const { share, good } = barOf(mate, map.arena ? T.ARENA_BACK_SECONDS : T.SNOWED_SECONDS);
          const size = Math.max(1, Math.sqrt(d2(at)) / 14);
          const [left, wide] = [BAR_WIDTH * Math.min(1, Math.max(0.02, share)), BAR_WIDTH];
          for (const [from, to, tint] of [[0, left, good ? '#3fbf6f' : '#e8731c'], [left, wide, '#12233a']] as const) {
            dummy.quaternion.copy(camera.quaternion);
            normal.set(((from + to) / 2 - wide / 2) * size, 0, 0).applyQuaternion(camera.quaternion);
            dummy.position.set(at.x + normal.x, at.y + 2.5 + 0.2 * size + normal.y, at.z + normal.z);
            dummy.scale.set(Math.max(0.001, to - from) * size, 0.2 * size, 0.02);
            dummy.updateMatrix();
            bars.current!.setMatrixAt(k, dummy.matrix);
            bars.current!.setColorAt(k, color.set(tint));
            k += 1;
          }
        }
      } else if (!full.has(a.id)) {
        const spec = specOf(a.id);
        let tint = colors.get(spec);
        if (!tint) colors.set(spec, (tint = farColors(spec)));
        // Sitzend liegen die Beine nach vorn auf dem Schlitten.
        const sink = sled ? HIP - SEAT_HEIGHT[sled.kind] : 0;
        const m = bodies.current!;
        if (sled) part(m, p, 0, HIP - sink + 0.09, 0.2, 0.3, 0.2, 0.46);
        else part(m, p, 0, 0.23, 0, 0.3, 0.46, 0.2);
        part(m, p + 1, 0, 0.68 - sink, 0, 0.46, 0.44, 0.26);
        part(m, p + 2, 0, 1.11 - sink, 0, 0.42, 0.4, 0.38);
        part(m, p + 3, 0, 1.34 - sink, -0.02, 0.45, 0.12, 0.42);
        for (const c of [tint.legs, tint.torso, tint.head, tint.top]) m.setColorAt(p++, color.set(c));
      }
      if (a.state === 'gliding' || (a.pose === 'chute' && a.state === 'up')) {
        part(chutes.current!, c, 0, 3.6, 0);
        for (const [k, x] of [-1, 1].entries()) part(cords.current!, c * 2 + k, x * 0.65, 2.9, 0, self ? 0.001 : 1, 1, 1, 0, x * 0.5);
        c += 1;
      }
      // Gerade zurückgekehrt: ein heller Schneeschild, an dem Bälle zerplatzen.
      if (a.busy === 3) part(flashes.current!, f++, 0, 0.95, 0, 1.15);
      if (self) continue;
      if (a.umbrella && a.state === 'up') part(brollies.current!, b++, 0, 1.3, 0.8, 1, 1, 1, Math.PI / 2);
      // Ausführliche Figuren blinken selbst (`hitBlink`); die weiße Hülle bleibt für die schlichten und bei „weniger Bewegung“.
      if (a.flash > 0 && a.busy !== 3 && (calm || !full.has(a.id) || a.state !== 'up')) part(flashes.current!, f++, 0, 1, 0);
    }
    finish(rings.current!, r);
    finish(snow.current!, s);
    finish(noses.current!, n);
    finish(eyes.current!, n * 2);
    finish(scarves.current!, n);
    finish(bars.current!, k);
    finish(chutes.current!, c);
    finish(cords.current!, c * 2);
    finish(brollies.current!, b);
    finish(flashes.current!, f);
    finish(bodies.current!, p);
  });
  return (
    <>
      <instancedMesh ref={rings} args={[undefined, undefined, SEATS]} frustumCulled={false}>
        <ringGeometry args={[0.6, 0.78, 24]} />
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh ref={snow} args={[undefined, undefined, SEATS * 3]} frustumCulled={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshLambertMaterial color="#ffffff" emissive="#667788" emissiveIntensity={0.35} />
      </instancedMesh>
      <instancedMesh ref={noses} args={[undefined, undefined, SEATS]} frustumCulled={false}>
        <coneGeometry args={[0.07, 0.3, 8]} />
        <meshLambertMaterial color="#f08a24" />
      </instancedMesh>
      <instancedMesh ref={eyes} args={[undefined, undefined, SEATS * 2]} frustumCulled={false}>
        <sphereGeometry args={[0.04, 6, 6]} />
        <meshBasicMaterial color="#222222" />
      </instancedMesh>
      <instancedMesh ref={scarves} args={[undefined, undefined, SEATS]} frustumCulled={false}>
        <torusGeometry args={[0.27, 0.09, 8, 20]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={bars} args={[undefined, undefined, 6]} frustumCulled={false} renderOrder={5}>
        <boxGeometry />
        <meshBasicMaterial fog={false} depthTest={false} transparent />
      </instancedMesh>
      <instancedMesh ref={chutes} args={[undefined, undefined, SEATS]} frustumCulled={false}>
        <sphereGeometry args={[1.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4]} />
        <meshLambertMaterial color="#d8432f" side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={cords} args={[undefined, undefined, SEATS * 2]} frustumCulled={false}>
        <cylinderGeometry args={[0.02, 0.02, 2, 4]} />
        <meshBasicMaterial color="#444444" />
      </instancedMesh>
      <instancedMesh ref={brollies} args={[undefined, undefined, SEATS]} frustumCulled={false}>
        <coneGeometry args={[0.9, 0.35, 12]} />
        <meshLambertMaterial color="#e74c3c" side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flashes} args={[undefined, undefined, SEATS]} frustumCulled={false}>
        <sphereGeometry args={[0.85, 12, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, SEATS * 4]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial />
      </instancedMesh>
    </>
  );
}

function Figures({ store, roster, seed, own, map }: SceneProps) {
  const near = useRef(new Set<number>());
  const view = store.view;
  const specs = useMemo(() => new Map<string, FigureSpec>(), [seed, roster, own]);
  const specOf = (id: number): FigureSpec => {
    const by = (store.view?.own.find((f) => f.id === id) ?? store.view?.friends.find((f) => f.id === id))?.by ?? '';
    const key = by || `bot-${id}`;
    let spec = specs.get(key);
    if (!spec) {
      const entry = roster.find((r) => r.id === by);
      spec = id === store.me ? own : ((entry?.figure ? parsePlayerFigure(entry.figure) : null) ?? figureFromSeed(`${seed}/${id}`));
      specs.set(key, spec);
    }
    return spec;
  };
  // Alle Plätze stehen fest bereit; wer nicht zu sehen ist, bleibt unsichtbar. So wird nichts je Rahmen neu gebaut.
  const count = view ? Math.min(SEATS, view.squadCount * view.squadSize) : 0;
  return (
    <group>
      <Crowd store={store} map={map} specOf={specOf} near={near} />
      {Array.from({ length: count }, (_, id) => (
        <FigureView key={id} id={id} spec={specOf(id)} store={store} map={map} near={near} />
      ))}
    </group>
  );
}

function Airship({ store }: { store: ClientStore }) {
  const root = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = root.current;
    const view = store.view;
    if (!g || !view) return;
    g.visible = view.phase === 'flight';
    const { tx, tz, fx, fz } = view.ship;
    g.position.set(store.ship.x, view.ship.y, store.ship.z);
    g.rotation.y = Math.atan2(tx - fx, tz - fz);
  });
  return (
    <group ref={root}>
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[7, 0.5, 6]} />
        <meshLambertMaterial color="#9b6b3d" />
      </mesh>
      {[-3.4, 3.4].map((x) => (
        <mesh key={x} position={[x, 0.2, 0]}>
          <boxGeometry args={[0.2, 0.7, 6]} />
          <meshLambertMaterial color="#7a5230" />
        </mesh>
      ))}
      <mesh position={[0, 9.5, 0]} scale={[5, 4, 11]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshLambertMaterial color="#d8566b" />
      </mesh>
      {[-3, 3].flatMap((x) =>
        [-2.5, 2.5].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 3, z]}>
            <cylinderGeometry args={[0.05, 0.05, 6, 5]} />
            <meshBasicMaterial color="#555555" />
          </mesh>
        )),
      )}
    </group>
  );
}

const RING = 256;

/** Höhen über dem Boden, in denen der nächste Kreis mehrfach gezogen ist. */
const ringLifts = (map: MapSpec): readonly number[] => (isFlat(map) ? [0.4, 1.2, 2] : [0.6, 1.6, 3, 5]);

/** Legt den Kreis des nächsten Sturms auf den Boden; alle Höhen sind Strecken eines einzigen Netzes. */
function drape(g: THREE.BufferGeometry, map: MapSpec, x: number, z: number, r: number): void {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const lifts = ringLifts(map);
  const ring = Array.from({ length: RING }, (_, i) => {
    const a = (i / RING) * Math.PI * 2;
    const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    return [px, heightAt(map, px, pz), pz] as const;
  });
  let v = 0;
  for (const lift of lifts) {
    for (let i = 0; i < RING; i += 1) {
      for (const [px, py, pz] of [ring[i]!, ring[(i + 1) % RING]!]) pos.setXYZ(v++, px, py + lift, pz);
    }
  }
  pos.needsUpdate = true;
}

/** Vier senkrechte Wände um den Ausschnitt, Mitte im Ursprung. */
export function fenceGeometry(area: Pick<Area, 'w' | 'd'>, tall: number): THREE.BufferGeometry {
  const [x, y, z] = [area.w / 2, tall / 2, area.d / 2];
  const corners = [[-x, -z], [x, -z], [x, z], [-x, z]] as const;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([cx, cz]) => [cx, -y, cz, cx, y, cz]), 3));
  g.setIndex(corners.flatMap((_, i) => { const [a, b] = [i * 2, ((i + 1) % 4) * 2]; return [a, b, a + 1, b, b + 1, a + 1]; }));
  return g;
}

function Storm({ store, map, area }: { store: ClientStore; map: MapSpec; area: Area }) {
  const whole = areaOf(map);
  const partial = area.w < whole.w || area.d < whole.d;
  const circle = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ringLifts(map).length * RING * 2 * 3), 3));
    return g;
  }, [map]);
  useEffect(() => () => circle.dispose(), [circle]);
  const draped = useRef('');
  const border = useRef<THREE.Mesh>(null);
  // Mit Höhen muss die Wand vom tiefsten Tal bis über die Hochfläche reichen.
  const [wallY, wallTall] = isFlat(map) ? [30, 70] : [150, 420];
  // Die vier Seiten des Ausschnitts als ein Netz.
  const fence = useMemo(() => fenceGeometry(area, wallTall), [area, wallTall]);
  useEffect(() => () => fence.dispose(), [fence]);
  const wall = useRef<THREE.Mesh>(null);
  const next = useRef<THREE.Group>(null);
  const route = useRef<THREE.Mesh>(null);
  const flakes = useRef<THREE.Points>(null);
  const flakeGeometry = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i < 900; i += 1) pts.push(((i * 0.7548) % 1) * 30 - 15, ((i * 0.5698) % 1) * 12, ((i * 0.3247) % 1) * 30 - 15);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  const scene = useThree((s) => s.scene);
  useFrame(({ camera, clock }) => {
    const view = store.view;
    if (!view) return;
    const st = view.storm;
    wall.current!.visible = view.phase !== 'flight' && view.phase !== 'lobby' && !view.arena;
    border.current!.visible = wall.current!.visible && partial;
    wall.current!.position.set(st.x, wallY, st.z);
    wall.current!.scale.set(Math.max(0.1, st.r), 1, Math.max(0.1, st.r));
    // Beide sind durchsichtig: Die fernere Wand wird zuerst gezeichnet, sonst hellt ihr Nebel die nähere auf.
    const { x, z } = camera.position;
    const toFence = Math.min(Math.abs(Math.abs(x - area.x) - area.w / 2), Math.abs(Math.abs(z - area.z) - area.d / 2));
    wall.current!.renderOrder = partial && toFence < Math.abs(st.r - Math.hypot(x - st.x, z - st.z)) ? -2 : 0;
    next.current!.visible = st.stage !== 'done';
    const ringKey = `${st.next.x}/${st.next.z}/${st.next.r}`;
    if (draped.current !== ringKey) {
      draped.current = ringKey;
      drape(circle, map, st.next.x, st.next.z, st.next.r);
    }
    const me = store.actors.get(store.spectate) ?? store.actors.get(store.me);
    const outside = wall.current!.visible && me !== undefined && ((me.x - st.x) ** 2 + (me.z - st.z) ** 2 > st.r * st.r || !inArea(area, me));
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      const flat = view.phase === 'flight' ? [250, 1400] : [90, 420];
      const wide = view.phase === 'flight' ? SICHT.flug.nebel : SICHT.boden.nebel;
      [fog.near, fog.far] = outside ? SICHT.sturm.nebel : ((map.relief ? wide : flat) as [number, number]);
      fog.color.set(outside ? '#93a3b8' : '#bcd3e6');
    }
    flakes.current!.visible = outside === true;
    flakes.current!.position.set(camera.position.x, camera.position.y - 6 - ((clock.elapsedTime * 3) % 4), camera.position.z);
    const r = route.current!;
    r.visible = view.phase === 'flight';
    const { fx, fz, tx, tz } = view.ship;
    r.position.set((fx + tx) / 2, map.relief ? view.ship.y - 14 : 1, (fz + tz) / 2);
    r.rotation.y = Math.atan2(tx - fx, tz - fz);
    r.scale.set(2.5, 1, Math.hypot(tx - fx, tz - fz));
  });
  return (
    <>
      <mesh ref={wall}>
        <cylinderGeometry args={[1, 1, wallTall, 96, 1, true]} />
        {/* Überall gleiche Farbe: Vorder- und Rückseiten brauchen keine zwei Durchgänge. */}
        <meshBasicMaterial color="#7f93c9" transparent opacity={0.38} side={THREE.DoubleSide} forceSinglePass depthWrite={false} />
      </mesh>
      {/* Der Mittelpunkt sagt nichts über die Entfernung der Seiten: zuerst zeichnen, damit Schilder davor nicht getönt werden. */}
      <mesh ref={border} geometry={fence} position={[area.x, wallY, area.z]} renderOrder={-1}>
        <meshBasicMaterial color="#7f93c9" transparent opacity={0.38} side={THREE.DoubleSide} forceSinglePass depthWrite={false} />
      </mesh>
      <group ref={next}>
        <lineSegments geometry={circle} frustumCulled={false}>
          <lineBasicMaterial color="#1f4fb8" />
        </lineSegments>
      </group>
      <mesh ref={route}>
        <boxGeometry args={[1, 0.1, 1]} />
        <meshBasicMaterial color="#d8566b" transparent opacity={0.6} />
      </mesh>
      <points ref={flakes} geometry={flakeGeometry} frustumCulled={false}>
        <pointsMaterial color="#ffffff" size={0.16} />
      </points>
    </>
  );
}

/** Bahnvorschau: derselbe Wurf-Baustein wie in den Regeln, bis zum ersten Boden oder Kasten. */
function AimPreview({ store, controller, map }: { store: ClientStore; controller: Controller; map: MapSpec }) {
  const dots = useRef<THREE.InstancedMesh>(null);
  useFrame(() => {
    const mesh = dots.current!;
    const me = store.view?.own.find((f) => f.id === store.me);
    const actor = store.actors.get(store.me);
    const aim = controller.aim();
    if (!me || !actor || !aim || me.state !== 'up' || store.driving() || controller.frozen) return finish(mesh, 0);
    const flight = launchFrom(me, actor, { ...aim, power: 1 });
    if (!flight) return finish(mesh, 0);
    let n = 0;
    const boxes = [...obstaclesNear(map, actor.x, actor.z, 60), ...(store.view?.walls ?? [])].map((b) => ({ ...b, foot: footOf(map, b) }));
    const parts = partsNear(map, actor.x, actor.z, 60);
    const trees = [...treesNear(map, actor.x, actor.z, 60)].map((t) => ({ ...t, top: heightAt(map, t.x, t.z) + t.h }));
    for (let i = 0; i < BALL.maxSteps && n < AIM_DOTS; i += 1) {
      stepThrow(flight, BALL, () => []);
      const y = flight.y - LIFT;
      const ground = heightAt(map, flight.x, flight.z);
      const down = y <= ground + 0.12 || parts.some((p) => inPart(p, flight.x, y, flight.z, 0.12)) || boxes.some((b) => insideBox(b, flight.x, flight.z, 0.12) && y <= b.foot + b.h && y >= b.foot - 1) || trees.some((t) => (t.x - flight.x) ** 2 + (t.z - flight.z) ** 2 <= (t.r + 0.12) ** 2 && y <= t.top);
      if (down) {
        place(mesh, n++, flight.x, Math.max(ground + 0.15, y), flight.z, 0.28);
        break;
      }
      // In der Ich-Ansicht füllten die nächsten Punkte das Bild.
      const close = store.firstPerson && Math.hypot(flight.x - actor.x, flight.z - actor.z) < 4;
      if (!close && i % Math.max(1, Math.round(0.07 / THROW_DT)) === 0 && i > 6) place(mesh, n++, flight.x, y, flight.z, 0.07);
    }
    finish(mesh, n);
  });
  return (
    <instancedMesh ref={dots} args={[undefined, undefined, AIM_DOTS + 1]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#1f4fb8" />
    </instancedMesh>
  );
}

/** Höhe der schlichten Figur beim Ducken. */
const DUCK_SCALE = 0.65;
/** Kameraabstand draußen und unter einem Dach. */
const FAR = 6.5;
/** So viel weiter weg ist sie auf dem Schlitten, bei vollem Tempo doppelt so viel. */
const RIDE_BACK = 1.6;
const NEAR = 4.4;
/** Hochkant ist das Bild schmal: drinnen etwas mehr Abstand und die Figur näher an der Bildmitte. */
const NEAR_TALL = 5.4;
/** Steilster Blick der Kamera auf die Figur (Bogenmaß), draußen und unter einem Dach. */
const ELEV_MAX = 1.35;
const ELEV_INSIDE = 0.9;
/** Decken höher als so weit über der Figur zählen nicht als Innenraum. */
const CEILING = 5;
/** So lange (s) bleibt eine Wand nach der letzten Verdeckung ausgeblendet: an Türen und Ecken flackert nichts. */
const CUT_HOLD = 0.4;

/** Blickwinkel und Nahgrenze am Bildschirm; mit der Brille rückt sie heran, damit Hände und Tafeln nicht abgeschnitten sind. */
const FOV = 62;
const NEAR_PLANE = 0.3;
const NEAR_PLANE_VR = 0.1;
/** Als Eule schwebt man mit der Brille so weit (m) hinter und über dem Mitglied. */
const OWL = [8, 1.5] as const;

/** Mit der Brille: Man steht als Figur in der Welt. Nichts dreht oder kippt den Blick, nur der Fußpunkt wandert. */
function useHeadset(store: ClientStore, controller: Controller, map: MapSpec, vr: SnowVr, shade: RefObject<number | null>) {
  const { walk, rig } = vr;
  const stand = useMemo(() => new Stand(), []);
  const pulse = useRef(0);
  return useMemo(
    () => ({
      leave: () => {
        store.inside = false;
        stand.reset();
        walk.walk.reset();
        rig.feet = rig.shown.current = null;
        shade.current = 0;
      },
      frame: (dt: number, session: XRSession, frame: XRFrame | undefined) => {
        const settings = { move: 'smooth' as const, turn: vr.loco.turn, vignette: vr.loco.vignette };
        const me = store.view?.own.find((f) => f.id === store.me);
        const actor = store.actors.get(store.me);
        const kind: StandKind = me?.state === 'ship' ? 'ship' : me?.state === 'gliding' ? 'gliding' : me?.state === 'out' ? 'owl' : actor?.ride ? 'sled' : 'ground';
        const carried = carriedShade(kind, actor?.ride ? (store.sleds.get(actor.ride.sled)?.v ?? 0) : 0);
        rig.shown.current = rig.feet;
        rig.shownYaw = rig.yaw;
        controller.frame(dt, {
          session: session as never,
          look: (sample, turn) => {
            const w = walk.begin({
              active: true, session: true, settings, dt, xrFrame: frame, feet: rig.feet ?? [0, 0, 0], manualYaw: -turn, canTeleport: false,
              reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
              sample: { lookYaw: sample.input.lookYaw, lookDeltaX: sample.input.lookDelta[0], comfortVignette: Math.max(kind === 'ground' ? sample.comfortVignette : 0, carried), teleportAiming: false },
            });
            rig.yaw = w.rigYaw;
            pulse.current = decayVrPulse(pulse.current, dt);
            shade.current = settings.vignette ? Math.max(w.comfort ?? 0, pulse.current) : 0;
            return -w.viewYaw;
          },
        });
        store.step(dt);
        store.inside = me !== undefined && me.state !== 'out';
        if (!me) return;
        let at: { x: number; y: number; z: number } = spotOf(store, store.me) ?? me;
        if (me.state === 'out') {
          if (!store.actors.has(store.spectate)) controller.nextMate();
          const mate = store.actors.get(store.spectate) ?? me;
          const [dx, dz] = rotateY(0, OWL[0], rig.yaw);
          at = { x: mate.x + dx, y: Math.max(mate.y + OWL[1], heightAt(map, mate.x + dx, mate.z + dz) + 1), z: mate.z + dz };
        } else store.spectate = store.me;
        if (stand.step([at.x, at.y, at.z], kind, dt)) pulse.current = 1;
        rig.feet = stand.at;
      },
    }),
    [store, controller, map, vr.loco.turn, vr.loco.vignette, walk, rig, stand, shade],
  );
}

function Camera({ store, controller, map, cut, vr, shade }: { store: ClientStore; controller: Controller; map: MapSpec; cut: Cut; vr: SnowVr; shade: RefObject<number | null> }) {
  const headset = useHeadset(store, controller, map, vr, shade);
  const worn = useRef(false);
  const last = useRef(false);
  /** Wie weit die Figur „drinnen“ ist (0..1), Stärke des Schnitts und wann zuletzt etwas im Weg stand. */
  const soft = useRef({ ride: 0, inside: 0, cut: 0, hold: 0, ceiling: 0 });
  useFrame(({ camera, gl, size }, dt, frame) => {
    const session = gl.xr.isPresenting ? gl.xr.getSession() : null;
    const lens = camera as THREE.PerspectiveCamera;
    if (session) {
      if (!worn.current) lens.near = NEAR_PLANE_VR;
      worn.current = true;
      store.firstPerson = false;
      // three führt die Kamera sonst erst beim Zeichnen nach; so rechnen Gelände, Schilder und Tafeln schon mit diesem Bild.
      gl.xr.updateCamera(lens);
      headset.frame(dt, session, frame as XRFrame | undefined);
      Object.assign(store.eye, { x: camera.position.x, y: camera.position.y, z: camera.position.z, cut: 0 });
      cut.set(0, 0, 0, 0, -1, 0, 1e6);
      return;
    }
    if (worn.current) {
      worn.current = false;
      last.current = false;
      headset.leave();
      Object.assign(lens, { fov: FOV, near: NEAR_PLANE, aspect: size.width / size.height });
      lens.updateProjectionMatrix();
    }
    controller.frame(dt);
    store.step(dt);
    const view = store.view;
    if (!view) return;
    const me = view.own.find((f) => f.id === store.me);
    if (!me) return;
    let followed = store.actors.get(store.me);
    if (me.state === 'out') {
      if (!store.actors.has(store.spectate)) controller.nextMate();
      followed = store.actors.get(store.spectate);
    } else store.spectate = store.me;
    const flying = view.phase === 'flight' && me.state === 'ship';
    const tall = (camera as THREE.PerspectiveCamera).aspect < 1;
    const target = flying ? { x: store.ship.x, y: view.ship.y + 2, z: store.ship.z } : (followed ?? { x: me.x, y: me.y, z: me.z });
    // Ich-Ansicht: ganz herangezoomt, nur zu Fuß.
    store.firstPerson = controller.zoom <= 0 && !flying && (me.state === 'up' || me.state === 'snowed') && me.sled < 0;
    if (store.firstPerson) {
      const eye = target.y + (me.state === 'snowed' ? T.EYE_HEIGHT_DUCK : controller.held().duck ? T.EYE_HEIGHT_DUCK : T.EYE_HEIGHT);
      const ahead = forwardOf(controller.yaw);
      const level = Math.cos(controller.pitch);
      camera.position.set(target.x, eye, target.z);
      camera.lookAt(target.x + ahead.x * level, eye + Math.sin(controller.pitch), target.z + ahead.z * level);
      last.current = false;
      Object.assign(store.eye, { x: target.x, y: eye, z: target.z, cut: 0 });
      cut.set(0, 0, 0, 0, -1, 0, 1e6);
      return;
    }
    const zoom = flying || me.state === 'gliding' || me.state === 'out' ? 1 : controller.zoom;
    const dist = flying ? 26 : me.state === 'gliding' ? 13 : me.state === 'out' ? 11 : (FAR + soft.current.ride * RIDE_BACK + ((tall ? NEAR_TALL : NEAR) - FAR) * soft.current.inside) * zoom;
    const roofY = flying ? Infinity : ceilingAt(map, target.x, target.z, target.y);
    const indoors = roofY - target.y < CEILING;
    const s = soft.current;
    const sled = followed && 'ride' in followed && followed.ride ? store.sleds.get(followed.ride.sled) : undefined;
    s.ride += ((sled ? 1 + Math.min(1, sled.v / T.SLED_TOP) : 0) - s.ride) * Math.min(1, dt * 2);
    if (indoors) s.ceiling = s.inside < 0.05 ? roofY : s.ceiling + (roofY - s.ceiling) * Math.min(1, dt * 6);
    s.inside += ((indoors ? 1 : 0) - s.inside) * Math.min(1, dt * 5);
    // Beim Blick nach unten steigt sie steil über die Figur, damit man über deren Schultern den Hang darunter sieht; unter einem Dach ist dafür kein Platz.
    const elev = Math.max(0.02, Math.min(ELEV_MAX - (ELEV_MAX - ELEV_INSIDE) * s.inside, (flying || me.state === 'gliding' ? 0.5 : 0.24) - controller.pitch));
    const f = forwardOf(controller.yaw);
    // Am Finger etwas weiter über die Schulter, damit die Figur das Ziel nicht verdeckt.
    const side = flying ? 0 : tall ? (controller.autoSprint ? 0.7 : 0.5) : controller.autoSprint ? 1.25 : 0.9;
    const want = dummy.position.set(
      target.x - f.x * Math.cos(elev) * dist + Math.cos(controller.yaw) * side,
      target.y + 1.7 + Math.sin(elev) * dist,
      target.z - f.z * Math.cos(elev) * dist + Math.sin(controller.yaw) * side,
    );
    // Über dem Boden bleiben, auch auf halbem Weg zur Figur (Hang im Rücken).
    const mid = heightAt(map, (want.x + target.x) / 2, (want.z + target.z) / 2) + 0.8;
    want.y = Math.max(heightAt(map, want.x, want.z) + 0.8, want.y, mid * 2 - (target.y + 1.4));
    // Drinnen unter der Decke bleiben.
    if (s.inside > 0.01) want.y = Math.min(want.y, want.y + (Math.max(target.y + 1.2, s.ceiling - 0.35) - want.y) * s.inside);
    if (!last.current || camera.position.distanceToSquared(want) > 2500) camera.position.copy(want);
    else camera.position.lerp(want, Math.min(1, dt * 16));
    last.current = true;
    // Steht etwas zwischen Figur und Kamera, werden die Bauten auf der Kameraseite aufgeschnitten, statt dass die Kamera heranspringt.
    const c = camera.position;
    // In der Arena gehören die Bäume zum selben Netz und öffnen sich ebenso.
    const wooded = map.arena !== undefined && (treeAt(map, c.x, c.z, 0.8) !== null || treeAt(map, (c.x + target.x) / 2, (c.z + target.z) / 2, 0.4) !== null);
    const hidden = !flying && (indoors || wooded || firstPart(map, target.x, target.y + 1.45, target.z, c.x, c.y, c.z, 0.3) !== null);
    s.hold = hidden ? CUT_HOLD : Math.max(0, s.hold - dt);
    s.cut = Math.max(0, Math.min(1, s.cut + (s.hold > 0 ? dt : -dt) * 5));
    Object.assign(store.eye, { x: c.x, y: c.y, z: c.z, cut: s.cut });
    cut.set(target.x, target.y, target.z, f.x, f.z, s.cut, indoors ? s.ceiling - 0.04 : 1e6);
    // Hochformat: etwas tiefer schauen, damit die Figur nicht hinter Leiste und Daumenknöpfen steht.
    const lift = tall ? -1.6 : -0.7 * s.inside;
    camera.lookAt(target.x + f.x * 6 + Math.cos(controller.yaw) * side, target.y + 1.4 + lift + Math.sin(controller.pitch) * 6, target.z + f.z * 6 + Math.sin(controller.yaw) * side);
  });
  return null;
}

/** Was die Szene für die Brille braucht. */
export interface SnowVr extends Pick<VrProps, 'walk' | 'rig'> {
  loco: VrLocomotionSettings;
}

/** Tafeln, Arme und Wurfhand kommen erst mit der Brille. */
export const loadBrille = () => import('./Brille');
const Brille = lazy(() => loadBrille().then((m) => ({ default: m.Brille })));

export interface SnowSceneProps extends SceneProps {
  vr: { store: WorldVrStore; loco: VrLocomotionSettings } & Pick<VrProps, 'hud' | 'arms'>;
  /** Ändert sich mit dem Rahmen (baut die Figurenliste nach). */
  version: number;
  sceneRef?: RefObject<HTMLDivElement | null>;
}

/** Leichter Schneefall um die Kamera (#2438), ein Zeichenaufruf. */
function Flocken() {
  const camera = useThree((s) => s.camera);
  const ort = useMemo(() => new THREE.Vector3(), []);
  return <Niederschlag art="schnee" staerke={0.55} fokus={() => camera.getWorldPosition(ort).toArray()} />;
}

export const Scene = memo(function Scene({ version, vr, ...props }: SnowSceneProps) {
  const { map } = props;
  const presenting = useWorldVrPresenting(vr.store);
  const walk: WorldVrWalkApi = useWorldVrWalk(vr.store);
  const rig = useMemo<VrRig>(() => ({ feet: null, yaw: 0, shown: { current: null }, shownYaw: 0 }), []);
  const shade = useRef<number | null>(0);
  const { manager } = props.controller;
  useEffect(() => manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vr.loco.turn }), [manager, vr.loco.turn]);
  void version;
  const cut = useMemo(cutMaterial, []);
  useEffect(() => () => cut.material.dispose(), [cut]);
  cut.muster(!map.arena);
  const seen = props.store.view?.area;
  const area = useMemo<Area>(() => seen ?? areaOf(map), [map, seen?.x, seen?.z, seen?.w, seen?.d]);
  const dpr = useGrafikDpr();
  const [schmuck] = useState(() => !schneeAus());
  // Stehende Schatten von Häusern, Bäumen und Möbeln, einmal je Arena gemalt.
  const karte = useMemo(() => {
    if (!schmuck || !map.arena) return null;
    const { placements, trees } = map.id === VOELKER_ID ? voelkerwiese() : arena();
    return schattenKarte(standflecken([...placements, ...trees], (x, z) => heightAt(map, x, z), WEG), { x0: -70, z0: -70, breite: 140, tiefe: 140 }, 8);
  }, [map, schmuck]);
  useEffect(() => () => karte?.uSchattenKarte.value.dispose(), [karte]);
  return (
    <Canvas camera={{ fov: FOV, near: NEAR_PLANE, far: 6000 }} dpr={dpr} gl={{ antialias: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => { props.store.render = gl.info.render; }}>
      <GrafikRegler />
      <Leuchten />
      <color attach="background" args={['#bcd3e6']} />
      <fog attach="fog" args={['#bcd3e6', 90, 420]} />
      <hemisphereLight args={['#dceaff', '#8494b0', 1.25]} />
      <directionalLight position={SONNE} intensity={2} color="#ffe9c4" />
      <Himmel lies={(stand) => stand.horizont.set('#bcd3e6')} />
      <Flocken />
      <WorldVrBridge store={vr.store} />
      <Camera store={props.store} controller={props.controller} map={map} cut={cut} vr={{ walk, rig, loco: vr.loco }} shade={shade} />
      <ComfortShade levelRef={shade} />
      <Terrain map={map} store={props.store} vr={presenting} karte={karte} schmuck={schmuck} />
      {schmuck && <Schatten store={props.store} map={map} />}
      {map.arena ? <><Arena key={map.id} material={cut.material} map={map.id} />{map.id === VOELKER_ID && <Voelkerfeld map={map} />}<Haufen map={map} store={props.store} /><Bauten map={map} area={area} material={cut.material} only={courseOnly} /></> : <Bauten key={`${area.x}:${area.z}`} map={map} area={area} material={cut.material} />}
      {isMutschelbach(map.id) && <Stadt key={`${map.id}/${area.x}/${area.z}`} map={map.id} area={area} vr={presenting} />}
      <Fixed key={`${area.x}/${area.z}`} map={map} area={area} />
      <Figures {...props} />
      <Things store={props.store} map={map} />
      <Schlitten store={props.store} map={map} />
      <Airship store={props.store} />
      <Storm key={`${area.x}|${area.z}`} store={props.store} map={map} area={area} />
      <AimPreview store={props.store} controller={props.controller} map={map} />
      {presenting && (
        <Suspense fallback={null}>
          <Brille vr={vr.store} walk={walk} rig={rig} hud={vr.hud} arms={vr.arms} store={props.store} controller={props.controller} map={map} />
        </Suspense>
      )}
    </Canvas>
  );
});
