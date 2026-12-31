/*
 * Die zwei Kulissen des Schachgartens am 3D-Schach, beide aus `ort.ts`: „Am Tisch sitzen“ (Umgebung in Originalgröße,
 * 1 m = 1 m) und „Miniaturwelt“ (1 m = 3 cm am Tisch, gezeichnet vom Diorama). Bewusst nicht in `BACKDROPS`: Ohne den
 * Testschalter taucht nichts davon auf.
 */
import { useMemo } from 'react';
import { BackSide, Color } from 'three';
import { squareFootprint } from '../tischart';
import type { BackdropProps } from '../types';
import { Diorama } from '../diorama/Diorama';
import { WELT_M, type KulisseDoc } from '../diorama/doc';
import { FesteTeile } from '../diorama/Fest';
import { trayX } from '../marktplatz/Marktplatz';
import { TISCH, fernBaeume, kulissenTeile, versetzt, type OrtTeil } from './ort';
import type { SchachAnsicht } from './wahl';

/** Halbe Kante des Bretts am Tisch (Meter), wie beim 3D-Schach. */
const BRETT_HALB = squareFootprint(0.45).halfWidth;
const ABLAGE = { breite: 0.088, hoehe: 0.018, tiefe: 0.42 };

/** Zwei Ablagebretter für geschlagene Figuren (Maße wie auf dem Marktplatz). */
function Ablagen({ worldScale = 1, yOffset = 0 }: BackdropProps) {
  return (
    <group position={[0, yOffset, 0]} scale={worldScale}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * trayX(BRETT_HALB), ABLAGE.hoehe / 2, 0]} receiveShadow castShadow>
          <boxGeometry args={[ABLAGE.breite, ABLAGE.hoehe, ABLAGE.tiefe]} />
          <meshStandardMaterial color="#6b4526" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

const HIMMEL = { oben: '#6fb0e8', horizont: '#dcecf2' };
const GRAS = '#7fa84e';
const HIMMEL_FRAG = `uniform vec3 oben;
uniform vec3 horizont;
varying vec3 v;
void main() {
  gl_FragColor = vec4(mix(horizont, oben, smoothstep(0.0, 0.35, normalize(v).y)), 1.0);
  #include <colorspace_fragment>
}`;

/** Weiche Hügel weit draußen (Andeutung der Alb). */
const HUEGEL = Array.from({ length: 11 }, (_, i) => {
  const w = (i / 11) * Math.PI * 2 + 0.3;
  return { x: Math.cos(w) * 75, z: Math.sin(w) * 75, r: 22 + ((i * 7) % 11), h: 7 + ((i * 5) % 7) };
});

function AmTisch(props: BackdropProps) {
  const { worldScale: s = 1, yOffset = 0 } = props;
  // Der Tisch steht im Ursprung; die Welt liegt eine Tischhöhe tiefer.
  const teile = useMemo(() => [...kulissenTeile(), ...fernBaeume()].map((t) => versetzt(t, -TISCH.x, -TISCH.z)), []);
  const himmel = useMemo(() => ({ oben: { value: new Color(HIMMEL.oben) }, horizont: { value: new Color(HIMMEL.horizont) } }), []);
  return (
    <>
      <color attach="background" args={[HIMMEL.horizont]} />
      <fog attach="fog" args={[HIMMEL.horizont, 25 * s, 110 * s]} />
      <hemisphereLight args={['#eaf4ff', '#7d8a55', 1.5]} />
      <directionalLight position={[2 * s, 3 * s, 1.2 * s]} intensity={1.7} color="#fff0d0" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-3 * s} shadow-camera-right={3 * s} shadow-camera-top={3 * s} shadow-camera-bottom={-3 * s} shadow-camera-near={0.5 * s} shadow-camera-far={8 * s} shadow-bias={-0.0005} shadow-normalBias={0.02} />
      <mesh renderOrder={-1} frustumCulled={false} scale={90 * s}>
        <sphereGeometry args={[1, 24, 16]} />
        <shaderMaterial
          side={BackSide}
          depthWrite={false}
          fog={false}
          uniforms={himmel}
          vertexShader="varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
          fragmentShader={HIMMEL_FRAG}
        />
      </mesh>
      <group position={[0, yOffset - TISCH.hoehe * s, 0]} scale={s}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <circleGeometry args={[85, 40]} />
          <meshLambertMaterial color={GRAS} />
        </mesh>
        {HUEGEL.map((h, i) => (
          <mesh key={i} position={[h.x, 0, h.z]} scale={[h.r, h.h, h.r]}>
            <sphereGeometry args={[1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshLambertMaterial color="#6f9466" />
          </mesh>
        ))}
        <FesteTeile liste={teile} />
      </group>
      <Ablagen {...props} />
    </>
  );
}

/** Unter dem Brett und den Ablagen bleibt die Miniaturwelt leer: Dort steht das Brett für den Tisch selbst. */
const unterDemBrett = (t: OrtTeil): boolean => Math.abs(t.pos[0]) < (trayX(BRETT_HALB) + ABLAGE.breite / 2) / WELT_M + 0.3 && Math.abs(t.pos[2]) < ABLAGE.tiefe / 2 / WELT_M + 0.2;

/** Der Schachgarten als Kulissendatei: dieselben Teile, mit dem Tisch in der Mitte. */
export function schachDiorama(): KulisseDoc {
  const teile = kulissenTeile()
    .map((t) => versetzt(t, -TISCH.x, -TISCH.z))
    .filter((t) => !unterDemBrett(t));
  return {
    v: 1,
    id: 'schachgarten',
    name: 'Schachgarten Oferdingen',
    himmel: HIMMEL,
    // `frei` 12 m hält den Maßstab bei 1 m = 3 cm (`dioramaMass`).
    gelaende: { frei: 12, halb: 70, kruemmungAb: 36, kruemmung: 0.012, huegel: [], farben: { wiese: GRAS, weide: '#8fb55a', acker: '#9c7b4f', matsch: '#7d6445', hof: '#b7a98c', weizen: '#d5bd62' } },
    flaechen: [],
    wege: [],
    streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 60, groesse: [3.5, 5.5], saat: 68, ring: [30, 55] }],
    reihen: [],
    zaeune: [],
    gruppen: [{ name: 'Schachgarten', x: 0, z: 0, teile }],
    tiere: [],
    rauch: [],
    gras: { anzahl: 500, bis: 32, farbe: '#6d9a3f' },
  };
}

function Miniatur(props: BackdropProps) {
  const doc = useMemo(schachDiorama, []);
  return (
    <>
      <Diorama {...props} doc={doc} />
      <Ablagen {...props} />
    </>
  );
}

/** Blick in den Einheiten des 3D-Schachs (20 je Meter am Tisch). */
export interface SchachBlick {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  far: number;
  maxPolar: number;
}

export const SCHACH_KULISSEN: Readonly<Record<SchachAnsicht, { Component: (props: BackdropProps) => React.ReactNode; blick: SchachBlick }>> = {
  // Sitzhöhe: flacher Blick, damit hinter dem Brett der Ort und der Horizont zu sehen sind.
  tisch: { Component: AmTisch, blick: { position: [0, 8, 15], target: [0, 3, -4], fov: 50, far: 2400, maxPolar: 1.45 } },
  miniatur: { Component: Miniatur, blick: { position: [0, 11.4, 13.8], target: [0, 0.4, -0.2], fov: 42, far: 600, maxPolar: 1.3 } },
};
