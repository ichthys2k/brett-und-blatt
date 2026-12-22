import { figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { AvatarRig3D, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { SNOWBALL, THROW_DT, launchThrow, stepThrow } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';

import { ITEM_TYPES, RARITY_BONUS } from '../items';
import { SICHT } from '../gelaende';
import { areaOf, heightAt, inArea, insideBox, isFlat, obstaclesNear, slopeAt, treesNear, type Area, type MapSpec } from '../map';
import type { RosterEntry } from '../net';
import * as T from '../tuning';
import { ITEM_COLORS } from '../hud';
import { forwardOf, type Controller } from './controller';
import { PUFF_SECONDS, type ClientStore } from './store';
import { Terrain } from './Terrain';

/*
 * Die Winterkarte aus Grundkörpern: Gelände (`Terrain.tsx`), Häuserklötze mit Schneehaube, Orte mit Namensschild, Lagerfeuer, Funde nach
 * Seltenheit, Figuren, Bälle, Luftschiff, Sturmwand und eigene Verfolgerkamera. Keine Modelle oder Bilder aus Dateien.
 */

export const RARITY_COLORS = ['#8a96a3', '#3f9d55', '#2f6fd0', '#e08a1e'] as const;
const SQUAD_OWN = '#2f8f4f';
const SQUAD_OTHER = '#c2562f';
const MAX_ITEMS = 128;
const MAX_BALLS = 64;
const MAX_BOXES = 24;
const AIM_DOTS = 28;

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

/** Namensschild als gemaltes Schild im Raum; weiter weg als `range` Meter wird es nicht gezeichnet. */
function Label({ text, y, scale = 10, range }: { text: string; y: number; scale?: number; range: number }) {
  const sprite = useRef<THREE.Sprite>(null);
  useFrame(({ camera }) => {
    const m = sprite.current;
    if (m) m.visible = m.getWorldPosition(normal).distanceToSquared(camera.position) < range * range;
  });
  const texture = useMemo(() => {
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
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite ref={sprite} position={[0, y, 0]} scale={[scale, scale / 4, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

/** Kästen, Orte und Lagerfeuer; gezeichnet wird nur, was im Ausschnitt der Runde oder nah daran liegt. */
const Fixed = memo(function Fixed({ map, area }: { map: MapSpec; area: Area }) {
  const flat = isFlat(map);
  const fires = useMemo(() => map.campfires.filter((c) => inArea(area, c, -500)), [map, area]);
  const obstacles = useMemo(() => map.obstacles.filter((b) => inArea(area, b, -250)), [map, area]);
  const near = (p: { x: number; z: number }): boolean => inArea(area, p, -500);
  const boxes = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  const trees = useRef<THREE.InstancedMesh>(null);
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
    const cap = caps.current!;
    obstacles.forEach((b, i) => {
      const y = heightAt(map, b.x, b.z);
      // Am Hang reicht der Sockel bis unter die tiefste Ecke, damit nichts schwebt.
      const foot = flat ? y : Math.min(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => heightAt(map, b.x + (sx * b.w) / 2, b.z + (sz * b.d) / 2)))) - 0.6;
      const tall = y + b.h - Math.min(y, foot);
      place(body, i, b.x, y + b.h - tall / 2, b.z, b.w, tall, b.d);
      color.set(b.h >= 3 ? (i % 3 === 0 ? '#a9664a' : i % 3 === 1 ? '#8c7a66' : '#7d8ea3') : '#c9a24b');
      body.setColorAt(i, color);
      place(cap, i, b.x, y + b.h + 0.18, b.z, b.w + 0.3, 0.36, b.d + 0.3);
    });
    finish(body, obstacles.length);
    finish(cap, obstacles.length);
    // Tannen sind nur Schmuck außerhalb der Orte; sie verdecken nichts in den Regeln, deshalb bleiben sie niedrig und schmal.
    spots.forEach(([x, z, s], i) => place(trees.current!, i, x, heightAt(map, x, z) + s, z, s * 0.5, s * 2, s * 0.5));
    finish(trees.current!, spots.length);
  }, [map, flat, obstacles, spots]);
  return (
    <>
      <instancedMesh ref={boxes} args={[undefined, undefined, obstacles.length]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={caps} args={[undefined, undefined, obstacles.length]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial color="#ffffff" />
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
          <Label text={p.name} y={11} scale={18} range={600} />
        </group>
      ))}
      {([['#6d6a66', 0.2], ['#ff8c2a', 1.1], ['#ffd54a', 0.9]] as const).map(([tint, y], k) => (
        <instancedMesh key={tint} args={[undefined, undefined, Math.max(1, fires.length)]} frustumCulled={false} ref={(m: THREE.InstancedMesh | null) => { if (m) { fires.forEach((c, n) => place(m, n, c.x, heightAt(map, c.x, c.z) + y, c.z)); finish(m, fires.length); } }}>
          {k === 0 ? <cylinderGeometry args={[1.1, 1.3, 0.4, 10]} /> : <coneGeometry args={k === 1 ? [0.6, 1.6, 8] : [0.35, 1, 8]} />}
          {k === 0 ? <meshLambertMaterial color={tint} /> : <meshBasicMaterial color={tint} />}
        </instancedMesh>
      ))}
      {fires.map((c, i) => (
        <group key={i} position={[c.x, heightAt(map, c.x, c.z), c.z]}>
          <Label text="Lagerfeuer" y={3.4} scale={5} range={90} />
        </group>
      ))}
    </>
  );
});

/** Funde, Mützen, Bälle, Puffs, gebaute Wälle, Wolken, Ballons, Marken und Glöckchen: je ein fester Vorrat an Instanzen. */
function Things({ store, map }: { store: ClientStore; map: MapSpec }) {
  const items = useRef<THREE.InstancedMesh>(null);
  const hats = useRef<THREE.InstancedMesh>(null);
  const balls = useRef<THREE.InstancedMesh>(null);
  const puffs = useRef<THREE.InstancedMesh>(null);
  const walls = useRef<THREE.InstancedMesh>(null);
  const clouds = useRef<THREE.InstancedMesh>(null);
  const balloons = useRef<THREE.InstancedMesh>(null);
  const crates = useRef<THREE.InstancedMesh>(null);
  const beams = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  useFrame(({ clock }) => {
    const view = store.view;
    if (!view) return;
    const t = clock.elapsedTime;
    let n = 0;
    let h = 0;
    for (const item of view.items) {
      const y = heightAt(map, item.x, item.z);
      if (item.type === 'cap') {
        if (h < 16) place(hats.current!, h++, item.x, y + 0.45, item.z);
        continue;
      }
      if (n >= MAX_ITEMS || ITEM_TYPES.indexOf(item.type) < 0) continue;
      place(items.current!, n, item.x, y + 0.6 + Math.sin(t * 2 + item.id) * 0.1, item.z, 0.34, 0.34, 0.34, t + item.id);
      items.current!.setColorAt(n, color.set(ITEM_COLORS[item.type]));
      // Seltenheit: ein Lichtring am Boden in der Seltenheitsfarbe.
      place(rings.current!, n, item.x, y + 0.09, item.z, 0.55 + item.rarity * 0.08, 1, 0.55 + item.rarity * 0.08);
      rings.current!.setColorAt(n, color.set(RARITY_COLORS[item.rarity - 1]!));
      n += 1;
    }
    let r = n;
    for (const bell of view.bells) {
      if (r >= MAX_ITEMS + 8) break;
      const s = 1 + ((t * 2) % 3);
      place(rings.current!, r, bell.x, heightAt(map, bell.x, bell.z) + 0.3, bell.z, s, 1, s);
      rings.current!.setColorAt(r, color.set('#d4a017'));
      r += 1;
    }
    finish(items.current!, n);
    finish(hats.current!, h);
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
      for (let k = 0; k < 5 && p < 80; k += 1) {
        const a = (k / 5) * Math.PI * 2;
        const spread = 0.2 + puff.age * 1.8;
        place(puffs.current!, p++, puff.x + Math.cos(a) * spread, puff.y + 0.1 + puff.age * (k % 2 ? 0.8 : 0.3), puff.z + Math.sin(a) * spread, 0.2 * (1 - puff.age / PUFF_SECONDS) + 0.03);
      }
    }
    finish(puffs.current!, p);
    let w = 0;
    for (const wall of view.walls) if (w < MAX_BOXES) place(walls.current!, w++, wall.x, heightAt(map, wall.x, wall.z) + wall.h / 2, wall.z, wall.w, wall.h, wall.d);
    finish(walls.current!, w);
    let c = 0;
    for (const cloud of view.clouds) if (c < 16) place(clouds.current!, c++, cloud.x, heightAt(map, cloud.x, cloud.z) + 1.5, cloud.z, T.CLOUD_RADIUS);
    finish(clouds.current!, c);
    let d = 0;
    for (const drop of view.drops) {
      if (d >= 4) break;
      const y = heightAt(map, drop.x, drop.z) + (drop.state === 'falling' ? (drop.t / T.DROP_FALL_SECONDS) * 60 : 0);
      place(crates.current!, d, drop.x, y + 0.6, drop.z, 1.2);
      place(balloons.current!, d, drop.x, y + (drop.state === 'falling' ? 5 : 30), drop.z, 2);
      d += 1;
    }
    finish(crates.current!, d);
    finish(balloons.current!, d);
    let q = 0;
    for (const ping of view.pings) {
      if (q >= 8) break;
      place(beams.current!, q, ping.x, heightAt(map, ping.x, ping.z) + 12, ping.z, 0.25, 24, 0.25);
      beams.current!.setColorAt(q, color.set(ping.kind === 'hilfe' ? '#e0444a' : ping.kind === 'gesehen' ? '#e8731c' : '#2f8fe0'));
      q += 1;
    }
    finish(beams.current!, q);
  });
  const cap = MAX_ITEMS + 8;
  // Der Ring liegt flach auf dem Boden (einmal gedreht, nicht bei jedem Aufbau).
  const lying = useMemo(() => new THREE.TorusGeometry(1, 0.09, 6, 20).rotateX(Math.PI / 2), []);
  useEffect(() => () => lying.dispose(), [lying]);
  return (
    <>
      <instancedMesh ref={items} args={[undefined, undefined, MAX_ITEMS]} frustumCulled={false}>
        <octahedronGeometry />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={rings} args={[lying, undefined, cap]} frustumCulled={false}>
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh ref={hats} args={[undefined, undefined, 16]} frustumCulled={false}>
        <coneGeometry args={[0.35, 0.6, 10]} />
        <meshLambertMaterial color="#d8432f" />
      </instancedMesh>
      <instancedMesh ref={balls} args={[undefined, undefined, MAX_BALLS]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshLambertMaterial emissive="#8899aa" />
      </instancedMesh>
      <instancedMesh ref={puffs} args={[undefined, undefined, 80]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={walls} args={[undefined, undefined, MAX_BOXES]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial color="#dcebf5" />
      </instancedMesh>
      <instancedMesh ref={clouds} args={[undefined, undefined, 16]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={crates} args={[undefined, undefined, 4]} frustumCulled={false}>
        <boxGeometry />
        <meshLambertMaterial color="#b07a3c" />
      </instancedMesh>
      <instancedMesh ref={balloons} args={[undefined, undefined, 4]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshLambertMaterial color="#d8432f" />
      </instancedMesh>
      <instancedMesh ref={beams} args={[undefined, undefined, 8]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshBasicMaterial transparent opacity={0.6} depthWrite={false} />
      </instancedMesh>
    </>
  );
}

/** Platz eines Mitglieds an Deck des Luftschiffs. */
const deckSpot = (id: number): [number, number] => [((id % 4) - 1.5) * 1.3, (Math.floor(id / 4) % 2) * 1.4 - 0.7];

const FigureView = memo(function FigureView({ id, spec, store, map }: { id: number; spec: FigureSpec; store: ClientStore; map: MapSpec }) {
  const root = useRef<THREE.Group>(null);
  const person = useRef<THREE.Group>(null);
  const snowman = useRef<THREE.Group>(null);
  const chute = useRef<THREE.Group>(null);
  const brolly = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const disc = useRef<THREE.Mesh>(null);
  const pose = useRef<AvatarPoseRefState>({ pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true });
  useFrame(() => {
    const g = root.current;
    const a = store.actors.get(id);
    if (!g) return;
    g.visible = Boolean(a);
    if (!a) return;
    let { x, y, z } = a;
    const aboard = a.state === 'ship';
    if (aboard) {
      // An Deck: feste Plätze, mit dem Schiff gedreht.
      const [dx, dz] = deckSpot(id);
      const view = store.view!;
      const turn = Math.atan2(view.ship.tx - view.ship.fx, view.ship.tz - view.ship.fz);
      x = store.ship.x + Math.cos(turn) * dx + Math.sin(turn) * dz;
      z = store.ship.z - Math.sin(turn) * dx + Math.cos(turn) * dz;
      y = view.ship.y;
    }
    g.position.set(x, y, z);
    const p = pose.current;
    p.pos = [0, 0, 0];
    p.vel = aboard ? [0, 0, 0] : [a.vx, 0, a.vz];
    p.yaw = Math.PI - a.yaw;
    p.grounded = a.state !== 'gliding';
    person.current!.visible = a.state !== 'snowed';
    snowman.current!.visible = a.state === 'snowed';
    snowman.current!.rotation.y = Math.PI - a.yaw;
    chute.current!.visible = a.state === 'gliding';
    brolly.current!.visible = a.umbrella && a.state === 'up';
    brolly.current!.rotation.y = Math.PI - a.yaw;
    flash.current!.visible = a.flash > 0;
    // Der Ring liegt am Hang schräg auf dem Boden.
    const lean = a.state === 'up' || a.state === 'snowed' ? slopeAt(map, x, z) : { gx: 0, gz: 0 };
    disc.current!.quaternion.setFromUnitVectors(FORWARD, normal.set(-lean.gx, 1, -lean.gz).normalize());
    ring.current!.color.set(a.own ? SQUAD_OWN : SQUAD_OTHER);
  });
  return (
    <group ref={root}>
      <group ref={person}>
        <AvatarRig3D spec={spec} poseRef={pose} quality="einfach" showPet={false} outline={false} seed={id} />
      </group>
      <mesh ref={disc} position={[0, 0.14, 0]}>
        <ringGeometry args={[0.6, 0.78, 24]} />
        <meshBasicMaterial ref={ring} />
      </mesh>
      <group ref={snowman} visible={false}>
        {[
          [0.55, 0.55],
          [1.3, 0.4],
          [1.9, 0.28],
        ].map(([y, r]) => (
          <mesh key={y} position={[0, y!, 0]}>
            <sphereGeometry args={[r, 16, 12]} />
            <meshLambertMaterial color="#ffffff" emissive="#667788" emissiveIntensity={0.35} />
          </mesh>
        ))}
        <mesh position={[0, 1.9, 0.38]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.07, 0.3, 8]} />
          <meshLambertMaterial color="#f08a24" />
        </mesh>
        {[-0.1, 0.1].map((x) => (
          <mesh key={x} position={[x, 2, 0.24]}>
            <sphereGeometry args={[0.04, 6, 6]} />
            <meshBasicMaterial color="#222222" />
          </mesh>
        ))}
      </group>
      <group ref={chute} visible={false}>
        <mesh position={[0, 3.6, 0]}>
          <sphereGeometry args={[1.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4]} />
          <meshLambertMaterial color="#d8432f" side={THREE.DoubleSide} />
        </mesh>
        {[-1, 1].map((x) => (
          <mesh key={x} position={[x * 0.65, 2.9, 0]} rotation={[0, 0, x * 0.5]}>
            <cylinderGeometry args={[0.02, 0.02, 2, 4]} />
            <meshBasicMaterial color="#444444" />
          </mesh>
        ))}
      </group>
      <group ref={brolly} visible={false}>
        <mesh position={[0, 1.3, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.9, 0.35, 12]} />
          <meshLambertMaterial color="#e74c3c" side={THREE.DoubleSide} />
        </mesh>
      </group>
      <mesh ref={flash} position={[0, 1, 0]} visible={false}>
        <sphereGeometry args={[0.85, 12, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </group>
  );
});

function Figures({ store, roster, seed, own, map }: SceneProps) {
  const ids = useRef<number[]>([]);
  const list = useRef<THREE.Group>(null);
  const view = store.view;
  const specs = useMemo(() => new Map<string, FigureSpec>(), [seed, roster, own]);
  const specOf = (id: number): FigureSpec => {
    const by = store.view?.own.find((f) => f.id === id)?.by ?? '';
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
  const count = view ? view.squadCount * view.squadSize : 0;
  ids.current = Array.from({ length: Math.min(16, count) }, (_, i) => i);
  return (
    <group ref={list}>
      {ids.current.map((id) => (
        <FigureView key={id} id={id} spec={specOf(id)} store={store} map={map} />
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

/** Legt den Kreis des nächsten Sturms auf den Boden. */
function drape(g: THREE.BufferGeometry, map: MapSpec, x: number, z: number, r: number): void {
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < RING; i += 1) {
    const a = (i / RING) * Math.PI * 2;
    const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    pos.setXYZ(i, px, heightAt(map, px, pz), pz);
  }
  pos.needsUpdate = true;
}

function Storm({ store, map, area }: { store: ClientStore; map: MapSpec; area: Area }) {
  const whole = areaOf(map);
  const partial = area.w < whole.w || area.d < whole.d;
  const circle = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RING * 3), 3));
    return g;
  }, []);
  useEffect(() => () => circle.dispose(), [circle]);
  const draped = useRef('');
  const border = useRef<THREE.Group>(null);
  // Mit Höhen muss die Wand vom tiefsten Tal bis über die Hochfläche reichen.
  const [wallY, wallTall] = isFlat(map) ? [30, 70] : [150, 420];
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
    wall.current!.visible = view.phase !== 'flight' && view.phase !== 'lobby';
    border.current!.visible = wall.current!.visible && partial;
    wall.current!.position.set(st.x, wallY, st.z);
    wall.current!.scale.set(Math.max(0.1, st.r), 1, Math.max(0.1, st.r));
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
        <meshBasicMaterial color="#7f93c9" transparent opacity={0.38} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={border}>
        {[[0, -area.d / 2, 0], [0, area.d / 2, 0], [-area.w / 2, 0, Math.PI / 2], [area.w / 2, 0, Math.PI / 2]].map(([x, z, turn], i) => (
          <mesh key={i} position={[area.x + x!, wallY, area.z + z!]} rotation={[0, turn!, 0]}>
            <planeGeometry args={[turn ? area.d : area.w, wallTall]} />
            <meshBasicMaterial color="#7f93c9" transparent opacity={0.38} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <group ref={next}>
        {(isFlat(map) ? [0.4, 1.2, 2] : [0.6, 1.6, 3, 5]).map((y) => (
          <lineLoop key={y} geometry={circle} position={[0, y, 0]} frustumCulled={false}>
            <lineBasicMaterial color="#1f4fb8" />
          </lineLoop>
        ))}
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
    const gear = controller.launcher();
    if (!me || !actor || !gear || me.state !== 'up' || controller.frozen) return finish(mesh, 0);
    const lift = 1000;
    const bonus = 1 + RARITY_BONUS * (gear.rarity - 1);
    const flight = launchThrow([actor.x, actor.y + T.HAND_HEIGHT + lift, actor.z], { yaw: 0, pitch: controller.aimPitch(), power: 1 }, { ...SNOWBALL, minSpeed: gear.def.minSpeed * bonus, maxSpeed: gear.def.maxSpeed * bonus });
    if (!flight) return finish(mesh, 0);
    const flat = -flight.vz;
    flight.vx = Math.sin(controller.yaw) * flat;
    flight.vz = -Math.cos(controller.yaw) * flat;
    let n = 0;
    const boxes = [...obstaclesNear(map, actor.x, actor.z, 60), ...(store.view?.walls ?? [])].map((b) => ({ ...b, top: heightAt(map, b.x, b.z) + b.h }));
    const trees = [...treesNear(map, actor.x, actor.z, 60)].map((t) => ({ ...t, top: heightAt(map, t.x, t.z) + t.h }));
    for (let i = 0; i < 600 && n < AIM_DOTS; i += 1) {
      stepThrow(flight, SNOWBALL, () => []);
      const y = flight.y - lift;
      const ground = heightAt(map, flight.x, flight.z);
      const down = y <= ground + 0.12 || boxes.some((b) => insideBox(b, flight.x, flight.z, 0.12) && y <= b.top) || trees.some((t) => (t.x - flight.x) ** 2 + (t.z - flight.z) ** 2 <= (t.r + 0.12) ** 2 && y <= t.top);
      if (down) {
        place(mesh, n++, flight.x, Math.max(ground + 0.15, y), flight.z, 0.28);
        break;
      }
      if (i % Math.max(1, Math.round(0.07 / THROW_DT)) === 0 && i > 6) place(mesh, n++, flight.x, y, flight.z, 0.07);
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

function Camera({ store, controller, map }: { store: ClientStore; controller: Controller; map: MapSpec }) {
  const last = useRef(false);
  useFrame(({ camera }, dt) => {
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
    const target = flying ? { x: store.ship.x, y: view.ship.y + 2, z: store.ship.z } : (followed ?? { x: me.x, y: me.y, z: me.z });
    const dist = flying ? 26 : me.state === 'gliding' ? 13 : me.state === 'out' ? 11 : 6.5;
    const elev = Math.max(0.02, Math.min(1.2, (flying || me.state === 'gliding' ? 0.5 : 0.24) - controller.pitch));
    const f = forwardOf(controller.yaw);
    const side = flying ? 0 : 0.9;
    const want = dummy.position.set(
      target.x - f.x * Math.cos(elev) * dist + Math.cos(controller.yaw) * side,
      target.y + 1.7 + Math.sin(elev) * dist,
      target.z - f.z * Math.cos(elev) * dist + Math.sin(controller.yaw) * side,
    );
    // Über dem Boden bleiben, auch auf halbem Weg zur Figur (Hang im Rücken).
    const mid = heightAt(map, (want.x + target.x) / 2, (want.z + target.z) / 2) + 0.8;
    want.y = Math.max(heightAt(map, want.x, want.z) + 0.8, want.y, mid * 2 - (target.y + 1.4));
    if (!last.current || camera.position.distanceToSquared(want) > 2500) camera.position.copy(want);
    else camera.position.lerp(want, Math.min(1, dt * 16));
    last.current = true;
    // Hochformat: etwas tiefer schauen, damit die Figur nicht hinter Leiste und Daumenknöpfen steht.
    const lift = (camera as THREE.PerspectiveCamera).aspect < 1 ? -1.6 : 0;
    camera.lookAt(target.x + f.x * 6 + Math.cos(controller.yaw) * side, target.y + 1.4 + lift + Math.sin(controller.pitch) * 6, target.z + f.z * 6 + Math.sin(controller.yaw) * side);
  });
  return null;
}

export interface SnowSceneProps extends SceneProps {
  /** Ändert sich mit dem Rahmen (baut die Figurenliste nach). */
  version: number;
  sceneRef?: RefObject<HTMLDivElement | null>;
}

export const Scene = memo(function Scene({ version, ...props }: SnowSceneProps) {
  const { map } = props;
  void version;
  const seen = props.store.view?.area;
  const area = useMemo<Area>(() => seen ?? areaOf(map), [map, seen?.x, seen?.z, seen?.w, seen?.d]);
  return (
    <Canvas camera={{ fov: 62, near: 0.3, far: 6000 }} dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => { props.store.render = gl.info.render; }}>
      <color attach="background" args={['#bcd3e6']} />
      <fog attach="fog" args={['#bcd3e6', 90, 420]} />
      <hemisphereLight args={['#ffffff', '#b4c6d6', 2]} />
      <directionalLight position={[120, 200, 80]} intensity={1.1} />
      <Camera store={props.store} controller={props.controller} map={map} />
      <Terrain map={map} store={props.store} />
      <Fixed key={`${area.x}/${area.z}`} map={map} area={area} />
      <Figures {...props} />
      <Things store={props.store} map={map} />
      <Airship store={props.store} />
      <Storm key={`${area.x}|${area.z}`} store={props.store} map={map} area={area} />
      <AimPreview store={props.store} controller={props.controller} map={map} />
    </Canvas>
  );
});
