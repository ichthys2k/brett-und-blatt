/*
 * Zeichnet eine Kulissendatei um den Spieltisch: Himmel, Gelände, Teich, Kenney-Teile und Bewegtes. Die Welt beginnt
 * direkt am Brett und kippt in der Ferne weg. Ein Sonnenlicht, keine Schattenkarten, keine Nachbearbeitung.
 */
import { useFrame } from '@react-three/fiber';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BackSide, BufferGeometry, Color, Float32BufferAttribute, RingGeometry, type Group, type Mesh } from 'three';
import { useBodenkachel } from '../bausteine/bodenkachel';
import { TableBursts, boardPieces, detectBursts, type BoardPieces } from '../bausteine/Funken';
import { reducedMotion } from '../bausteine/licht';
import type { BackdropProps, Footprint } from '../types';
import { kulissenKarte, kulissenStoff } from './bodenstoff';
import { MEER_Y, WELT_M, gelaendeNetz, hoehe, platzierungen, senke, type KulisseDoc } from './doc';
import { FesteTeile } from './Fest';
import { Gras, Muehle, Rauch, Schmetterlinge, Tiere, type Anlass } from './Leben';
import { Himmelsleben } from './Wetter';

/** Die Welt wächst mit großen Brettern, damit sie unmittelbar dahinter beginnt. */
export const dioramaMass = (doc: KulisseDoc, footprint: Footprint): number => Math.max(1, footprint.radius / ((doc.gelaende.frei - 1) * WELT_M));

const HIMMEL_FRAG = `uniform vec3 oben;
uniform vec3 horizont;
varying vec3 v;
void main() {
  float t = smoothstep(-0.34, 0.15, normalize(v).y);
  gl_FragColor = vec4(mix(horizont, oben, t), 1.0);
  #include <colorspace_fragment>
}`;

function Himmel({ oben, horizont, radius }: { oben: string; horizont: string; radius: number }) {
  const uniforms = useMemo(() => ({ oben: { value: new Color(oben) }, horizont: { value: new Color(horizont) } }), [oben, horizont]);
  return (
    <mesh renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[radius, 24, 16]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader="varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
        // Die Kamera schaut hinab: Der sichtbare Horizont liegt unter der Waagrechten.
        fragmentShader={HIMMEL_FRAG}
      />
    </mesh>
  );
}

function Boden({ doc }: { doc: KulisseDoc }) {
  const geo = useMemo(() => {
    const netz = gelaendeNetz(doc);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(netz.positions, 3));
    const farbe = new Color();
    const linear = netz.farben.slice();
    for (let i = 0; i < linear.length; i += 3) farbe.setRGB(linear[i]!, linear[i + 1]!, linear[i + 2]!, 'srgb').toArray(linear, i);
    g.setAttribute('color', new Float32BufferAttribute(linear, 3));
    g.setAttribute('normal', new Float32BufferAttribute(netz.normalen, 3));
    return g;
  }, [doc]);
  useEffect(() => () => geo.dispose(), [geo]);
  // Beim Ziehen im Kulissenmodus darf die Karte hinterherhinken, statt die Maus zu bremsen.
  const spaeter = useDeferredValue(doc);
  const karte = useMemo(() => kulissenKarte(spaeter), [spaeter]);
  useEffect(() => () => karte.dispose(), [karte]);
  const halter = useMemo(() => ({ value: null as typeof karte | null }), []);
  halter.value = karte;
  const kachel = useBodenkachel();
  const stoff = useMemo(() => kulissenStoff(halter, kachel), [halter, kachel]);
  useEffect(() => () => stoff.dispose(), [stoff]);
  return <mesh geometry={geo} material={stoff} receiveShadow />;
}

function Teich({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const t = doc.teich!;
  const glanz = useRef<Mesh>(null);
  const zeit = useRef(0);
  useFrame((_, dt) => {
    if (!ruhig) zeit.current += Math.min(dt, 0.05);
    glanz.current?.scale.setScalar(0.45 + 0.5 * ((zeit.current * 0.22) % 1));
  });
  const y = hoehe(doc, t.x + t.rx * 1.3, t.z) - 0.35;
  return (
    <group position={[t.x, y, t.z]} scale={[t.rx * 1.12, 1, t.rz * 1.12]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 28]} />
        <meshLambertMaterial color="#4aa9dc" />
      </mesh>
      <mesh ref={glanz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.78, 0.82, 32]} />
        <meshBasicMaterial color="#cfeeff" transparent opacity={0.5} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Wasser rund um eine Insel: ein Ring, der mit der Ferne wegkippt, mit sanften Schaumkreisen an der Küste. */
function Meer({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const meer = doc.meer!;
  const geo = useMemo(() => {
    const g = new RingGeometry(meer.radius - 7, doc.gelaende.halb, 72, 24);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i += 1) pos.setY(i, MEER_Y - senke(doc, pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, [doc, meer.radius]);
  useEffect(() => () => geo.dispose(), [geo]);
  const wellen = useRef<Group>(null);
  const zeit = useRef(0);
  useFrame((_, dt) => {
    if (!ruhig) zeit.current += Math.min(dt, 0.05);
    if (wellen.current) wellen.current.position.y = Math.sin(zeit.current * 0.9) * 0.09;
  });
  return (
    <>
      <group ref={wellen}>
        <mesh geometry={geo}>
          <meshLambertMaterial color={meer.farbe} />
        </mesh>
      </group>
    </>
  );
}

/** Meldet Züge: bei Schlagen oder Krönen „groß“. */
function useAnlass(spec: BackdropProps['spec']): Anlass {
  const [anlass, setAnlass] = useState<Anlass>({ nr: 0, gross: false });
  const vorher = useRef<{ zuege: string; steine: BoardPieces } | null>(null);
  useEffect(() => {
    if (!spec) return;
    // Nur echte Änderungen an den Dingen auf dem Tisch zählen, nicht jedes neue Zeichnen.
    const zuege = spec.objects.map((o) => `${o.id}:${o.spot.zone}:${String(o.spot.at)}`).join('|');
    const steine = boardPieces(spec);
    const alt = vorher.current;
    vorher.current = { zuege, steine };
    if (alt && alt.zuege !== zuege) setAnlass((a) => ({ nr: a.nr + 1, gross: detectBursts(alt.steine, steine).length > 0 }));
  }, [spec]);
  return anlass;
}

export function Diorama({ doc, spec, footprint, worldScale = 1, yOffset = 0 }: BackdropProps & { doc: KulisseDoc }) {
  const s = Math.max(0.1, worldScale);
  const k = s * dioramaMass(doc, footprint);
  // Schatten nur im näheren Umkreis: dort sind sie scharf, weiter weg verschluckt sie der Dunst.
  const schattenWeit = 45 * k * WELT_M;
  const teile = useMemo(() => platzierungen(doc), [doc]);
  const ruhig = reducedMotion();
  const anlass = useAnlass(spec);
  return (
    <>
      <color attach="background" args={[doc.himmel.horizont]} />
      <fog attach="fog" args={[doc.himmel.horizont, 2.1 * k, 4.6 * k]} />
      <hemisphereLight args={['#eaf4ff', '#8c9a62', 1.5]} />
      <directionalLight
        position={[2 * s, 3 * s, 1.2 * s]}
        intensity={1.9}
        color="#fff0d0"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-schattenWeit}
        shadow-camera-right={schattenWeit}
        shadow-camera-top={schattenWeit}
        shadow-camera-bottom={-schattenWeit}
        shadow-camera-near={0.5 * s}
        shadow-camera-far={8 * s}
        shadow-bias={-0.0005}
        shadow-normalBias={0.006}
      />
      <Himmel oben={doc.himmel.oben} horizont={doc.himmel.horizont} radius={8 * s} />
      {/* Knapp unter der Tischfläche, damit nichts mit dem Brett flimmert. */}
      <group position={[0, yOffset - 0.012 * s, 0]} scale={k * WELT_M}>
        <Boden doc={doc} />
        {doc.teich && <Teich doc={doc} ruhig={ruhig} />}
        {doc.meer && <Meer doc={doc} ruhig={ruhig} />}
        <FesteTeile liste={teile} />
        <Gras doc={doc} ruhig={ruhig} />
        <Tiere doc={doc} ruhig={ruhig} anlass={anlass} />
        <Schmetterlinge doc={doc} ruhig={ruhig} />
        {doc.muehle && <Muehle doc={doc} ruhig={ruhig} />}
        <Rauch doc={doc} ruhig={ruhig} />
        <Himmelsleben doc={doc} ruhig={ruhig} />
      </group>
      <group position={[0, yOffset, 0]} scale={s}>
        <TableBursts spec={spec} />
      </group>
    </>
  );
}
