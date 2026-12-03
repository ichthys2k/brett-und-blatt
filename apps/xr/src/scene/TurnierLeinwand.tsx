/**
 * Turnier-Leinwand (#1122) an der vorderen Wand, nur in Turnierpartien. Holt Turniername und – wenn
 * erlaubt – den Stand über dieselbe Verbindung wie die Web-App (`/turniere/<Code>`), ohne
 * beizutreten; Inhalt aus `turnier-leinwand.ts`.
 */
import type { TournamentClientMessage, TournamentServerMessage, TournamentView } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { loadProfile, serverUrl } from '../net';
import { SCREEN, screenLines, type MatchInfo } from '../turnier-leinwand';
import { labelTexture } from './text';

function useTournamentInfo(code: string): { name: string | null; view: TournamentView | null } {
  const [info, setInfo] = useState<{ name: string | null; view: TournamentView | null }>({ name: null, view: null });
  useEffect(() => {
    setInfo({ name: null, view: null });
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${serverUrl().replace(/^http/, 'ws')}/turniere/${encodeURIComponent(code)}`);
    } catch {
      return;
    }
    const profile = loadProfile();
    ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', token: profile.token, name: profile.name, avatar: profile.avatar } satisfies TournamentClientMessage));
    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      let message: TournamentServerMessage;
      try {
        message = JSON.parse(event.data) as TournamentServerMessage;
      } catch {
        return;
      }
      if (message.type === 'tournament') setInfo({ name: message.view.settings.name, view: message.view });
      else if (message.type === 'closed') setInfo({ name: message.name, view: null });
    };
    return () => ws.close();
  }, [code]);
  return info;
}

export function TournamentScreen({ match }: { match: MatchInfo }) {
  const { name, view } = useTournamentInfo(match.tournament);
  const lines = screenLines(match, name, view);
  const { width, height } = SCREEN;
  const pixelsW = 1024;
  const pixelsH = Math.round((pixelsW * height) / width);
  const texture = labelTexture(lines, { width: pixelsW, height: pixelsH, background: '#1d1a2b', color: '#f3e7c9', border: null, align: 'left', font: Math.round((pixelsH / Math.max(lines.length + 1, 9)) * 0.6) });
  return (
    <group position={SCREEN.position} rotation={[0, SCREEN.yaw, 0]} name="turnier-leinwand">
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[width + 0.08, height + 0.08, 0.02]} />
        <meshStandardMaterial color="#3a2616" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
