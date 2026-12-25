import { askAlert } from '@brett-und-blatt/ui';
import { NEAR_VOICE_MAX, NEAR_VOICE_RADIUS, nearbyVoices, worldVoiceBus } from '@brett-und-blatt/welt3d/light';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import type { RoomConnection, RoomState } from '../lib/online';
import type { WorldVoiceControl } from '../lib/worldVoice';
import { Button } from './controls';
import { VoiceMenu } from './VoiceMenu';

/**
 * Sprechtaste P (wie „plaudern“, G0 #1965): T öffnet in Klötzchenland den Tisch und ruft in Sammelfieber alle Helfer, V dreht die
 * Vorlage. P ist in keiner Welt belegt und für Welten gesperrt (`isReservedInput` in packages/hud).
 */
export const PUSH_TO_TALK_CODE = 'KeyP';
export const PUSH_TO_TALK_LABEL = 'P';

const typing = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
};

/**
 * Sprachchat für 3D-Räume (Welten, Rumpelpfad, #1873): der Knopf oben rechts über der Bühne. Nur mit dem Schalter `weltsprache`
 * (sonst gibt es nichts, siehe `useWorldVoice`) und nur in privaten Räumen; die Raumleitung schaltet ihn dort ein und aus. Sprechen
 * per Sprechtaste (Taste P oder Knopf gedrückt halten); nur Figuren im Nahbereich (8 Blöcke, höchstens 8 Stimmen) sind zu hören,
 * über jeder sprechenden Figur steht ein Lautsprecher-Zeichen (`VoiceMarks` in der Bühne). Nichts wird aufgezeichnet.
 */
export function RoomVoice({ connection, state, control }: { connection: RoomConnection | null; state: RoomState | null; control: WorldVoiceControl }) {
  const node = useRoomVoice(connection, state, control);
  if (!node) return null;
  return (
    <div className="bub-room-voice" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 56px)', right: 12, zIndex: 40 }}>
      {node}
    </div>
  );
}

/**
 * Wie `RoomVoice`, aber ohne eigenen Platz (G1 #1966): Nähe-Stimmen und Sprechtaste laufen im aufrufenden Bauteil, der Knopf
 * kommt als Element zurück und steht im Leuteband oben rechts (`PeopleBand.tools`). `null`, solange es keine Sprache gibt.
 */
export function useRoomVoice(connection: RoomConnection | null, state: RoomState | null, control: WorldVoiceControl): ReactNode {
  const { voice, voiceState, offered, allowed, pausedUntil } = control;
  const you = state?.status === 'open' ? state.you : null;
  const room = state?.status === 'open' ? state.room : null;
  const [talking, setTalking] = useState(false);
  const latest = useRef({ ids: [] as string[], silenced: [] as string[] });
  latest.current = { ids: (room?.members ?? []).filter((m) => m.voice && m.id !== you).map((m) => m.id), silenced: voiceState.silenced };

  // Nähe-Stimmen: Stimmen kommen aus der Richtung der Figur und werden mit dem Abstand leiser; weiter als 8 Blöcke, ohne bekannten
  // Ort, stumm geschaltet oder jenseits der 8 nächsten Stimmen hört man niemanden.
  useEffect(() => {
    if (!voice) return;
    voice.setSpatial(true);
    voice.setDistance(2, 1.2);
    const known = new Set<string>();
    const timer = window.setInterval(() => {
      const bus = worldVoiceBus;
      const me = bus.listener;
      if (me) {
        const [fx, fy, fz] = me.forward;
        voice.listen([me.pos[0], me.pos[1], me.pos[2]], [fx, fy, fz], [0, 1, 0]);
      }
      for (const [id, at] of bus.positions) voice.place(id, [at[0], at[1], at[2]]);
      const { ids, silenced } = latest.current;
      const levels = nearbyVoices(ids, me?.pos ?? null, bus.positions, { skip: new Set(silenced), radius: NEAR_VOICE_RADIUS, max: NEAR_VOICE_MAX });
      for (const [id, level] of levels) {
        known.add(id);
        voice.setAudible(id, level);
      }
    }, 100);
    return () => {
      window.clearInterval(timer);
      for (const id of known) voice.setAudible(id, 1);
    };
  }, [voice]);

  useEffect(() => {
    worldVoiceBus.setSpeaking(voiceState.speaking, you);
  }, [voiceState.speaking, you]);
  useEffect(() => () => worldVoiceBus.setSpeaking([], null), []);

  // Sprechtaste: Mikrofon nur, solange gedrückt (Standard). Beim Beitreten ist es schon stumm (`join({ muted })`).
  const press = (on: boolean) => {
    if (!voice || !voiceState.joined) return;
    voice.setMuted(!on);
    setTalking(on);
  };
  const pressRef = useRef(press);
  pressRef.current = press;
  const joined = voiceState.joined;
  useEffect(() => {
    if (!joined) {
      setTalking(false);
      return;
    }
    const down = (ev: KeyboardEvent) => {
      if (ev.code !== PUSH_TO_TALK_CODE || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || typing(ev.target)) return;
      pressRef.current(true);
    };
    const up = (ev: KeyboardEvent) => {
      if (ev.code === PUSH_TO_TALK_CODE) pressRef.current(false);
    };
    const release = () => pressRef.current(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
    };
  }, [joined]);

  if (!offered || !connection || !room || !state || state.status !== 'open') return null;
  // In der Klassenstadt entscheidet die Klassenleitung über den Sprachchat, sonst die Raumleitung (Regel auch am Server).
  const klassenstadt = room.klassenstadt !== undefined;
  return (
    <span className="bub-room-voice-inline">
      {!allowed ? (
        <Button variant="ghost" className="px-3" aria-label={t('voice.locked.title')} title={t('voice.locked.title')} onClick={() => void askAlert(t('voice.locked.text'))}>
          {t('voice.locked.button')}
        </Button>
      ) : (
        <VoiceMenu
          voice={voice}
          state={voiceState}
          members={room.members}
          you={state.you}
          off={room.voiceOff === 'feature' ? 'public' : room.voiceOff}
          isHost={klassenstadt ? state.classLead === true : room.hostId === state.you}
          classRoom={klassenstadt}
          pausedUntil={pausedUntil}
          {...(klassenstadt ? { onEndPause: () => connection.send({ type: 'releaseVoice' }) } : {})}
          onAllow={(allowed) => connection.send({ type: 'setVoice', allowed })}
          onReport={(member) => {
            connection.send({ type: 'reportVoice', member });
            // Auch nach einer Freigabe bleibt die Person für mich stumm, bis ich sie wieder hören will.
            voice?.silence(member, true);
          }}
          onRelease={(member) => connection.send({ type: 'releaseVoice', member })}
          onJoin={() => void voice?.join({ muted: true })}
          pushToTalk={{ held: talking, set: press, keyLabel: PUSH_TO_TALK_LABEL }}
        />
      )}
    </span>
  );
}
