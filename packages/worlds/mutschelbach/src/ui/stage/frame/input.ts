import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { clampElevation } from '@brett-und-blatt/welt3d/light';
import { isInWater } from '@brett-und-blatt/physik3d/light';
import { imGebiet } from '../../../parcours';
import { rutscht } from '../../../auenOrte';
import { WEG_TEMPO, aufWeg } from '../../../wege';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Liest die Eingaben, dreht Blick und VR-Lage und legt die Eingabe für die Physik fest. */
export function readInput(env: FrameEnv, refs: SceneRefs, dtRaw: number, xrFrame: unknown): Frame {
  const { overlayRef, useKey, manager, vr, greif, mitmachen, golf, schlitten, drache, pferd, plaetze, graben, gl } = env;
  const { state, fangAm, physikRef, eingabeRef, sprungLatch, aktionLatch, vorigesPhys } = refs;
  const dt = Math.min(dtRaw, 0.05);
  const s = state.current;
  // Touch-Sticks, Wischfeld, Tastatur, Maus und Controller (einheitliche Belegung #1964) kommen über den Eingabeverwalter:
  // linker Stick geht, rechter Stick dreht und neigt die Kamera, A springt, B duckt, X Hecht, RT benutzt, L3 rennt.
  // In VR braucht der Verwalter die Sitzung: linker Stick geht, rechter dreht in Schritten, A springt, Griff = Hecht, Abzug benutzt.
  const xrSession = gl.xr.isPresenting ? gl.xr.getSession() : null;
  const smp = manager.sample(dt, xrSession as never);
  // Mutschelbach führt die Neigung selbst (Kamera, Drache) und begrenzt sie dort.
  manager.recenterPitch();
  const flug = greif.flugRef.current;
  const fahrt = mitmachen.fahrtRef.current;
  // Auf dem Greifen und im Boot lenkt die Eingabe nicht die Figur: danach steht sie wieder.
  const unterwegs = fahrt !== null || mitmachen.stocherkahn.ref.current !== null;
  if (flug || unterwegs) manager.stopAutoRun();
  const rodelt = schlitten.lageRef.current.aktiv;
  const gondelt = schlitten.lageRef.current.gondel !== null;
  const ritt = drache.ref.current.d;
  const ankunft = drache.ankunftRef.current;
  const huepft = drache.abschiedRef.current.sprung !== null;
  const beritten = pferd.ref.current.beritten;
  if (ritt || ankunft || beritten) manager.stopAutoRun();
  const offen = overlayRef.current || flug !== null || unterwegs || rodelt || gondelt || ritt !== null || ankunft !== null || huepft || beritten;
  // Minigolf: Am Ball zielen und schlagen die Eingaben, die Figur geht von selbst mit.
  const golfApi = golf.apiRef.current;
  const amBall = golfApi.aktiv && !flug && !unterwegs;
  golfApi.eingabe =
    amBall && !offen
      ? {
          // In der Brille zählt der Abzug erst, wenn er nach „Abschlagen“ einmal losgelassen war.
          schlag: !vr.triggerSperre.current && (smp.edge.primaryHeld || smp.input.jumpHeld),
          abbruch: smp.input.crouchHeld === true || smp.edge.secondaryHeld || smp.input.secondaryPressed,
          seite: smp.input.move[0],
          fein: smp.input.sprintHeld,
          schauen: Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4,
        }
      : { schlag: false, abbruch: offen, seite: 0, fein: false, schauen: false };
  // Sprung- und Hecht-Flanken gelten, bis die Physik einen neuen Stand liefert: über 60 Bildern pro Sekunde
  // hat nicht jedes Bild einen festen Physikschritt.
  const neu = physikRef.current;
  if (neu !== vorigesPhys.current) {
    vorigesPhys.current = neu;
    sprungLatch.current = false;
    aktionLatch.current = false;
  }
  if (!offen && !amBall && smp.input.jumpPressed) sprungLatch.current = true;
  if (!offen && !amBall && smp.input.actionPressed) aktionLatch.current = true;
  // VR: Der Abzug, der eben noch eine Tafel bedient hat, reicht nicht in die Welt durch.
  const abzug = [...(xrSession?.inputSources ?? [])].some((q) => q.handedness === 'right' && q.gamepad?.buttons[0]?.pressed);
  if (vr.triggerSperre.current) vr.triggerSperre.current = abzug;
  else if (!overlayRef.current && !amBall && !ritt && !ankunft && !beritten && !graben?.active && smp.input.primaryPressed && !((flug || unterwegs) && xrSession !== null) && !((flug || unterwegs) && document.pointerLockElement) && (xrSession !== null || performance.now() - fangAm.current > 350)) useKey.current?.();
  s.yaw += smp.input.lookDelta[0];
  s.pitch = clampElevation(s.pitch - smp.input.lookDelta[1]);
  // VR: „vorwärts“ folgt dem Kopf; die Lage des Kopfes über den Füßen setzt `vr.walk.end` nach der Bewegung.
  const gang = vr.walk.begin({
    active: true,
    session: xrSession !== null,
    xrFrame: xrFrame as XRFrame | undefined,
    settings: { move: 'smooth', turn: vr.turn, vignette: vr.vignette },
    dt,
    sample: { lookYaw: s.yaw, lookDeltaX: smp.input.lookDelta[0], comfortVignette: smp.comfortVignette, teleportAiming: false },
    feet: s.pos,
    canTeleport: false,
    reducedMotion: xrSession !== null && prefersReducedMotion(),
  });
  vr.comfort.current = gang.comfort ?? 0;
  const blick = gang.inEgo ? gang.viewYaw : s.yaw;
  const mx = offen || amBall ? 0 : smp.input.move[0];
  const mz = offen || amBall ? 0 : -smp.input.move[1];
  const len = Math.hypot(mx, mz);
  const steuer = amBall ? golfApi.steuer : null;
  const sprint = steuer ? steuer.rennen : !offen && !amBall && smp.input.sprintHeld;
  // Bewegung relativ zur Kamera: s.yaw zeigt von der Figur zur Kamera, vorwärts läuft von ihr weg.
  const wx = len > 0.05 ? (mx * Math.cos(blick) + mz * Math.sin(blick)) / Math.max(1, len) : 0;
  const wz = len > 0.05 ? (-mx * Math.sin(blick) + mz * Math.cos(blick)) / Math.max(1, len) : 0;
  // VR hat keine Duck-Taste im Eingabeverwalter: Getaucht wird mit B am rechten Controller oder Stick zurück.
  const vrTaucht =
    xrSession !== null &&
    physikRef.current !== null &&
    isInWater(physikRef.current) &&
    (smp.input.move[1] < -0.6 || [...(xrSession.inputSources ?? [])].some((q) => q.handedness === 'right' && q.gamepad?.buttons[5]?.pressed === true));
  // Im Glockenlauf duckt man sich in der Brille mit B am rechten Controller.
  const vrGeduckt = xrSession !== null && physikRef.current !== null && imGebiet(physikRef.current.pos[0], physikRef.current.pos[2]) && [...(xrSession.inputSources ?? [])].some((q) => q.handedness === 'right' && q.gamepad?.buttons[5]?.pressed === true);
  const duckt = !offen && !amBall && (smp.input.crouchHeld === true || vrTaucht || vrGeduckt);
  // Auf der Otterrutsche geht es von selbst bergab.
  const gleitet = rutscht(plaetze.rutsche, s.pos);
  eingabeRef.current = {
    moveX: steuer ? steuer.x : gleitet ? 0 : wx,
    moveZ: steuer ? steuer.z : gleitet ? 1 : wz,
    jumpHeld: !offen && !amBall && smp.input.jumpHeld,
    jumpPressed: sprungLatch.current,
    sprintHeld: sprint || gleitet,
    // Auf festen Wegen geht und rennt es sich etwas flotter; in den Nebenwelten gibt es keine.
    speedScale: !refs.nebenRef.current && aufWeg(env.welt.relief, s.pos[0], s.pos[2]) ? WEG_TEMPO : 1,
    crouchHeld: duckt,
    actionPressed: aktionLatch.current,
    // Im Wasser taucht nur die Duck-Taste; Stick oder Taste zurück schwimmt einfach rückwärts.
    climbAxis: offen || amBall ? 0 : physikRef.current && isInWater(physikRef.current) ? (duckt ? -1 : 0) : smp.input.move[1],
  };
  // Im Sattel gibt die Eingabe die Richtung vor, die Figur selbst ruht.
  const [rx, rz] = beritten && !overlayRef.current ? [smp.input.move[0], -smp.input.move[1]] : [0, 0];
  const pferdKurs = Math.hypot(rx, rz) > 0.2 ? Math.atan2(rx * Math.cos(blick) + rz * Math.sin(blick), -rx * Math.sin(blick) + rz * Math.cos(blick)) : null;
  return {
    beritten, pferdKurs, dt, xrFrame: xrFrame as XRFrame | undefined, s, smp, xrSession, flug, fahrt, rodelt, gondelt, ritt, ankunft, offen, golfApi, amBall, gang, len, steuer, sprint, gleitet,
    folgt: null, phys: null, hier: null, gelandet: false, clip: 'stehen', vx: 0, vy: 0, vz: 0, grounded: true, sitz: null, dort: null,
  };
}
