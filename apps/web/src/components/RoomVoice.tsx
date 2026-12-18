import type { RoomConnection, RoomState } from '../lib/online';
import { useVoice } from '../lib/voice';
import { VoiceMenu } from './VoiceMenu';

/**
 * Sprachchat für 3D-Räume (Welten, Rumpelpfad): der Knopf 🎙 oben rechts über der Bühne. Nur in privaten Räumen;
 * die Raumleitung schaltet ihn dort ein und aus. In öffentlichen Räumen erscheint nichts.
 */
export function RoomVoice({ connection, state }: { connection: RoomConnection | null; state: RoomState | null }) {
  const { voice, voiceState } = useVoice(connection, state);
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
