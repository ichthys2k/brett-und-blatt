/**
 * „Du bist dran“, Erinnerung, Countdown, Extrazeit und Zeitablauf als schwebendes Band über dem Tisch.
 * Lässt Zeigen und Antippen hindurch. Der Zugton beim Zugbeginn kommt aus `App.tsx`.
 */
import { EXTRA_TIME_MS } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { pulse } from '../haptics';
import { play } from '../sound';
import { TABLE_CENTER } from './Tavern';
import { EXTRA_TEXT, REMIND_AFTER_MS, WAITED_MS, bannerDue, countdownNow, timeoutText, turnEventFor } from './turn-cue';
import { Sign } from './ui3d';

type Cue = { text: string; ms: number; id: number };

export function TurnBanner({ game, gameAt }: { game: GameMessage; gameAt: number }) {
  const gl = useThree((s) => s.gl);
  const myTurn = game.yourSeat !== null && !game.result && !game.paused && game.current.includes(game.yourSeat);
  const [cue, setCue] = useState<Cue | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const turnEndedAt = useRef<number | null>(null);
  const noticed = useRef(false);
  const cueId = useRef(0);
  const show = (text: string, ms: number) => setCue({ text, ms, id: ++cueId.current });

  useEffect(() => {
    if (!myTurn) return;
    if (bannerDue(turnEndedAt.current, performance.now(), WAITED_MS)) show('👉 Du bist dran!', 1800);
    noticed.current = false;
    const timer = window.setTimeout(() => {
      if (noticed.current) return;
      show('Du bist noch am Zug …', 3500);
      play('dein-zug');
      pulse('turn');
    }, REMIND_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      turnEndedAt.current = performance.now();
    };
  }, [myTurn]);

  // Jede Eingabe zeigt: bemerkt. Controller melden nur `selectstart` an der Sitzung.
  useEffect(() => {
    const notice = () => {
      noticed.current = true;
    };
    window.addEventListener('pointerdown', notice, true);
    window.addEventListener('keydown', notice, true);
    const session = gl.xr.getSession();
    session?.addEventListener('selectstart', notice);
    return () => {
      window.removeEventListener('pointerdown', notice, true);
      window.removeEventListener('keydown', notice, true);
      session?.removeEventListener('selectstart', notice);
    };
  }, [gl, myTurn]);

  // Meldungen der Spielleitung zu meinem Platz.
  useEffect(() => {
    if (game.yourSeat === null) return;
    const event = turnEventFor(game.events, [game.yourSeat]);
    if (!event) return;
    if (event.kind === 'extra') show(EXTRA_TEXT(EXTRA_TIME_MS / 1000), 3000);
    else show(timeoutText(event.label), 7000);
    play(event.kind === 'extra' ? 'zeit-knapp' : 'zeit-um');
    pulse(event.kind === 'extra' ? 'turn' : 'error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.round, game.version]);

  useEffect(() => {
    if (!cue) return;
    const id = window.setTimeout(() => setCue(null), cue.ms);
    return () => window.clearTimeout(id);
  }, [cue]);

  // Countdown ohne eigenen Takt: in jedem Bild gerechnet, neu gezeichnet nur beim Sekundenwechsel.
  useFrame(() => {
    const next = myTurn && game.yourSeat !== null ? countdownNow(game.clocks[game.yourSeat], Date.now() - gameAt) : null;
    if (next !== seconds) setSeconds(next);
  });

  const text = cue?.text ?? (seconds !== null ? `⏱ Noch ${seconds} s` : null);
  if (!text) return null;
  return <Sign lines={[text]} position={[TABLE_CENTER[0], 1.14, TABLE_CENTER[2] - 0.2]} width={0.56} height={0.09} background="#2f5d3a" overlay passive />;
}
