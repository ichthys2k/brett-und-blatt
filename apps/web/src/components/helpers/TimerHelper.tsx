import { useEffect, useState } from 'react';
import { CHESS_INCREMENTS, CHESS_MINUTES, HOURGLASS_PRESETS, useChessClock, useHourglass } from '../../lib/helperClocks';
import { Button, PlayerCount, Section, Segmented } from '../controls';
import { formatCountdownMs } from '../../lib/helpers';

type TimerMode = 'hourglass' | 'chess';



export function TimerHelper() {
  const [mode, setMode] = useState<TimerMode>('hourglass');

  const { durationSec, remainingMs, hourglassRunning, setHourglassRunning, selectHourglassSec, resetHourglass, progressPct } = useHourglass();
  const { playerCount, setPlayerCount, baseMinutes, setBaseMinutes, incrementSec, setIncrementSec, clocks, activePlayer, chessRunning, setChessRunning, resetChess, nextTurn } = useChessClock();

  // Leertaste schaltet bei der Schachuhr weiter, wenn kein Eingabefeld/Button fokussiert ist.
  useEffect(() => {
    if (mode !== 'chess') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      nextTurn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const anyZero = clocks.some((c) => c === 0);

  return (
    <div className="space-y-5">
      <Segmented
        label="Uhr-Art"
        value={mode}
        onChange={(next) => {
          setHourglassRunning(false);
          setChessRunning(false);
          setMode(next);
        }}
        choices={[
          { value: 'hourglass', label: '⏳ Sanduhr' },
          { value: 'chess', label: '⏱️ Schachuhr' },
        ]}
      />

      {mode === 'hourglass' ? (
        <div className="space-y-4">
          <Section title="Zeit wählen">
            <div className="flex flex-wrap gap-2">
              {HOURGLASS_PRESETS.map((p) => (
                <button
                  key={p.sec}
                  type="button"
                  onClick={() => selectHourglassSec(p.sec)}
                  className={`min-h-10 rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition ${
                    durationSec === p.sec
                      ? 'border-accent bg-accent text-accent-ink shadow-sm'
                      : 'border-line bg-surface-2 text-ink hover:bg-surface'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <label className="flex items-center gap-1.5 text-xs text-muted">
                Sekunden:
                <input
                  type="number"
                  min={5}
                  max={3600}
                  value={durationSec}
                  onChange={(e) => selectHourglassSec(Number(e.target.value) || 60)}
                  className="w-20 rounded-xl border border-line bg-surface-2 px-2.5 py-1.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
                />
              </label>
            </div>
          </Section>

          <div className="space-y-4 rounded-2xl border border-line bg-surface-2 p-5 text-center">
            <div className="text-5xl font-bold tabular-nums tracking-tight text-ink" aria-live="off">
              {formatCountdownMs(remainingMs)}
            </div>

            <div className="h-4 w-full overflow-hidden rounded-full bg-surface">
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full transition-[width] duration-100 ${
                  remainingMs === 0 ? 'bg-red-500' : remainingMs <= 5000 ? 'bg-amber-500' : 'bg-accent'
                }`}
              />
            </div>

            {remainingMs === 0 && (
              <p role="status" className="text-sm font-bold text-red-500">
                ⏰ Die Zeit ist abgelaufen!
              </p>
            )}

            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="primary"
                className="min-w-36"
                onClick={() => {
                  if (remainingMs === 0) resetHourglass();
                  setHourglassRunning((r) => !r);
                }}
              >
                {hourglassRunning ? '⏸ Pause' : remainingMs === 0 ? '↻ Neu starten' : '▶ Start'}
              </Button>
              <Button variant="secondary" onClick={resetHourglass}>
                Zurücksetzen
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Section title="Spielerzahl">
              <PlayerCount
                value={playerCount}
                min={2}
                max={6}
                label="Spielerzahl"
                onChange={(n) => {
                  setPlayerCount(n);
                  resetChess(n, baseMinutes);
                }}
              />
            </Section>

            <Section title="Bedenkzeit & Bonus">
              <div className="flex flex-wrap gap-1.5">
                {CHESS_MINUTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setBaseMinutes(m);
                      resetChess(playerCount, m);
                    }}
                    className={`min-h-10 rounded-lg border px-2.5 text-sm font-semibold transition ${
                      baseMinutes === m
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-line bg-surface-2 text-ink hover:bg-surface'
                    }`}
                  >
                    {m} min
                  </button>
                ))}
                <select
                  aria-label="Inkrement je Zug"
                  value={incrementSec}
                  onChange={(e) => setIncrementSec(Number(e.target.value))}
                  className="min-h-10 rounded-lg border border-line bg-surface-2 px-2.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
                >
                  {CHESS_INCREMENTS.map((inc) => (
                    <option key={inc} value={inc}>
                      +{inc} s/Zug
                    </option>
                  ))}
                </select>
              </div>
            </Section>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {clocks.map((ms, idx) => {
              const active = idx === activePlayer;
              const expired = ms === 0;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (active && !expired) nextTurn();
                  }}
                  className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left transition ${
                    expired
                      ? 'border-red-500/60 bg-red-500/10'
                      : active
                        ? 'border-accent bg-accent/15 shadow-sm'
                        : 'border-line bg-surface-2 opacity-80'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-muted uppercase">
                      Spieler {idx + 1} {active && chessRunning ? '· Am Zug' : ''}
                    </div>
                    <div className="text-2xl font-bold tabular-nums text-ink">{formatCountdownMs(ms)}</div>
                  </div>
                  {active && !expired && (
                    <span className="rounded-lg bg-accent px-2.5 py-1 text-xs font-bold text-accent-ink">
                      Weiter
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              className="flex-1 min-h-12 text-base"
              disabled={anyZero && clocks.every((c) => c === 0)}
              onClick={nextTurn}
            >
              ⏭️ Nächster Spieler
            </Button>
            <Button variant="secondary" onClick={() => setChessRunning((r) => !r)} disabled={anyZero}>
              {chessRunning ? '⏸ Pause' : '▶ Weiter'}
            </Button>
            <Button variant="ghost" onClick={() => resetChess()}>
              Zurücksetzen
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
