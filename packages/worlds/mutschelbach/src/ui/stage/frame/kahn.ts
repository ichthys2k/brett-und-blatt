/* Stocherkahn (`../../../stocherkahn`): Der Kahn gibt Lage und Richtung vor, die Physik ruht. */
import { figurLage, fahrtSchritt, LIEGEPLATZ, neckarWasser, STEG, type Kahnfahrt, type Wasser } from '../../../stocherkahn';
import { SPRUNG_MELDEN_MS } from '../constants';
import type { Welt } from '../../../welt';
import type { Frame, FrameEnv, SceneRefs } from './types';

let wasserVon: { welt: Welt; wasser: Wasser } | null = null;

export function moveKahn(env: FrameEnv, refs: SceneRefs, frame: Frame, fahrt: Kahnfahrt): void {
  const { welt, mitmachen } = env;
  const { blickZeit, pose, physikRef, teleportRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s, smp } = frame;
  const szene = mitmachen.stocherkahn;
  if (wasserVon?.welt !== welt) wasserVon = { welt, wasser: neckarWasser(welt) };
  const ruht = frame.offen && szene.offen.current;
  const eingabe = {
    stossen: !ruht && (smp.input.jumpHeld || smp.input.move[1] > 0.5 || szene.knopf.current.stossen),
    ruder: ruht ? 0 : szene.knopf.current.ruder || smp.input.move[0],
    bremsen: !ruht && smp.input.move[1] < -0.5,
  };
  const ergebnis = fahrtSchritt(fahrt, eingabe, dt, wasserVon.wasser);
  const lage = figurLage(fahrt);
  const k = fahrt.kahn;
  s.pos = lage.pos;
  [frame.vx, frame.vy, frame.vz] = [Math.sin(k.yaw) * k.v, 0, Math.cos(k.yaw) * k.v];
  frame.grounded = true;
  frame.clip = lage.sitzt ? 'sitzen' : 'stehen';
  pose.current.motion = undefined;
  pose.current.yaw = k.yaw;
  if (Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4) blickZeit.current = performance.now();
  else if (performance.now() - blickZeit.current > 2500) {
    const hinten = k.yaw + Math.PI;
    s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 1.2));
  }
  szene.melde(fahrt, ergebnis.satz);
  if (ergebnis.fertig) {
    szene.ende(true);
    s.pos = [STEG.x0 + 2, STEG.oben, LIEGEPLATZ.z];
    teleportRef.current = [s.pos[0], s.pos[1] + 0.05, s.pos[2]];
    physikRef.current = null;
    teleportBis.current = performance.now() + 250;
    meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
    frame.clip = 'stehen';
    frame.vx = frame.vz = 0;
  }
}
