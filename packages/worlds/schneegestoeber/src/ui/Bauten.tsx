import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import type { Building } from '../bau/orte';
import { covers, turned, type Part, type Skin, type Trim } from '../bau/teile';
import { buildingsOf, heightAt, inArea, type Area, type MapSpec } from '../map';

/*
 * Zeichnet die Bauten aus denselben Bauteilen, mit denen die Regeln rechnen (`buildingsOf`). Je Ort entsteht ein Netz für alle Bauteile
 * (ein Zeichenaufruf) und eines für die Zierbalken, das nur in der Nähe erscheint. Farben stecken in den Eckpunkten.
 */

const TINT: Readonly<Record<Skin, string>> = {
  holz: '#9a6b43', dunkel: '#5a3d28', rot: '#a23b2e', putz: '#efe4cf', stein: '#9a958c', fels: '#8b8880', eis: '#a9dcf2', heu: '#dcb658', dach: '#7a4a3a', boden: '#a98a66', glut: '#ffb040', weiss: '#f7f3ea', kiste: '#c08a4a',
};
const SNOW = '#f8fbff';
/** Bis so weit (m, ab Rand des Orts) erscheinen die Zierbalken. */
const DETAIL_RANGE = 110;
/** Felsen werden in Stücke geteilt und leicht verbeult; so weit weicht das Bild höchstens von den Regeln ab. */
const ROCK_GRAIN = 1.4;
const ROCK_BUMP = 0.22;

const DAY = [1, 1, 1] as const;

class Builder {
  /** Tönung der nächsten Flächen (drinnen oder draußen). */
  shade: readonly [number, number, number] = DAY;
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  private readonly c = new THREE.Color();

  /** Viereck, gegen den Uhrzeigersinn von außen gesehen; `low` dunkelt die ersten beiden Ecken ab (Fuß einer Wand). */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, tint: string, low = 1, glow = 1): void {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(c, a), new THREE.Vector3().subVectors(d, b)).normalize();
    this.c.set(tint);
    for (const [p, k] of [[a, low], [b, low], [c, 1], [a, low], [c, 1], [d, 1]] as const) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(this.c.r * k * glow * this.shade[0], this.c.g * k * glow * this.shade[1], this.c.b * k * glow * this.shade[2]);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const noise = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};
/** Beule eines Felspunkts: hängt nur an der Stelle, damit benachbarte Felsen dicht bleiben. */
const bump = (p: THREE.Vector3): THREE.Vector3 => {
  const [x, y, z] = [Math.round(p.x * 20) / 20, Math.round(p.y * 20) / 20, Math.round(p.z * 20) / 20];
  return p.set(p.x + noise(x, y, z) * ROCK_BUMP, p.y + noise(y, z, x) * ROCK_BUMP, p.z + noise(z, x, y) * ROCK_BUMP);
};

/** Farbe drinnen: gedämpft und etwas wärmer als im Tageslicht, statt eigener Lichter. */
const INDOOR = [0.66, 0.59, 0.53] as const;
/** So weit vor einer Fläche wird geprüft, ob dort ein Dach oder eine Decke darüber liegt. */
const PROBE = 0.6;

/** Liegt über dem Punkt ein Bauteil? */
const roofed = (parts: readonly Part[], x: number, y: number, z: number): boolean => parts.some((p) => p.y0 > y && covers(p, x, z));

function addPart(b: Builder, p: Part, ground: number, all: readonly Part[]): void {
  const rock = p.skin === 'fels' || p.skin === 'eis';
  // Oberkanten der vier Ecken (Keile steigen zu einer Seite an).
  const high = (x: number, z: number): number => (p.up === undefined ? p.y1 : (p.up === 0 && x === p.x1) || (p.up === 2 && x === p.x0) || (p.up === 1 && z === p.z1) || (p.up === 3 && z === p.z0) ? p.y1 : p.lo!);
  // Vom tiefen Sockel ist nur das Stück über dem Gelände zu sehen.
  const y0 = Math.max(p.y0, Math.min(ground - 1.2, p.y1));
  const [n0, n1, n2, n3] = [[p.x0, p.z0], [p.x1, p.z0], [p.x1, p.z1], [p.x0, p.z1]] as const;
  const at = ([x, z]: readonly [number, number], top: boolean): THREE.Vector3 => v(x, top ? high(x, z) : y0, z);
  const tint = TINT[p.skin];
  const roof = p.skin === 'dach';
  const side = roof ? TINT.holz : tint;
  const face = (a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3, color: string, low: number): void => {
    const mid = a.clone().add(c).add(d).add(e).multiplyScalar(0.25);
    const out = new THREE.Vector3().crossVectors(d.clone().sub(a), e.clone().sub(c)).normalize().multiplyScalar(PROBE).add(mid);
    b.shade = roofed(all, out.x, out.y, out.z) ? INDOOR : DAY;
    if (!rock) return b.quad(a, c, d, e, color, low);
    const nu = Math.max(1, Math.round(a.distanceTo(c) / ROCK_GRAIN));
    const nv = Math.max(1, Math.round(a.distanceTo(e) / ROCK_GRAIN));
    const point = (i: number, j: number): THREE.Vector3 => {
      const q = a.clone().lerp(c, i / nu).lerp(e.clone().lerp(d, i / nu), j / nv);
      return p.skin === 'fels' ? bump(q) : q;
    };
    for (let i = 0; i < nu; i += 1) for (let j = 0; j < nv; j += 1) b.quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), color, 1 - (1 - low) * (1 - j / nv), 0.93 + noise(a.x + i, a.y + j, a.z) * 0.07);
  };
  for (const [a, c] of [[n3, n2], [n2, n1], [n1, n0], [n0, n3]] as const) {
    if (high(...a) - y0 < 0.02 && high(...c) - y0 < 0.02) continue;
    face(at(a, false), at(c, false), at(c, true), at(a, true), side, 0.8);
  }
  face(at(n3, true), at(n2, true), at(n1, true), at(n0, true), p.snow ? SNOW : tint, 1);
  // Unterseiten sieht man nur, wo man darunter hindurchgeht.
  if (p.y0 > ground + 1) face(at(n0, false), at(n1, false), at(n2, false), at(n3, false), roof ? TINT.boden : tint, 0.8);
}

function addTrim(b: Builder, t: Trim): void {
  const [a, c] = [v(...t.a), v(...t.b)];
  const along = new THREE.Vector3().subVectors(c, a).normalize();
  const u = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0)).normalize().multiplyScalar(t.w / 2);
  const w = new THREE.Vector3().crossVectors(along, u).normalize().multiplyScalar(t.w / 2);
  const ring = (p: THREE.Vector3): THREE.Vector3[] => [p.clone().add(u).add(w), p.clone().sub(u).add(w), p.clone().sub(u).sub(w), p.clone().add(u).sub(w)];
  const [p, q] = [ring(a), ring(c)];
  const glow = t.skin === 'glut' ? 2.4 : 1;
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    b.quad(p[j]!, p[i]!, q[i]!, q[j]!, TINT[t.skin], 1, glow);
  }
  b.quad(p[0]!, p[1]!, p[2]!, p[3]!, TINT[t.skin], 1, glow);
  b.quad(q[3]!, q[2]!, q[1]!, q[0]!, TINT[t.skin], 1, glow);
}

/** Zugefrorenes Becken vor dem Wasserfall: liegt auf dem Gelände. */
function addPool(b: Builder, map: MapSpec, w: Building): void {
  const at = (r: number, a: number): THREE.Vector3 => {
    const [x, z] = turned(Math.cos(a) * r * 1.25, 3.2 + Math.sin(a) * r * 0.85, w.turn);
    return v(w.x + x, heightAt(map, w.x + x, w.z + z) + 0.05, w.z + z);
  };
  const n = 20;
  for (const [r0, r1, tint] of [[0.01, 2.6, '#6fb7d8'], [2.6, 4.3, '#93cfe6'], [4.3, 5.1, '#c9e8f3']] as const) {
    for (let i = 0; i < n; i += 1) {
      const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      b.quad(at(r0, a1), at(r1, a1), at(r1, a0), at(r0, a0), tint);
    }
  }
}

/** Boden unter Felsdächern: dunkler Fels knapp über dem Schnee, damit es in der Höhle nicht hell ist wie draußen. */
function addCaveFloor(b: Builder, map: MapSpec, w: Building): void {
  const size = 0.5;
  const at = (x: number, z: number): THREE.Vector3 => v(x, heightAt(map, x, z) + 0.06, z);
  for (let x = w.x0; x < w.x1; x += size) {
    for (let z = w.z0; z < w.z1; z += size) {
      const y = heightAt(map, x + size / 2, z + size / 2);
      if (roofed(w.parts, x + size / 2, y + 1, z + size / 2)) b.quad(at(x, z + size), at(x + size, z + size), at(x + size, z), at(x, z), '#7d8288');
    }
  }
}

/** Fallendes Wasser vor dem Eisvorhang: ein Streifenmuster, das nach unten läuft. */
function Falls({ map, of }: { map: MapSpec; of: Building }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      for (let i = 0; i < 90; i += 1) {
        const [x, y, h] = [(i * 23.7) % 64, (i * 51.3) % 128, 14 + ((i * 13.1) % 34)];
        g.fillStyle = `rgba(255, 255, 255, ${0.25 + ((i * 7) % 10) / 18})`;
        g.fillRect(x, y, 1.6, h);
        g.fillRect(x, y - 128, 1.6, h);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.5, 1.6);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const [dx, dz] = turned(0, -0.5, of.turn);
  const foot = heightAt(map, of.x + dx, of.z + dz);
  const top = Math.max(...of.parts.filter((p) => p.skin === 'eis').map((p) => p.y1)) + 0.5;
  useFrame((_, dt) => {
    texture.offset.y = (texture.offset.y + dt * 0.9) % 1;
  });
  return (
    <mesh position={[of.x + dx, (foot + top) / 2, of.z + dz]} rotation={[0, -of.turn * (Math.PI / 2), 0]}>
      <planeGeometry args={[4.6, top - foot]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} side={THREE.DoubleSide} forceSinglePass />
    </mesh>
  );
}

/** Alle Bauten eines Orts. */
function Site({ map, list, material }: { map: MapSpec; list: readonly Building[]; material: THREE.Material }) {
  const { solid, detail, x, z, r } = useMemo(() => {
    const [a, b] = [new Builder(), new Builder()];
    const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const h of list) {
      for (const p of h.parts) addPart(a, p, heightAt(map, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2), h.parts);
      a.shade = DAY;
      for (const t of h.trims) addTrim(b, t);
      if (h.kit === 'wasserfall') addPool(a, map, h);
      if (h.kit === 'wasserfall' || h.kit === 'hoehle') addCaveFloor(a, map, h);
      Object.assign(box, { x0: Math.min(box.x0, h.x0), x1: Math.max(box.x1, h.x1), z0: Math.min(box.z0, h.z0), z1: Math.max(box.z1, h.z1) });
    }
    return { solid: a.build(), detail: b.build(), x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2, r: Math.hypot(box.x1 - box.x0, box.z1 - box.z0) / 2 };
  }, [map, list]);
  useEffect(
    () => () => {
      solid.dispose();
      detail.dispose();
    },
    [solid, detail],
  );
  const near = useRef<THREE.Group>(null);
  const far = useRef<THREE.Mesh>(null);
  useFrame(({ camera, scene }) => {
    const d = Math.hypot(camera.position.x - x, camera.position.z - z) - r;
    near.current!.visible = d < DETAIL_RANGE;
    // Hinter dem Nebel muss nichts gezeichnet werden.
    far.current!.visible = d < ((scene.fog as THREE.Fog | null)?.far ?? Infinity);
  });
  return (
    <>
      <mesh ref={far} geometry={solid} material={material} />
      <group ref={near}>
        <mesh geometry={detail} material={material} />
        {list.filter((h) => h.kit === 'wasserfall').map((h) => <Falls key={h.x} map={map} of={h} />)}
      </group>
    </>
  );
}

/** `only`: nur diese Bauten (in der Arena die Parcours; alles Übrige zeichnet dort der Kenney-Baukasten). */
export const Bauten = memo(function Bauten({ map, area, material, only }: { map: MapSpec; area: Area; material: THREE.Material; only?: (b: Building) => boolean }) {
  const sites = useMemo(() => {
    const out = new Map<string, Building[]>();
    for (const b of buildingsOf(map)) {
      if (!inArea(area, b, -400) || (only && !only(b))) continue;
      const list = out.get(b.place);
      if (list) list.push(b);
      else out.set(b.place, [b]);
    }
    return [...out];
  }, [map, area, only]);
  return (
    <>
      {sites.map(([id, list]) => (
        <Site key={id} map={map} list={list} material={material} />
      ))}
    </>
  );
});
