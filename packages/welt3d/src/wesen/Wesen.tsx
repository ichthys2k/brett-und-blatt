/*
 * Bewohner und Tiere zeichnen (#2116, Etappe 3 des Ausbaus). Wo sie sind, rechnet `weltbau/wesen` aus Kennung und Uhr;
 * hier kommen Figuren, Bewegungen und die Antwort auf die eigene Figur dazu (Bewohner drehen sich her und sagen ihren
 * Satz, scheue Tiere weichen aus). Nur in der Nähe und höchstens wenige zugleich, damit Handys mitkommen.
 */
import { figureFromSeed } from '@brett-und-blatt/engine';
import { ladeKenneyAnimiert } from '@brett-und-blatt/kenney3d';
import { lageAuf, SAETZE, taktBei, TIERE, wegBei, type Lage, type LebensRaum, type Weg, type Wesen as WesenDoc } from '@brett-und-blatt/weltbau';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AnimationMixer, CanvasTexture, SRGBColorSpace, type AnimationAction, type Group, type Sprite } from 'three';
import { AvatarRig3D, type AvatarPoseRefState } from '../avatar/AvatarRig3D';

export interface WesenProps {
  wesen: readonly WesenDoc[];
  umgebung: LebensRaum;
  /** Höhe des Bodens. */
  boden: (x: number, z: number) => number;
  /** Ort der eigenen Figur bzw. Blickpunkt der Kamera. */
  fokus: () => readonly [number, number, number];
  /** Auf die eigene Figur antworten (im Editor nicht). */
  reagiert?: boolean;
  weite?: number;
}

const BEWOHNER_MAX = 8;
const TIERE_MAX = 24;

interface Kopf {
  w: WesenDoc;
  i: number;
}

/** Lage je Bild; der Weg eines Takts wird nur einmal gerechnet. */
function useLage(w: WesenDoc, i: number, umg: LebensRaum): () => Lage {
  const weg = useRef<{ weg: Weg; w: WesenDoc; umg: LebensRaum } | null>(null);
  return () => {
    const { takt, sek } = taktBei(w, i, Date.now());
    if (!weg.current || weg.current.weg.takt !== takt || weg.current.w !== w || weg.current.umg !== umg) weg.current = { weg: wegBei(w, i, takt, umg), w, umg };
    return lageAuf(weg.current.weg, sek);
  };
}

function Tier({ w, i, umgebung, boden, fokus, reagiert }: Kopf & Pick<WesenProps, 'umgebung' | 'boden' | 'fokus' | 'reagiert'>) {
  const art = TIERE[w.a as keyof typeof TIERE];
  const lage = useLage(w, i, umgebung);
  const gruppe = useRef<Group>(null);
  const [modell, setModell] = useState<{ scene: Group; mixer: AnimationMixer; aktionen: Map<string, AnimationAction> } | null>(null);
  useEffect(() => {
    let lebt = true;
    ladeKenneyAnimiert({ kit: art.kit, model: art.model })
      .then(({ scene, animations }) => {
        if (!lebt) return;
        const s = scene.clone(true);
        const mixer = new AnimationMixer(s);
        setModell({ scene: s, mixer, aktionen: new Map(animations.map((a) => [a.name, mixer.clipAction(a)])) });
      })
      .catch(() => {});
    return () => {
      lebt = false;
    };
  }, [art]);
  const laeuft = useRef<AnimationAction | null>(null);
  const weich = useRef({ x: 0, z: 0, yaw: null as number | null });

  useFrame((_, dt) => {
    const g = gruppe.current;
    if (!g || !modell) return;
    const l = lage();
    // Ausweichen: vom Menschen weg, höchstens anderthalb Meter, und nie in etwas Festes.
    let [dx, dz, flieht] = [0, 0, false];
    if (reagiert && art.scheu > 0) {
      const [fx, , fz] = fokus();
      const d = Math.hypot(l.x - fx, l.z - fz);
      if (d < art.scheu && d > 0.01) {
        const k = Math.min(1.5, art.scheu - d) / d;
        [dx, dz] = [(l.x - fx) * k, (l.z - fz) * k];
        if (umgebung.frei(l.x + dx, l.z + dz)) flieht = true;
        else [dx, dz] = [0, 0];
      }
    }
    const o = weich.current;
    const k = Math.min(1, dt * 5);
    const nochUnterwegs = Math.hypot(dx - o.x, dz - o.z) > 0.15;
    o.x += (dx - o.x) * k;
    o.z += (dz - o.z) * k;
    const zielYaw = flieht && nochUnterwegs ? Math.atan2(dx - o.x, dz - o.z) : l.yaw;
    o.yaw = o.yaw === null ? zielYaw : o.yaw + Math.atan2(Math.sin(zielYaw - o.yaw), Math.cos(zielYaw - o.yaw)) * Math.min(1, dt * 8);
    const [x, z] = [l.x + o.x, l.z + o.z];
    g.position.set(x, boden(x, z) + (w.a === 'biene' ? 1 + Math.sin(Date.now() / 300 + i) * 0.25 : 0), z);
    g.rotation.y = o.yaw;
    const name = nochUnterwegs ? 'run' : l.tut === 'gehen' ? 'walk' : l.tut === 'fressen' ? 'eat' : 'idle';
    const a = modell.aktionen.get(name) ?? null;
    if (a !== laeuft.current) {
      laeuft.current?.fadeOut(0.2);
      a?.reset().fadeIn(0.2).play();
      laeuft.current = a;
    }
    modell.mixer.update(dt);
  });

  return (
    <group ref={gruppe} scale={art.skala}>
      {modell && <primitive object={modell.scene} />}
    </group>
  );
}

/** Sprechblase mit einem der festen Sätze. */
function useBlase(text: string): CanvasTexture {
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 112;
    const g = c.getContext('2d');
    if (g) {
      g.font = '600 44px system-ui, sans-serif';
      const breit = Math.min(752, g.measureText(text).width + 56);
      g.fillStyle = 'rgba(255,250,236,.95)';
      g.beginPath();
      g.roundRect((768 - breit) / 2, 8, breit, 92, 30);
      g.fill();
      g.fillStyle = '#2b1d0e';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 384, 56, 720);
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}

function Bewohner({ w, i, umgebung, boden, fokus, reagiert }: Kopf & Pick<WesenProps, 'umgebung' | 'boden' | 'fokus' | 'reagiert'>) {
  const lage = useLage(w, i, umgebung);
  const figur = useMemo(() => figureFromSeed(`${w.id}/${i}`), [w.id, i]);
  const pose = useRef<AvatarPoseRefState>({ pos: [w.p[0], w.p[1], w.p[2]], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' });
  const blase = useRef<Sprite>(null);
  const map = useBlase(SAETZE[(w.s ?? i) % SAETZE.length]!);
  // Vor den Figuren rechnen, damit sie im selben Bild richtig stehen.
  useFrame(() => {
    const l = lage();
    const y = boden(l.x, l.z);
    let { yaw } = l;
    let nah = false;
    if (reagiert) {
      const [fx, , fz] = fokus();
      nah = Math.hypot(l.x - fx, l.z - fz) < 3.2;
      if (nah && l.tut !== 'gehen' && l.tut !== 'sitzen') yaw = Math.atan2(fx - l.x, fz - l.z);
    }
    const p = pose.current;
    p.pos = [l.x, l.tut === 'sitzen' ? y + 0.12 : y, l.z];
    p.yaw = yaw;
    p.clip = l.tut === 'gehen' ? 'gehen' : 'stehen';
    p.action = l.tut === 'sitzen' ? 'sitzen' : nah && l.tut === 'stehen' ? 'winken' : null;
    p.vel = l.tut === 'gehen' ? [Math.sin(yaw) * 1.1, 0, Math.cos(yaw) * 1.1] : [0, 0, 0];
    const b = blase.current;
    if (b) {
      b.visible = nah;
      b.position.set(l.x, y + 1.9, l.z);
    }
  });
  return (
    <>
      <AvatarRig3D spec={figur} poseRef={pose as RefObject<AvatarPoseRefState>} quality="einfach" showPet={false} outline={false} seed={i} />
      <sprite ref={blase} visible={false} scale={[2.4, 0.35, 1]} raycast={() => {}}>
        <spriteMaterial map={map} transparent toneMapped={false} />
      </sprite>
    </>
  );
}

export function Wesen({ wesen, umgebung, boden, fokus, reagiert = true, weite = 45 }: WesenProps) {
  const [sicht, setSicht] = useState<Kopf[]>([]);
  const takt = useRef({ pruef: 0, ids: '', liste: wesen });
  useFrame(() => {
    const jetzt = Date.now();
    if (jetzt < takt.current.pruef && takt.current.liste === wesen) return;
    takt.current.pruef = jetzt + 700;
    takt.current.liste = wesen;
    const [x, , z] = fokus();
    const nah = wesen
      .map((w) => ({ w, d: Math.hypot(w.p[0] - x, w.p[2] - z) - w.r }))
      .filter((e) => e.d < weite)
      .sort((a, b) => a.d - b.d);
    const neu: Kopf[] = [];
    let [bewohner, tiere] = [0, 0];
    for (const { w } of nah)
      for (let i = 0; i < w.n; i += 1) {
        if (w.a === 'bewohner' ? bewohner >= BEWOHNER_MAX : tiere >= TIERE_MAX) continue;
        if (w.a === 'bewohner') bewohner += 1;
        else tiere += 1;
        neu.push({ w, i });
      }
    const ids = neu.map((k) => `${k.w.id}/${k.i}/${k.w.a}/${k.w.r}/${k.w.p.join(',')}/${k.w.s ?? ''}`).join('|');
    if (ids !== takt.current.ids) {
      takt.current.ids = ids;
      setSicht(neu);
    }
  });
  return (
    <>
      {sicht.map(({ w, i }) => (
        <Suspense key={`${w.id}/${i}/${w.a}`} fallback={null}>
          {w.a === 'bewohner' ? (
            <Bewohner w={w} i={i} umgebung={umgebung} boden={boden} fokus={fokus} reagiert={reagiert} />
          ) : (
            <Tier w={w} i={i} umgebung={umgebung} boden={boden} fokus={fokus} reagiert={reagiert} />
          )}
        </Suspense>
      ))}
    </>
  );
}
