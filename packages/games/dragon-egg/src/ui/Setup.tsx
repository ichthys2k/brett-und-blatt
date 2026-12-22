/**
 * „Fortsetzen“ in der Einrichtung. Ohne Wahl geht es mit dem gespeicherten Lauf weiter (`resumeOptions` setzt ihn
 * beim Start ein, auch beim Sofortstart); „Neu beginnen“ setzt die verborgene Option `resume` auf `new`.
 */
import { nodeById } from '@brett-und-blatt/abenteuer';
import type { Options } from '@brett-und-blatt/engine';
import { useState } from 'react';
import { savedRun } from './runStore';
import './styles.css';

export function RunSetup({ options, seats, setOption }: { options: Options; seats: number; setOption: (id: string, value: string) => void }) {
  const [{ run, outdated }] = useState(savedRun);
  const fresh = options.resume === 'new';
  const possible = run !== null && seats === 1;

  if (outdated && seats === 1) return <p className="degg-saved">Dein gespeicherter Lauf passt nicht mehr zu den neuen Regeln. Es beginnt ein neuer.</p>;
  if (!possible) return null;
  const player = run.players[0]!;
  const row = run.position === null ? 0 : nodeById(run.map, run.position).row + 1;
  return (
    <section className="degg-saved" aria-label="Gespeicherter Lauf">
      <p>
        <b>Gespeicherter Lauf:</b> Reihe {row} von {run.map.length} · Mut {player.courage}/{player.maxCourage} · {player.deck.length} Karten · {player.coins} Knappen
      </p>
      <div className="degg-saved-choice" role="group" aria-label="Lauf wählen">
        <button type="button" className="bub-game-button" aria-pressed={!fresh} onClick={() => setOption('resume', '')}>
          Fortsetzen
        </button>
        <button type="button" className="bub-game-button" aria-pressed={fresh} onClick={() => setOption('resume', 'new')}>
          Neu beginnen
        </button>
      </div>
      {fresh && <p>Der neue Lauf ersetzt den gespeicherten nach dem ersten Schritt.</p>}
    </section>
  );
}

/** Vor dem Start: den gespeicherten Lauf einsetzen, wenn nichts anderes gewählt ist. */
export function resumeOptions(options: Options): Options {
  if (options.resume) return options;
  const { run } = savedRun();
  return run ? { ...options, resume: JSON.stringify(run) } : options;
}
