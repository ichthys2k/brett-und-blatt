/*
 * Oberfläche der Spielhelfer: 3D-Tisch (three.js erst bei Bedarf) und darunter sichtbare Knöpfe für Finger, Maus und
 * Steuerkreuz. Ohne WebGL bleiben allein die Knöpfe, alles funktioniert gleich.
 */
import { canUseWebGL } from '@brett-und-blatt/dice3d/light';
import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isHelperMove, sheetLeader, sheetTotals, turnSeat, LIFE_STEPS, MAX_POINTS, WHEEL_TABLES, type HelperMove, type HelperState } from '../index';
import './styles.css';

const HelperScene = lazy(() => import('./Scene3d'));
const ShowScene = lazy(() => import('./Scene3d').then((m) => ({ default: m.ShowScene })));

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Restzeit der laufenden Sanduhr in Millisekunden; steht sie, die volle Dauer bzw. 0 nach dem Ablauf. */
export function useRemaining(glass: HelperState['glass'], dueAt: number | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  const kept = useRef(0);
  useEffect(() => {
    if (!glass?.running) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [glass?.running, glass?.run]);
  if (!glass) return 0;
  const full = glass.seconds * 1000;
  if (!glass.running) return glass.finished ? 0 : full;
  // Bei Pause meldet die Spielleitung keine Frist: Dann bleibt der letzte Stand stehen.
  if (dueAt != null) kept.current = Math.max(0, Math.min(full, dueAt - now));
  return dueAt != null ? kept.current : kept.current || full;
}

export const clockText = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Reine Anzeige für Spiele mit eigenem Zufall: Das Rad dreht auf das schon gezogene Feld, daneben auf Wunsch die
 * Sanduhr der Rundenfrist. Bei reduzierter Bewegung oder ohne WebGL erscheint nichts. Nimmt keine Eingaben an.
 */
export function WheelShow({ entries, entry, spins, glass, remaining = 0 }: { entries: readonly string[]; entry: string; spins: number; glass?: { seconds: number; run: number }; remaining?: number }) {
  const shown = useMemo(() => canUseWebGL() && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  if (!shown) return null;
  const all = entries.includes(entry) ? entries : [...entries, entry];
  return (
    <div className="bub-hlf-show" aria-hidden="true">
      <SceneBoundary>
        <Suspense fallback={null}>
          <ShowScene
            entries={all}
            index={all.indexOf(entry)}
            spins={spins}
            glass={glass && { ...glass, running: remaining > 0, finished: remaining <= 0 }}
            progress={glass ? 1 - remaining / (glass.seconds * 1000) : 0}
          />
        </Suspense>
      </SceneBoundary>
    </div>
  );
}

export interface HelperPanelProps {
  helpers: HelperState;
  /** Erlaubte Züge des Platzes an diesem Gerät; ohne Helferzug nur zum Ansehen. */
  legalMoves: readonly { type: string }[];
  onMove: (move: HelperMove) => void;
  seatNames: readonly string[];
  /** Je Platz: noch dabei. */
  active: readonly boolean[];
  /** Frist der Sanduhr (`BoardProps.systemDueAt`). */
  dueAt?: number | null;
  /** „Als Sieger vorschlagen“ am Punktezettel; fehlt, wenn gerade kein Vorschlag möglich ist. */
  onSuggestWinner?: (seat: number) => void;
  /** Eigene Inhalte des Spiels (Ergebnis), eigener Reiter neben den Helfern, damit niemand weit scrollen muss. */
  children?: ReactNode;
  /** Beschriftung des Reiters für `children`. */
  resultLabel?: string;
  /** Wird dieser Wert wahr (offener Vorschlag, Ende), springt die Ansicht auf den Reiter für `children`. */
  showResult?: boolean;
}

export function HelperPanel({ helpers, legalMoves, onMove, seatNames, active, dueAt, onSuggestWinner, children, resultLabel = 'Ergebnis', showResult = false }: HelperPanelProps) {
  const [result, setResult] = useState(showResult);
  useEffect(() => setResult(showResult), [showResult]);
  const webgl = useMemo(() => canUseWebGL(), []);
  const name = (seat: number) => seatNames[seat] ?? `Platz ${seat + 1}`;
  const canAct = legalMoves.some((m) => isHelperMove(m));
  const { dice, glass, sheet, life, coin, starter, wheel, turns } = helpers;
  const remaining = useRemaining(glass, dueAt);
  const totals = sheet ? sheetTotals(sheet, active.length) : [];
  const roll = () => canAct && onMove({ type: 'roll' });
  const flip = () => canAct && onMove({ type: 'glass', action: 'start' });
  const toss = () => canAct && onMove({ type: 'flip' });
  const pick = () => canAct && onMove({ type: 'starter' });
  const spin = () => canAct && onMove({ type: 'spin' });
  const next = () => canAct && onMove({ type: 'next' });
  const may = (type: HelperMove['type']) => legalMoves.some((m) => m.type === type);
  return (
    <div className="bub-hlf">
      {webgl && (
        <div className="bub-hlf-stage" aria-hidden="true">
          <SceneBoundary>
            <Suspense fallback={<p className="bub-hlf-loading">3D-Tisch wird geladen …</p>}>
              <HelperScene
                helpers={helpers}
                progress={glass ? 1 - remaining / (glass.seconds * 1000) : 0}
                names={active.map((_, seat) => name(seat))}
                totals={totals}
                onDice={roll}
                onGlass={flip}
                onCoin={toss}
                onStarter={pick}
                onWheel={spin}
                onTurns={next}
                turn={turns ? turnSeat(turns, active) : null}
                active={active}
              />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <div className="bub-hlf-side">
        {children && (
          <div className="bub-hlf-row bub-hlf-tabs">
            {[false, true].map((tab) => (
              <button key={String(tab)} type="button" className={`bub-game-button ${result === tab ? 'bub-game-button-primary' : ''}`} aria-pressed={result === tab} onClick={() => setResult(tab)}>
                {tab ? `🏁 ${resultLabel}` : 'Helfer'}
              </button>
            ))}
          </div>
        )}
        {result && children}
        {/* Nur versteckt, damit ein angefangener Punkte-Eintrag beim Umschalten bleibt. */}
        <div className="bub-hlf-tools" hidden={result && !!children}>
        {turns && (
          <section className="bub-hlf-box" aria-label="Reihenfolge">
            <p className="bub-hlf-starter" role="status">
              Runde {turns.round}: {name(turnSeat(turns, active))} ist dran
            </p>
            <ol className="bub-hlf-order">
              {turns.order.map((seat) =>
                active[seat] ? (
                  <li key={seat} aria-current={seat === turnSeat(turns, active) ? 'step' : undefined}>
                    {name(seat)}
                  </li>
                ) : null,
              )}
            </ol>
            {canAct && (
              <div className="bub-hlf-row bub-hlf-turnbuttons">
                <button type="button" className="bub-game-button bub-game-button-primary" onClick={next}>
                  Weiter
                </button>
                <button type="button" className="bub-game-button" disabled={!may('back')} onClick={() => onMove({ type: 'back' })}>
                  Zurück
                </button>
                <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'shuffle' })}>
                  Neu auslosen
                </button>
              </div>
            )}
          </section>
        )}
        {wheel && (
          <section className="bub-hlf-line" aria-label="Glücksrad">
            <p className="bub-hlf-value" role="status">
              {wheel.index === null ? '–' : WHEEL_TABLES[wheel.table]?.entries[wheel.index]}
            </p>
            {canAct && (
              <button type="button" className="bub-game-button" onClick={spin}>
                Glücksrad drehen
              </button>
            )}
          </section>
        )}
        {dice && (
          <section className="bub-hlf-line" aria-label="Würfel">
            <p className="bub-hlf-value" role="status">
              {dice.values ? (
                <>
                  {dice.values.join(' · ')}
                  {dice.count > 1 && <span className="bub-hlf-sum"> = {dice.values.reduce((a, b) => a + b, 0)}</span>}
                </>
              ) : (
                <span className="bub-hlf-sum">Noch nicht gewürfelt</span>
              )}
            </p>
            {canAct && (
              <button type="button" className="bub-game-button bub-game-button-primary" onClick={roll}>
                🎲 Würfeln
              </button>
            )}
          </section>
        )}
        {glass && (
          <section className="bub-hlf-line" aria-label="Sanduhr">
            <p className="bub-hlf-value" role="timer">
              ⏳ {clockText(remaining)}
              {glass.finished && !glass.running && <span className="bub-hlf-sum"> abgelaufen</span>}
            </p>
            {canAct && (
              <div className="bub-hlf-row">
                <button type="button" className="bub-game-button" onClick={flip}>
                  {glass.running ? 'Neu umdrehen' : 'Sanduhr starten'}
                </button>
                {glass.running && (
                  <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'glass', action: 'stop' })}>
                    Anhalten
                  </button>
                )}
              </div>
            )}
          </section>
        )}
        {sheet && <Sheet sheet={sheet} totals={totals} name={name} active={active} canAct={canAct} onMove={onMove} onSuggestWinner={onSuggestWinner} />}
        {coin && (
          <section className="bub-hlf-line" aria-label="Münze">
            <p className="bub-hlf-value" role="status">
              🪙 {coin.heads === null ? '–' : coin.heads ? 'Kopf' : 'Zahl'}
            </p>
            {canAct && (
              <button type="button" className="bub-game-button" onClick={toss}>
                Kopf oder Zahl
              </button>
            )}
          </section>
        )}
        {starter && (
          <section className="bub-hlf-line" aria-label="Startspieler">
            <p className="bub-hlf-starter" role="status">
              {starter.seat === null ? 'Wer fängt an?' : `${name(starter.seat)} fängt an`}
            </p>
            {canAct && (
              <button type="button" className="bub-game-button" onClick={pick}>
                Startspieler auslosen
              </button>
            )}
          </section>
        )}
        {life && (
          <section className="bub-hlf-box" aria-label="Lebenspunkte">
            {life.points.map((points, seat) => (
              <div key={seat} className={`bub-hlf-life ${points === 0 ? 'bub-hlf-zero' : ''}`} role="group" aria-label={`Lebenspunkte ${name(seat)}: ${points}`}>
                <span className="bub-hlf-who">
                  {points === 0 ? '✖' : '♥'} {name(seat)}
                </span>
                <strong className="bub-hlf-total">{points}</strong>
                {canAct &&
                  LIFE_STEPS.map((by) => (
                    <button
                      key={by}
                      type="button"
                      className="bub-game-button"
                      aria-label={`${name(seat)} ${by > 0 ? 'plus' : 'minus'} ${Math.abs(by)} Leben`}
                      aria-disabled={by < 0 && points === 0}
                      onClick={() => legalMoves.some((m) => isHelperMove(m) && m.type === 'life' && m.seat === seat && m.by === by) && onMove({ type: 'life', seat, by })}
                    >
                      {by > 0 ? `+${by}` : `−${-by}`}
                    </button>
                  ))}
              </div>
            ))}
          </section>
        )}
        </div>
      </div>
    </div>
  );
}

function Sheet({
  sheet,
  totals,
  name,
  active,
  canAct,
  onMove,
  onSuggestWinner,
}: {
  sheet: NonNullable<HelperState['sheet']>;
  totals: number[];
  name: (seat: number) => string;
  active: readonly boolean[];
  canAct: boolean;
  onMove: (move: HelperMove) => void;
  onSuggestWinner?: (seat: number) => void;
}) {
  const [draft, setDraft] = useState<number[] | null>(null);
  const leader = sheetLeader(sheet, active);
  const change = (seat: number, by: number) => setDraft((d) => d!.map((v, i) => (i === seat ? Math.max(-MAX_POINTS, Math.min(MAX_POINTS, v + by)) : v)));
  const last = sheet.rounds[sheet.rounds.length - 1];
  return (
    <section className="bub-hlf-box" aria-label="Punktezettel">
      <table className="bub-hlf-sheet">
        <caption>
          Punktezettel · {sheet.rounds.length} {sheet.rounds.length === 1 ? 'Runde' : 'Runden'} · {sheet.goal === 'high' ? 'viele' : 'wenige'} Punkte gewinnen
        </caption>
        <tbody>
          {totals.map((total, seat) => (
            <tr key={seat} className={active[seat] ? undefined : 'bub-hlf-out'}>
              <th scope="row">{name(seat)}</th>
              <td className="bub-hlf-last">{last ? `zuletzt ${last[seat]}` : ''}</td>
              <td className="bub-hlf-total">{total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {canAct && draft && (
        <div className="bub-hlf-entry">
          {draft.map((value, seat) => (
            <div key={seat} className="bub-hlf-stepper" role="group" aria-label={`Punkte für ${name(seat)}`}>
              <span className="bub-hlf-who">
                {name(seat)}: <strong>{value}</strong>
              </span>
              {[-10, -1, 1, 10].map((by) => (
                <button key={by} type="button" className="bub-game-button" aria-label={`${name(seat)} ${by > 0 ? 'plus' : 'minus'} ${Math.abs(by)}`} onClick={() => change(seat, by)}>
                  {by > 0 ? `+${by}` : `−${-by}`}
                </button>
              ))}
            </div>
          ))}
          <div className="bub-hlf-row">
            <button
              type="button"
              className="bub-game-button bub-game-button-primary"
              onClick={() => {
                onMove({ type: 'round', points: draft });
                setDraft(null);
              }}
            >
              Runde eintragen
            </button>
            <button type="button" className="bub-game-button" onClick={() => setDraft(null)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
      {canAct && !draft && (
        <div className="bub-hlf-row">
          <button type="button" className="bub-game-button" onClick={() => setDraft(totals.map(() => 0))}>
            ✏️ Punkte eintragen
          </button>
          {sheet.rounds.length > 0 && (
            <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'dropRound' })}>
              Runde streichen
            </button>
          )}
        </div>
      )}
      {onSuggestWinner && leader !== null && !draft && (
        <button type="button" className="bub-game-button bub-game-button-primary" onClick={() => onSuggestWinner(leader)}>
          🏅 {name(leader)} als Sieger vorschlagen
        </button>
      )}
    </section>
  );
}
