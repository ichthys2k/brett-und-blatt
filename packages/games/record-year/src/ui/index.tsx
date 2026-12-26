import type { SeatId } from '@brett-und-blatt/engine';
import type { BoardProps, GameUi } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { DEMO_DECK, parseDeck, type DeckSong } from '../deck';
import { activeParty, BUY_COST, describeGap, namingTask, type BandCard, type CurrentSong, type Phase, type RecordMove, type RecordView } from '../rules';
import { chosenDevice, showsTitle } from './devices';
import { RecordYearSetup, useSpotifyConsent } from './Setup';
import { onSpotifyEvent, pause, play, resume, setVolume } from './spotify';
import './styles.css';

/*
 * Plattenjahr (#759, Zeitstrahl-Regeln seit #1104). Die Lieder mit Spotify-URI kennt nur die
 * Oberfläche dieses Geräts: Beim Start liest `prepareOptions` das Deck aus der verborgenen Option;
 * die Sicht nennt nur den Platz im Deck.
 */
let activeDeck: DeckSong[] = DEMO_DECK;

function prepareOptions(options: Record<string, string>): Record<string, string> {
  activeDeck = parseDeck(options.deck);
  return options;
}

type PlayStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'blocked' | 'error';

// Läuft über Übergaben im Hot-Seat hinweg weiter: Das Spielfeld wird neu gezeigt, das Lied nicht neu gestartet.
let playingKey = '';
let pauseTimer: ReturnType<typeof setTimeout> | null = null;
const randomOffset = () => 30_000 + Math.floor(Math.random() * 30_000);

function usePlayback(current: CurrentSong, phase: Phase, volume: number) {
  const uri = current.shown ? '' : (activeDeck[current.song]?.u ?? '');
  const key = `${current.song}:${uri}`;
  const [status, setStatus] = useState<PlayStatus>(uri && playingKey === key ? 'playing' : 'idle');
  const [note, setNote] = useState('');

  const start = (offset = randomOffset()) => {
    if (!uri) return;
    playingKey = key;
    setStatus('loading');
    setNote('');
    play(uri, offset).then(
      () => setStatus('playing'),
      (error: unknown) => {
        const text = error instanceof Error ? error.message : String(error);
        // Ohne Klick davor lassen Browser keinen Ton zu: dann einmal „Abspielen“ tippen.
        setStatus(/autoplay|gesture|interact/i.test(text) ? 'blocked' : 'error');
        setNote(text);
      },
    );
  };

  useEffect(() => {
    if (pauseTimer) clearTimeout(pauseTimer);
    pauseTimer = null;
    return () => {
      // Erst pausieren, wenn kein Spielfeld nachkommt (Übergabe im Hot-Seat zeigt es gleich wieder).
      pauseTimer = setTimeout(() => {
        playingKey = '';
        void pause().catch(() => undefined);
      }, 1500);
    };
  }, []);

  useEffect(() => {
    if (uri && (phase === 'place' || phase === 'challenge') && playingKey !== key) start();
    if (phase === 'finished' && uri) void pause().catch(() => undefined);
    // start hängt nur von uri und key ab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, phase]);

  useEffect(() => {
    if (uri) void setVolume(volume).catch(() => undefined);
  }, [uri, volume]);

  useEffect(
    () =>
      onSpotifyEvent((event, data) => {
        if (event === 'state' && data && typeof data === 'object') setStatus((data as { paused: boolean }).paused ? 'paused' : 'playing');
        if (event === 'error') {
          setStatus('error');
          setNote(String(data));
        }
      }),
    [],
  );

  const toggle = () => {
    if (status === 'playing') void pause().then(() => setStatus('paused'), () => undefined);
    else if (status === 'paused') void resume().then(() => setStatus('playing'), () => undefined);
    else start();
  };
  return { uri, status, note, toggle, restart: () => start() };
}

function Player({ current, playback }: { current: CurrentSong; playback: ReturnType<typeof usePlayback> }) {
  if (current.shown) {
    return (
      <p className="ry-player" data-demo="">
        Probedeck ohne Musik: <strong>{current.shown.t}</strong> · {current.shown.a}
      </p>
    );
  }
  if (!playback.uri) return <p className="ry-player">Dieses Lied kennt das Gerät nicht mehr (Seite neu geladen?). Bitte die Partie neu starten.</p>;
  const device = chosenDevice();
  const playing = device ? `♪ Lied läuft auf ${device.name}${showsTitle(device) ? ' – Handy umgedreht lassen' : ''}` : '♪ Lied läuft';
  const label = { idle: 'Bereit', loading: 'Lied startet …', playing, paused: 'Pause', blocked: 'Zum Abspielen einmal tippen', error: 'Spotify hakt' }[playback.status];
  return (
    <div className="ry-player">
      <span className="ry-player-status" aria-live="polite">
        {label}
      </span>
      <button type="button" className="bub-game-button bub-game-icon" aria-label={playback.status === 'playing' ? 'Pause' : 'Abspielen'} onClick={playback.toggle}>
        {playback.status === 'playing' ? '⏸' : '▶'}
      </button>
      <button type="button" className="bub-game-button bub-game-icon" aria-label="Andere Stelle im Lied" onClick={playback.restart}>
        ↻
      </button>
      {playback.note && <span className="ry-player-note">{playback.note}</span>}
    </div>
  );
}

const tokenText = (n: number) => `${n} ${n === 1 ? 'Marke' : 'Marken'}`;

/** Name einer Partei: die Person, das Team mit seinen Mitgliedern oder alle zusammen. */
function partyName(view: RecordView, party: number, seatNames: string[]): string {
  if (view.mode === 'coop' && view.seats > 1) return 'Alle gemeinsam';
  const members = seatNames.slice(0, view.seats).filter((_, seat) => view.parties[seat] === party);
  return view.mode === 'teams' && view.seats > 1 ? `Team ${party + 1} (${members.join(', ')})` : (members[0] ?? '');
}

interface LineProps {
  line: BandCard[];
  /** Lücken, die man jetzt antippen kann. */
  open?: number[];
  selected?: number | null;
  onSelect?: (gap: number) => void;
  /** Schon belegte Lücken mit Beschriftung. */
  marks?: Map<number, string>;
}

function Line({ line, open = [], selected, onSelect, marks }: LineProps) {
  const gap = (index: number) => {
    const mark = marks?.get(index);
    if (mark) {
      return (
        <li key={`gap-${index}`} className="ry-gap-slot">
          <span className="ry-mark">{mark}</span>
        </li>
      );
    }
    if (!onSelect || !open.includes(index)) return null;
    return (
      <li key={`gap-${index}`} className="ry-gap-slot">
        <button type="button" className="ry-gap bub-game-button" aria-pressed={selected === index} aria-label={describeGap(line, index)} onClick={() => onSelect(index)}>
          {selected === index ? '💿 hier' : '＋'}
        </button>
      </li>
    );
  };
  return (
    <ol className="ry-band" aria-label="Zeitreihe">
      {gap(0)}
      {line.flatMap((card, index) => [
        <li key={`card-${index}`} className="ry-card">
          <span className="ry-year">{card.y}</span>
          <span className="ry-song">
            <strong>{card.t}</strong>
            {card.a && <span> · {card.a}</span>}
          </span>
        </li>,
        gap(index + 1),
      ])}
    </ol>
  );
}

function Reveal({ card }: { card: BandCard | null }) {
  if (!card) return null;
  return (
    <p className="ry-reveal">
      <span className="ry-year">{card.y}</span> <strong>{card.t}</strong> · {card.a}
    </p>
  );
}

interface Actor {
  seat: SeatId;
  legalMoves: RecordMove[];
  onMove: (move: RecordMove) => void;
}

function Board({ view, legalMoves, onMove, viewer, seatNames, humanSeats, audio }: BoardProps<RecordView, RecordMove>) {
  const volume = audio ? (audio.muted ? 0 : audio.music || 0.8) : 0.8;
  const playback = usePlayback(view.current, view.phase, volume);
  const [gap, setGap] = useState<number | null>(null);
  const [caller, setCaller] = useState<SeatId | null>(null);
  const resetKey = `${view.current.song}:${view.turn}:${view.phase}`;
  const last = useRef(resetKey);
  if (last.current !== resetKey) {
    last.current = resetKey;
    setGap(null);
    setCaller(null);
  }

  const party = activeParty(view);
  const line = view.lines[party]!;
  const name = partyName(view, party, seatNames);
  const has = (type: RecordMove['type']) => legalMoves.some((m) => m.type === type);

  // Wer an diesem Gerät einen Einwurf machen darf: je Partei ein Mensch.
  const here: Actor[] = humanSeats ?? (typeof viewer === 'number' ? [{ seat: viewer, legalMoves, onMove }] : []);
  const callers = view.phase === 'challenge' ? here.filter((actor, i) => actor.legalMoves.some((m) => m.type === 'pass') && here.findIndex((other) => view.parties[other.seat] === view.parties[actor.seat] && other.legalMoves.length > 0) === i) : [];
  const calling = callers.length === 1 ? callers[0]! : (callers.find((actor) => actor.seat === caller) ?? null);

  const marks = new Map<number, string>();
  if (view.phase === 'challenge') {
    marks.set(view.gap!, `💿 ${name}`);
    for (const call of view.calls) marks.set(call.gap, `✋ ${partyName(view, view.parties[call.seat]!, seatNames)}`);
  }
  const freeFor = (actor: Actor) => actor.legalMoves.flatMap((m) => (m.type === 'call' ? [m.gap] : []));

  return (
    <div className="ry-board">
      <p className="ry-turn">
        <strong>{name}</strong> ist dran · {view.lines[party]!.length} von {view.target} Liedern · {tokenText(view.tokens[party]!)} · noch {view.left} im Stapel
      </p>
      <Player current={view.current} playback={playback} />

      {view.phase === 'place' && (
        <>
          <p className="ry-title">Aus welchem Jahr stammt dieses Lied?</p>
          {view.current.shown === null && <p className="ry-hint">{namingTask(view.level)} laut sagen – vor dem Aufdecken.</p>}
          <Line line={line} open={has('place') ? [...line.keys(), line.length] : []} selected={gap} onSelect={setGap} />
          {has('place') ? (
            <div className="ry-actions">
              <button type="button" className="bub-game-button bub-game-primary" disabled={gap === null} onClick={() => gap !== null && onMove({ type: 'place', gap })}>
                {gap === null ? 'Erst eine Lücke wählen' : `Festlegen: ${describeGap(line, gap)}`}
              </button>
              {has('skip') && (
                <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'skip' })}>
                  Überspringen (1 Marke)
                </button>
              )}
              {has('buy') && (
                <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'buy' })}>
                  Lied kaufen ({BUY_COST} Marken)
                </button>
              )}
            </div>
          ) : (
            <p className="ry-hint">{name} überlegt …</p>
          )}
        </>
      )}

      {view.phase === 'challenge' && (
        <>
          <p className="ry-title">Liegt das richtig? Wer eine andere Lücke für richtig hält, ruft „Einwurf!“ (1 Marke).</p>
          {callers.length > 1 && (
            <div className="ry-actions">
              {callers.map((actor) => (
                <button key={actor.seat} type="button" className="bub-game-button" aria-pressed={caller === actor.seat} disabled={freeFor(actor).length === 0} onClick={() => setCaller(actor.seat)}>
                  ✋ {partyName(view, view.parties[actor.seat]!, seatNames)}
                </button>
              ))}
            </div>
          )}
          <Line line={line} marks={marks} open={calling ? freeFor(calling) : []} selected={gap} onSelect={setGap} />
          {callers.length > 0 ? (
            <div className="ry-actions">
              {calling && gap !== null && (
                <button type="button" className="bub-game-button bub-game-primary" onClick={() => calling.onMove({ type: 'call', gap })}>
                  Einwurf! {describeGap(line, gap)}
                </button>
              )}
              <button type="button" className="bub-game-button" onClick={() => callers.forEach((actor) => actor.onMove({ type: 'pass' }))}>
                Kein Einwurf
              </button>
            </div>
          ) : (
            <p className="ry-hint">Die anderen überlegen …</p>
          )}
        </>
      )}

      {view.phase === 'judge' && (
        <>
          <Reveal card={view.current.card} />
          <p className="ry-title">
            Hat {partyName(view, view.parties[view.judging!]!, seatNames)} {namingTask(view.level)} richtig gesagt?
          </p>
          {has('judge') ? (
            <div className="ry-actions">
              <button type="button" className="bub-game-button bub-game-primary" onClick={() => onMove({ type: 'judge', named: true })}>
                Gilt
              </button>
              <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'judge', named: false })}>
                Gilt nicht
              </button>
            </div>
          ) : (
            <p className="ry-hint">Wird gerade bestätigt …</p>
          )}
        </>
      )}

      {(view.phase === 'reveal' || view.phase === 'finished') && (
        <>
          <Reveal card={view.current.card} />
          {view.outcome && (
            <p className="ry-title" aria-live="polite">
              {view.outcome.winner === null ? 'Falsch gelegt – das Lied kommt weg.' : view.outcome.winner === party ? 'Das Lied bleibt in der Reihe.' : `Der Einwurf trifft: Das Lied geht an ${partyName(view, view.outcome.winner, seatNames)}.`}
              {view.outcome.earned && ' +1 Marke für die Ansage.'}
            </p>
          )}
          {has('next') && (
            <div className="ry-actions">
              <button type="button" className="bub-game-button bub-game-primary" onClick={() => onMove({ type: 'next' })}>
                Weiter ▸
              </button>
            </div>
          )}
          <Line line={view.lines[view.outcome?.winner ?? party]!} />
        </>
      )}

      {view.lines.length > 1 && (
        <ul className="ry-others" aria-label="Alle Reihen">
          {view.lines.map((cards, p) => (
            <li key={p} data-active={p === party || undefined}>
              <strong>{partyName(view, p, seatNames)}</strong> · {cards.length} {cards.length === 1 ? 'Lied' : 'Lieder'} · {tokenText(view.tokens[p]!)}
              <span className="ry-years">{cards.map((card) => card.y).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Das Spielfeld erscheint erst nach der Zustimmung zum Hinweis „Plattenjahr mit Spotify“. */
function ConsentBoard(props: BoardProps<RecordView, RecordMove>) {
  const consent = useSpotifyConsent();
  return consent.agreed ? <Board {...props} /> : consent.notice;
}

export const gameUi: GameUi<RecordView, RecordMove> = {
  Board: ConsentBoard,
  SetupExtra: RecordYearSetup,
  prepareOptions,
  SeatSymbol: ({ className = '' }) => <span className={className}>💿</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.lines[view.parties[seat]!]!.length,
  seatDetail: (view, seat) => tokenText(view.tokens[view.parties[seat]!]!),
  sounds: { placed: 'quiz-seite', called: 'quiz-seite', revealed: 'quiz-aufloesung' },
};
