/*
 * Aufträge in der Stadt zeichnen und zählen (#2116, Etappe 4 des Ausbaus): Marken an den Stationen, Schilder in der Nähe,
 * beim Ankommen rückt der Auftrag weiter. Der Stand liegt je Gerät; die Regeln stehen in `weltbau/auftraege`.
 */
import { ladeKenneyAnimiert } from '@brett-und-blatt/kenney3d';
import { besuche, schild, STATION_NAH, ziele, type AuftragStand, type WeltAuftrag } from '@brett-und-blatt/weltbau';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { AnimationMixer, type Group, type Sprite } from 'three';
import { useBlase } from '../wesen/blase';

export const AUFTRAG_SPEICHER = 'brett-und-blatt:stadtauftraege';
type Staende = Record<string, AuftragStand>;

function laden(): Staende {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(AUFTRAG_SPEICHER) ?? '{}');
    return typeof roh === 'object' && roh !== null ? (roh as Staende) : {};
  } catch {
    return {};
  }
}

/** Ein Auftrag, dessen Stationen sich ändern, fängt neu an. */
const schluessel = (q: WeltAuftrag) => `${q.id}/${q.a}/${q.s.length}/${Math.round(q.s[0]![0])},${Math.round(q.s[0]![2])}`;

export interface AuftraegeProps {
  auftraege: readonly WeltAuftrag[];
  boden: (x: number, z: number) => number;
  fokus: () => readonly [number, number, number];
  /** Im Editor: alle Stationen mit Nummern zeigen, nichts zählen. */
  bauen?: boolean;
  onMeldung?: (text: string) => void;
  onFertig?: (q: WeltAuftrag) => void;
}

function Huhn() {
  const [modell, setModell] = useState<{ scene: Group; mixer: AnimationMixer } | null>(null);
  useEffect(() => {
    let lebt = true;
    ladeKenneyAnimiert({ kit: 'cube-pets', model: 'animal-chick' })
      .then(({ scene, animations }) => {
        if (!lebt) return;
        const s = scene.clone(true);
        const mixer = new AnimationMixer(s);
        const tanz = animations.find((a) => a.name === 'idle');
        if (tanz) mixer.clipAction(tanz).play();
        setModell({ scene: s, mixer });
      })
      .catch(() => {});
    return () => {
      lebt = false;
    };
  }, []);
  useFrame((_, dt) => modell?.mixer.update(dt));
  return modell && <primitive object={modell.scene} scale={0.45} />;
}

function Marke({ p, text, huhn, sichtweite, fokus, gross }: { gross: boolean; p: [number, number, number]; text: string; huhn: boolean; sichtweite: number; fokus: AuftraegeProps['fokus'] }) {
  const gruppe = useRef<Group>(null);
  const stein = useRef<Group>(null);
  const tafel = useRef<Sprite>(null);
  const map = useBlase(text);
  useFrame(({ clock }) => {
    const [x, , z] = fokus();
    const d = Math.hypot(p[0] - x, p[2] - z);
    if (gruppe.current) gruppe.current.visible = d < sichtweite;
    if (tafel.current) tafel.current.visible = gross || d < 25;
    if (stein.current) {
      stein.current.rotation.y = clock.elapsedTime * 1.5;
      stein.current.position.y = 1.3 + Math.sin(clock.elapsedTime * 2) * 0.12;
    }
  });
  return (
    <group ref={gruppe} position={p} scale={gross ? 2.5 : 1}>
      {huhn ? (
        <Huhn />
      ) : (
        <group ref={stein}>
          <mesh raycast={() => {}}>
            <octahedronGeometry args={[0.32]} />
            <meshStandardMaterial color="#ffc93c" emissive="#a86b00" emissiveIntensity={0.7} />
          </mesh>
        </group>
      )}
      <sprite ref={tafel} position={[0, 2.2, 0]} scale={[2.6, 0.38, 1]} raycast={() => {}}>
        <spriteMaterial map={map} transparent toneMapped={false} />
      </sprite>
    </group>
  );
}

export function Auftraege({ auftraege, boden, fokus, bauen = false, onMeldung, onFertig }: AuftraegeProps) {
  const [staende, setStaende] = useState<Staende>(() => (bauen ? {} : laden()));
  const aktuell = useRef(staende);
  const [jetzt, setJetzt] = useState(() => Date.now());
  const pruefZeit = useRef(0);
  useFrame(() => {
    const ms = Date.now();
    if (bauen || ms < pruefZeit.current) return;
    pruefZeit.current = ms + 200;
    // Das Huhn wechselt mit der Zeit den Platz.
    if (ms - jetzt > 5000) setJetzt(ms);
    const [x, y, z] = fokus();
    for (const q of auftraege) {
      const k = schluessel(q);
      for (const i of ziele(q, aktuell.current[k], ms)) {
        const p = q.s[i]!;
        if (Math.hypot(p[0] - x, p[2] - z) > STATION_NAH || Math.abs(boden(p[0], p[2]) - y) > 3) continue;
        const r = besuche(q, aktuell.current[k], i, ms);
        if (!r) continue;
        const war = aktuell.current[k]?.fertig;
        aktuell.current = { ...aktuell.current, [k]: r.stand };
        setStaende(aktuell.current);
        setJetzt(ms);
        try {
          localStorage.setItem(AUFTRAG_SPEICHER, JSON.stringify(aktuell.current));
        } catch {
          // Ohne Speicher zählt der Auftrag nur bis zum Verlassen.
        }
        onMeldung?.(r.text);
        // Der Stempel zählt je Auftrag nur einmal.
        if (r.fertig && !war) onFertig?.(q);
      }
    }
  });
  return (
    <>
      {auftraege.flatMap((q) => {
        const stand = staende[schluessel(q)];
        const offen = bauen ? q.s.map((_, i) => i) : ziele(q, stand, jetzt);
        return offen.map((i) => {
          const [x, , z] = q.s[i]!;
          return (
            <Marke
              key={`${q.id}/${i}`}
              p={[x, boden(x, z), z]}
              text={bauen ? `${schild(q, stand, i)} · Station ${i + 1}` : schild(q, stand, i)}
              huhn={q.a === 'ausreisser'}
              sichtweite={bauen ? 1e6 : q.a === 'suche' ? 12 : 60}
              fokus={fokus}
              gross={bauen}
            />
          );
        });
      })}
    </>
  );
}
