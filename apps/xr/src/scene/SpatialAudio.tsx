/**
 * Räumlicher Klang (#381; Sprechen im Raum, VR-Taverne T6 #913): meldet den Kopf als Hörer, ordnet
 * Spielklängen einen Ort zu (nur in der Brille) und lässt die Stimmen der anderen von dort kommen, wo
 * sie sind – vom Kopf ihrer Figur, bei Spielern ohne Figur (Web-App) von ihrem Stuhl. Seit T6 in der
 * Brille und im Browser (Ich-Sicht), mit Abschwächung durch den Abstand (`VOICE_DISTANCE`) und auf
 * Wunsch „Tischgespräch“ (andere Tische nur als Murmeln, `voice-room.ts`).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { VoiceChat } from '@brett-und-blatt/rtc';
import { setListener, setPlacer } from '../sound';
import { eventSpot, seatHead, type Spot } from '../sound-spot';
import { tableToWorld } from '../table-frame';
import { isTableTalk } from '../ui-state';
import { VOICE_DISTANCE, audibility } from '../voice-room';
import { remoteHeads } from './Meet';
import type { SeatInfo } from './Seats';

export function SpatialAudio({ seats, scale, voice }: { seats: SeatInfo[]; scale: number; voice: VoiceChat | null }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const live = useRef({ seats, scale });
  live.current = { seats, scale };
  const tmp = useRef({ p: new Vector3(), f: new Vector3(), u: new Vector3() });

  useEffect(() => {
    setPlacer((event) => {
      if (!gl.xr.isPresenting) return null;
      const { seats: all } = live.current;
      return tableToWorld(eventSpot(event, (seat) => all.find((s) => s.index === seat)?.angle ?? null));
    });
    return () => setPlacer(null);
  }, [gl]);

  // Stimmen immer räumlich (Brille und Ich-Sicht im Browser), mit spürbarer Abschwächung im Raum.
  useEffect(() => {
    if (!voice) return;
    voice.setDistance(VOICE_DISTANCE.ref, VOICE_DISTANCE.rolloff);
    voice.setSpatial(true);
  }, [voice]);

  useFrame(() => {
    const t = tmp.current;
    camera.getWorldPosition(t.p);
    camera.getWorldDirection(t.f);
    t.u.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const head: Spot = [t.p.x, t.p.y, t.p.z];
    const forward: Spot = [t.f.x, t.f.y, t.f.z];
    const up: Spot = [t.u.x, t.u.y, t.u.z];
    if (gl.xr.isPresenting) setListener(head, forward, up);
    if (!voice) return;
    voice.listen(head, forward, up);
    const tableTalk = isTableTalk();
    const me = { x: t.p.x, z: t.p.z };
    const placed = new Set<string>();
    const put = (id: string, at: [number, number, number]) => {
      placed.add(id);
      voice.place(id, at);
      voice.setAudible(id, audibility(me, { x: at[0], z: at[2] }, tableTalk));
    };
    for (const [id, at] of remoteHeads) put(id, at);
    for (const seat of live.current.seats) {
      if (seat.memberId && !seat.mine && !placed.has(seat.memberId)) put(seat.memberId, tableToWorld(seatHead(seat.angle)));
    }
  });
  return null;
}
