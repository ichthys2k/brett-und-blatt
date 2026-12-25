/*
 * Bewegtes in einer Kulisse: Tiere (Kenney Cube Pets mit eigenen Bewegungen), Gras im Wind, Schmetterlinge,
 * Windrad und Rauch. Alles in Weltmetern; bei „weniger Bewegung“ steht es still.
 */
import { kenneyKitUrls } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimationMixer, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LoadingManager, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3, Euler, type AnimationAction, type AnimationClip } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { hoehe, inEllipse, bodenArt, nass, zufall, type KulisseDoc } from './doc';

interface Modell {
  scene: Group;
  animations: AnimationClip[];
}

const cache = new Map<string, Promise<Modell>>();

/** Lädt ein Modell samt Knoten und Bewegungen (der Baukasten-Lader legt die Knoten flach). */
function lade(kit: string, model: string): Promise<Modell> {
  const key = `${kit}/${model}`;
  let p = cache.get(key);
  if (!p) {
    const urls = kenneyKitUrls(kit);
    const manager = new LoadingManager();
    manager.setURLModifier((url) => Object.entries(urls?.textures ?? {}).find(([rel]) => url.endsWith(rel))?.[1] ?? url);
    p = urls?.models[model] ? new GLTFLoader(manager).loadAsync(urls.models[model]!) : Promise.reject(new Error(`Unbekannt: ${key}`));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

function useModell(kit: string, model: string): Modell | null {
  const [m, setM] = useState<Modell | null>(null);
  useEffect(() => {
    let alive = true;
    lade(kit, model).then(
      (d) => alive && setM(d),
      (e: unknown) => console.warn('Modell fehlt', kit, model, e),
    );
    return () => {
      alive = false;
    };
  }, [kit, model]);
  return m;
}

function Tier({ doc, art, x, z, r, groesse, tempo, saat, ruhig, anlass }: { doc: KulisseDoc; art: string; x: number; z: number; r: number; groesse: number; tempo: number; saat: number; ruhig: boolean; anlass: Anlass }) {
  const modell = useModell('cube-pets', art);
  const figur = useMemo(() => {
    const kopie = modell?.scene.clone(true) ?? null;
    kopie?.traverse((o) => {
      o.castShadow = true;
    });
    return kopie;
  }, [modell]);
  const gruppe = useRef<Group>(null);
  const zustand = useRef<{ mixer?: AnimationMixer; laeufe: Record<string, AnimationAction>; ziel: [number, number]; pos: [number, number]; warten: number; rnd: () => number; lauf: string } | null>(null);
  useEffect(() => {
    if (!figur || !modell) return;
    const rnd = zufall(saat);
    const mixer = new AnimationMixer(figur);
    const laeufe: Record<string, AnimationAction> = {};
    for (const a of modell.animations) laeufe[a.name] = mixer.clipAction(a);
    const start: [number, number] = [x + (rnd() - 0.5) * r, z + (rnd() - 0.5) * r];
    laeufe.idle?.play();
    mixer.update(rnd() * 3);
    zustand.current = { mixer, laeufe, ziel: start, pos: [...start], warten: rnd() * 3, rnd, lauf: 'idle' };
    gruppe.current?.position.set(start[0], hoehe(doc, start[0], start[1]), start[1]);
    gruppe.current?.rotation.set(0, (rnd() - 0.5) * 1.6, 0);
    return () => {
      mixer.stopAllAction();
    };
  }, [figur, modell, doc, x, z, r, saat]);
  const spiele = (name: string) => {
    const s = zustand.current;
    if (!s || s.lauf === name || !s.laeufe[name]) return;
    s.laeufe[s.lauf]?.fadeOut(0.25);
    s.laeufe[name]!.reset().fadeIn(0.25).play();
    s.lauf = name;
  };
  /** Stehen bleiben und sich freuen (Antippen oder etwas ist am Tisch passiert). */
  const freuen = (name: string, dauer: number) => {
    if (!zustand.current || ruhig) return;
    zustand.current.warten = dauer;
    spiele(name);
  };
  const gesehen = useRef(anlass.nr);
  useFrame((_, dt) => {
    const s = zustand.current;
    const g = gruppe.current;
    if (!s || !g || ruhig) return;
    const d = Math.min(dt, 0.05);
    if (gesehen.current !== anlass.nr) {
      gesehen.current = anlass.nr;
      // Bei einem großen Ereignis tanzen alle, sonst schaut ab und zu eines auf.
      if (anlass.gross) freuen('dance', 2.5);
      else if (s.rnd() < 0.2) freuen('gesture-positive', 1.5);
    }
    const dx = s.ziel[0] - s.pos[0];
    const dz = s.ziel[1] - s.pos[1];
    const rest = Math.hypot(dx, dz);
    if (s.warten > 0) {
      s.warten -= d;
      // Beim Stehen zum Tisch schauen: von vorn sind die Würfeltiere zu erkennen.
      g.rotation.y += -g.rotation.y * Math.min(1, d * 1.5);
    } else if (rest < 0.2) {
      const w = s.rnd() * Math.PI * 2;
      const q = Math.sqrt(s.rnd()) * r;
      s.ziel = [x + Math.cos(w) * q, z + Math.sin(w) * q];
      s.warten = 2 + s.rnd() * 5;
      spiele(s.rnd() < 0.5 ? 'eat' : 'idle');
    } else {
      spiele('walk');
      const schritt = Math.min(rest, tempo * d);
      s.pos = [s.pos[0] + (dx / rest) * schritt, s.pos[1] + (dz / rest) * schritt];
      g.position.set(s.pos[0], hoehe(doc, s.pos[0], s.pos[1]), s.pos[1]);
      const soll = Math.atan2(dx, dz);
      let diff = soll - g.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      g.rotation.y += diff * Math.min(1, d * 8);
    }
    s.mixer?.update(d);
  });
  return (
    <group
      ref={gruppe}
      onClick={(e) => {
        e.stopPropagation();
        freuen('gesture-positive', 2);
      }}
    >
      {figur && <primitive object={figur} scale={groesse} />}
    </group>
  );
}

/** Zähler für „am Tisch ist etwas passiert“. */
export interface Anlass {
  nr: number;
  gross: boolean;
}

export function Tiere({ doc, ruhig, anlass }: { doc: KulisseDoc; ruhig: boolean; anlass: Anlass }) {
  return (
    <>
      {doc.tiere.flatMap((t, i) => Array.from({ length: t.anzahl }, (_, k) => <Tier key={`${t.art}-${i}-${k}`} doc={doc} {...t} saat={i * 100 + k + 1} ruhig={ruhig} anlass={anlass} />))}
    </>
  );
}

/** Grasbüschel: ein Zeichenaufruf, der Wind läuft in der Grafikkarte. */
export function Gras({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const uZeit = useMemo(() => ({ value: 0 }), []);
  const mesh = useMemo(() => {
    const geo = new BufferGeometry();
    const p: number[] = [];
    for (let k = 0; k < 3; k += 1) {
      const w = (k / 3) * Math.PI * 2;
      const cx = Math.cos(w) * 0.16;
      const cz = Math.sin(w) * 0.16;
      p.push(cx - 0.09, 0, cz, cx + 0.09, 0, cz, cx * 2, 0.5, cz * 2);
    }
    geo.setAttribute('position', new Float32BufferAttribute(p, 3));
    // Unbeleuchtet: beidseitige Halme wären von hinten dunkel.
    const mat = new MeshBasicMaterial({ color: doc.gras.farbe, side: DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uZeit = uZeit;
      s.vertexShader = `uniform float uZeit;\n${s.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float welle = sin(uZeit * 1.7 + instanceMatrix[3].x * 0.22 + instanceMatrix[3].z * 0.17);
        transformed.x += welle * position.y * 0.35;`,
      );
    };
    const im = new InstancedMesh(geo, mat, doc.gras.anzahl);
    const rnd = zufall(11);
    const m = new Matrix4();
    const q = new Quaternion();
    const farbe = new Color();
    let n = 0;
    for (let i = 0; i < doc.gras.anzahl * 4 && n < doc.gras.anzahl; i += 1) {
      const w = rnd() * Math.PI * 2;
      const a = doc.gelaende.frei - 1;
      const d = Math.sqrt(a * a + rnd() * (doc.gras.bis ** 2 - a * a));
      const x = Math.cos(w) * d;
      const z = Math.sin(w) * d;
      const art = bodenArt(doc, x, z);
      if ((art !== 'wiese' && art !== 'weide') || nass(doc, x, z) || (doc.teich && inEllipse(doc.teich, x, z, 0.5))) continue;
      const s = 0.7 + rnd() * 0.9;
      q.setFromEuler(new Euler(0, rnd() * Math.PI, 0));
      im.setMatrixAt(n, m.compose(new Vector3(x, hoehe(doc, x, z), z), q, new Vector3(s, s, s)));
      im.setColorAt(n, farbe.setScalar(0.9 + rnd() * 0.2));
      n += 1;
    }
    im.count = n;
    return im;
  }, [doc, uZeit]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  useFrame((_, dt) => {
    if (!ruhig) uZeit.value += Math.min(dt, 0.05);
  });
  return <primitive object={mesh} />;
}

export function Schmetterlinge({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const mesh = useMemo(() => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, -0.35, 0, -0.25, -0.3, 0, 0.2, 0, 0, 0, 0.3, 0, 0.2, 0.35, 0, -0.25], 3));
    const im = new InstancedMesh(geo, new MeshLambertMaterial({ color: '#fff', emissive: '#555', side: DoubleSide }), 10);
    const farben = ['#ffd23f', '#ff8fab', '#ffffff', '#8ecbff'];
    for (let i = 0; i < 10; i += 1) im.setColorAt(i, new Color(farben[i % 4]!));
    im.frustumCulled = false;
    return im;
  }, []);
  const zeit = useRef(0);
  const h = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), e: new Euler(), p: new Vector3(), s: new Vector3() }), []);
  useFrame((_, dt) => {
    if (!ruhig) zeit.current += Math.min(dt, 0.05);
    const t = zeit.current;
    const rnd = zufall(23);
    for (let i = 0; i < 10; i += 1) {
      const w = rnd() * Math.PI * 2;
      const d = doc.gelaende.frei + 1 + rnd() * 14;
      const ph = rnd() * 6;
      const x = Math.cos(w) * d + Math.sin(t * 0.5 + ph) * 3;
      const z = Math.sin(w) * d + Math.cos(t * 0.37 + ph) * 3;
      h.p.set(x, hoehe(doc, x, z) + 1.6 + Math.sin(t * 2 + ph) * 0.4, z);
      h.e.set(0, -t * 0.5 - ph, 0);
      h.s.set(0.2 + 0.8 * Math.abs(Math.cos(t * 11 + ph)), 1, 1);
      mesh.setMatrixAt(i, h.m.compose(h.p, h.q.setFromEuler(h.e), h.s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

/** Windmühle: Turm aus Grundformen, die Flügel sind das Kenney-Modell. */
export function Muehle({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const m = doc.muehle!;
  const modell = useModell('fantasy-town-kit', 'windmill');
  const fluegel = useMemo(() => modell?.scene.clone(true) ?? null, [modell]);
  const rad = useRef<Group>(null);
  useFrame((_, dt) => {
    if (!ruhig && rad.current) rad.current.rotation.z += Math.min(dt, 0.05) * 0.6;
  });
  const h = m.hoehe;
  return (
    <group position={[m.x, hoehe(doc, m.x, m.z), m.z]}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[h * 0.2, h * 0.32, h, 8]} />
        <meshLambertMaterial color="#ece2cc" flatShading />
      </mesh>
      <mesh position={[0, h * 1.15, 0]}>
        <coneGeometry args={[h * 0.28, h * 0.32, 8]} />
        <meshLambertMaterial color="#b4533c" flatShading />
      </mesh>
      <group ref={rad} position={[0, h * 0.88, h * 0.3]}>
        {fluegel && (
          <group scale={h * 0.32} rotation={[0, -Math.PI / 2, 0]}>
            <primitive object={fluegel} />
          </group>
        )}
      </group>
    </group>
  );
}

export function Rauch({ doc, ruhig }: { doc: KulisseDoc; ruhig: boolean }) {
  const gruppe = useRef<Group>(null);
  const zeit = useRef(0);
  useFrame((_, dt) => {
    if (!ruhig) zeit.current += Math.min(dt, 0.05);
    gruppe.current?.children.forEach((c, i) => {
      const t = (zeit.current * 0.16 + i / 6) % 1;
      const [x, y, z] = doc.rauch[0]!;
      c.position.set(x + t * t * 2.5, y + t * 5, z);
      c.scale.setScalar((0.25 + t) * (1 - t * t));
    });
  });
  if (!doc.rauch.length) return null;
  return (
    <group ref={gruppe}>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i}>
          <icosahedronGeometry args={[1.1, 0]} />
          <meshLambertMaterial color="#f4f4f4" flatShading />
        </mesh>
      ))}
    </group>
  );
}
