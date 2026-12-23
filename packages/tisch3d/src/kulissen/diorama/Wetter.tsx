/*
 * Himmel und Wetter einer Kulisse: ziehende Wolken, kreisende Vögel und wahlweise Schnee, Regen, Laub oder
 * Glühwürmchen. Je ein Zeichenaufruf. Niederschlag fällt nur außen herum, das Brett bleibt frei.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, BufferGeometry, DoubleSide, Euler, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { zufall, type KulisseDoc, type Wetter } from './doc';

const scratch = { m: new Matrix4(), q: new Quaternion(), e: new Euler(), p: new Vector3(), s: new Vector3() };

/** Ein Schwarm gleicher Körper, je Bild neu gestellt. */
function Schwarm({ geo, farbe, anzahl, ruhig, stelle, dunst = true }: { dunst?: boolean; geo: () => BufferGeometry; farbe: string; anzahl: number; ruhig: boolean; stelle: (i: number, t: number, p: Vector3, e: Euler, s: Vector3) => void }) {
  const mesh = useMemo(() => {
    const im = new InstancedMesh(geo(), new MeshBasicMaterial({ color: farbe, side: DoubleSide, fog: dunst }), anzahl);
    im.frustumCulled = false;
    return im;
  }, [geo, farbe, anzahl, dunst]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  const zeit = useRef(0);
  useFrame((_, dt) => {
    if (!ruhig) zeit.current += Math.min(dt, 0.05);
    const { m, q, e, p, s } = scratch;
    for (let i = 0; i < anzahl; i += 1) {
      e.set(0, 0, 0);
      s.setScalar(1);
      stelle(i, zeit.current, p, e, s);
      mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e), s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

const wolke = () => new IcosahedronGeometry(1, 0);
const flocke = () => new BoxGeometry(0.16, 0.16, 0.16);
const tropfen = () => new BoxGeometry(0.04, 0.8, 0.04);
const funke = () => new IcosahedronGeometry(0.11, 0);
const fluegel = () => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0.2, -1, 0.35, 0, 0, 0, -0.1, 0, 0, 0.2, 0, 0, -0.1, 1, 0.35, 0], 3));
  return g;
};

const NIEDERSCHLAG: Record<Exclude<Wetter, 'klar'>, { geo: () => BufferGeometry; farbe: string; anzahl: number; tempo: number; hoehe: number; wehen: number }> = {
  schnee: { geo: flocke, farbe: '#ffffff', anzahl: 420, tempo: 2, hoehe: 16, wehen: 0.8 },
  regen: { geo: tropfen, farbe: '#a9c7e8', anzahl: 380, tempo: 17, hoehe: 16, wehen: 0 },
  laub: { geo: flocke, farbe: '#d9822b', anzahl: 130, tempo: 1.4, hoehe: 11, wehen: 2.2 },
  funken: { geo: funke, farbe: '#ffe27a', anzahl: 60, tempo: 0, hoehe: 4, wehen: 1.4 },
};

/** Feste Startwerte je Teilchen, damit jedes Bild dieselbe Bahn rechnet. */
function saaten(anzahl: number, saat: number): number[][] {
  const r = zufall(saat);
  return Array.from({ length: anzahl }, () => [r(), r(), r(), r()]);
}

export function Himmelsleben({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const wolken = useMemo(() => saaten(30, 41), []);
  const art = doc.wetter && doc.wetter !== 'klar' ? NIEDERSCHLAG[doc.wetter] : null;
  const teilchen = useMemo(() => saaten(art?.anzahl ?? 0, 43), [art]);
  return (
    <>
      {/* Wolken: je drei Körper bilden eine. */}
      <Schwarm
        geo={wolke}
        dunst={false}
        farbe={doc.wetter === 'regen' ? '#aab6c2' : '#fbfdff'}
        anzahl={30}
        ruhig={ruhig}
        stelle={(i, t, p, _, s) => {
          const [a, b, c] = wolken[i - (i % 3)]!;
          const k = i % 3;
          const x = ((a! * 160 + t * 0.6) % 160) - 80 + (k - 1) * 3;
          p.set(x, 3 + b! * 8 + (k === 1 ? 0.8 : 0), -46 - c! * 20);
          s.set(3 + wolken[i]![3]! * 1.5, 1.4 + (k === 1 ? 0.6 : 0), 2);
        }}
      />
      <Schwarm
        geo={fluegel}
        farbe="#3b4a5a"
        anzahl={5}
        ruhig={ruhig}
        stelle={(i, t, p, e, s) => {
          const w = t * 0.22 + i * 0.35;
          p.set(Math.cos(w) * (20 + i), 11 + Math.sin(w * 2 + i) + i * 0.3, -32 + Math.sin(w) * (14 + i));
          e.set(0, -w, 0);
          s.set(0.8, Math.sin(t * 7 + i * 2), 0.8);
        }}
      />
      {art && (
        <Schwarm
          key={doc.wetter}
          geo={art.geo}
          farbe={art.farbe}
          anzahl={art.anzahl}
          ruhig={ruhig}
          stelle={(i, t, p, e, s) => {
            const [a, b, c, d] = teilchen[i]!;
            const w = a! * Math.PI * 2;
            const r = Math.sqrt((doc.gelaende.frei - 2) ** 2 + b! * (42 ** 2 - (doc.gelaende.frei - 2) ** 2));
            const y = art.tempo ? art.hoehe * (1 - ((c! + (t * art.tempo * (0.8 + d! * 0.4)) / art.hoehe) % 1)) : 0.4 + c! * art.hoehe + Math.sin(t * (0.6 + d!) + a! * 9) * 0.5;
            p.set(Math.cos(w) * r + Math.sin(t * 0.7 + d! * 9) * art.wehen, y, Math.sin(w) * r + Math.cos(t * 0.5 + c! * 9) * art.wehen);
            if (doc.wetter === 'laub') e.set(t * 2 + d! * 9, t + a! * 9, 0);
            // Glühwürmchen leuchten auf und ab.
            if (doc.wetter === 'funken') s.setScalar(0.35 + 0.65 * Math.abs(Math.sin(t * (0.8 + b!) + d! * 9)));
            if (doc.wetter === 'laub') s.set(2, 0.25, 1.4);
          }}
        />
      )}
    </>
  );
}
