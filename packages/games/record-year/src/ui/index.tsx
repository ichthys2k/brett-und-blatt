import { RoundFrame, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEMO_DECK, parseDeck, type DeckSong } from '../deck';
import { describeGap, type BandCard, type RecordMove, type RecordQuestion, type RecordState } from '../rules';
import { RecordYearSetup } from './Setup';
import { onSpotifyEvent, pause, play, resume, setVolume } from './spotify';
import './styles.css';

/*
 * Plattenjahr (#759). Die Lieder mit Spotify-URI kennt nur die Oberfläche dieses Geräts: Beim Start
 * liest `prepareOptions` das Deck aus der verborgenen Option; die Sicht nennt nur den Platz im Deck.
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

function usePlayback(question: RecordQuestion, round: number, phase: RecordState['phase'], volume: number) {
  const uri = activeDeck[question.song]?.u ?? '';
  const key = `${round}:${question.song}:${uri}`;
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
    if (uri && phase === 'answer' && playingKey !== key) start();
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

function Band({ band, selected, onSelect, added }: { band: BandCard[]; selected?: number | null; onSelect?: (gap: number) => void; added?: BandCard | null }) {
  const cards = added ? [...band, added].sort((a, b) => a.y - b.y || (a === added ? 1 : b === added ? -1 : 0)) : band;
  const gap = (index: number) =>
    onSelect ? (
      <li key={`gap-${index}`} className="ry-gap-slot">
        <button type="button" className="ry-gap bub-game-button" aria-pressed={selected === index} aria-label={describeGap(band, index)} onClick={() => onSelect(index)}>
          {selected === index ? '💿 hier' : '＋'}
        </button>
      </li>
    ) : null;
  return (
    <ol className="ry-band" aria-label="Zeitband">
      {gap(0)}
      {cards.map((card, index) => (
        <FragmentRow key={`${card.y}-${card.t}-${index}`} card={card} fresh={card === added}>
          {gap(index + 1)}
        </FragmentRow>
      ))}
    </ol>
  );
}

function FragmentRow({ card, fresh, children }: { card: BandCard; fresh: boolean; children: ReactNode }) {
  return (
    <>
      <li className="ry-card" data-fresh={fresh || undefined}>
        <span className="ry-year">{card.y}</span>
        <span className="ry-song">
          <strong>{card.t}</strong>
          {card.a && <span> · {card.a}</span>}
        </span>
      </li>
      {children}
    </>
  );
}

function Player({ question, playback, missing }: { question: RecordQuestion; playback: ReturnType<typeof usePlayback>; missing: boolean }) {
  if (question.shown) {
    return (
      <p className="ry-player" data-demo="">
        Probedeck ohne Musik: <strong>{question.shown.t}</strong> · {question.shown.a}
      </p>
    );
  }
  if (missing) return <p className="ry-player">Dieses Lied kennt das Gerät nicht mehr (Seite neu geladen?). Bitte die Partie neu starten.</p>;
  const label = { idle: 'Bereit', loading: 'Lied startet …', playing: '♪ Lied läuft', paused: 'Pause', blocked: 'Zum Abspielen einmal tippen', error: 'Spotify hakt' }[playback.status];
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

function Board({ view, legalMoves, onMove, viewer, seatNames, invite, audio }: BoardProps<RecordState, RecordMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const question = view.questions[view.round]!;
  const volume = audio ? (audio.muted ? 0 : audio.music || 0.8) : 0.8;
  const playback = usePlayback(question, view.round, view.phase, volume);
  const missing = question.shown === null && !playback.uri;
  const [gap, setGap] = useState<number | null>(null);
  const [guess, setGuess] = useState('');
  const resetKey = `${view.round}:${String(viewer)}`;
  const last = useRef(resetKey);
  if (last.current !== resetKey) {
    last.current = resetKey;
    setGap(null);
    setGuess('');
  }
  const canAnswer = view.phase === 'answer' && me !== null && !view.answered[me] && legalMoves.length > 0;
  const mine = me === null ? null : (view.answers[me] ?? null);

  return (
    <RoundFrame
      view={view}
      seatNames={seatNames}
      viewer={viewer}
      title="💿 Plattenjahr"
      invite={invite}
      canNext={view.phase === 'reveal' && legalMoves.some((m) => m.type === 'next')}
      onNext={() => onMove({ type: 'next' })}
      wall={
        <>
          {view.phase === 'answer' ? <p className="ry-title">Wann kam dieses Lied heraus?</p> : <Reveal card={question.card} />}
          <Band band={question.band} added={view.phase === 'answer' ? null : question.card} />
        </>
      }
    >
      <Player question={question} playback={playback} missing={missing} />
      {canAnswer && (
        <>
          <p className="ry-title">Wohin gehört das Lied? Lücke wählen.</p>
          <Band band={question.band} selected={gap} onSelect={setGap} />
          {question.shown === null && (
            <label className="ry-guess">
              <span>Titel oder Interpret (1 Punkt extra, freiwillig)</span>
              <input type="text" value={guess} maxLength={80} autoComplete="off" onChange={(event) => setGuess(event.target.value)} />
            </label>
          )}
          <button type="button" className="ry-send bub-game-button bub-game-primary" disabled={gap === null} onClick={() => gap !== null && onMove({ type: 'answer', answer: { gap, guess: guess.trim() } })}>
            {gap === null ? 'Erst eine Lücke wählen' : `Festlegen: ${describeGap(question.band, gap)}`}
          </button>
        </>
      )}
      {view.phase === 'answer' && !canAnswer && (
        <>
          <p className="ry-hint">Warte auf die anderen …</p>
          <Band band={question.band} />
        </>
      )}
      {view.phase !== 'answer' && (
        <>
          <Reveal card={question.card} />
          {me !== null && (
            <p className="ry-hint">
              {mine ? describeGap(question.band, mine.gap) : 'Nichts gelegt'} · +{view.gained[me] ?? 0} Punkte
            </p>
          )}
          <Band band={question.band} added={question.card} />
        </>
      )}
    </RoundFrame>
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

export const gameUi: GameUi<RecordState, RecordMove> = {
  Board,
  SetupExtra: RecordYearSetup,
  prepareOptions,
  SeatSymbol: ({ className = '' }) => <span className={className}>💿</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.scores[seat] ?? 0,
  seatDetail: (view, seat) => (view.phase === 'answer' && view.answered[seat] ? 'fertig' : null),
  sounds: { answered: 'quiz-seite', revealed: 'quiz-aufloesung' },
};
