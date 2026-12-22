import { EXTRA_TIME_MS, type GameSession, type SeatId } from '@brett-und-blatt/engine';
import { useInputIntent } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { vibrate } from '../lib/haptics';
import { sound } from '../lib/sound';
import { countdownSeconds, REMIND_AFTER_MS, turnEventFor, WAITED_MS } from '../lib/turnAlert';

const BANNER_MS = 1_400;
const REMINDER_MS = 3_500;
const TIMEOUT_NOTE_MS = 7_000;

type Cue = { kind: 'start' | 'extra' | 'remind' } | { kind: 'timeout'; label: string | null };

interface TurnAlertProps {
  session: GameSession;
  /** Ein Mensch an diesem Gerät ist allein am Zug (wie beim leuchtenden Rahmen). */
  yourMove: boolean;
  /** Der Platz, der gerade zieht – für den Countdown. */
  seat: SeatId | undefined;
  /** Plätze an diesem Gerät. */
  own: readonly SeatId[];
  online: boolean;
}

/**
 * Meldet am Spieltisch, dass man dran ist (#2212): ein Band beim Zugbeginn, eine Erinnerung, wenn sich nichts tut, ein
 * Countdown vor Zeitablauf und eine Notiz, wenn der Computer gezogen hat. Liegt über dem Spielfeld und fängt nie Eingaben ab.
 */
export function TurnAlert({ session, yourMove, seat, own, online }: TurnAlertProps) {
  const [cue, setCue] = useState<Cue | null>(null);
  /** Pulsiert weiter, bis jemand etwas tut. */
  const [waiting, setWaiting] = useState(false);
  const turnEndedAt = useRef<number | null>(null);
  const noticed = useRef(false);
  const ownRef = useRef(own);
  ownRef.current = own;
  const solo = own.length === 1;

  useEffect(() => {
    if (!yourMove) return;
    // Mehrere am selben Gerät geben es weiter, da braucht es kein Band; online meldet sich auch der allererste Zug.
    const ended = turnEndedAt.current;
    if (solo && (ended === null ? online : performance.now() - ended >= WAITED_MS)) setCue((now) => (now?.kind === 'timeout' ? now : { kind: 'start' }));
    noticed.current = false;
    const timer = window.setTimeout(() => {
      if (noticed.current) return;
      setCue({ kind: 'remind' });
      setWaiting(true);
      sound.play('dein-zug', { volume: 0.8 });
      vibrate('turn');
    }, REMIND_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      turnEndedAt.current = performance.now();
      setWaiting(false);
      setCue((now) => (now?.kind === 'timeout' ? now : null));
    };
  }, [yourMove, solo, online]);

  // Jede Eingabe zeigt: bemerkt. Dann schweigt die Erinnerung.
  useEffect(() => {
    const notice = () => {
      noticed.current = true;
      setWaiting(false);
      setCue((now) => (now?.kind === 'remind' ? null : now));
    };
    const types = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    for (const type of types) window.addEventListener(type, notice, { capture: true, passive: true });
    return () => {
      for (const type of types) window.removeEventListener(type, notice, { capture: true });
    };
  }, []);
  useInputIntent(() => {
    noticed.current = true;
    setWaiting(false);
    return false;
  }, 100);

  useEffect(
    () =>
      session.subscribe(({ events }) => {
        const event = turnEventFor(events, ownRef.current);
        if (!event) return;
        // Zu mehreren am selben Gerät könnte der Zugtext etwas Verdecktes verraten.
        setCue(event.kind === 'timeout' && ownRef.current.length > 1 ? { kind: 'timeout', label: null } : event);
        sound.play(event.kind === 'extra' ? 'zeit-knapp' : 'zeit-um');
        vibrate(event.kind === 'extra' ? 'turn' : 'error');
      }),
    [session],
  );

  useEffect(() => {
    if (!cue) return;
    const id = window.setTimeout(() => setCue(null), cue.kind === 'timeout' ? TIMEOUT_NOTE_MS : cue.kind === 'remind' ? REMINDER_MS : BANNER_MS);
    return () => window.clearTimeout(id);
  }, [cue]);

  const clock = yourMove && seat !== undefined && session.timed ? session.clock(seat) : null;
  const seconds = countdownSeconds(clock);
  return (
    <div className="bub-turn-layer">
      {waiting && <div className="bub-turn-pulse" aria-hidden="true" />}
      {(cue?.kind === 'start' || cue?.kind === 'extra') && (
        <p key={cue.kind} className="bub-turn-banner" role={cue.kind === 'extra' ? 'status' : undefined} aria-hidden={cue.kind === 'start' || undefined}>
          {cue.kind === 'start' ? t('play.turnBanner') : t('play.extraTime', { n: EXTRA_TIME_MS / 1000 })}
        </p>
      )}
      {cue?.kind === 'remind' && (
        <p className="bub-turn-reminder" role="status">
          {t('play.turnReminder')}
        </p>
      )}
      {cue?.kind === 'timeout' ? (
        <p className="bub-turn-note" role="status">
          {cue.label ? t('play.timeoutMoveLabel', { move: cue.label }) : t('play.timeoutMove')}
        </p>
      ) : (
        seconds !== null && (
          <p className="bub-turn-note bub-turn-countdown" aria-hidden="true">
            {t(clock?.extra ? 'play.extraCountdown' : 'play.countdown', { n: seconds })}
          </p>
        )
      )}
    </div>
  );
}
