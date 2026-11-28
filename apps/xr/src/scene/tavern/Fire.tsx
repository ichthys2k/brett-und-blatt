/**
 * Das Kaminfeuer (T1, #908): drei gekreuzte Flammenflächen mit eigenem Shader (Rauschen, das nach
 * oben zieht und sich zur Spitze verjüngt), aufsteigende Funken, Holzscheite mit Glut und ein
 * flackerndes Punktlicht. Alles gerechnet, keine Videos oder Bildfolgen; Zufall nur aus festen Zahlen,
 * damit jedes Gerät dasselbe Feuer zeigt.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, type PointLight } from 'three';
import { FIREPLACE, FIRE_POSITION } from '../../world';
import { fireFlicker } from './flicker';

const FLAME_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FLAME_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = vUv;
  float t = uTime * 1.6 + uSeed * 10.0;
  // Rauschen zieht nach oben; seitlich leicht verwirbelt.
  float n = fbm(vec2(uv.x * 3.0 + sin(t * 0.7 + uv.y * 3.0) * 0.25, uv.y * 2.4 - t));
  // Form: unten breit, oben spitz; der Rand franst über das Rauschen aus.
  float width = mix(0.42, 0.04, pow(uv.y, 0.8));
  float side = 1.0 - smoothstep(width * 0.55, width, abs(uv.x - 0.5) + (n - 0.5) * 0.22);
  float top = 1.0 - smoothstep(0.35, 1.0, uv.y + (n - 0.5) * 0.55);
  float bottom = smoothstep(0.0, 0.08, uv.y);
  float a = side * top * bottom;
  float heat = clamp(a * (1.25 - uv.y) + n * 0.15, 0.0, 1.0);
  vec3 col = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.45, 0.06), smoothstep(0.15, 0.55, heat));
  col = mix(col, vec3(1.0, 0.9, 0.55), smoothstep(0.6, 0.95, heat));
  gl_FragColor = vec4(col * a * 1.6, a);
}`;

const EMBER_VERTEX = /* glsl */ `
uniform float uTime;
attribute float aSeed;
varying float vLife;
void main() {
  float life = fract(uTime * (0.25 + aSeed * 0.2) + aSeed * 7.0);
  vLife = life;
  vec3 p = position;
  p.y += life * (0.9 + aSeed * 0.6);
  p.x += sin(life * 9.0 + aSeed * 20.0) * 0.06 * life;
  p.z += cos(life * 7.0 + aSeed * 13.0) * 0.05 * life;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.0 - life) * 5.0 * (2.0 / -mv.z);
}`;

const EMBER_FRAGMENT = /* glsl */ `
varying float vLife;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = (1.0 - vLife) * (1.0 - d * 2.0);
  gl_FragColor = vec4(vec3(1.0, 0.55, 0.15) * a * 1.5, a);
}`;

/** Zahl der Funken; klein halten, jeder Funke ist ein Punkt im Bild beider Augen. */
const EMBERS = 36;

export function Fire() {
  const light = useRef<PointLight>(null);
  const coals = useRef<MeshStandardMaterial>(null);
  const flames = useMemo(
    () =>
      [0, 1, 2].map(
        (i) =>
          new ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uSeed: { value: i * 0.37 } },
            vertexShader: FLAME_VERTEX,
            fragmentShader: FLAME_FRAGMENT,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side: DoubleSide,
          }),
      ),
    [],
  );
  const emberMaterial = useMemo(
    () => new ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: EMBER_VERTEX, fragmentShader: EMBER_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending }),
    [],
  );
  const emberGeometry = useMemo(() => {
    const g = new BufferGeometry();
    const pos = new Float32Array(EMBERS * 3);
    const seed = new Float32Array(EMBERS);
    for (let i = 0; i < EMBERS; i += 1) {
      // Feste Streuung (goldener Winkel) statt Zufall.
      const r = 0.25 * Math.sqrt((i + 0.5) / EMBERS);
      const a = i * 2.39996;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.12;
      pos[i * 3 + 2] = Math.sin(a) * r * 0.5;
      seed[i] = ((i * 0.618034) % 1 + 1) % 1;
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 1));
    return g;
  }, []);
  const flameGeometry = useMemo(() => new PlaneGeometry(0.62, 0.7).translate(0, 0.35, 0), []);
  const logGeometry = useMemo(() => new CylinderGeometry(0.06, 0.07, 0.62, 10).rotateZ(Math.PI / 2), []);
  useEffect(
    () => () => {
      flames.forEach((m) => m.dispose());
      emberMaterial.dispose();
      emberGeometry.dispose();
      flameGeometry.dispose();
      logGeometry.dispose();
    },
    [flames, emberMaterial, emberGeometry, flameGeometry, logGeometry],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (const m of flames) m.uniforms.uTime!.value = t;
    emberMaterial.uniforms.uTime!.value = t;
    const f = fireFlicker(t);
    if (light.current) light.current.intensity = 7 * f;
    if (coals.current) coals.current.emissiveIntensity = 1.2 + (f - 1) * 3;
  });
  return (
    <group position={FIRE_POSITION} rotation={[0, FIREPLACE.yaw, 0]}>
      {/* Holzscheite, zwei unten, einer quer darüber */}
      <mesh geometry={logGeometry} position={[0, 0.1, -0.06]} rotation={[0, 0.25, 0]}>
        <meshStandardMaterial color="#1e130b" roughness={0.95} />
      </mesh>
      <mesh geometry={logGeometry} position={[0, 0.1, 0.08]} rotation={[0, -0.2, 0]}>
        <meshStandardMaterial color="#24160c" roughness={0.95} />
      </mesh>
      <mesh geometry={logGeometry} position={[0.02, 0.2, 0]} rotation={[0, Math.PI / 2 - 0.3, 0.2]}>
        <meshStandardMaterial color="#1a1009" roughness={0.95} />
      </mesh>
      {/* Glut unter den Scheiten */}
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.3, 20]} />
        <meshStandardMaterial ref={coals} color="#2a0e05" emissive={new Color('#ff5a12')} emissiveIntensity={1.2} roughness={1} />
      </mesh>
      {flames.map((m, i) => (
        <mesh key={i} geometry={flameGeometry} material={m} position={[0, 0.06, 0]} rotation={[0, (i * Math.PI) / 3, 0]} renderOrder={5} />
      ))}
      <points geometry={emberGeometry} material={emberMaterial} renderOrder={6} />
      <pointLight ref={light} position={[0, 0.45, 0.55]} color="#ff9440" intensity={7} distance={8} decay={1.6} />
    </group>
  );
}
