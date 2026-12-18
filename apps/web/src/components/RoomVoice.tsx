import { voiceAudibility, worldVoiceBus } from '@brett-und-blatt/welt3d/light';
import { useEffect } from 'react';
import type { RoomConnection, RoomState } from '../lib/online';
import { useVoice } from '../lib/voice';
import { VoiceMenu } from './VoiceMenu';

/**
 * Sprachchat für 3D-Räume (Welten, Rumpelpfad): der Knopf 🎙 oben rechts über der Bühne. Nur in privaten Räumen;
 * die Raumleitung schaltet ihn dort ein und aus. In öffentlichen Räumen erscheint nichts.
 */
export function RoomVoice({ connection, state }: { connection: RoomConnection | null; state: RoomState | null }) {
  const { voice, voiceState } = useVoice(connection, state);
  const you = state?.status === 'open' ? state.you : null;

  // Nähe-Stimmen: Stimmen kommen aus der Richtung der Figur und werden mit dem Abstand leiser; wer spricht,
  // bekommt über dem Kopf ein Lautsprecher-Zeichen (`VoiceMarks` in der Bühne).
  useEffect(() => {
    if (!voice) return;
    voice.setSpatial(true);
    voice.setDistance(2, 1.2);
    const placed = new Set<string>();
    const timer = window.setInterval(() => {
      const bus = worldVoiceBus;
      const me = bus.listener;
      if (me) {
        const [fx, fy, fz] = me.forward;
        voice.listen([me.pos[0], me.pos[1], me.pos[2]], [fx, fy, fz], [0, 1, 0]);
      }
      for (const [id, at] of bus.positions) {
        placed.add(id);
        voice.place(id, [at[0], at[1], at[2]]);
        const d = me ? Math.hypot(at[0] - me.pos[0], at[1] - me.pos[1], at[2] - me.pos[2]) : 0;
        voice.setAudible(id, voiceAudibility(d));
      }
    }, 100);
    return () => {
      window.clearInterval(timer);
      for (const id of placed) voice.setAudible(id, 1);
    };
  }, [voice]);

  useEffect(() => {
    worldVoiceBus.setSpeaking(voiceState.speaking, you);
  }, [voiceState.speaking, you]);

  const room = state?.status === 'open' ? state.room : null;
  if (!connection || !room || !state || state.status !== 'open' || room.voiceOff === 'public') return null;
  return (
    <div className="bub-room-voice" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 56px)', right: 12, zIndex: 40 }}>
      <VoiceMenu
        voice={voice}
        state={voiceState}
        members={room.members}
        you={state.you}
        off={room.voiceOff}
        isHost={room.hostId === state.you}
        onAllow={(allowed) => connection.send({ type: 'setVoice', allowed })}
        onReport={(member) => connection.send({ type: 'reportVoice', member })}
        onRelease={(member) => connection.send({ type: 'releaseVoice', member })}
      />
    </div>
  );
}
