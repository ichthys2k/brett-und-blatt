/*
 * Folgen je Bild: nach den eigenen Eingaben und vor der Bewegung. Zu Fuß legt es die Eingabe für die Physik fest; fliegt das
 * Vorbild oder ist es weit weg, ruft es den eigenen Drachen (`moveDragon` fliegt dann selbst hinterher).
 */
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { isInWater } from '@brett-und-blatt/physik3d/light';
import { standHoehe } from '../../../bruecke';
import { neueAnkunft } from '../../../drache/ankunft';
import { ABSTEIGEN_BIS, aufholen, DRACHE_AB, gehe, merke, SPRUNG_AB, type Punkt, type Vorbild } from '../../../folgen';
import { nebenweltAn } from '../../../nebenwelt';
import { freierPlatz } from '../../../welt';
import { SPRUNG_MELDEN_MS } from '../constants';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Die Lage der Person, der gefolgt wird; `null`, wenn sie nicht (mehr) da ist. */
export function vorbildVon(env: FrameEnv, refs: SceneRefs, id: string): Vorbild | null {
  const pose = env.poseRefs.current.get(id)?.current;
  if (!pose || !env.remotes.some((r) => r.id === id)) return null;
  const drache = refs.drachen.current.get(id);
  if (drache) return { pos: [drache.x, drache.y, drache.z], yaw: drache.yaw, luft: drache.luft, drache: true };
  const pos: Punkt = [pose.pos[0], pose.pos[1], pose.pos[2]];
  const hoch = !pose.grounded && pos[1] - standHoehe(env.welt.relief, pos[0], pos[2]) > 8 && !nebenweltAn(pos[0], pos[2]);
  return { pos, yaw: pose.yaw, luft: refs.flieger.current.has(id) || hoch, drache: false };
}

/** Hat man selbst etwas gedrückt, das eine Bewegung meint? Umsehen zählt nicht. */
function eigeneEingabe(env: FrameEnv, frame: Frame): boolean {
  const { input } = frame.smp;
  if (Math.hypot(input.move[0], input.move[1]) > 0.35 || input.crouchHeld === true || input.actionPressed === true) return true;
  // Während der Drache anfliegt, holt die Sprungtaste ihn sofort her; das Folgen bleibt.
  if (input.jumpPressed && !frame.ankunft) return true;
  return Object.values(env.drache.ref.current.gedrueckt).some(Boolean);
}

export function followLeader(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { folgen, welt, drache, turm, see, warp } = env;
  const lauf = folgen.ref.current;
  const id = lauf.id;
  if (id === null) return;
  const now = performance.now();
  if (frame.flug || frame.fahrt || frame.rodelt || frame.gondelt || frame.amBall || frame.xrSession !== null || turm.lageRef.current.aktiv || see.lageRef.current.reitet) {
    folgen.ende('spiel');
    return;
  }
  if (now - lauf.seit > 600 && eigeneEingabe(env, frame)) {
    folgen.ende('selbst');
    return;
  }
  const vorbild = vorbildVon(env, refs, id);
  if (!vorbild) {
    folgen.ende('weg');
    return;
  }
  const { s, ritt, ankunft, dt } = frame;
  const ich: Punkt = ritt ? [ritt.x, ritt.y, ritt.z] : [s.pos[0], s.pos[1], s.pos[2]];
  const versetzt = merke(lauf.spur, vorbild.pos);
  const weit = Math.hypot(vorbild.pos[0] - ich[0], vorbild.pos[2] - ich[2]);
  const dort = nebenweltAn(vorbild.pos[0], vorbild.pos[2]);
  const springe = (x: number, z: number, hoehe?: number) => {
    lauf.eigenerSprung = true;
    warp.current?.(x, z, undefined, hoehe);
    lauf.eigenerSprung = false;
    lauf.gesprungenAm = now;
  };

  // Schnellreise, Tor oder sehr weit weg: hinterherspringen.
  if (versetzt || weit > SPRUNG_AB || dort?.id !== nebenweltAn(ich[0], ich[2])?.id) {
    if (now - lauf.gesprungenAm > 2000) {
      const [x, z] = dort ? [vorbild.pos[0], vorbild.pos[2]] : freierPlatz(welt, vorbild.pos[0] - Math.sin(vorbild.yaw) * 3, vorbild.pos[2] - Math.cos(vorbild.yaw) * 3);
      lauf.spur.punkte = [];
      springe(x, z);
    }
    return;
  }

  const fliegen = !dort && (vorbild.drache || vorbild.luft || weit > DRACHE_AB);
  if (ankunft) return;
  if (ritt) {
    if (!vorbild.drache && !vorbild.luft && !ritt.luft && weit < ABSTEIGEN_BIS) {
      const [x, z] = freierPlatz(welt, ritt.x + Math.cos(ritt.yaw) * 2.2, ritt.z - Math.sin(ritt.yaw) * 2.2);
      springe(x, z);
      return;
    }
    // Weit abgehängt (etwa beim Anflug des Drachen): ein Stück aufholen.
    if (ritt.luft && aufholen(lauf.spur, ritt)) refs.meldeSprungBis.current = now + SPRUNG_MELDEN_MS;
    frame.folgt = vorbild;
    return;
  }
  if (fliegen) {
    const [x, y, z, yaw] = drache.ortRef.current;
    const luft = y - standHoehe(welt.relief, x, z) > 5;
    env.onAufstehen();
    // Ist das Vorbild schon weit fort, ist der Drache gleich da.
    if (prefersReducedMotion() || weit > 120) drache.rufen(x, y, z, yaw, luft);
    else drache.ankuendigen(neueAnkunft(x, y, z, yaw, luft));
    return;
  }

  const schritt = gehe(lauf.spur, ich, dt);
  if (schritt.versetzen) {
    springe(schritt.versetzen[0], schritt.versetzen[2], schritt.versetzen[1]);
    return;
  }
  if (schritt.da) return;
  env.onAufstehen();
  const nass = refs.physikRef.current !== null && isInWater(refs.physikRef.current);
  if (schritt.springen && now > lauf.springtBis + 500) {
    lauf.springtBis = now + 250;
    refs.sprungLatch.current = true;
  }
  const eingabe = refs.eingabeRef.current!;
  refs.eingabeRef.current = {
    ...eingabe,
    moveX: schritt.x,
    moveZ: schritt.z,
    sprintHeld: schritt.rennen,
    jumpHeld: now < lauf.springtBis,
    jumpPressed: refs.sprungLatch.current,
    climbAxis: !nass && schritt.springen ? 1 : 0,
  };
  frame.len = 1;
  frame.sprint = schritt.rennen;
  // Die Kamera schwenkt hinter die Figur, solange man nicht selbst schaut.
  if (Math.abs(frame.smp.input.lookDelta[0]) + Math.abs(frame.smp.input.lookDelta[1]) > 1e-4) refs.blickZeit.current = now;
  else if (now - refs.blickZeit.current > 1500) {
    const hinten = Math.atan2(schritt.x, schritt.z) + Math.PI;
    s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 1.8));
  }
}
