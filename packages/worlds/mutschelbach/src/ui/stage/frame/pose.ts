import { isInWater } from '@brett-und-blatt/physik3d/light';
import { flugLage } from '../../../greifen';
import { REITHOEHE } from '../../Greifen';
import { SITZ_HOEHE } from '../../../sitzen';
import { nebenweltAn } from '../../../nebenwelt/index';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** So hoch über den Hufen liegt die Lage der Figur im Sattel. */
const PFERD_HOEHE = 1.2;

/** Wasser, Sitzen und Haltung der Figur; wechselt die Szene und führt den Blickpunkt der Stadt nach. */
export function settlePose(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt, onWasser, onSound, sozial, sitzRef, onAufstehen, blickRef, onBlickEnde, mitmachen, schlitten, drache, wechsle } = env;
  const { sitze, wasser, stadtFokus, pose, sprungLatch } = refs;
  const { s, flug, fahrt, ritt, len, gleitet, phys, beritten } = frame;
  const nass = phys ? isInWater(phys) : false;
  const nun = performance.now();
  if (nass) {
    // Platschen beim Hineinfallen oder -laufen, nicht bei jedem Hüpfer.
    if (!wasser.current.drin && nun - wasser.current.platsch > 1500) {
      wasser.current.platsch = nun;
      onSound?.('wasser-platschen', { volume: 0.4 });
    }
    wasser.current.zuletzt = nun;
  }
  // Ein Hüpfer im Wasser beendet den Schwimm-Modus nicht sofort.
  const drin = nass || (wasser.current.drin && !frame.grounded && nun - wasser.current.zuletzt < 1200);
  if (drin !== wasser.current.drin) {
    wasser.current.drin = drin;
    onWasser(drin);
  }
  // Sitzen: Die Physikfigur bleibt neben der Bank stehen, gezeigt wird die Figur auf dem Platz. Loslaufen oder Springen steht auf.
  if (sitzRef.current && (flug || fahrt || ritt || len > 0.2 || sprungLatch.current)) onAufstehen();
  if (blickRef.current && (len > 0.2 || sprungLatch.current)) onBlickEnde();
  frame.sitz = sitzRef.current;
  const sitz = frame.sitz;
  if (sitz) {
    s.pos = [sitz.x, welt.relief.y(sitz.x, sitz.z) + SITZ_HOEHE, sitz.z];
    pose.current.yaw = sitz.yaw;
    pose.current.motion = undefined;
    frame.clip = 'sitzen';
    frame.vx = frame.vy = frame.vz = 0;
    frame.grounded = true;
  }
  if (gleitet) frame.clip = 'sitzen';
  pose.current.pos = [s.pos[0], s.pos[1] + ((flug && !frame.gelandet) || ritt ? REITHOEHE : beritten ? PFERD_HOEHE : 0), s.pos[2]];
  pose.current.sitz = (flug && !frame.gelandet) || ritt || beritten || schlitten.lageRef.current.aktiv || schlitten.lageRef.current.gondel !== null ? (sitze.current.get('ich') ?? null) : null;
  drache.ortRef.current = [s.pos[0], s.pos[1], s.pos[2], pose.current.yaw];
  sozial.ownPos.current = pose.current.pos;
  sozial.ownYaw.current = pose.current.yaw;
  pose.current.vel = [frame.vx, frame.vy, frame.vz];
  pose.current.grounded = frame.grounded;
  pose.current.clip = frame.clip;
  const eigenEmote = sozial.ownEmote.current;
  pose.current.action = (flug && !frame.gelandet) || beritten || mitmachen.fahrtRef.current ? 'sitzen' : eigenEmote && Date.now() < eigenEmote.until ? eigenEmote.action : sitz || gleitet ? 'sitzen' : null;
  const dort = nebenweltAn(s.pos[0], s.pos[2]);
  frame.dort = dort;
  wechsle(dort);
  if (!dort) {
    // Im Flug blickt die Welt voraus, damit Kacheln und Gelände da sind, bevor man sie erreicht.
    const [fx, fy, fz] = flug && !frame.gelandet ? flugLage(flug, flug.s + 90).pos : s.pos;
    stadtFokus.current.pos[0] = fx;
    stadtFokus.current.pos[1] = fy;
    stadtFokus.current.pos[2] = fz;
  }
}
