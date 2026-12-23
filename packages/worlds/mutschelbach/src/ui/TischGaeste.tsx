/**
 * Spieltische mit laufender Runde (Zuschauen am Tisch, #2161): sitzende Figuren mit Namen und wer am Zug ist, am nächsten
 * Tisch dazu die Partie in 3D auf der Platte (liefert die Web-App). Weiter entfernte Tische zeigen nur Sitzende und eine
 * flache Spielfläche. In VR wird nichts davon gezeichnet.
 */
import { figureFromSeed, DEFAULT_FIGURE, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { AvatarRig3D, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { CanvasTexture, SRGBColorSpace, Vector3, type Sprite, type SpriteMaterial } from 'three';
import type { Ort } from '../orte';
import { schildImBild } from '../tischSchild';
import { SITZ_HOEHE, TISCH_DREHUNG, TISCH_HOEHE, TISCH_KANTE, tischSitze } from '../tischSitze';
import type { Welt } from '../welt';

export interface TischGast {
  name: string;
  /** Spielfigur des Passes, wenn die Person sie zeigt. */
  figure?: string;
  bot: boolean;
  turn: boolean;
}

export interface TischRunde {
  ortId: string;
  /** Alle Plätze der Runde in Sitzreihenfolge; freie Plätze sind `null`. */
  seats: readonly (TischGast | null)[];
  /** Die Partie in 3D (null: noch nicht begonnen). Ursprung = Plattenmitte oben. */
  scene: ReactNode;
}

const figurVon = (g: TischGast): FigureSpec => (g.figure ? parsePlayerFigure(g.figure) : null) ?? figureFromSeed(g.name) ?? DEFAULT_FIGURE;

function Gast({ x, y, z, yaw, figur, hocker }: { x: number; y: number; z: number; yaw: number; figur: FigureSpec; hocker: boolean }) {
  const pose = useRef<AvatarPoseRefState>({ pos: [x, y + SITZ_HOEHE, z], vel: [0, 0, 0], yaw, grounded: true, action: 'sitzen', clip: 'stehen' });
  pose.current.pos = [x, y + SITZ_HOEHE, z];
  pose.current.yaw = yaw;
  return (
    <>
      <AvatarRig3D spec={figur} poseRef={pose as RefObject<AvatarPoseRefState>} quality="einfach" showPet={false} outline={false} />
      {hocker && (
        <mesh position={[x, y + 0.22, z]}>
          <cylinderGeometry args={[0.28, 0.32, 0.44, 8]} />
          <meshStandardMaterial color="#8a5a33" />
        </mesh>
      )}
    </>
  );
}

const SCHILD_BREITE = 0.66;
const SCHILD_HOEHE = 0.124;

function Schildchen({ text, turn, position, imBlick }: { text: string; turn: boolean; position: [number, number, number]; imBlick: () => boolean }) {
  const sprite = useRef<Sprite>(null);
  const punkt = useMemo(() => new Vector3(), []);
  // Im Blick auf den Tisch bleibt das Schild ganz im Bild, auch wenn die Person selbst außerhalb oder hinter der Kamera sitzt.
  useFrame(({ camera, size }) => {
    const s = sprite.current;
    if (!s) return;
    const fest = imBlick();
    (s.material as SpriteMaterial).depthTest = !fest;
    s.renderOrder = fest ? 10 : 0;
    s.position.set(...position);
    s.scale.set(SCHILD_BREITE, SCHILD_HOEHE, 1);
    if (!fest) return;
    // `lookAt` der Bühne rechnet die Matrix vor dem Drehen aus: erst nachziehen.
    camera.updateMatrixWorld();
    punkt.set(...position).applyMatrix4(camera.matrixWorldInverse);
    punkt.z = Math.min(punkt.z, -0.4);
    const tiefe = -punkt.z;
    const e = camera.projectionMatrix.elements;
    punkt.applyMatrix4(camera.projectionMatrix);
    const lage = schildImBild(punkt.x, punkt.y, (SCHILD_BREITE * e[0]!) / (2 * tiefe), (SCHILD_HOEHE * e[5]!) / (2 * tiefe), size.width);
    s.position.set(lage.x, lage.y, punkt.z).unproject(camera);
    s.scale.set(SCHILD_BREITE * lage.groesse, SCHILD_HOEHE * lage.groesse, 1);
  });

  const map = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Im Aussehen „Sticker“ ein heller Aufkleber mit dunkler Kontur.
      const sticker = typeof document !== 'undefined' && document.documentElement?.dataset.look === 'sticker';
      ctx.fillStyle = sticker ? (turn ? '#f6dc9a' : '#fffdf8') : turn ? '#ffd35c' : 'rgba(30,22,14,.85)';
      ctx.beginPath();
      ctx.roundRect(4, 8, 504, 80, 24);
      ctx.fill();
      if (sticker) {
        ctx.lineWidth = turn ? 8 : 5;
        ctx.strokeStyle = '#26211c';
        ctx.stroke();
      }
      ctx.fillStyle = sticker ? '#26211c' : turn ? '#2b1d0e' : '#fff4d8';
      ctx.font = `${turn ? 800 : 600} 52px system-ui, "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(turn ? `▶ ${text}` : text, 256, 50, 470);
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text, turn]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <sprite ref={sprite} position={position} scale={[SCHILD_BREITE, SCHILD_HOEHE, 1]} raycast={() => {}}>
      <spriteMaterial map={map} toneMapped={false} />
    </sprite>
  );
}

export function TischGaeste({ welt, tische, watched, fern, blickRef }: {
  welt: Welt;
  /** Alle Spieltische der Stadt. */
  tische: readonly Ort[];
  watched: TischRunde | null;
  /** Entfernte Tische mit Runde: Kennung → besetzte Plätze (höchstens wenige, die nächsten). */
  fern: Readonly<Record<string, number>>;
  /** Kennung des Tischs, auf den gerade geschaut wird. */
  blickRef: RefObject<string | null | undefined>;
}) {
  return (
    <>
      {tische.map((o) => {
        const nah = watched?.ortId === o.id ? watched : null;
        const belegt = nah ? 0 : (fern[o.id] ?? 0);
        if (!nah && belegt <= 0) return null;
        const y = welt.relief.y(o.x, o.z);
        const gaeste: readonly (TischGast | null)[] = nah ? nah.seats : Array.from({ length: belegt }, (_, i) => ({ name: `${o.id} ${i}`, bot: false, turn: false }));
        const sitze = tischSitze(o, welt.teile, gaeste.length);
        return (
          <group key={o.id}>
            {sitze.map((s, i) => {
              const g = gaeste[i];
              if (!g) return null;
              return (
                <group key={i}>
                  <Suspense fallback={null}>
                    <Gast x={s.x} y={y} z={s.z} yaw={s.yaw} figur={figurVon(g)} hocker={s.hocker} />
                  </Suspense>
                  {nah && <Schildchen text={g.bot ? `${g.name} (Bot)` : g.name} turn={g.turn} position={[s.x, y + 1.72, s.z]} imBlick={() => blickRef.current === o.id} />}
                </group>
              );
            })}
            {nah?.scene ? (
              <group position={[o.x, y + TISCH_HOEHE, o.z]} rotation={[0, TISCH_DREHUNG, 0]}>
                <Suspense fallback={null}>{nah.scene}</Suspense>
              </group>
            ) : (
              <mesh position={[o.x, y + TISCH_HOEHE + 0.02, o.z]} raycast={() => {}}>
                <boxGeometry args={[TISCH_KANTE * 0.6, 0.04, TISCH_KANTE * 0.6]} />
                <meshStandardMaterial color="#c9a86a" />
              </mesh>
            )}
          </group>
        );
      })}
    </>
  );
}
