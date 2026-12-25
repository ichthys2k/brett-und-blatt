/**
 * Sprachchat in der Web-App (#352): verbindet `RoomConnection` mit `RtcMesh` und `VoiceChat` aus
 * `packages/rtc`. Nur in privaten Räumen; das Mikrofon geht erst nach ausdrücklichem Einschalten an.
 */
import { RtcMesh, VoiceChat, peerWishes, type VoiceState } from '@brett-und-blatt/rtc';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GAME_SERVER, type RoomConnection, type RoomState } from './online';
import { setReloadHold } from './reloadHold';
import { storage } from './storage';

const NO_VOICE: VoiceState = { joined: false, muted: false, silenced: [], speaking: [], error: null };
const noSubscribe = () => () => {};
const noState = () => NO_VOICE;

export function useVoice(connection: RoomConnection | null, state: RoomState | null): { voice: VoiceChat | null; voiceState: VoiceState } {
  const [parts, setParts] = useState<{ mesh: RtcMesh; voice: VoiceChat } | null>(null);
  // Beim Neuverbinden bleibt der Sprachchat bestehen: Die Stimme läuft direkt zwischen den Geräten weiter.
  const you = state?.status === 'open' || state?.status === 'reconnecting' ? state.you : null;
  const open = state?.status === 'open';

  useEffect(() => {
    if (!connection || !you || !GAME_SERVER) return;
    let voice: VoiceChat | null = null;
    const mesh = new RtcMesh((message) => connection.send(message), you, { onAudio: (from, stream) => voice?.remoteAudio(from, stream) });
    voice = new VoiceChat(mesh, you, (on) => connection.send({ type: 'voice', on }));
    const loadIce = () => void mesh.loadIceServers(GAME_SERVER!, { room: connection.code, token: storage.deviceToken() });
    loadIce();
    // TURN-Zugangsdaten gelten zwei Stunden; eine lange Runde holt vorher neue.
    const iceTimer = window.setInterval(loadIce, 90 * 60_000);
    const off = connection.onRtc((message) => void mesh.handle(message.from, message.signal));
    setParts({ mesh, voice });
    return () => {
      off();
      window.clearInterval(iceTimer);
      voice?.dispose();
      mesh.close();
      setParts(null);
    };
  }, [connection, you]);

  const voiceState = useSyncExternalStore(parts?.voice.subscribe ?? noSubscribe, parts?.voice.getState ?? noState);
  useEffect(() => {
    setReloadHold('raum', voiceState.joined);
    return () => setReloadHold('raum', false);
  }, [voiceState.joined]);

  // Nach einem Verbindungsabriss weiß der Raum nichts mehr vom Mikrofon: neu anmelden.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current && voiceState.joined) connection?.send({ type: 'voice', on: true });
    wasOpen.current = open;
  }, [open, voiceState.joined, connection]);

  const members = state?.room?.members;
  const voiceOff = state?.room?.voiceOff;

  const mutedByRoom = members?.find((m) => m.id === you)?.voiceMuted === true;

  // Öffentlicher Raum, von der Raumleitung abgeschaltet oder selbst gemeldet: sofort beenden.
  useEffect(() => {
    if ((voiceOff || mutedByRoom) && voiceState.joined) parts?.voice.stopByRoom();
  }, [voiceOff, mutedByRoom, voiceState.joined, parts]);

  // Mit allen verbinden, die mitsprechen – solange man selbst mitspricht.
  useEffect(() => {
    if (!parts || !you) return;
    parts.mesh.setPeers(peerWishes(members ?? [], you, false, voiceState.joined));
  }, [parts, members, you, voiceState.joined]);

  return { voice: parts?.voice ?? null, voiceState };
}
