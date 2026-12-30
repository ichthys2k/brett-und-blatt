import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { BOOT_AUGE, BOOT_SITZ_Y } from '../../../boot';
import { AUGE_SITZ, AUGE_STAND, SITZ_Y, STAND_Y } from '../../../stocherkahn/masse';
import { FLUG_VR_TEMPO, REIT_AUGE } from '../../../greifVr';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Setzt nach der Bewegung Sitz und Bezugsraum der Brille. */
export function placeVrRig(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { vr, greif, mitmachen, turm, see } = env;
  const { flugKurs, flugSitz, flugDreh, spaeter, getragenVon } = refs;
  const { dt, xrFrame, s, xrSession, gang, gelandet, vx, vy, vz } = frame;
  const reitet = greif.flugRef.current !== null && xrSession !== null;
  // Im Flug wird der Sitz erst nach dem Zeichnen versetzt (`addAfterEffect`): So liegen Blick, Hände und Tafeln im laufenden Bild
  // im selben Bezugsraum, sonst verfehlt der Zeigestrahl in voller Fahrt die Tafeln. Darum um ein Bild vorausschauen.
  if (reitet) {
    const vor = gelandet ? 0 : dt * FLUG_VR_TEMPO;
    const [davor, jetzt] = flugSitz.current;
    // Die VR-Tafeln rücken um den Weg und die Drehung nach, die seit dem letzten Bild gelten.
    if (davor && jetzt) for (const i of [0, 1, 2, 3] as const) vr.traeger.current[i] += jetzt[i] - davor[i];
    const sitzen = [s.pos[0] + vx * vor, s.pos[1] + vy * vor, s.pos[2] + vz * vor, flugDreh.current] as const;
    flugSitz.current = [...flugSitz.current, sitzen].slice(-2);
    spaeter.current = { active: true, session: true, feet: [sitzen[0], sitzen[1], sitzen[2]], rigYaw: s.yaw, eyeY: sitzen[1] + REIT_AUGE, xrFrame: xrFrame as XRFrame | undefined };
  } else {
    flugKurs.current = null;
    flugSitz.current = [];
    spaeter.current = null;
    // Turm, Stausee und Boot tragen die Figur: Die VR-Tafeln fahren mit, beim Heben und Sinken dunkeln die Ränder ab.
    const getragen = xrSession !== null && (turm.lageRef.current.aktiv || see.lageRef.current.aktiv || mitmachen.fahrtRef.current !== null || mitmachen.stocherkahn.ref.current !== null);
    const [davor, jetzt] = getragenVon.current;
    // Der neue Sitz gilt erst im nächsten Bild: Die Tafeln rücken um den Weg des letzten Bildes nach (wie im Flug).
    if (getragen && davor && jetzt) {
      for (const i of [0, 1, 2] as const) vr.traeger.current[i] += jetzt[i] - davor[i];
      const hub = Math.abs(jetzt[1] - davor[1]);
      // Sprünge (Reisen) sind keine Fahrt.
      if (vr.vignette && !prefersReducedMotion() && hub < 1 && dt > 0 && hub / dt > 0.6) vr.comfort.current = Math.max(vr.comfort.current ?? 0, Math.min(0.7, (hub / dt) * 0.15));
    }
    getragenVon.current = getragen ? [...getragenVon.current, [s.pos[0], s.pos[1], s.pos[2]] as const].slice(-2) : [];
    vr.walk.end({
      active: true,
      session: xrSession !== null,
      feet: s.pos,
      rigYaw: gang.rigYaw,
      xrFrame: xrFrame as XRFrame | undefined,
      // Im Boot sitzt man, egal ob man wirklich sitzt oder steht.
      ...(mitmachen.fahrtRef.current ? { eyeY: BOOT_SITZ_Y + BOOT_AUGE } : {}),
      ...(mitmachen.stocherkahn.ref.current ? { eyeY: mitmachen.stocherkahn.ref.current.tour ? SITZ_Y + AUGE_SITZ : STAND_Y + AUGE_STAND } : {}),
    });
  }
}
