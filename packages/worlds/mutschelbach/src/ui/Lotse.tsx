/*
 * Die Figur an der Auskunft und der Begleiter, der zum Ziel führt. Beide sind gewöhnliche Klötzchen-Figuren: die Auskunft
 * ohne Tier, der Begleiter ohne Person. Die Führung selbst rechnet `fuehrung.ts`; nichts wird gesendet.
 */
import { figureFromSeed, type FigureSpec } from '@brett-und-blatt/engine';
import { AvatarRig3D, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Group } from 'three';
import { standHoehe } from '../bruecke';
import { schritt, starte, type Fuehrung } from '../fuehrung';
import type { Marke } from '../karte/ansicht';
import { nebenweltAn } from '../nebenwelt/index';
import type { Welt } from '../welt';

/** Weiter weg wird die Figur an der Auskunft nicht gezeichnet. */
const SICHT = 45;
/** Schneller läuft der Begleiter nie (Rennen der Figur). */
const TEMPO_MIN = 4.5;
const TEMPO_MAX = 10;
const OHNE_VERSATZ = { followBack: 0, followSide: 0, stiffness: 14 };

type Figur = RefObject<{ pos: readonly [number, number, number] | [number, number, number] }>;

function neuePose(x: number, y: number, z: number, yaw: number): AvatarPoseRefState {
  return { pos: [x, y, z], vel: [0, 0, 0], yaw, grounded: true, action: null, clip: 'stehen' };
}

export function AuskunftFigur({ welt, figur }: { welt: Welt; figur: Figur }) {
  const stand = welt.auskunft;
  const gruppe = useRef<Group>(null);
  const spec = useMemo(() => ({ ...figureFromSeed('auskunft'), pet: { ...figureFromSeed('auskunft').pet, kind: 'keins' } }), []);
  const pose = useRef(neuePose(stand?.[0] ?? 0, stand ? standHoehe(welt.relief, stand[0], stand[1]) : 0, stand?.[1] ?? 0, 0));
  useFrame(() => {
    const pos = figur.current?.pos;
    if (!gruppe.current || !stand || !pos) return;
    const d = Math.hypot(pos[0] - stand[0], pos[2] - stand[1]);
    gruppe.current.visible = d < SICHT;
    // Wer herankommt, den schaut sie an.
    pose.current.yaw = d < 8 ? Math.atan2(pos[0] - stand[0], pos[2] - stand[1]) : 0;
  });
  if (!stand) return null;
  return (
    <group ref={gruppe}>
      <AvatarRig3D spec={spec} poseRef={pose} quality="einfach" showPet={false} outline={false} />
    </group>
  );
}

export function Lotse({ welt, spec, marke, figur, outline }: { welt: Welt; spec: FigureSpec; marke: Marke; figur: Figur; outline: boolean }) {
  const tier = useMemo(() => (spec.pet.kind === 'keins' ? { ...spec, pet: { ...spec.pet, kind: 'fuchs' } } : spec), [spec]);
  const gruppe = useRef<Group>(null);
  const stand = useRef<Fuehrung | null>(null);
  const vorher = useRef<readonly [number, number] | null>(null);
  const tempo = useRef(TEMPO_MIN);
  const [start] = useState(() => figur.current?.pos ?? [0, 0, 0]);
  const pose = useRef(neuePose(start[0], start[1], start[2], 0));
  useEffect(() => {
    stand.current = null;
  }, [marke]);
  useFrame((_, dt) => {
    const pos = figur.current?.pos;
    if (!gruppe.current || !pos) return;
    const verborgen = Boolean(nebenweltAn(pos[0], pos[2]));
    gruppe.current.visible = !verborgen;
    if (verborgen) return;
    const hier: readonly [number, number] = [pos[0], pos[2]];
    const ziel: readonly [number, number] = [marke.x, marke.z];
    const gegangen = vorher.current ? Math.hypot(hier[0] - vorher.current[0], hier[1] - vorher.current[1]) / Math.max(1e-3, dt) : 0;
    vorher.current = hier;
    // Etwas schneller als die Figur, damit er vorn bleibt.
    tempo.current += (Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, gegangen * 1.2)) - tempo.current) * Math.min(1, dt * 3);
    const alt = stand.current ?? starte(welt, hier, ziel);
    const neu = schritt(welt, alt, hier, ziel, dt, tempo.current);
    stand.current = neu;
    const p = pose.current;
    p.pos = [neu.pos[0], standHoehe(welt.relief, neu.pos[0], neu.pos[1]), neu.pos[1]];
    p.yaw = neu.yaw;
    p.clip = neu.wartet ? 'stehen' : 'gehen';
  });
  return (
    <group ref={gruppe}>
      <AvatarRig3D spec={tier} poseRef={pose} quality="einfach" hidePerson showPet petConfig={OHNE_VERSATZ} outline={outline} />
    </group>
  );
}
