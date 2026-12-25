/*
 * Anzeigen des Turmplatzes: die Wahl vor der Runde, die Fragetafel während der Runde (dieselben Stufen, Antworten und
 * Werkzeuge wie am Spieltisch, `Controls` aus Turmbau) und das Ergebnis.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Controls } from '@brett-und-blatt/game-tower-climb/ui';
import { TICK_MS, TOWER_LEARN_MIN, rankClimbers, ticksLeft, towerFloors, towerHeight, type Climber, type TowerState } from '@brett-und-blatt/game-tower-climb';
import { KnsButton, KnsCode, KnsDialog, LearnPicker } from '@brett-und-blatt/ui';
import { TURM_GEMEINSAM_STANDARD, type TurmGemeinsamWahl, type TurmOnline, type TurmRunde, type TurmSitzungLike } from '../turm/gemeinsam';
import { TURM_PLAETZE } from '../turm/platz';
import { turmBestLesen, turmBestMerken, turmSitzung, type TurmSitzung, type TurmWahl } from '../turm/lauf';
import { turmFarbe } from './Turm';
import { announce } from '@brett-und-blatt/ui/announcer';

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

export function TurmWahlFenster({ wahl, onWahl, onStart, onClose, online }: { wahl: TurmWahl; onWahl: (w: TurmWahl) => void; onStart: () => void; onClose: () => void; online?: TurmOnline | undefined }) {
  const best = turmBestLesen();
  const [zusammen, setZusammen] = useState(false);
  const [g, setG] = useState<TurmGemeinsamWahl>(TURM_GEMEINSAM_STANDARD);
  const [fehler, setFehler] = useState<string | null>(null);
  const [codeOffen, setCodeOffen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const tue = async (auftrag: () => Promise<string | null>) => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    const meldung = await auftrag();
    setLaeuft(false);
    if (meldung) setFehler(meldung);
    else onClose();
  };
  const flut = zusammen && g.art === 'flood';
  return (
    <KnsDialog
      title="Turmbau"
      onClose={onClose}
      className="bub-game-panel mutschelturm-fenster"
      data-turm-wahl=""
      actions={
        <>
          <KnsButton onClick={onClose}>Zurück</KnsButton>
          {zusammen && online ? (
            <>
              <KnsButton disabled={laeuft} onClick={() => void tue(() => online.eroeffnen(wahl, g, false))} data-action="turm-eroeffnen">
                Runde eröffnen
              </KnsButton>
              {online.klassenstadt && online.lehrkraft && (
                <KnsButton disabled={laeuft} onClick={() => void tue(() => online.eroeffnen(wahl, g, true))} data-action="turm-klasse">
                  Für die Klasse eröffnen
                </KnsButton>
              )}
            </>
          ) : (
            <KnsButton onClick={onStart} data-action="turm-start">
              Turm bauen
            </KnsButton>
          )}
        </>
      }
    >
      {online?.klassenrunde && (
        <p>
          In deiner Klasse läuft eine Runde.{' '}
          <KnsButton disabled={laeuft} onClick={() => void tue(() => online.beitreten(online.klassenrunde!))} data-action="turm-klassenrunde">
            Bei der Klasse mitbauen
          </KnsButton>
        </p>
      )}
      {online && (
        <Wahl<'allein' | 'zusammen'> titel="Wer baut" werte={[['allein', 'Allein gegen Bots'], ['zusammen', 'Zusammen mit anderen']]} wert={zusammen ? 'zusammen' : 'allein'} onWert={(w) => setZusammen(w === 'zusammen')} />
      )}
      {!zusammen && <p>Jede richtige Antwort baut deinen Turm höher. Bei einem Fehler rutschst du zum letzten Lager zurück (jedes fünfte Stockwerk, hell).{best > 0 && ` Dein höchster Turm: ${best} Stockwerke.`}</p>}
      {zusammen && online && (
        <>
          <p>Mitmachen kann nur, wer deinen Code bekommt{online.klassenstadt ? ' oder die Klassenrunde wählt' : ''}. Zwischen euch gibt es nur Namen und Höhen.</p>
          <KnsButton onClick={() => setCodeOffen((o) => !o)} aria-expanded={codeOffen} data-action="turm-code">
            Ich habe einen Code
          </KnsButton>
          {codeOffen && online.codeEingabe((code) => void tue(() => online.beitreten(code)))}
          {fehler && <p role="alert">{fehler}</p>}
          <Wahl<TurmGemeinsamWahl['art']> titel="Spielart" werte={[['flood', 'Gegen das Hochwasser'], ['climb', 'Um die Wette (bis 6)']]} wert={g.art} onWert={(art) => setG({ ...g, art })} />
        </>
      )}
      {flut && (
        <>
          <Wahl<TurmGemeinsamWahl['tempo']> titel="Wasser" werte={[['slow', 'Steigt langsam'], ['normal', 'Normal'], ['fast', 'Schnell']]} wert={g.tempo} onWert={(tempo) => setG({ ...g, tempo })} />
          <Wahl<TurmGemeinsamWahl['goal']> titel="Ziel" werte={[['15', '15 Stockwerke'], ['25', '25 Stockwerke'], ['40', '40 Stockwerke'], ['0', 'So hoch wie möglich']]} wert={g.goal} onWert={(goal) => setG({ ...g, goal })} />
          <Wahl<'mit' | 'leiten'> titel="Du" werte={[['mit', 'Baust mit'], ['leiten', 'Leitest nur (Wasser)']]} wert={g.nurLeiten ? 'leiten' : 'mit'} onWert={(w) => setG({ ...g, nurLeiten: w === 'leiten' })} />
        </>
      )}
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
      {!zusammen && (
        <>
          <Wahl titel="Mitspieler (Bots)" werte={Array.from({ length: TURM_PLAETZE }, (_, i) => [i, i === 0 ? 'Keine' : String(i)] as const)} wert={wahl.bots} onWert={(bots) => onWahl({ ...wahl, bots })} />
          <Wahl titel="Bot-Stärke" werte={[['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer']]} wert={wahl.level} onWert={(level) => onWahl({ ...wahl, level })} />
        </>
      )}
      {(!zusammen || g.art === 'climb') && (
        <>
          <Wahl titel="Zeit" werte={[['3', '3 Minuten'], ['5', '5 Minuten'], ['8', '8 Minuten']]} wert={wahl.time} onWert={(time) => onWahl({ ...wahl, time })} />
          <Wahl titel="Gipfel" werte={[['30', '30 Stockwerke'], ['50', '50 Stockwerke']]} wert={wahl.summit} onWert={(summit) => onWahl({ ...wahl, summit })} />
        </>
      )}
    </KnsDialog>
  );
}

/** Die Leitung lässt Anklopfende herein oder nicht. */
export function Anklopfende({ runde }: { runde: TurmRunde }) {
  return runde.anklopfende.map((k) => (
    <div key={k.id} className="mutschelturm-leitung" role="group" aria-label={`${k.name} klopft an`}>
      <strong>{k.name} klopft an</strong>
      <KnsButton onClick={() => runde.einlassen(k.id, true)} data-action="turm-einlassen">
        Hereinlassen
      </KnsButton>
      <KnsButton onClick={() => runde.einlassen(k.id, false)}>Nicht jetzt</KnsButton>
    </div>
  ));
}

/** Warteraum am Turmplatz: Code zum Weitersagen, wer da ist, Start durch die Leitung. */
export function TurmWarteraum({ runde, onEnde }: { runde: TurmRunde; onEnde: () => void }) {
  return (
    <KnsDialog
      title={runde.see ? 'Stausee zusammen' : 'Turmbau zusammen'}
      onClose={onEnde}
      className="bub-game-panel mutschelturm-fenster"
      data-turm-warteraum=""
      actions={
        <>
          <KnsButton onClick={onEnde}>Verlassen</KnsButton>
          {runde.leitung && (
            <KnsButton onClick={runde.start} disabled={runde.status !== 'lobby' || runde.namen.length === 0} data-action="turm-los">
              Los geht's
            </KnsButton>
          )}
        </>
      }
    >
      <p>Code zum Weitersagen:</p>
      <KnsCode value={runde.code} label={runde.see ? 'Stausee-Code' : 'Turmbau-Code'} />
      <Anklopfende runde={runde} />
      {runde.status === 'verbinden' ? (
        !runde.meldung && <p role="status">Verbinden …</p>
      ) : (
        <>
          <p role="status">{runde.namen.length === 1 ? 'Eine Person ist da.' : `${runde.namen.length} sind da.`}{runde.leitung ? '' : ' Gleich geht es los.'}</p>
          <ul className="mutschelturm-namen">
            {runde.namen.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </>
      )}
      {runde.meldung && <p role="alert">{runde.meldung}</p>}
    </KnsDialog>
  );
}

export interface TurmStand {
  /** Eigener Platz; `null`: nur zuschauen. */
  ich: number | null;
  /** Wettklettern: Stockwerke je Platz. */
  hoehen: number[];
  /** Hochwasser: Höhe und Wasserstand in Stockwerken, `mit` baut mit. */
  flut: { turm: number; wasser: number; mit: number } | null;
}

export function turmStand(view: TowerState, ich: number | null): TurmStand {
  return {
    // Wer nur leitet, hat einen Platz, steht aber auf keinem Turm.
    ich: ich !== null && view.climbers[ich]?.plays ? ich : null,
    hoehen: view.climbers.map((c) => c.height),
    flut: view.flood ? { turm: towerHeight(view.flood) / 1000, wasser: view.flood.water / 1000, mit: view.climbers.filter((c) => c.plays).length } : null,
  };
}

type Klang = (name: 'mauer-stein' | 'quiz-falsch') => void;

export interface TurmSpielProps {
  wahl: TurmWahl;
  /** Der Stand für die Türme in der Welt, sobald er sich ändert. */
  onStand: (stand: TurmStand) => void;
  onKlang: Klang;
  onNochmal: () => void;
  onEnde: () => void;
}

/** Folgt einer Sitzung: Sicht, Klänge und Stand für die Welt. */
function useTurmSicht(sitzung: TurmSitzungLike | null, ich: number | null, onStand: (s: TurmStand) => void, onKlang: Klang): TowerState | null {
  const [view, setView] = useState<TowerState | null>(null);
  const rueckrufe = useRef({ onStand, onKlang });
  rueckrufe.current = { onStand, onKlang };
  useEffect(() => {
    if (!sitzung) return;
    const zeigen = () => {
      const v = sitzung.view(ich ?? 0);
      setView(v);
      rueckrufe.current.onStand(turmStand(v, ich));
    };
    const ab = sitzung.subscribe(({ events }) => {
      for (const e of events as readonly { type: string; seat?: number }[]) {
        if (ich === null || e.seat !== ich) continue;
        if (e.type === 'right') rueckrufe.current.onKlang('mauer-stein');
        if (e.type === 'wrong') rueckrufe.current.onKlang('quiz-falsch');
      }
      zeigen();
    });
    zeigen();
    return ab;
  }, [sitzung, ich]);
  return view;
}

export function TurmSpiel({ wahl, onStand, onKlang, onNochmal, onEnde }: TurmSpielProps) {
  const [sitzung, setSitzung] = useState<TurmSitzung | null>(null);
  useEffect(() => {
    const s = turmSitzung(wahl, crypto.randomUUID());
    setSitzung(s);
    const takt = window.setInterval(() => s.tick(), 200);
    return () => {
      // Auch eine abgebrochene Runde zählt für den höchsten Turm.
      turmBestMerken(s.view(0).climbers[0]!.best);
      window.clearInterval(takt);
      s.dispose();
    };
    // Die Wahl gilt für die ganze Runde; „Nochmal“ baut das Fenster neu auf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const view = useTurmSicht(sitzung, 0, onStand, onKlang);
  const [neu, setNeu] = useState(false);
  const vorbei = view?.over ?? null;
  useEffect(() => {
    if (vorbei && view) setNeu(turmBestMerken(view.climbers[0]!.best));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vorbei]);
  if (!sitzung || !view) return null;
  return <TurmRundenAnsicht sitzung={sitzung} view={view} ich={0} name={(seat) => (seat === 0 ? 'Du' : `Bot ${seat}`)} neu={neu} onNochmal={onNochmal} onEnde={onEnde} />;
}

/** Eine Runde zu mehreren: dieselbe Fragetafel, die Züge gehen an den Spieleserver. */
export function TurmGemeinsamSpiel({ runde, onStand, onKlang, onEnde }: { runde: TurmRunde; onStand: (s: TurmStand) => void; onKlang: Klang; onEnde: () => void }) {
  const view = useTurmSicht(runde.sitzung, runde.ich, onStand, onKlang);
  const namen = runde.namen;
  if (!runde.sitzung || !view) return null;
  return (
    <TurmRundenAnsicht
      sitzung={runde.sitzung}
      view={view}
      ich={runde.ich}
      name={(seat) => (seat === runde.ich ? 'Du' : (namen[seat] ?? `Platz ${seat + 1}`))}
      neu={false}
      kopf={<Anklopfende runde={runde} />}
      {...(runde.leitung ? { onNochmal: runde.nochmal } : {})}
      onEnde={onEnde}
    />
  );
}

function TurmRundenAnsicht({ sitzung, view, ich, name, neu, onNochmal, onEnde, kopf }: { sitzung: TurmSitzungLike; view: TowerState; ich: number | null; name: (seat: number) => string; neu: boolean; onNochmal?: () => void; onEnde: () => void; kopf?: ReactNode }) {
  const me: Climber | null = ich === null ? null : (view.climbers[ich] ?? null);
  const vorbei = view.over;
  // Controller und Tastatur: Nach jedem Wechsel liegt der Fokus wieder auf der ersten Antwort bzw. Stufe (auch nach der
  // Verschnaufpause, in der es keinen Knopf gibt).
  const fragen = useRef<HTMLDivElement>(null);
  const schritt = me ? `${me.phase}:${me.asked}:${me.blockedUntil > view.ticks ? 1 : 0}` : '';
  useEffect(() => {
    const tafel = fragen.current;
    const aktiv = document.activeElement;
    if (!tafel || (aktiv && aktiv !== document.body && aktiv !== tafel.parentElement && !tafel.contains(aktiv))) return;
    tafel.querySelector<HTMLButtonElement>('button[data-stage]:not(:disabled), button.tc-answer:not(:disabled)')?.focus({ preventScroll: true });
  }, [schritt]);
  const flut = view.flood;
  const hochwasser = Boolean(flut);
  // Der Ansager: beim Start gegen das Hochwasser und zum Ende.
  useEffect(() => {
    if (vorbei === 'flooded') announce('verloren');
    else if (vorbei === 'goal' || vorbei === 'summit') announce('gipfel');
    else if (!vorbei && hochwasser) announce('wasserSteigt');
  }, [vorbei, hochwasser]);
  const stockwerke = flut ? towerFloors(flut) : (me?.height ?? 0);
  const rest = Math.ceil((ticksLeft(view) * TICK_MS) / 1000);
  const liste = (
    <ol className="mutschelturm-rang" aria-label={flut ? 'Gelegte Steine' : 'Höhen'}>
      {(flut ? view.climbers.filter((c) => c.plays).sort((a, b) => b.stones - a.stones).slice(0, 6) : rankClimbers(view)).map((c) => (
        <li key={c.seat} data-ich={c.seat === ich || undefined}>
          {!flut && <span className="mutschelturm-punkt" style={{ background: turmFarbe(c.seat) }} aria-hidden="true" />}
          {name(c.seat)} <strong>{flut ? c.stones : c.height}</strong>
        </li>
      ))}
    </ol>
  );
  if (vorbei) {
    const titel =
      vorbei === 'flooded' ? 'Das Wasser hat euch eingeholt' : vorbei === 'goal' ? 'Geschafft!' : vorbei === 'summit' ? (me && me.height >= view.climb!.summit ? 'Du bist oben!' : 'Gipfel erreicht') : 'Die Zeit ist um';
    return (
      <KnsDialog
        title={titel}
        onClose={onEnde}
        className="bub-game-panel mutschelturm-fenster"
        data-turm-ergebnis=""
        actions={
          <>
            <KnsButton onClick={onEnde}>Zurück auf den Boden</KnsButton>
            {onNochmal && <KnsButton onClick={onNochmal}>Nochmal</KnsButton>}
          </>
        }
      >
        {flut ? (
          <p>
            Zusammen {stockwerke} Stockwerke hoch{flut.goal > 0 ? ` (Ziel ${flut.goal})` : ''}.{me?.plays ? ` Du: ${me.correct} richtig und ${me.wrong} falsch.` : ''}
          </p>
        ) : (
          me && (
            <p>
              {me.best} Stockwerke hoch, {me.correct} richtig und {me.wrong} falsch.{neu && ' Neuer höchster Turm auf diesem Gerät!'}
            </p>
          )
        )}
        {liste}
      </KnsDialog>
    );
  }
  const zuege = ich === null ? [] : sitzung.legalMoves(ich);
  return (
    // Als Fenster ausgezeichnet: Nur so gehören Steuerkreuz, Pfeiltasten und A in der Welt der Fragetafel.
    <div className="mutschelturm-lauf" role="dialog" aria-modal="true" aria-label="Turmbau" tabIndex={-1}>
      {me?.plays && (
        <div className="mutschelturm-fragen" ref={fragen}>
          <Controls view={view} me={me} moves={zuege} onMove={(m) => sitzung.submit(ich!, m)} />
        </div>
      )}
      <div className="mutschelturm-stand" role="group" aria-label="Stand der Runde">
        <div>
          <strong>{flut ? `${stockwerke}${flut.goal > 0 ? ` / ${flut.goal}` : ''}` : `${stockwerke} / ${view.climb!.summit}`}</strong> Stockwerke
          {view.ticks === 0 ? ' · 3, 2, 1, los!' : flut ? ` · Wasser bei ${Math.max(0, flut.water / 1000).toFixed(1).replace('.', ',')}` : ` · ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`}
        </div>
        {kopf}
        {ich === null && <p>Du schaust zu.</p>}
        {liste}
        {zuege.some((m) => m.type === 'pause' || m.type === 'surge') && (
          <div className="mutschelturm-leitung">
            {zuege.some((m) => m.type === 'pause') && <KnsButton onClick={() => sitzung.submit(ich!, { type: 'pause' })}>Wasser anhalten</KnsButton>}
            {zuege.some((m) => m.type === 'surge') && <KnsButton onClick={() => sitzung.submit(ich!, { type: 'surge' })}>Wasser anheben</KnsButton>}
          </div>
        )}
        <KnsButton onClick={onEnde}>Aufhören</KnsButton>
      </div>
    </div>
  );
}
