/*
 * Anzeigen am Stausee: die Wahl vor der Runde, während der Runde Pegel, Warnung und Fragetafel (`Controls` aus Turmbau)
 * und das Ergebnis.
 */
import { useEffect, useRef, useState } from 'react';
import { Controls } from '@brett-und-blatt/game-tower-climb/ui';
import { FLOOR, LAKE_CREST, TOWER_LEARN_MIN, stillClimbing, type TowerState } from '@brett-und-blatt/game-tower-climb';
import { KnsButton, KnsDialog, LearnPicker } from '@brett-und-blatt/ui';
import { SEE_PLAETZE, STOCK_H } from '../stausee/platz';
import { seeSitzung, type SeeSitzung, type SeeWahl } from '../stausee/lauf';
import { seeFarbe } from './Stausee';

const THEMEN: readonly [SeeWahl['topic'], string][] = [
  ['plus20', 'Plus und Minus bis 20'],
  ['plus100', 'Plus und Minus bis 100'],
  ['times', 'Einmaleins und Teilen'],
  ['mix', 'Alle vier Rechenarten'],
];

/** Pegel wie am echten Becken: zwischen 738,35 und 755 m über dem Meer. */
export const pegel = (stockwerke: number): string => (738.35 + (Math.max(0, Math.min(LAKE_CREST, stockwerke)) / LAKE_CREST) * (755 - 738.35)).toFixed(1).replace('.', ',');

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

export function SeeWahlFenster({ wahl, onWahl, onStart, onClose }: { wahl: SeeWahl; onWahl: (w: SeeWahl) => void; onStart: () => void; onClose: () => void }) {
  return (
    <KnsDialog
      title="Stausee Glems"
      onClose={onClose}
      className="bub-game-panel mutschelturm-fenster"
      data-see-wahl=""
      actions={
        <>
          <KnsButton onClick={onClose}>Zurück</KnsButton>
          <KnsButton onClick={onStart} data-action="see-start">
            Hinunter ins Becken
          </KnsButton>
        </>
      }
    >
      <p>Das Becken ist leer. Gleich wird Wasser hineingepumpt. Jede richtige Antwort setzt deinen Turm höher. Wen das Wasser erreicht, der hat verloren; wer {LAKE_CREST} Stockwerke schafft, ist auf der Dammkrone gerettet.</p>
      <Wahl<SeeWahl['topic'] | ''> titel="Kopfrechnen" werte={THEMEN} wert={wahl.lern ? '' : wahl.topic} onWert={(topic) => {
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
      <Wahl titel="Mitspieler (Bots)" werte={[0, 1, 3, 5, 11, SEE_PLAETZE - 1].map((i) => [i, i === 0 ? 'Keine' : String(i)] as const)} wert={wahl.bots} onWert={(bots) => onWahl({ ...wahl, bots })} />
      <Wahl titel="Bot-Stärke" werte={[['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer']]} wert={wahl.level} onWert={(level) => onWahl({ ...wahl, level })} />
      <Wahl titel="Wasser" werte={[['slow', 'Steigt langsam'], ['normal', 'Normal'], ['fast', 'Steigt schnell']]} wert={wahl.tempo} onWert={(tempo) => onWahl({ ...wahl, tempo })} />
    </KnsDialog>
  );
}

export interface SeeStand {
  hoehen: number[];
  nass: boolean[];
  wasser: number;
  /** Steht die eigene Figur noch auf ihrem Turm? */
  reitet: boolean;
  gerettet: boolean;
}

export interface SeeSpielProps {
  wahl: SeeWahl;
  onStand: (stand: SeeStand) => void;
  onKlang: (name: 'mauer-stein' | 'quiz-falsch' | 'wasser' | 'punkte-sammeln') => void;
  onNochmal: () => void;
  onEnde: () => void;
}

export function SeeSpiel({ wahl, onStand, onKlang, onNochmal, onEnde }: SeeSpielProps) {
  const [sitzung, setSitzung] = useState<SeeSitzung | null>(null);
  const [view, setView] = useState<TowerState | null>(null);
  const rueckrufe = useRef({ onStand, onKlang });
  rueckrufe.current = { onStand, onKlang };
  useEffect(() => {
    const s = seeSitzung(wahl, crypto.randomUUID());
    const zeigen = () => {
      const v = s.view(0);
      const ich = v.climbers[0]!;
      setView(v);
      rueckrufe.current.onStand({
        hoehen: v.climbers.map((c) => c.height),
        nass: v.climbers.map((c) => c.out !== undefined),
        wasser: v.lake!.water / FLOOR,
        reitet: stillClimbing(ich),
        gerettet: ich.safe !== undefined,
      });
    };
    const ab = s.subscribe(({ events }) => {
      for (const e of events) {
        if (e.type === 'pumping') rueckrufe.current.onKlang('wasser');
        if (e.seat !== 0) continue;
        if (e.type === 'right') rueckrufe.current.onKlang('mauer-stein');
        if (e.type === 'wrong') rueckrufe.current.onKlang('quiz-falsch');
        if (e.type === 'drowned') rueckrufe.current.onKlang('wasser');
        if (e.type === 'rescued') rueckrufe.current.onKlang('punkte-sammeln');
      }
      zeigen();
    });
    setSitzung(s);
    zeigen();
    const takt = window.setInterval(() => s.tick(), 200);
    return () => {
      window.clearInterval(takt);
      ab();
      s.dispose();
    };
    // Die Wahl gilt für die ganze Runde; „Nochmal“ baut das Fenster neu auf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Controller und Tastatur: Nach jedem Wechsel liegt der Fokus wieder auf der ersten Antwort bzw. Stufe.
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
  const wasser = view.lake!.water / FLOOR;
  const abstand = me.height - wasser;
  const name = (seat: number) => (seat === 0 ? 'Du' : `Bot ${seat}`);
  const drin = view.climbers.filter(stillClimbing).length;
  const gerettet = view.climbers.filter((c) => c.safe !== undefined);
  const liste = (
    <ol className="mutschelturm-rang" aria-label="Höhen">
      {[...view.climbers]
        .sort((a, b) => Number(a.out !== undefined) - Number(b.out !== undefined) || b.height - a.height || a.seat - b.seat)
        .slice(0, 6)
        .map((c) => (
          <li key={c.seat} data-ich={c.seat === 0 || undefined} data-nass={c.out !== undefined || undefined}>
            <span className="mutschelturm-punkt" style={{ background: seeFarbe(c.seat) }} aria-hidden="true" />
            {name(c.seat)} <strong>{c.out !== undefined ? 'nass' : c.safe !== undefined ? 'gerettet' : c.height}</strong>
          </li>
        ))}
    </ol>
  );
  if (view.over) {
    return (
      <KnsDialog
        title={me.safe !== undefined ? 'Gerettet!' : 'Das Wasser war schneller'}
        onClose={onEnde}
        className="bub-game-panel mutschelturm-fenster"
        data-see-ergebnis=""
        actions={
          <>
            <KnsButton onClick={onEnde}>Zurück auf den Damm</KnsButton>
            <KnsButton onClick={onNochmal}>Nochmal</KnsButton>
          </>
        }
      >
        <p>
          {me.height} Stockwerke hoch, {me.correct} richtig und {me.wrong} falsch. Gerettet: {gerettet.length} von {view.climbers.length}.
        </p>
        {liste}
      </KnsDialog>
    );
  }
  const gefahr = stillClimbing(me) && wasser > -0.5 && abstand < 2;
  return (
    <div className="mutschelturm-lauf" role="dialog" aria-modal="true" aria-label="Stausee" tabIndex={-1} data-gefahr={gefahr || undefined}>
      <div className="mutschelsee-pegel" role="status">
        Pegel <strong>{pegel(wasser)} m ü. NN</strong>
      </div>
      {gefahr && (
        <p className="mutschelsee-warnung" role="alert">
          Das Wasser ist {Math.max(0, abstand * STOCK_H).toFixed(1).replace('.', ',')} m unter dir!
        </p>
      )}
      {stillClimbing(me) && (
        <div className="mutschelturm-fragen" ref={fragen}>
          <Controls view={view} me={me} moves={sitzung.legalMoves(0)} onMove={(m) => sitzung.submit(0, m)} />
        </div>
      )}
      <div className="mutschelturm-stand" role="group" aria-label="Stand der Runde">
        <div>
          <strong>
            {me.height} / {LAKE_CREST}
          </strong>{' '}
          Stockwerke · {view.ticks === 0 ? '3, 2, 1, los!' : view.ticks < 5 ? 'Gleich wird gepumpt' : `${drin} noch im Becken`}
        </div>
        {!stillClimbing(me) && <div>{me.safe !== undefined ? 'Du bist gerettet und schaust zu.' : 'Du bist nass und schaust zu.'}</div>}
        {liste}
        <KnsButton onClick={onEnde}>Aufhören</KnsButton>
      </div>
    </div>
  );
}
