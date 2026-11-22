import { useEffect, useRef, useState } from 'react';
import { sound } from './sound';

/*
 * Sanduhr und Schachuhr der Spielhelfer (#106): aus `components/helpers/TimerHelper.tsx` herausgelöst, damit die
 * klassische Seite und die Konsole (#651) dieselben Uhren nutzen. Klänge bei 5 s Rest und bei Ablauf.
 */

export const HOURGLASS_PRESETS = [
  { label: '30 s', sec: 30 },
  { label: '1 min', sec: 60 },
  { label: '2 min', sec: 120 },
  { label: '3 min', sec: 180 },
  { label: '5 min', sec: 300 },
];
export const CHESS_MINUTES = [1, 3, 5, 10, 15];
export const CHESS_INCREMENTS = [0, 2, 5, 10];

/** Sanduhr: Dauer wählen, starten, anhalten, zurücksetzen. */
export function useHourglass() {
  const [durationSec, setDurationSec] = useState(60);
  const [remainingMs, setRemainingMs] = useState(60_000);
  const [hourglassRunning, setHourglassRunning] = useState(false);
  const warnedRef = useRef(false);
  const lastTickRef = useRef<number>(0);

  useEffect(() => {
    if (!hourglassRunning) return;
    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      setRemainingMs((prev) => {
        const next = Math.max(0, prev - delta);
        if (next <= 5000 && next > 0 && !warnedRef.current) {
          warnedRef.current = true;
          sound.play('zeit-knapp');
        }
        if (next === 0 && prev > 0) {
          setHourglassRunning(false);
          sound.play('zeit-um');
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [hourglassRunning]);

  const selectHourglassSec = (sec: number) => {
    const clamped = Math.max(5, Math.min(3600, Math.round(sec)));
    setHourglassRunning(false);
    setDurationSec(clamped);
    setRemainingMs(clamped * 1000);
    warnedRef.current = false;
  };

  const resetHourglass = () => {
    setHourglassRunning(false);
    setRemainingMs(durationSec * 1000);
    warnedRef.current = false;
  };

  const progressPct = durationSec > 0 ? Math.max(0, Math.min(100, (remainingMs / (durationSec * 1000)) * 100)) : 0;

  return { durationSec, remainingMs, hourglassRunning, setHourglassRunning, selectHourglassSec, resetHourglass, progressPct };
}

/** Schachuhr für 2 bis 6 Spieler mit Bonus je Zug. */
export function useChessClock() {
  const [playerCount, setPlayerCount] = useState(2);
  const [baseMinutes, setBaseMinutes] = useState(5);
  const [incrementSec, setIncrementSec] = useState(0);
  const [clocks, setClocks] = useState<number[]>(() => Array.from({ length: 2 }, () => 5 * 60_000));
  const [activePlayer, setActivePlayer] = useState<number>(0);
  const [chessRunning, setChessRunning] = useState(false);
  const chessTickRef = useRef<number>(0);
  const chessWarnedRef = useRef<Record<number, boolean>>({});

  const resetChess = (count = playerCount, mins = baseMinutes) => {
    setChessRunning(false);
    setActivePlayer(0);
    chessWarnedRef.current = {};
    setClocks(Array.from({ length: count }, () => mins * 60_000));
  };

  useEffect(() => {
    if (!chessRunning) return;
    chessTickRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const delta = now - chessTickRef.current;
      chessTickRef.current = now;
      setClocks((prev) =>
        prev.map((ms, idx) => {
          if (idx !== activePlayer) return ms;
          const next = Math.max(0, ms - delta);
          if (next <= 5000 && next > 0 && !chessWarnedRef.current[idx]) {
            chessWarnedRef.current[idx] = true;
            sound.play('zeit-knapp');
          }
          if (next === 0 && ms > 0) {
            setChessRunning(false);
            sound.play('zeit-um');
          }
          return next;
        }),
      );
    }, 100);
    return () => window.clearInterval(id);
  }, [chessRunning, activePlayer]);

  const nextTurn = () => {
    if (clocks.every((c) => c === 0)) return;
    setClocks((prev) =>
      prev.map((ms, idx) => (idx === activePlayer && chessRunning ? ms + incrementSec * 1000 : ms)),
    );
    // Nächsten Spieler mit Restzeit > 0 wählen
    let next = (activePlayer + 1) % playerCount;
    for (let step = 0; step < playerCount; step++) {
      const candidate = (activePlayer + 1 + step) % playerCount;
      if ((clocks[candidate] ?? 0) > 0) {
        next = candidate;
        break;
      }
    }
    setActivePlayer(next);
    if (!chessRunning) setChessRunning(true);
    sound.play('stein-setzen');
  };

  const anyZero = clocks.some((c) => c === 0);
  return { playerCount, setPlayerCount, baseMinutes, setBaseMinutes, incrementSec, setIncrementSec, clocks, activePlayer, chessRunning, setChessRunning, resetChess, nextTurn, anyZero };
}
