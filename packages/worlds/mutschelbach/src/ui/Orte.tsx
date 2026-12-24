import { TISCH_SPIELE } from '@brett-und-blatt/world-dorf/tische';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { KLOETZ_RAHMEN, ORTE, tischSpiel, type Ort } from '../orte';
import { PORTAL_DEKO, type DekoTeil } from '../portalDeko';
import type { Relief } from '../relief';
import { STIL_FARBEN, type Schild } from '../schilder';
import { SchilderZeichnung } from './Schilder';

/*
 * Zeichnung der Orte (Lobby-Umbau, #2161, Feinschliff): alle leuchtenden Flächen (Portale und der Spiegel) in einem Netz mit
 * eigenem Shader, der dunkle Blockrahmen und die Funken des Klötzchenland-Portals, eine Lichtsäule als Wahrzeichen des
 * Abenteuerviertels und der Schilderatlas (`Schilder.tsx`). Wenige Zeichenaufrufe, keine Minecraft-Texturen.
 */

const VERTEX = `
attribute vec3 aColor; attribute float aWild; attribute float aModus;
varying vec2 vUv; varying vec3 vColor; varying float vWild; varying float vModus;
void main(){ vUv = uv; vColor = aColor; vWild = aWild; vModus = aModus; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FRAGMENT = `
uniform float uTime; varying vec2 vUv; varying vec3 vColor; varying float vWild; varying float vModus;
void main(){
  if (vModus < -1.5) {
    // Schneeball-Arena: links Team Brett (Blau), rechts Team Blatt (Orange), dazwischen eine wogende Schneekante.
    float naht = vUv.x - 0.5 + 0.05 * sin(vUv.y * 9.0 + uTime * 1.6);
    vec3 c = naht < 0.0 ? vec3(0.07, 0.27, 0.75) : vec3(0.93, 0.33, 0.02);
    c = mix(c, vec3(1.0), 1.0 - smoothstep(0.0, 0.05, abs(naht)));
    float flocke = step(0.97, sin(vUv.x * 31.0 + sin(vUv.y * 7.0)) * sin(vUv.y * 23.0 + uTime * 2.2));
    gl_FragColor = vec4(c + flocke, 0.9);
    return;
  }
  if (vModus < -0.5) {
    // Farbenland: ineinanderlaufende Farben.
    float t = vUv.x * 1.3 + vUv.y * 0.9 + 0.18 * sin(vUv.y * 8.0 + uTime) + 0.14 * sin(vUv.x * 11.0 - uTime * 1.3) - uTime * 0.08;
    vec3 c = 0.5 + 0.5 * cos(6.2831 * (t + vec3(0.0, 0.66, 0.33)));
    gl_FragColor = vec4(c, 0.9);
    return;
  }
  if (vModus > 0.5) {
    float g = 0.82 + 0.12 * vUv.y + 0.06 * sin((vUv.x - vUv.y) * 9.0 + uTime * 0.6);
    float glanz = smoothstep(0.0, 0.5, 0.5 - abs(vUv.x - vUv.y * 0.6 - 0.35 + 0.1 * sin(uTime * 0.4))) * 0.25;
    gl_FragColor = vec4(vec3(g * 0.92, g * 0.97, g) + glanz, 1.0);
    return;
  }
  float w = sin(vUv.x*9.0+uTime*1.4) + sin(vUv.y*13.0-uTime*1.9) + sin((vUv.x+vUv.y)*7.0+uTime*1.1) * (0.6+vWild);
  w = w / 3.0;
  vec2 d = abs(vUv-0.5)*2.0;
  float rand = max(d.x, d.y);
  vec3 c = mix(vColor*0.55, vColor*1.35, 0.5 + 0.5*w);
  float a = (0.78 + 0.18*w) * (1.0 - smoothstep(0.82, 1.0, rand)*0.5);
  gl_FragColor = vec4(c, a);
}`;

interface Flaeche {
  x: number;
  z: number;
  y0: number;
  w: number;
  h: number;
  drehung: number;
  farbe: THREE.Color;
  wild: number;
  modus: number;
}

/** Der Spiegel im Kirchviertel: Holzrahmen mit heller Fläche. */
const SPIEGEL = { x: 33, z: -9.4 + 0.2, y0: 0.7, w: 3.4, h: 2.7 };

function flaechen(): Flaeche[] {
  const out: Flaeche[] = [];
  for (const o of ORTE) {
    if (o.art !== 'portal') continue;
    const kloetz = o.ziel === 'kloetzchenland';
    out.push({ x: o.x, z: o.z, y0: kloetz ? KLOETZ_RAHMEN.s + 0.05 : 0.1, w: o.flaeche[0], h: o.flaeche[1], drehung: o.drehung, farbe: new THREE.Color(STIL_FARBEN[o.stil] ?? '#ffffff'), wild: kloetz ? 1.2 : 0, modus: o.stil === 'farbe' ? -1 : o.stil === 'arena' ? -2 : 0 });
  }
  out.push({ ...SPIEGEL, drehung: 0, farbe: new THREE.Color('#ffffff'), wild: 0, modus: 1 });
  return out;
}

function baueFlaechenGeometrie(liste: readonly Flaeche[], hoeheAn: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const wild: number[] = [];
  const modus: number[] = [];
  const idx: number[] = [];
  for (const f of liste) {
    const rad = (f.drehung * Math.PI) / 180;
    const rx = Math.cos(rad);
    const rz = -Math.sin(rad);
    const y = hoeheAn(f.x, f.z) + f.y0;
    const base = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const a = (u - 0.5) * f.w;
      pos.push(f.x + rx * a, y + v * f.h, f.z + rz * a);
      uv.push(u, v);
      col.push(f.farbe.r, f.farbe.g, f.farbe.b);
      wild.push(f.wild);
      modus.push(f.modus);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aWild', new THREE.Float32BufferAttribute(wild, 1));
  geo.setAttribute('aModus', new THREE.Float32BufferAttribute(modus, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

function Flaechen({ relief }: { relief: Relief }) {
  const geo = useMemo(() => baueFlaechenGeometrie(flaechen(), (x, z) => relief.y(x, z)), [relief]);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  useFrame((s) => {
    uniforms.uTime.value = s.clock.elapsedTime;
  });
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} frustumCulled={false}>
      <shaderMaterial uniforms={uniforms} vertexShader={VERTEX} fragmentShader={FRAGMENT} transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

const FUNKEN_SICHTWEITE = 60;
const kameraOrt = new THREE.Vector3();

/** Dunkler Blockrahmen (Obsidian-Optik ohne fremde Texturen), Funken und Lichtsäule des Klötzchenland-Portals. */
function KloetzchenPortal({ ort, y }: { ort: Ort & { art: 'portal' }; y: number }) {
  const { s, spalten, zeilen } = KLOETZ_RAHMEN;
  const inst = useRef<THREE.InstancedMesh>(null);
  const laengsX = ort.drehung === 180 || ort.drehung === 0;
  const zellen = useMemo(() => {
    const out: { a: number; h: number; c: number }[] = [];
    for (let r = 0; r < zeilen; r += 1) {
      for (let c = 0; c < spalten; c += 1) {
        if (r === 0 || r === zeilen - 1 || c === 0 || c === spalten - 1) out.push({ a: (c - (spalten - 1) / 2) * s, h: (r + 0.5) * s, c: (r * 7 + c * 13) % 5 });
      }
    }
    return out;
  }, [s, spalten, zeilen]);
  useLayoutEffect(() => {
    const m = inst.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    const col = new THREE.Color();
    zellen.forEach((z, i) => {
      mat.makeTranslation(ort.x + (laengsX ? z.a : 0), y + z.h, ort.z + (laengsX ? 0 : z.a));
      m.setMatrixAt(i, mat);
      col.set(z.c === 0 ? '#3d2166' : z.c === 3 ? '#241438' : '#150c20');
      m.setColorAt(i, col);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [zellen, ort.x, ort.z, y, laengsX]);
  // Funken: steigen in der Öffnung auf.
  const funken = useMemo(() => {
    const n = 48;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const h1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(i * 78.233) * 12345.678) % 1;
      const h3 = Math.abs(Math.sin(i * 39.346) * 9876.543) % 1;
      pos[i * 3] = ort.x + (laengsX ? (h1 - 0.5) * 4.4 : 0);
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = ort.z + (laengsX ? 0 : (h1 - 0.5) * 4.4);
      seed[i * 3] = h1;
      seed[i * 3 + 1] = h2;
      seed[i * 3 + 2] = h3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    return g;
  }, [ort.x, ort.z, y, laengsX]);
  const uni = useMemo(() => ({ uTime: { value: 0 }, uY: { value: y + s } }), [y, s]);
  const funkenNetz = useRef<THREE.Points>(null);
  useFrame((st) => {
    uni.uTime.value = st.clock.elapsedTime;
    // Die Funken sind wenige Bildpunkte groß und aus der Ferne nicht zu sehen.
    if (!funkenNetz.current) return;
    st.camera.getWorldPosition(kameraOrt);
    funkenNetz.current.visible = Math.hypot(kameraOrt.x - ort.x, kameraOrt.z - ort.z) < FUNKEN_SICHTWEITE;
  });
  useEffect(() => () => funken.dispose(), [funken]);
  return (
    <>
      <instancedMesh ref={inst} args={[undefined, undefined, zellen.length]} frustumCulled={false}>
        <boxGeometry args={[laengsX ? s : s * 1.1, s, laengsX ? s * 1.1 : s]} />
        <meshStandardMaterial roughness={0.35} metalness={0.2} />
      </instancedMesh>
      <points ref={funkenNetz} geometry={funken} frustumCulled={false}>
        <shaderMaterial
          uniforms={uni}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={`attribute vec3 aSeed; uniform float uTime; uniform float uY; varying float vA;
            void main(){ vec3 p = position; float t = fract(aSeed.y + uTime * (0.08 + aSeed.x * 0.1)); p.y = uY + t * 6.8; p.x += sin(uTime * 1.3 + aSeed.z * 6.0) * 0.25; p.z += cos(uTime * 1.1 + aSeed.x * 6.0) * 0.25; vA = 1.0 - t;
              vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(70.0 / -mv.z, 2.0, 7.0); }`}
          fragmentShader={`varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)) * vA; gl_FragColor = vec4(0.82, 0.45, 1.0, a); }`}
        />
      </points>
      <mesh position={[ort.x, y + 18, ort.z]} frustumCulled={false}>
        <cylinderGeometry args={[1.3, 2.2, 36, 14, 1, true]} />
        <meshBasicMaterial color="#9b3cff" transparent opacity={0.1} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </>
  );
}

function grundkoerper(form: DekoTeil['form']): THREE.BufferGeometry {
  if (form === 'zylinder') return new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  if (form === 'kegel') return new THREE.ConeGeometry(0.5, 1, 12);
  if (form === 'kugel') return new THREE.SphereGeometry(0.5, 14, 10);
  return new THREE.BoxGeometry(1, 1, 1);
}

/** Alle eigenen Portalaufbauten (`portalDeko.ts`) in einem Netz mit Eckfarben. */
function baueDekoGeometrie(hoeheAn: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const normal: number[] = [];
  const col: number[] = [];
  const farbe = new THREE.Color();
  for (const o of ORTE) {
    if (o.art !== 'portal') continue;
    const deko = PORTAL_DEKO[o.ziel];
    if (!deko) continue;
    const rad = (o.drehung * Math.PI) / 180;
    const portal = new THREE.Matrix4().makeRotationY(rad).setPosition(o.x, hoeheAn(o.x, o.z), o.z);
    for (const t of deko.teile) {
      const roh = grundkoerper(t.form);
      const g = roh.toNonIndexed();
      roh.dispose();
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...t.p),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ((t.kipp ?? 0) * Math.PI) / 180),
        new THREE.Vector3(...t.g),
      );
      g.applyMatrix4(m.premultiply(portal));
      farbe.set(t.farbe);
      const n = g.getAttribute('position').count;
      for (let i = 0; i < n; i += 1) col.push(farbe.r, farbe.g, farbe.b);
      for (const v of g.getAttribute('position').array) pos.push(v);
      for (const v of g.getAttribute('normal').array) normal.push(v);
      g.dispose();
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

function PortalAufbauten({ relief }: { relief: Relief }) {
  const geo = useMemo(() => baueDekoGeometrie((x, z) => relief.y(x, z)), [relief]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.65} />
    </mesh>
  );
}

function spielName(gameId: string): string {
  return TISCH_SPIELE.find((s) => s.id === gameId)?.name ?? gameId;
}

/** Portale, Spiegel, Schilder und Fahnen. `tag` ändert sich täglich, damit die Tischschilder das neue Spiel zeigen. */
export function OrteZeichnung({ relief, tag, schilder }: { relief: Relief; tag: number; schilder?: readonly Schild[] | undefined }) {
  // Prüfhaken für die Messung der Zeichenaufrufe (Proben und Bildschirmfotos): `__mutschelInfo()`.
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const w = window as unknown as { __mutschelInfo?: () => { calls: number; triangles: number; lights: number } };
    w.__mutschelInfo = () => {
      let lights = 0;
      scene.traverseVisible((o) => {
        if ((o as { isLight?: boolean }).isLight) lights += 1;
      });
      return { calls: gl.info.render.calls, triangles: gl.info.render.triangles, lights };
    };
    return () => {
      delete w.__mutschelInfo;
    };
  }, [gl, scene]);
  const tische = useMemo(() => ORTE.filter((o): o is Ort & { art: 'tisch' } => o.art === 'tisch').map((o) => ({ o: o as Ort, name: spielName(tischSpiel(o, tag * 86_400_000)) })), [tag]);
  const kloetz = ORTE.find((o): o is Ort & { art: 'portal' } => o.art === 'portal' && o.ziel === 'kloetzchenland');
  return (
    <>
      <Flaechen relief={relief} />
      <PortalAufbauten relief={relief} />
      {kloetz && <KloetzchenPortal ort={kloetz} y={relief.y(kloetz.x, kloetz.z)} />}
      <SchilderZeichnung relief={relief} tische={tische} weitere={schilder} />
    </>
  );
}
