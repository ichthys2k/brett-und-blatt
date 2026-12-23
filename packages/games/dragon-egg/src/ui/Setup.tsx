/**
 * „Fortsetzen“ in der Einrichtung. Ohne Wahl geht es mit dem gespeicherten Lauf weiter (`resumeOptions` setzt ihn
 * beim Start ein, auch beim Sofortstart); „Neu beginnen“ setzt die verborgene Option `resume` auf `new`.
 */
import { nodeById } from '@brett-und-blatt/abenteuer';
import type { Options } from '@brett-und-blatt/engine';
import { weekKey } from '@brett-und-blatt/quests';
import { askConfirm, LearnPicker } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { RECHARGE_MIN_ITEMS } from '@brett-und-blatt/engine';
import { BookButton } from './BookView';
import { savedRun } from './runStore';
import './styles.css';

type RunSetupProps = { options: Options; seats: number; setOption: (id: string, value: string) => void };

export function RunSetup(props: RunSetupProps) {
  // Der Turm der Eule hat keinen Wochenweg, keinen gespeicherten Lauf und noch kein Buch.
  if (props.options.path === 'tower') return null;
  return (
    <>
      <SavedRun {...props} />
      <WeekChoice {...props} />
      {props.options.tatendrang === 'aufgaben' && (
        <LearnPicker options={props.options} setOption={props.setOption} optionId="stoff" kind="choice" min={RECHARGE_MIN_ITEMS} images="files" />
      )}
      <BookButton />
    </>
  );
}

function SavedRun({ options, seats, setOption }: RunSetupProps) {
  const [{ run, outdated }] = useState(savedRun);
  const fresh = options.resume === 'new' || options.week === 'now';
  const possible = run !== null && seats === 1;

  // Ein Lauf behält seine Regel: Lädt er durch Aufgaben, braucht er auch wieder einen Stoff.
  const needsStock = possible && !fresh && run.recharge !== undefined;
  useEffect(() => {
    if (needsStock && options.tatendrang !== 'aufgaben') setOption('tatendrang', 'aufgaben');
  }, [needsStock, options.tatendrang]);

  if (outdated && seats === 1) return <p className="degg-saved">Dein gespeicherter Lauf passt nicht mehr zu den neuen Regeln. Es beginnt ein neuer.</p>;
  if (!possible) return null;
  const player = run.players[0]!;
  const row = run.position === null ? 0 : nodeById(run.map, run.position).row + 1;
  return (
    <section className="degg-saved" aria-label="Gespeicherter Lauf">
      <p>
        <b>Gespeicherter Lauf:</b> Reihe {row} von {run.map.length} · Mut {player.courage}/{player.maxCourage} · {player.deck.length} Karten · {player.coins} Knappen
      </p>
      {needsStock && <p>Dieser Lauf lädt durch Aufgaben. Wähle einen Stoff, sonst ist der Tatendrang wie immer.</p>}
      <div className="degg-saved-choice" role="group" aria-label="Lauf wählen">
        <button type="button" className="bub-game-button" aria-pressed={!fresh} onClick={() => { setOption('resume', ''); setOption('week', ''); }}>
          Fortsetzen
        </button>
        <button type="button" className="bub-game-button" aria-pressed={fresh} onClick={() => { setOption('resume', 'new'); setOption('week', ''); }}>
          Neu beginnen
        </button>
      </div>
      {fresh && <p>Der neue Lauf ersetzt den gespeicherten nach dem ersten Schritt.</p>}
    </section>
  );
}

/** `2026-w52` → 52 */
export const weekNumber = (key: string): number => Number(key.slice(key.indexOf('w') + 1));

function WeekChoice({ options, seats, setOption }: RunSetupProps) {
  const chosen = options.week === 'now';
  const choose = async (week: boolean) => {
    // Ein gespeicherter Lauf allein geht nur nach ausdrücklicher Rückfrage verloren.
    if (week && !chosen && seats === 1 && savedRun().run) {
      const ok = await askConfirm({ title: 'Gespeicherten Lauf ersetzen?', text: 'Der Wochenweg ist ein neuer Lauf. Nach dem ersten Schritt ist dein gespeicherter Lauf weg.', action: 'Ersetzen' });
      if (!ok) return;
    }
    setOption('week', week ? 'now' : '');
    setOption('resume', week ? 'new' : '');
  };
  return (
    <section className="degg-saved" aria-label="Weg">
      <div className="degg-saved-choice" role="group" aria-label="Weg wählen">
        <button type="button" className="bub-game-button" aria-pressed={!chosen} onClick={() => void choose(false)}>
          Eigener Weg
        </button>
        <button type="button" className="bub-game-button" aria-pressed={chosen} onClick={() => void choose(true)}>
          Wochenweg {weekNumber(weekKey(Date.now()))}
        </button>
      </div>
      {chosen && <p>Diese Woche wandern alle über dieselben Wegkarten. Keine Rangliste.</p>}
    </section>
  );
}

/** Vor dem Start: den gespeicherten Lauf einsetzen, wenn nichts anderes gewählt ist. */
export function resumeOptions(options: Options): Options {
  if (options.path === 'tower') return { ...options, resume: '', week: '' };
  if (options.week === 'now') return { ...options, resume: 'new', week: weekKey(Date.now()) };
  if (options.resume || options.week) return options;
  const { run } = savedRun();
  return run ? { ...options, resume: JSON.stringify(run) } : options;
}
