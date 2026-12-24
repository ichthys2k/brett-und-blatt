/*
 * Anzeigen des Turmplatzes: die Wahl vor der Runde, die Fragetafel während der Runde (dieselben Stufen, Antworten und
 * Werkzeuge wie am Spieltisch, `Controls` aus Turmbau) und das Ergebnis.
 */
import { useEffect, useRef, useState } from 'react';
import { Controls } from '@brett-und-blatt/game-tower-climb/ui';
import { TICK_MS, TOWER_LEARN_MIN, rankClimbers, ticksLeft, type TowerState } from '@brett-und-blatt/game-tower-climb';
import { KnsButton, KnsDialog, LearnPicker } from '@brett-und-blatt/ui';
import { TURM_PLAETZE } from '../turm/platz';
import { turmBestLesen, turmBestMerken, turmSitzung, type TurmSitzung, type TurmWahl } from '../turm/lauf';
import { turmFarbe } from './Turm';

const THEMEN: readonly [TurmWahl['topic'], string][] = [
  ['plus20', 'Plus und Minus bis 20'],
  ['plus100', 'Plus und Minus bis 100'],
  ['times', 'Einmaleins und Teilen'],
  ['mix', 'Alle vier Rechenarten'],
];

function Wahl<T extends string | number>({ titel, werte, wert, onWert }: { titel: string; werte: readonly (readonly [T, string])[]; wert: T; onWert: (w: T) => void }) {
  return (
    <fieldset className="mutschelturm-wahl">
      <legend>{titel}</legend>
      {werte.map(([w, name]) => (
        <KnsButton key={w} aria-pressed={w === wert} data-gewaehlt={w === wert || undefined} onClick={() => onWert(w)}>
          {w === wert ? `✓ ${name}` : name}
        </KnsButton>
      ))}
    </fieldset>
  );
}

export function TurmWahlFenster({ wahl, onWahl, onStart, onClose }: { wahl: TurmWahl; onWahl: (w: TurmWahl) => void; onStart: () => void; onClose: () => void }) {
  const best = turmBestLesen();
  return (
    <KnsDialog
      title="Turmbau"
      onClose={onClose}
      className="bub-game-panel mutschelturm-fenster"
      data-turm-wahl=""
      actions={
        <>
          <KnsButton onClick={onClose}>Zurück</KnsButton>
          <KnsButton onClick={onStart} data-action="turm-start">
            Turm bauen
          </KnsButton>
        </>
      }
    >
      <p>Jede richtige Antwort baut deinen Turm höher. Bei einem Fehler rutschst du zum letzten Lager zurück (jedes fünfte Stockwerk, hell).{best > 0 && ` Dein höchster Turm: ${best} Stockwerke.`}</p>
      {/* Mit gewähltem Lernstoff ist kein Rechenthema markiert; ein Tipp darauf wechselt zurück zum Kopfrechnen. */}
      <Wahl<TurmWahl['topic'] | ''> titel="Kopfrechnen" werte={THEMEN} wert={wahl.lern ? '' : wahl.topic} onWert={(topic) => {
        const { lern: _alt, ...rest } = wahl;
        if (topic) onWahl({ ...rest, topic });
      }} />
      <LearnPicker
        options={wahl.lern ? { lern: wahl.lern } : {}}
        setOption={(id, value) => {
          if (id !== 'lern') return;
          const { lern: _alt, ...rest } = wahl;
          onWahl(value ? { ...rest, lern: value } : rest);
        }}
        kind="choice"
        min={TOWER_LEARN_MIN}
        images="files"
      />
      <Wahl titel="Mitspieler (Bots)" werte={Array.from({ length: TURM_PLAETZE }, (_, i) => [i, i === 0 ? 'Keine' : String(i)] as const)} wert={wahl.bots} onWert={(bots) => onWahl({ ...wahl, bots })} />
      <Wahl titel="Bot-Stärke" werte={[['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer']]} wert={wahl.level} onWert={(level) => onWahl({ ...wahl, level })} />
      <Wahl titel="Zeit" werte={[['3', '3 Minuten'], ['5', '5 Minuten'], ['8', '8 Minuten']]} wert={wahl.time} onWert={(time) => onWahl({ ...wahl, time })} />
      <Wahl titel="Gipfel" werte={[['30', '30 Stockwerke'], ['50', '50 Stockwerke']]} wert={wahl.summit} onWert={(summit) => onWahl({ ...wahl, summit })} />
    </KnsDialog>
  );
}

export interface TurmSpielProps {
  wahl: TurmWahl;
  /** Stockwerke je Platz, sobald sie sich ändern. */
  onHoehen: (hoehen: number[]) => void;
  onKlang: (name: 'mauer-stein' | 'quiz-falsch') => void;
  onNochmal: () => void;
  onEnde: () => void;
}

export function TurmSpiel({ wahl, onHoehen, onKlang, onNochmal, onEnde }: TurmSpielProps) {
  const [sitzung, setSitzung] = useState<TurmSitzung | null>(null);
  const [view, setView] = useState<TowerState | null>(null);
  const [neu, setNeu] = useState(false);
  const rueckrufe = useRef({ onHoehen, onKlang });
  rueckrufe.current = { onHoehen, onKlang };
  useEffect(() => {
    const s = turmSitzung(wahl, crypto.randomUUID());
    const zeigen = () => {
      const v = s.view(0);
      setView(v);
      rueckrufe.current.onHoehen(v.climbers.map((c) => c.height));
    };
    const ab = s.subscribe(({ events }) => {
      for (const e of events) {
        if (e.seat !== 0) continue;
        if (e.type === 'right') rueckrufe.current.onKlang('mauer-stein');
        if (e.type === 'wrong') rueckrufe.current.onKlang('quiz-falsch');
      }
      zeigen();
    });
    setSitzung(s);
    zeigen();
    const takt = window.setInterval(() => s.tick(), 200);
    return () => {
      // Auch eine abgebrochene Runde zählt für den höchsten Turm.
      turmBestMerken(s.view(0).climbers[0]!.best);
      window.clearInterval(takt);
      ab();
      s.dispose();
    };
    // Die Wahl gilt für die ganze Runde; „Nochmal“ baut das Fenster neu auf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const vorbei = view?.over ?? null;
  useEffect(() => {
    if (vorbei && view) setNeu(turmBestMerken(view.climbers[0]!.best));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vorbei]);
  // Controller und Tastatur: Nach jedem Wechsel liegt der Fokus wieder auf der ersten Antwort bzw. Stufe (auch nach der
  // Verschnaufpause, in der es keinen Knopf gibt).
  const fragen = useRef<HTMLDivElement>(null);
  const ich = view?.climbers[0];
  const schritt = ich && view ? `${ich.phase}:${ich.asked}:${ich.blockedUntil > view.ticks ? 1 : 0}` : '';
  useEffect(() => {
    const tafel = fragen.current;
    const aktiv = document.activeElement;
    if (!tafel || (aktiv && aktiv !== document.body && aktiv !== tafel.parentElement && !tafel.contains(aktiv))) return;
    tafel.querySelector<HTMLButtonElement>('button[data-stage]:not(:disabled), button.tc-answer:not(:disabled)')?.focus({ preventScroll: true });
  }, [schritt]);
  if (!sitzung || !view) return null;
  const me = view.climbers[0]!;
  const rang = rankClimbers(view);
  const name = (seat: number) => (seat === 0 ? 'Du' : `Bot ${seat}`);
  const rest = Math.ceil((ticksLeft(view) * TICK_MS) / 1000);
  const liste = (
    <ol className="mutschelturm-rang" aria-label="Höhen">
      {rang.map((c) => (
        <li key={c.seat} data-ich={c.seat === 0 || undefined}>
          <span className="mutschelturm-punkt" style={{ background: turmFarbe(c.seat) }} aria-hidden="true" />
          {name(c.seat)} <strong>{c.height}</strong>
        </li>
      ))}
    </ol>
  );
  if (vorbei) {
    return (
      <KnsDialog
        title={vorbei === 'summit' ? (me.height >= view.climb!.summit ? 'Du bist oben!' : 'Gipfel erreicht') : 'Die Zeit ist um'}
        onClose={onEnde}
        className="bub-game-panel mutschelturm-fenster"
        data-turm-ergebnis=""
        actions={
          <>
            <KnsButton onClick={onEnde}>Zurück auf den Boden</KnsButton>
            <KnsButton onClick={onNochmal}>Nochmal</KnsButton>
          </>
        }
      >
        <p>
          {me.best} Stockwerke hoch, {me.correct} richtig und {me.wrong} falsch.{neu && ' Neuer höchster Turm auf diesem Gerät!'}
        </p>
        {liste}
      </KnsDialog>
    );
  }
  return (
    // Als Fenster ausgezeichnet: Nur so gehören Steuerkreuz, Pfeiltasten und A in der Welt der Fragetafel.
    <div className="mutschelturm-lauf" role="dialog" aria-modal="true" aria-label="Turmbau" tabIndex={-1}>
      <div className="mutschelturm-fragen" ref={fragen}>
        <Controls view={view} me={me} moves={sitzung.legalMoves(0)} onMove={(m) => sitzung.submit(0, m)} />
      </div>
      <div className="mutschelturm-stand" role="group" aria-label="Stand der Runde">
        <div>
          <strong>
            {me.height} / {view.climb!.summit}
          </strong>{' '}
          Stockwerke · {view.ticks === 0 ? '3, 2, 1, los!' : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`}
        </div>
        {liste}
        <KnsButton onClick={onEnde}>Aufhören</KnsButton>
      </div>
    </div>
  );
}
