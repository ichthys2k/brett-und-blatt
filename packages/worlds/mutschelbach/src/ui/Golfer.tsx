/*
 * Die Figur beim Abschlag: die eigene Klötzchen-Figur, seitlich am Ball, mit beiden Händen am Schläger. Körper und Arme
 * werden je Bild selbst gestellt (Zwei-Gelenk-Rechnung zu den Händen am Griff), der Schwung kommt aus `../golf/schwung`.
 * Die Lage liest sie aus `lageRef`, das `Golf.tsx` füllt.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Group, Quaternion, Vector3, type Object3D } from 'three';
import type { FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d } from '@brett-und-blatt/figur3d';
import { KenneyParts, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { BALL_R, KIT } from '../golf/bahnen';
import { ausholWinkel, schwungWinkel } from '../golf/schwung';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

export interface GolferLage {
  art: 'weg' | 'ansprechen' | 'laden' | 'schwung' | 'jubel' | 'aerger';
  /** Am Ball: Ballmitte. Jubel und Ärger: Füße der Figur. */
  x: number;
  y: number;
  z: number;
  /** Am Ball: Kamerawinkel, die Schlagrichtung ist (-sin, -cos). Jubel und Ärger: Blickrichtung. */
  yaw: number;
  kraft: number;
  /** Beginn der Lage (ms). */
  seit: number;
}

export const golferWeg = (): GolferLage => ({ art: 'weg', x: 0, y: 0, z: 0, yaw: 0, kraft: 0, seit: 0 });

/** Abstand der Füße vom Ball, quer zur Schlagrichtung. */
export const GOLFER_ABSTAND = 0.56;
const HOEHE = 1.35;
const NEIGUNG = 0.34;
/** Kenney-Schläger: Griffpunkt der Hände und Länge von dort bis zum Schlägerkopf. */
const GRIFF_Y = 0.14;
const KOPF_LAENGE = 0.86;
const SCHLAEGER: KenneyPlacement[] = [{ kit: KIT, model: 'club-red', pos: [0, -GRIFF_Y, 0] }];

const UNTEN = new Vector3(0, -1, 0);
const X = new Vector3(1, 0, 0);

interface Arm {
  seite: -1 | 1;
  ober: Object3D;
  unter: Object3D;
  l1: number;
  l2: number;
}

function figurBauen(spec: FigureSpec, outline: boolean) {
  const figur = buildFigure3d(spec, { who: 'person', quality: 'einfach', outline, merge: true });
  ruesteSaum(figur.root);
  const teil = figur.person;
  const gezeichnet = figur.joints;
  if (!teil && !gezeichnet) {
    figur.dispose();
    return null;
  }
  const masse = figur.bounds.getSize(new Vector3());
  const k = HOEHE / Math.max(1e-6, masse.y);
  figur.root.scale.setScalar(k);
  figur.root.position.y = -figur.bounds.min.y * k;
  figur.pose('stehen', 0);
  const knochen = (name: string): Object3D | undefined => teil?.bones.get(name) ?? gezeichnet?.nodes.get(name);
  const arme: Arm[] = [];
  for (const [s, seite] of [['L', -1], ['R', 1]] as const) {
    const ober = knochen(`arm${s}`);
    const unter = knochen(`foreArm${s}`);
    const hand = teil?.model.blocks.find((b) => b.id === `hand${s}`);
    const ellbogen = teil?.model.rig.find((b) => b.name === `foreArm${s}`);
    if (!ober || !unter) continue;
    // Gelenke der gezeichneten Stile liegen in einer vergrößerten Gruppe: in Weltmaßen messen.
    ober.updateWorldMatrix(true, false);
    const l1 = unter.position.length() * (gezeichnet ? (ober.getWorldScale(new Vector3()).y) : k);
    const l2 = hand && ellbogen ? (ellbogen.pivot[1] - hand.at[1]) * k : (gezeichnet?.foreArm ?? 0) * k;
    arme.push({ seite, ober, unter, l1, l2 });
  }
  const huefte = gezeichnet?.hip ?? teil?.model.rig.find((b) => b.name === 'legL')?.pivot[1] ?? 12;
  return { figur, k, huefte: huefte * k, arme, rumpf: knochen('body'), kopf: knochen('head'), beine: [knochen('legL'), knochen('legR')] };
}

export function Golfer({ lageRef, spec, outline = false, ohneFigur = false }: { lageRef: RefObject<GolferLage>; spec: FigureSpec; outline?: boolean; ohneFigur?: boolean }) {
  const wurzel = useRef<Group>(null);
  const koerper = useRef<Group>(null);
  const schlaeger = useRef<Group>(null);
  const bau = useMemo(() => figurBauen(spec, outline), [spec, outline]);
  useEffect(() => () => bau?.figur.dispose(), [bau]);
  const winkel = useRef(0);
  const hilfen = useMemo(
    () => ({ v: Array.from({ length: 12 }, () => new Vector3()), q: new Quaternion(), q2: new Quaternion(), q3: new Quaternion() }),
    [],
  );

  useFrame((_, dtRaw) => {
    const w = wurzel.current;
    const l = lageRef.current;
    if (!w) return;
    w.visible = l.art !== 'weg';
    if (!w.visible) return;
    const dt = Math.min(dtRaw, 0.05);
    const ms = Date.now() - l.seit;
    const sek = ms / 1000;
    const amBall = l.art === 'ansprechen' || l.art === 'laden' || l.art === 'schwung';

    // --- Winkel des Pendels ---
    let a = 0;
    if (l.art === 'ansprechen') {
      // Kurzes Anpeilen: der Schlägerkopf wippt hinter dem Ball.
      const wipp = (sek % 2.6) / 2.6 < 0.4 ? Math.sin(sek * 7.5) * 0.09 : 0;
      a = winkel.current + (0.04 + wipp - winkel.current) * (1 - Math.exp(-dt * 12));
    } else if (l.art === 'laden') a = winkel.current + (ausholWinkel(l.kraft) - winkel.current) * (1 - Math.exp(-dt * 10));
    else if (l.art === 'schwung') a = schwungWinkel(ms, ausholWinkel(l.kraft));
    winkel.current = a;

    // --- Standort ---
    const huepf = l.art === 'jubel' ? Math.abs(Math.sin(sek * 6.5)) * 0.22 : 0;
    if (amBall) {
      const [dx, dz] = [-Math.sin(l.yaw), -Math.cos(l.yaw)];
      w.position.set(l.x - dz * GOLFER_ABSTAND, l.y - BALL_R, l.z + dx * GOLFER_ABSTAND);
      w.rotation.y = Math.atan2(dz, -dx);
    } else {
      w.position.set(l.x, l.y + huepf, l.z);
      w.rotation.y = l.yaw;
    }

    const [schulter, ziel, achse, richtung, hand, s, u, pol, e, tmp, boden, fuss] = hilfen.v as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
    const neigung = amBall ? NEIGUNG : 0;
    const hipH = bau?.huefte ?? 0.5;
    if (koerper.current) koerper.current.position.z = -Math.sin(neigung) * hipH;
    if (!bau) return;
    const { rumpf, kopf, beine, arme } = bau;
    // Oberkörper vorgebeugt und mit dem Schwung gedreht; die Beine bleiben stehen.
    const dreh = amBall ? Math.max(-0.55, Math.min(0.45, a * 0.3)) : 0;
    rumpf?.rotation.set(neigung, dreh, 0, 'YXZ');
    for (const [i, bein] of beine.entries()) bein?.rotation.set(-neigung, -dreh, (i === 0 ? -1 : 1) * (amBall ? 0.07 : 0), 'XYZ');
    if (kopf) {
      // Vor dem Treffen bleibt der Blick beim Ball, danach folgt er ihm.
      const nach = l.art === 'schwung' ? Math.max(0, Math.min(1, (ms - 380) / 320)) : 0;
      const schuettel = l.art === 'aerger' ? Math.sin(sek * 11) * 0.45 : 0;
      kopf.rotation.set(amBall ? 0.28 * (1 - nach) : l.art === 'aerger' ? 0.25 : -0.15, -dreh * (1 - nach) - nach * 1.1 + schuettel, 0, 'YXZ');
    }

    w.updateMatrixWorld(true);
    // Schulterhöhe in der Figur.
    schulter.set(0, 0, 0);
    for (const arm of arme) schulter.add(w.worldToLocal(arm.ober.getWorldPosition(tmp)));
    schulter.divideScalar(Math.max(1, arme.length));

    // --- Hände und Schläger ---
    const reichweite = arme[0] ? arme[0].l1 + arme[0].l2 : 0.35;
    boden.set(0.09, BALL_R * 0.9, GOLFER_ABSTAND);
    richtung.copy(boden).sub(schulter).normalize();
    const halbeBreite = arme[0] ? Math.abs(w.worldToLocal(arme[0].ober.getWorldPosition(tmp)).x - schulter.x) : 0.22;
    const abstandHand = Math.max(0.16, Math.sqrt(Math.max(0, (reichweite * 0.98) ** 2 - halbeBreite ** 2)));
    hand.copy(richtung).multiplyScalar(abstandHand);
    // Achse der Pendelebene: senkrecht zu Schlagrichtung und Schaft.
    achse.crossVectors(richtung, X).normalize();
    hilfen.q.setFromAxisAngle(achse, a);
    hand.applyQuaternion(hilfen.q).add(schulter);

    const club = schlaeger.current;
    if (club) {
      if (amBall) {
        club.visible = true;
        club.position.copy(hand);
        // Die Handgelenke klappen beim weiten Ausholen nach.
        hilfen.q2.setFromAxisAngle(achse, a * 0.42);
        fuss.copy(boden).sub(tmp.copy(richtung).multiplyScalar(abstandHand).add(schulter));
        const laenge = fuss.length();
        club.quaternion.setFromUnitVectors(UNTEN, fuss.normalize()).premultiply(hilfen.q).premultiply(hilfen.q2);
        club.scale.set(1, laenge / KOPF_LAENGE, 1);
      } else {
        // Jubel: Schläger hochgereckt; Ärger: auf den Boden gestützt.
        club.visible = true;
        club.scale.set(1, 0.85, 1);
        if (l.art === 'jubel') {
          club.position.set(schulter.x + halbeBreite + 0.04, schulter.y + reichweite * 0.85, 0.04);
          club.quaternion.setFromUnitVectors(UNTEN, tmp.set(0.25, 1, 0).normalize());
        } else {
          club.position.set(halbeBreite + 0.08, KOPF_LAENGE * 0.8, 0.14);
          club.quaternion.identity();
        }
      }
    }

    for (const arm of arme) {
      w.worldToLocal(arm.ober.getWorldPosition(s));
      if (amBall) ziel.copy(hand).addScaledVector(X, arm.seite * 0.025).y += arm.seite === -1 ? 0.02 : -0.02;
      else if (l.art === 'jubel') ziel.set(s.x + arm.seite * 0.12, s.y + reichweite, 0.04);
      else if (arm.seite === 1) ziel.copy(club ? club.position : s);
      else ziel.set(s.x * 0.55, s.y + reichweite * 0.55, 0.16);
      // Zwei-Gelenk-Rechnung: Ellbogen nach außen und unten.
      u.copy(ziel).sub(s);
      const d = Math.max(Math.abs(arm.l1 - arm.l2) + 1e-3, Math.min(arm.l1 + arm.l2 - 1e-3, u.length()));
      u.normalize();
      pol.set(arm.seite, -0.4, -0.3);
      pol.addScaledVector(u, -pol.dot(u)).normalize();
      const beuge = Math.acos(Math.max(-1, Math.min(1, (arm.l1 ** 2 + d ** 2 - arm.l2 ** 2) / (2 * arm.l1 * d))));
      e.copy(s).addScaledVector(u, Math.cos(beuge) * arm.l1).addScaledVector(pol, Math.sin(beuge) * arm.l1);
      const rumpfDreh = hilfen.q3.copy(rumpf?.quaternion ?? hilfen.q3.identity()).invert();
      arm.ober.quaternion.setFromUnitVectors(UNTEN, tmp.copy(e).sub(s).normalize().applyQuaternion(rumpfDreh));
      tmp.copy(s).addScaledVector(u, d).sub(e).normalize().applyQuaternion(rumpfDreh).applyQuaternion(hilfen.q2.copy(arm.ober.quaternion).invert());
      arm.unter.quaternion.setFromUnitVectors(UNTEN, tmp);
    }
  });

  return (
    <group ref={wurzel} visible={false} name="golfer">
      <group ref={koerper}>{bau && <primitive object={bau.figur.root} visible={!ohneFigur} />}</group>
      <group ref={schlaeger}>
        <KenneyParts placements={SCHLAEGER} />
      </group>
    </group>
  );
}
