import { WORLD_POSE_FLAG_DRAGON } from '@brett-und-blatt/online';
import { WORLD_POSE_FLAG_GROUNDED, WORLD_POSE_FLAG_RIDE, WORLD_POSE_FLAG_SIT, WORLD_POSE_FLAG_SPRINT, WORLD_POSE_FLAG_TELEPORT, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { bubbleDistance } from '@brett-und-blatt/welt3d/sozial/schutzblase';
import { SOCKEL_H, sockelVon } from '../../../turm/platz';
import { GRUND_Y } from '../../../stausee/form';
import { REITHOEHE } from '../../Greifen';
import { fremdeDarstellung } from '../../../sozial';
import { imBoot } from '../../../boot';
import { fremdesPferd, istPferdPose, PFERD_FLAGS } from '../../../pferd/fremd';
import { fremderKahn } from '../../../stocherkahn/fahrt';
import { aufFaehrlinie } from '../../../faehre';
import { FREMDE_FIGUREN_MAX, FREMDE_BEGLEITER_MAX, FREMDE_REICHWEITE, SPRUNG_MELDEN_MS } from '../constants';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Sendet die eigene Lage und übernimmt die der anderen. */
export function syncPoses(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt, transportRef, poseRefs, sozial, mitmachen, turm, see } = env;
  const { boote, flieger, drachen, rosse, sitze, pose, lastSent, lastClip, meldeSprungBis, gemeldetFuer } = refs;
  const { s, flug, ritt, beritten, sprint, gelandet, clip, grounded, sitz } = frame;
  const transport = transportRef.current;
  if (transport) {
    const now = performance.now();
    // Neu verbunden (Betreten, Neuladen): Die Figur steht am Start, der Raum kennt vielleicht noch eine ferne Lage.
    if (gemeldetFuer.current !== transport) {
      gemeldetFuer.current = transport;
      meldeSprungBis.current = now + SPRUNG_MELDEN_MS;
    }
    if (clip !== lastClip.current || ((clip !== 'stehen' || !grounded) && now - lastSent.current > 100) || now - lastSent.current > 250) {
      lastSent.current = now;
      lastClip.current = clip;
      const flags = (mitmachen.fahrtRef.current || mitmachen.stocherkahn.ref.current?.tour ? WORLD_POSE_FLAG_SIT : 0) | (flug && !gelandet ? WORLD_POSE_FLAG_RIDE | WORLD_POSE_FLAG_SIT : 0) | (ritt ? WORLD_POSE_FLAG_DRAGON | WORLD_POSE_FLAG_SIT : 0) | (grounded ? WORLD_POSE_FLAG_GROUNDED : 0) | (sprint ? WORLD_POSE_FLAG_SPRINT : 0) | (performance.now() < meldeSprungBis.current ? WORLD_POSE_FLAG_TELEPORT : 0) | (sitz ? WORLD_POSE_FLAG_SIT : 0) | (beritten ? PFERD_FLAGS : 0);
      // Am Turm sehen die anderen keinen Turm: Für sie bleibt die Figur unten auf dem Sockel.
      const amTurm = turm.lageRef.current.aktiv ? turm.lageRef.current.ich : null;
      const sockel = amTurm === null ? null : sockelVon(amTurm);
      const gesendet: AvatarPoseRefState['pos'] = sockel ? [sockel[0], welt.relief.y(sockel[0], sockel[1]) + SOCKEL_H, sockel[1]] : see.lageRef.current.reitet ? [pose.current.pos[0], GRUND_Y, pose.current.pos[2]] : pose.current.pos;
      transport.sendPose({ seat: 0, pos: gesendet, vel: pose.current.vel, yaw: pose.current.yaw, clip, flags, seq: 0 });
    }
    for (const [id, remote] of transport.sampleRemotePoses(Date.now())) {
      let ref = poseRefs.current.get(id);
      if (!ref) {
        ref = { current: { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
        poseRefs.current.set(id, ref);
      }
      // Schutz (Dorf-Regeln): in der Schutzblase durchsichtig, ihre Emotes entfallen; Ruhemodus nimmt Emotes aller Fremden.
      const darstellung = fremdeDarstellung({ distance: bubbleDistance(remote.pos, s.pos), blase: sozial.blase.current === true, ruhe: sozial.ruhe.current === true, versteckt: false });
      sozial.fade(id).current = darstellung.opacity;
      const emote = darstellung.emotes ? sozial.remoteEmotes.actionFor(id, Date.now()) : null;
      // Wer mit Flug-Merkmal kommt, sitzt auf einem Greif.
      const aufDrache = (remote.flags & WORLD_POSE_FLAG_DRAGON) === WORLD_POSE_FLAG_DRAGON;
      if (aufDrache) {
        const eben = Math.hypot(remote.vel[0], remote.vel[2]);
        const luft = !remote.grounded;
        const vorher = drachen.current.get(id);
        const dreh = vorher ? Math.atan2(Math.sin(remote.yaw - vorher.yaw), Math.cos(remote.yaw - vorher.yaw)) : 0;
        drachen.current.set(id, {
          x: remote.pos[0],
          y: remote.pos[1] - REITHOEHE,
          z: remote.pos[2],
          yaw: remote.yaw,
          neigung: luft ? Math.atan2(remote.vel[1], eben || 1) : 0,
          rolle: luft ? (vorher?.rolle ?? 0) * 0.9 - Math.max(-0.1, Math.min(0.1, dreh * 2)) : 0,
          luft,
          tempo: Math.hypot(eben, remote.vel[1]),
          wirbel: 0,
          schlag: 10,
        });
      } else if (drachen.current.delete(id)) sitze.current.delete(id);
      if (!aufDrache && (remote.flags & WORLD_POSE_FLAG_RIDE) !== 0) {
        flieger.current.set(id, { x: remote.pos[0], y: remote.pos[1] - REITHOEHE, z: remote.pos[2], yaw: remote.yaw, neigung: Math.atan2(remote.vel[1], Math.hypot(remote.vel[0], remote.vel[2]) || 1) * 0.6, fliegt: true });
      } else {
        flieger.current.delete(id);
        if (!aufDrache && !istPferdPose(remote.flags)) sitze.current.delete(id);
      }
      const zuPferd = istPferdPose(remote.flags);
      if (zuPferd) rosse.current.set(id, fremdesPferd(rosse.current.get(id), remote, env.welt.relief.y, frame.dt));
      else if (rosse.current.delete(id)) sitze.current.delete(id);
      // Wer sitzend (ohne Flug) auf der Bootsrunde ist, sitzt in einem Boot.
      if (imBoot(remote.pos, (remote.flags & WORLD_POSE_FLAG_SIT) !== 0 && (remote.flags & WORLD_POSE_FLAG_RIDE) === 0 && !zuPferd, (x, z) => aufFaehrlinie(env.mitmachen.faehren, x, z))) boote.current.set(id, { x: remote.pos[0], z: remote.pos[2], yaw: remote.yaw });
      else boote.current.delete(id);
      const kahn = fremderKahn(remote.pos, remote.yaw);
      if (kahn) mitmachen.stocherkahn.fremde.current.set(id, kahn);
      else mitmachen.stocherkahn.fremde.current.delete(id);
      ref.current = { pos: remote.pos, vel: remote.vel, yaw: remote.yaw, grounded: remote.grounded, action: emote ?? remote.action, clip: remote.clip, sitz: sitze.current.get(id) ?? null };
    }
  }
}

/** Wählt die fremden Figuren in der Nähe und die Punkte der Minikarte. */
export function updateProximity(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { remotes, poseRefs, sozial, onMap, naehe, setNaehe } = env;
  const { boote, flieger, drachen, rosse, sitze, mapAt, naeheAt } = refs;
  const { s } = frame;
  // Nahbereich: welche fremden Figuren (und Begleiter) gezeichnet werden.
  const jetzt = performance.now();
  if (jetzt - naeheAt.current > 500) {
    naeheAt.current = jetzt;
    // Gegangene nehmen ihren Greif mit.
    for (const map of [flieger.current, drachen.current, rosse.current, boote.current, sitze.current, env.mitmachen.stocherkahn.fremde.current]) for (const id of map.keys()) if (id !== 'ich' && id !== 'weg' && !remotes.some((r) => r.id === id)) map.delete(id);
    const nahe = remotes
      .map((r) => {
        const p = poseRefs.current.get(r.id)?.current.pos;
        return { id: r.id, d: p ? Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]) : Infinity };
      })
      .filter((e) => e.d <= FREMDE_REICHWEITE)
      .sort((a, b) => a.d - b.d)
      .slice(0, FREMDE_FIGUREN_MAX);
    const ids = nahe.map((e) => e.id).sort().join('|') + '#' + nahe.slice(0, FREMDE_BEGLEITER_MAX).map((e) => e.id).sort().join('|');
    if (ids !== naehe.ids) setNaehe({ ids, fig: new Set(nahe.map((e) => e.id)), pet: new Set(nahe.slice(0, FREMDE_BEGLEITER_MAX).map((e) => e.id)) });
  }
  // Minikarte: höchstens viermal je Sekunde neue Punkte.
  if (jetzt - mapAt.current > 250) {
    mapAt.current = jetzt;
    const andere: [number, number][] = [];
    const party: [number, number][] = [];
    for (const r of remotes) {
      const p = poseRefs.current.get(r.id)?.current.pos;
      if (p) (sozial.partyRef.current.has(r.id) ? party : andere).push([p[0], p[2]]);
    }
    onMap([s.pos[0], s.pos[2]], andere, party, s.yaw);
  }
}
