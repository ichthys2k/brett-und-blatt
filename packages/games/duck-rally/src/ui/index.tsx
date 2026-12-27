import type { SeatId } from '@brett-und-blatt/engine';
import { toolDrawsImage } from '@brett-und-blatt/engine';
import { SharedGoalBar, paperDuck, paperSvg, paperUri, useBoardStyle, AnswerPad, type BoardProps, type GameUi, LearnPicker, math, QuestionStem, onSpeechActive, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { rallyProgress,
  DISTANCE_PER_TASK,
  DUCK_LEARN_MIN,
  learningReport,
  finishPlace,
  rankRacers,
  sharedFinish,
  result,
  type DuckRallyMove,
  type DuckRallyState,
  type MathProblem,
  type RacerState,
  type RallyAnswer,
} from '../rules';
import { RallyAudio } from './audio';
import './styles.css';

const LEADER_TRACKS_BY_COLOR: Record<string, string> = {
  '#facc15': 'gelbe_ente.mp3',
  '#ef4444': 'rote_ente.mp3',
  '#3b82f6': 'blaue_ente.mp3',
  '#10b981': 'gruene_ente.mp3',
};

const LEAD_ANNOUNCE_BY_COLOR: Record<string, string> = {
  '#facc15': 'lead_team_gelb.mp3',
  '#ef4444': 'lead_team_rot.mp3',
  '#3b82f6': 'lead_team_blau.mp3',
  '#10b981': 'lead_team_gruen.mp3',
};

const WINNER_ANNOUNCE_BY_COLOR: Record<string, string> = {
  '#facc15': 'winner_team_gelb.mp3',
  '#ef4444': 'winner_team_rot.mp3',
  '#3b82f6': 'winner_team_blau.mp3',
  '#10b981': 'winner_team_gruen.mp3',
};

/** Alle Dateien, die die Oberfläche abspielt – zum Vorladen (siehe `RallyAudio.prefetch`). */
const PREFETCH_FILES = [
  'countdown_03.mp3',
  'countdown_02.mp3',
  'countdown_01.mp3',
  'countdown_00.mp3',
  ...Object.values(LEAD_ANNOUNCE_BY_COLOR),
  'progress_50.mp3',
  'progress_75.mp3',
  'progress_90.mp3',
  ...Object.values(WINNER_ANNOUNCE_BY_COLOR),
  'outro_winner.mp3',
  ...Object.values(LEADER_TRACKS_BY_COLOR),
  'war drum.mp3',
];

function getLeaderTrackFile(color: string): string {
  return LEADER_TRACKS_BY_COLOR[color] ?? 'war drum.mp3';
}

function getLeadAnnounceFile(color: string): string | null {
  return LEAD_ANNOUNCE_BY_COLOR[color] ?? null;
}

/** Countdown zu Beginn: 3, 2, 1 im Sekundentakt, dann „Los!“. */
export const COUNTDOWN_FROM = 3;
const COUNTDOWN_STEP_MS = 1000;
/** Ansagen beim Fortschritt der vordersten Ente. */
const PROGRESS_MARKS = [0.5, 0.75, 0.9];

function getWinnerAnnounceFile(color: string): string {
  return WINNER_ANNOUNCE_BY_COLOR[color] ?? 'outro_winner.mp3';
}

/** Barrierefreie, kräftige Entenfarben (Okabe-Ito-inspiriert + erweiterte Palette). */
const DUCK_COLORS = [
  '#facc15', // 1: Sonnengelb (Klassische Quietscheente)
  '#ef4444', // 2: Korallrot
  '#3b82f6', // 3: Ozeanblau
  '#10b981', // 4: Smaragdgrün
  '#a855f7', // 5: Violett
  '#f97316', // 6: Mandarine
  '#06b6d4', // 7: Türkis
  '#ec4899', // 8: Pink
];

function duckColorOf(seat: SeatId): string {
  return DUCK_COLORS[seat % DUCK_COLORS.length]!;
}

/** Gummiente als Papierfigur, bei „Klassisch“ als gezeichnete Ente. */
function RubberDuckSVG(props: {
  color?: string;
  size?: number | string;
  className?: string;
}) {
  const { color = '#facc15', size = 44, className = 'dr-duck-svg' } = props;
  const dim = typeof size === 'number' ? `${size}px` : size;
  if (useBoardStyle() !== 'classic') {
    return (
      <svg className={`${className} dr-paper-duck`} viewBox="0 0 114 110" width={size} height={size} style={{ width: dim, height: dim, flexShrink: 0 }} aria-hidden="true">
        <image href={paperUri(paperSvg(paperDuck(color)))} width="114" height="110" />
      </svg>
    );
  }
  return <DrawnDuckSVG color={color} size={size} className={className} />;
}

/** 3D-schattierte Gummiente als SVG (übernommen aus `KopfrechenArena.jsx` in Der Große Preis). */
function DrawnDuckSVG({
  color = '#facc15',
  size = 44,
  className = 'dr-duck-svg',
}: {
  color?: string;
  size?: number | string;
  className?: string;
}) {
  const uid = useId();
  const shadeId = `duck-shade-${uid}`;
  const glossId = `duck-gloss-${uid}`;
  const dim = typeof size === 'number' ? `${size}px` : size;

  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 100 100"
      className={className}
      style={{ width: dim, height: dim, flexShrink: 0 }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={shadeId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="60%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={glossId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Enten-Bürzel */}
      <path
        d="M 20 63 C 14 52, 15 46, 21 42 C 27 42, 26 52, 20 63 Z"
        fill={color}
        stroke="#0f172a"
        strokeWidth="2.5"
      />
      <path d="M 20 63 C 14 52, 15 46, 21 42 C 27 42, 26 52, 20 63 Z" fill={`url(#${shadeId})`} />

      {/* Enten-Körper */}
      <path
        d="M 82 60 C 82 36, 54 36, 48 58 C 42 58, 18 53, 18 68 C 18 82, 62 82, 72 82 C 84 82, 82 70, 82 60 Z"
        fill={color}
        stroke="#0f172a"
        strokeWidth="3"
      />
      <path
        d="M 82 60 C 82 36, 54 36, 48 58 C 42 58, 18 53, 18 68 C 18 82, 62 82, 72 82 C 84 82, 82 70, 82 60 Z"
        fill={`url(#${shadeId})`}
      />

      {/* Enten-Kopf */}
      <circle cx="65" cy="40" r="19" fill={color} stroke="#0f172a" strokeWidth="3" />
      <circle cx="65" cy="40" r="19" fill={`url(#${shadeId})`} />

      {/* Auge (blickt nach rechts Richtung Ziellinie) */}
      <ellipse cx="70" cy="36" rx="6" ry="8" fill="#ffffff" stroke="#0f172a" strokeWidth="2.2" />
      <ellipse cx="71.5" cy="36" rx="4.2" ry="5.8" fill="#1e293b" />
      <circle cx="73.5" cy="33.5" r="1.8" fill="#ffffff" />
      <circle cx="69.8" cy="38.5" r="0.9" fill="#ffffff" />

      {/* Bäckchen */}
      <ellipse cx="58" cy="45" rx="4.5" ry="3.5" fill="#f43f5e" opacity="0.38" />

      {/* Oranger Schnabel */}
      <path d="M 77 38 C 89 34, 91 46, 77 47 Z" fill="#f97316" stroke="#0f172a" strokeWidth="2.5" />
      <path
        d="M 79 40 C 83 38, 85 38, 87 39"
        fill="none"
        stroke="#fed7aa"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Flügel */}
      <path
        d="M 67 64 C 67 53, 41 52, 41 66 C 41 72, 55 74, 67 64 Z"
        fill={color}
        stroke="#0f172a"
        strokeWidth="2.5"
      />
      <path
        d="M 67 64 C 67 53, 41 52, 41 66 C 41 72, 55 74, 67 64 Z"
        fill={`url(#${shadeId})`}
      />
      <path
        d="M 60 65 C 56 60, 48 60, 47 66"
        fill="none"
        stroke="#0f172a"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.25"
      />

      {/* Glanzlichter */}
      <path
        d="M 50 31 A 19 19 0 0 1 65 21"
        fill="none"
        stroke={`url(#${glossId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M 79 78 A 20 20 0 0 0 80 65"
        fill="none"
        stroke={`url(#${glossId})`}
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}

/** Anteil der Strecke in Prozent (0–100). */
function progressOf(racer: RacerState, target: number): number {
  return target > 0 ? Math.min(100, (racer.distance / (target * DISTANCE_PER_TASK)) * 100) : 0;
}

/** So weit muss eine andere Ente vorn liegen, bevor die Führung (Lied, Ansage, Rahmen) wechselt. */
const LEAD_MARGIN = 20;

function SeatDuckSymbol({ seat, className }: { seat: SeatId; className?: string }) {
  return (
    <span className={`inline-flex items-center justify-center ${className ?? ''}`}>
      <RubberDuckSVG color={duckColorOf(seat)} size={22} className="" />
    </span>
  );
}

/** Einzelnes Aufgaben-Cockpit für einen Spieler (wird einzeln oder im Splitscreen gerendert). */
function RacerCockpit({
  racer,
  target,
  name,
  canPlay,
  enableKeyboard,
  compact,
  shared,
  typed,
  onSubmit,
  onType,
}: {
  racer: RacerState;
  target: number;
  name: string;
  canPlay: boolean;
  enableKeyboard: boolean;
  compact?: boolean;
  /** Mehrere Cockpits nebeneinander: Die Werkzeug-Schublade öffnet sich nur auf Knopfdruck. */
  shared?: boolean;
  /** Fragen aus eigenem Stoff werden getippt (#2216). */
  typed?: boolean;
  onSubmit: (answer: RallyAnswer) => void;
  onType: (text: string) => void;
}) {
  const [input, setInput] = useState('');
  const [flashWrong, setFlashWrong] = useState(false);
  const [flashCorrect, setFlashCorrect] = useState(false);

  const color = duckColorOf(racer.seat);
  const problem = racer.currentProblem;
  const isFinished = racer.distance >= target * DISTANCE_PER_TASK;
  const progressPct = Math.floor(progressOf(racer, target));

  // Bei neuer Aufgabe (oder neuem Versuch) Eingabe leeren und kurzes Feedback zeigen
  useEffect(() => {
    setInput('');
    if (racer.lastResult === 'wrong' && racer.mistakes > 0) {
      setFlashWrong(true);
      const t = window.setTimeout(() => setFlashWrong(false), 420);
      return () => window.clearTimeout(t);
    }
    if (racer.lastResult === 'correct' && racer.solvedCount > 0) {
      setFlashCorrect(true);
      const t = window.setTimeout(() => setFlashCorrect(false), 320);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [problem?.id, racer.solvedCount, racer.mistakes, racer.lastResult]);

  const isFraction = problem?.kind === 'fraction';
  // Vorlesen (auch für Kinder, die noch nicht lesen): von selbst nur, wenn ein Cockpit zu sehen ist –
  // im geteilten Bildschirm würden sich die Aufgaben übertönen, dort hat jedes Cockpit seinen Knopf.
  const readable = canPlay && !isFinished && problem ? problem : null;
  const speech = useSpokenParts(readable ? spokenProblem(readable, typed) : null, readable?.id ?? '', { auto: !shared });

  const handleDigit = (digit: string) => {
    if (!canPlay || isFinished || !problem || problem.kind === 'prime' || problem.kind === 'quiz') return;
    setInput((prev) => appendKey(prev, digit, isFraction));
  };

  const handleBackspace = () => {
    if (!canPlay || isFinished) return;
    setInput((prev) => prev.slice(0, -1));
  };

  const handleEnter = () => {
    if (!canPlay || isFinished || !problem || problem.kind === 'prime' || problem.kind === 'quiz') return;
    const parsed = parseAnswer(input);
    if (!parsed) return;
    setInput('');
    onSubmit(parsed);
  };

  // Tastatursteuerung, wenn nur ein einzelnes menschliches Cockpit aktiv ist
  useEffect(() => {
    if (!enableKeyboard || !canPlay || isFinished || !problem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (problem.kind === 'quiz') {
        // Beim Tippen gehört die Tastatur ganz der Eingabe.
        const n = Number(e.key);
        if (problem.choices && Number.isInteger(n) && n >= 1 && n <= problem.choices.length) {
          e.preventDefault();
          onSubmit({ value: n - 1 });
        }
        return;
      }
      if ((e.key >= '0' && e.key <= '9') || (e.key === '/' && problem.kind === 'fraction')) {
        e.preventDefault();
        if (problem.kind !== 'prime') {
          const key = e.key;
          setInput((prev) => appendKey(prev, key, problem.kind === 'fraction'));
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        setInput((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const parsed = problem.kind !== 'prime' ? parseAnswer(input) : null;
        if (parsed) {
          setInput('');
          onSubmit(parsed);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableKeyboard, canPlay, isFinished, problem, input, onSubmit]);

  return (
    <div
      className={`dr-cockpit-card ${compact ? 'dr-cockpit-card-compact' : ''}`}
      style={{ borderTopColor: color }}
    >
      {/* Kopfzeile mit Enten-Badge, Etappe & Serie */}
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5 truncate rounded-full px-2 py-0.5 font-extrabold text-slate-950 shadow-xs"
          style={{ backgroundColor: color }}
        >
          🦆 {name} ({progressPct} %)
        </span>
        <span className="font-semibold text-muted">
          {isFinished ? '🏁 Im Ziel!' : `Aufgabe ${racer.solvedCount + 1}`}
          {racer.streak >= 2 && (
            <span className="ml-1 rounded-full bg-amber-500/20 px-1 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
              🔥 {racer.streak}
            </span>
          )}
        </span>
      </div>

      {isFinished || !problem ? (
        <div className="my-auto flex flex-col items-center justify-center gap-1.5 py-6 text-center">
          <RubberDuckSVG color={color} size={58} />
          <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
            🏁 Ziel erreicht!
          </p>
          <p className="text-xs text-muted">
            {racer.solvedCount} gelöst · {racer.mistakes} Fehler · Beste Serie: {racer.bestStreak}
          </p>
        </div>
      ) : (
        <>
          {/* Aufgaben-Anzeige */}
          <div
            className={`dr-problem-box ${flashWrong ? 'dr-problem-box-wrong' : ''} ${flashCorrect ? 'dr-problem-box-correct' : ''}`}
          >
            <SpeakButton speak={speech.speak} label="Aufgabe vorlesen" className="dr-speak" />
            <div className={`text-center font-extrabold tracking-tight ${compact ? 'text-base' : 'text-lg sm:text-xl'}`}>
              {problem.kind === 'quiz' ? <QuestionStem question={problem.prompt} image={typed && toolDrawsImage(problem.tool) ? undefined : problem.image} compact wrapClassName={compact ? 'dr-quiz-media' : undefined} /> : <ProblemPrompt problem={problem} />}
            </div>
            {isFraction && <div className="dr-frac-hint">vollständig gekürzt</div>}

            {problem.kind !== 'prime' && problem.kind !== 'quiz' && (
              <div
                className={`mt-1 flex min-h-8 min-w-20 items-center justify-center rounded-lg border-2 bg-surface px-2 text-base font-black ${compact ? 'text-base' : 'text-lg'} ${
                  flashWrong ? 'border-red-500 text-red-500' : 'border-line text-ink'
                }`}
                aria-live="polite"
              >
                {isFraction ? <FractionText text={input || '?'} /> : input || '?'}
              </div>
            )}
          </div>

          {/* Eingabebereich: 6er-Primzahl-Auswahl oder 3x4 Touch-Ziffernblock */}
          {problem.kind === 'quiz' && typed ? (
            <AnswerPad
              compact={compact || shared}
              questionKey={problem.id}
              question={problem.prompt}
              image={problem.image}
              tool={problem.tool}
              form={problem.form}
              hint={problem.hint}
              signs={problem.signs}
              numeric={problem.numeric} words={problem.words}
              disabled={!canPlay}
              onSubmit={onType}
            />
          ) : problem.kind === 'quiz' && problem.choices ? (
            <div className={`dr-quiz-grid ${compact ? 'dr-quiz-grid-compact' : ''}`}>
              {problem.choices.map((text, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={!canPlay}
                  className={`dr-key-btn dr-quiz-btn border-2 ${compact ? 'py-1.5 text-sm' : 'py-2 text-base'} font-bold`}
                  style={{ borderColor: color }}
                  onClick={() => onSubmit({ value: i })}
                >
                  <span className="dr-quiz-nr">{i + 1}</span> {math(text)}
                </button>
              ))}
            </div>
          ) : problem.kind === 'prime' && problem.options ? (
            <div className={`dr-prime-grid ${compact ? 'dr-prime-grid-compact' : ''}`}>
              {problem.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={!canPlay}
                  className={`dr-key-btn border-2 ${compact ? 'py-1.5 text-sm' : 'py-2 text-base'} font-black`}
                  style={{ borderColor: color }}
                  onClick={() => onSubmit({ value: opt })}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <div className={`dr-numpad ${compact ? 'dr-numpad-compact' : ''} ${isFraction ? 'dr-numpad-fraction' : ''}`}>
              {isFraction ? (
                <>
                  {['1', '2', '3', '⌫', '4', '5', '6', '/', '7', '8', '9', '0'].map((key) =>
                    key === '⌫' ? (
                      <button
                        key={key}
                        type="button"
                        disabled={!canPlay || input.length === 0}
                        className="dr-key-btn text-red-500"
                        aria-label="Löschen"
                        onClick={handleBackspace}
                      >
                        ⌫
                      </button>
                    ) : (
                      <button
                        key={key}
                        type="button"
                        disabled={!canPlay || (key === '/' && !canAddSlash(input))}
                        className="dr-key-btn"
                        aria-label={key === '/' ? 'Bruchstrich' : undefined}
                        onClick={() => handleDigit(key)}
                      >
                        {key}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    disabled={!canPlay || !parseAnswer(input)}
                    className="dr-key-btn dr-key-go-wide font-black text-slate-950"
                    style={{ backgroundColor: color, borderColor: color }}
                    onClick={handleEnter}
                  >
                    GO!
                  </button>
                </>
              ) : (
                <>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={!canPlay}
                  className="dr-key-btn"
                  onClick={() => handleDigit(digit)}
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={!canPlay || input.length === 0}
                className="dr-key-btn text-red-500"
                aria-label="Löschen"
                onClick={handleBackspace}
              >
                ⌫
              </button>
              <button
                type="button"
                disabled={!canPlay}
                className="dr-key-btn"
                onClick={() => handleDigit('0')}
              >
                0
              </button>
              <button
                type="button"
                disabled={!canPlay || input.trim().length === 0}
                className="dr-key-btn font-black text-slate-950"
                style={{ backgroundColor: color, borderColor: color }}
                onClick={handleEnter}
              >
                GO!
              </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Ein Bruchstrich ist nur einmal und nur nach mindestens einer Ziffer erlaubt. */
function canAddSlash(input: string): boolean {
  return input.length > 0 && !input.includes('/');
}

/** Hängt eine Taste an die Eingabe an: höchstens 5 Ziffern je Zahl, bei Brüchen ein Bruchstrich. */
function appendKey(prev: string, key: string, fraction: boolean): string {
  if (key === '/') return fraction && canAddSlash(prev) ? prev + '/' : prev;
  const part = prev.split('/').at(-1) ?? '';
  return part.length < 5 ? prev + key : prev;
}

/** Liest „12“ oder „5/12“; unvollständige Eingaben („5/“, „5/0“) ergeben `null`. */
function parseAnswer(input: string): RallyAnswer | null {
  const m = /^(\d+)(?:\/(\d+))?$/.exec(input.trim());
  if (!m) return null;
  const value = Number.parseInt(m[1]!, 10);
  if (m[2] === undefined) return { value };
  const den = Number.parseInt(m[2], 10);
  return den >= 1 ? { value, den } : null;
}

/** Zeigt „a/b“ als gestapelten Bruch, ganze Zahlen und Rechenzeichen bleiben Text. */
function FractionText({ text }: { text: string }) {
  const m = /^(\d*)\/(\d*)$/.exec(text);
  if (!m) return <>{text}</>;
  return (
    <span className="dr-frac" aria-label={`${m[1] || '?'} durch ${m[2] || '?'}`}>
      <span className="dr-frac-num">{m[1] || '\u00a0'}</span>
      <span className="dr-frac-den">{m[2] || '\u00a0'}</span>
    </span>
  );
}

/** Was der Vorleser liest: die Aufgabe und bei Auswahl die Antworten mit der Nummer ihres Knopfs. */
function spokenProblem(problem: MathProblem, typed?: boolean): string[] {
  if (problem.kind === 'quiz' && !typed && problem.choices) return [problem.prompt, ...problem.choices.flatMap((text, i) => [String(i + 1), text])];
  if (problem.kind === 'prime' && problem.options) return [problem.prompt, ...problem.options.map(String)];
  return [problem.prompt];
}

/** Aufgabenstellung; Bruch-Aufgaben mit gestapelten Brüchen. */
function ProblemPrompt({ problem }: { problem: MathProblem }) {
  if (problem.kind !== 'fraction') return <>{math(problem.prompt)}</>;
  return (
    <span className="dr-frac-prompt">
      {problem.prompt.split(' ').map((part, i) => (
        <FractionText key={i} text={part} />
      ))}
    </span>
  );
}

/** Siegertreppchen (Podest) nach Rennende. */
function VictoryPodium({
  view,
  seatNames,
}: {
  view: DuckRallyState;
  seatNames?: string[];
}) {
  const ranked = useMemo(() => rankRacers(view), [view]);
  const winnerColor = duckColorOf(ranked[0]?.seat ?? 0);

  const nameOf = (seat: SeatId) => seatNames?.[seat] ?? `Ente ${seat + 1}`;

  // Höhe, Farbe und Medaille folgen dem Platz: Gleichauf ins Ziel heißt gleiches Treppchen.
  const steps = [
    { medal: '🥇', height: '100%', bg: 'linear-gradient(to top, #f59e0b, #fde047)', duckSize: 68 },
    { medal: '🥈', height: '74%', bg: 'linear-gradient(to top, #94a3b8, #e2e8f0)', duckSize: 56 },
    { medal: '🥉', height: '62%', bg: 'linear-gradient(to top, #d97706, #fdba74)', duckSize: 48 },
  ];
  const podiumCols = [ranked[1], ranked[0], ranked[2]].map((item) => ({ item, ...steps[item ? finishPlace(view, item.seat) - 1 : 2]! }));
  const winners = ranked[0] ? sharedFinish(view, ranked[0].seat) : [];

  return (
    <div
      className="flex flex-1 flex-col items-center justify-between overflow-y-auto rounded-2xl border-4 bg-surface p-4 text-center shadow-md"
      style={{ borderColor: winnerColor }}
    >
      <div>
        <div className="text-3xl" aria-hidden="true">
          🏆
        </div>
        <h2 className="text-xl font-black tracking-wide uppercase sm:text-2xl">
          Zieleinlauf der Enten-Rallye!
        </h2>
        {ranked[0] && (
          <p className="text-xs font-semibold text-muted sm:text-sm">
            {view.shared === undefined && winners.length > 1 ? (
              `${winners.map(nameOf).join(' und ')} gewinnen gemeinsam.`
            ) : view.shared === undefined ? (
              <>
                {nameOf(ranked[0].seat)} gewinnt mit {ranked[0].solvedCount} gelösten Aufgaben (
                {ranked[0].mistakes === 0 ? 'fehlerfrei!' : `${ranked[0].mistakes} Fehler`})
              </>
            ) : (
              'Alle Enten sind im Ziel.'
            )}
          </p>
        )}
      </div>

      {/* Podest für Platz 1 bis 3 */}
      <div className="dr-podium-stage">
        {podiumCols.map((col, idx) => {
          if (!col.item) return null;
          const r = col.item;
          const color = duckColorOf(r.seat);
          return (
            <div key={r.seat} className="dr-podium-col" style={{ zIndex: idx === 1 ? 5 : 2 }}>
              <div className="mb-1 max-w-28 truncate text-xs font-extrabold sm:text-sm" style={{ color }}>
                {nameOf(r.seat)}
              </div>
              <div className="mb-1 text-[11px] font-semibold text-muted">
                {r.solvedCount} ✓ · {r.mistakes} F.
              </div>
              <div
                className="dr-podium-pedestal"
                style={{ height: col.height, background: col.bg }}
              >
                <span className="text-xl">{col.medal}</span>
                <RubberDuckSVG color={color} size={col.duckSize} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Weitere Plätze ab Platz 4 */}
      {ranked.length > 3 && (
        <div className="mt-2 flex max-h-24 w-full max-w-lg flex-wrap justify-center gap-1.5 overflow-y-auto">
          {ranked.slice(3).map((r, i) => (
            <span
              key={r.seat}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs font-semibold"
            >
              <span className="text-muted">#{finishPlace(view, r.seat)}</span>
              <span style={{ color: duckColorOf(r.seat) }}>{nameOf(r.seat)}</span>
              <span className="text-muted">({Math.floor(progressOf(r, view.target))} %)</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Board({
  view,
  viewer,
  legalMoves,
  onMove,
  seatNames,
  humanSeats,
  events,
  audio,
}: BoardProps<DuckRallyState, DuckRallyMove>) {
  const gameResult = result(view);
  const mySeat: SeatId = typeof viewer === 'number' ? viewer : 0;
  const nameOf = (seat: SeatId) => seatNames?.[seat] ?? `Ente ${seat + 1}`;

  // Bei mehr als 4 Menschen im Hot-Seat: umschaltbarer Tab, bis 4 Menschen echter Splitscreen
  const [activeTabSeat, setActiveTabSeat] = useState<SeatId>(0);

  // Alle Bahnen anzeigen, damit auch bei vielen Spielern alles sichtbar bleibt
  const visibleLanes = view.racers;

  const duckSizePx =
    visibleLanes.length <= 2
      ? 52
      : visibleLanes.length <= 4
        ? 44
        : visibleLanes.length <= 8
          ? 34
          : visibleLanes.length <= 16
            ? 28
            : 24;

  const rankedForLeader = useMemo(() => rankRacers(view), [view]);

  // ---------------------------------------------------------------------------
  // Ton: Lieder der führenden Ente, Ansager, Quaken, Siegesmusik (siehe audio.ts)
  // ---------------------------------------------------------------------------
  const audioRef = useRef<RallyAudio | null>(null);
  if (audioRef.current === null && typeof window !== 'undefined') audioRef.current = new RallyAudio();
  // Beim Verlassen des Spiels verstummt alles – auch die Siegesmusik.
  useEffect(() => () => audioRef.current?.dispose(), []);
  useEffect(() => onSpeechActive((active) => audioRef.current?.setReading(active)), []);
  useEffect(() => {
    audioRef.current?.setVolumes(audio ?? { muted: false, music: 0.25, effects: 0.7 });
  }, [audio?.muted, audio?.music, audio?.effects]);
  // Bei eingeschaltetem Ton alle Dateien einmal vorladen – dann klingt das Spiel auch offline.
  useEffect(() => {
    if (!audio?.muted) audioRef.current?.prefetch(PREFETCH_FILES);
  }, [audio?.muted]);

  // Countdown „3, 2, 1, los!“ zu Beginn eines frischen Rennens (die Bots warten so lange).
  const freshRace = !gameResult && view.ticks === 0 && view.racers.every((r) => r.solvedCount === 0 && r.mistakes === 0);
  const [countdown, setCountdown] = useState<number | 'LOS' | null>(() => (freshRace ? COUNTDOWN_FROM : null));
  useEffect(() => {
    if (countdown === null) return;
    const file = countdown === 'LOS' ? 'countdown_00.mp3' : `countdown_0${countdown}.mp3`;
    audioRef.current?.announce(file);
    const timer = window.setTimeout(
      () => setCountdown(countdown === 'LOS' ? null : countdown === 1 ? 'LOS' : countdown - 1),
      countdown === 'LOS' ? 700 : COUNTDOWN_STEP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [countdown]);
  const racing = countdown === null || countdown === 'LOS';

  // Führende Ente mit „Gedächtnis“: Bei Gleichstand bleibt die bisherige vorn (wie im Original),
  // und weil die Strömung alle Enten stetig verschiebt, wechselt die Führung erst mit etwas Vorsprung.
  const stickyLeaderRef = useRef<SeatId | null>(null);
  const top = rankedForLeader[0];
  const topDistance = top?.distance ?? 0;
  if (!top || top.solvedCount <= 0) stickyLeaderRef.current = null;
  else {
    const current = stickyLeaderRef.current === null ? undefined : view.racers[stickyLeaderRef.current];
    const second = rankedForLeader[1];
    const tied = second !== undefined && second.distance === top.distance;
    if (current ? top.distance - current.distance > LEAD_MARGIN : !tied) stickyLeaderRef.current = top.seat;
  }
  const musicLeader = stickyLeaderRef.current;
  const leaderSeat = musicLeader;

  // Schub (richtige Antwort) schnell und federnd, Strömung gleichmäßig im Takt.
  const lastSolvedRef = useRef(new Map<SeatId, number>());
  useEffect(() => {
    for (const r of view.racers) lastSolvedRef.current.set(r.seat, r.solvedCount);
  });
  const surging = (r: RacerState) => {
    const before = lastSolvedRef.current.get(r.seat);
    return before !== undefined && before !== r.solvedCount;
  };

  const announcedLeaderRef = useRef<SeatId | null>(musicLeader);
  useEffect(() => {
    if (gameResult || !racing) return;
    audioRef.current?.setLeaderTrack(musicLeader === null ? null : getLeaderTrackFile(duckColorOf(musicLeader)));
    const previous = announcedLeaderRef.current;
    if (musicLeader !== null && musicLeader !== previous) {
      // Den ersten Führenden nennt der Ansager nicht, erst jeden Wechsel.
      if (previous !== null) audioRef.current?.announce(getLeadAnnounceFile(duckColorOf(musicLeader)));
      announcedLeaderRef.current = musicLeader;
    }
  }, [gameResult, racing, musicLeader]);

  // Fortschritt der vordersten Ente: 50, 75 und 90 Prozent der Strecke.
  const progress = view.target > 0 ? topDistance / (view.target * DISTANCE_PER_TASK) : 0;
  const announcedProgressRef = useRef(new Set(PROGRESS_MARKS.filter((mark) => progress >= mark)));
  useEffect(() => {
    if (gameResult) return;
    const due = PROGRESS_MARKS.filter((mark) => progress >= mark && !announcedProgressRef.current.has(mark));
    if (due.length === 0) return;
    for (const mark of due) announcedProgressRef.current.add(mark);
    audioRef.current?.announce(`progress_${Math.round(Math.max(...due) * 100)}.mp3`);
  }, [gameResult, progress]);

  // Quaken bei jeder richtigen Antwort.
  useEffect(() => {
    if (events.some((event) => event.type === 'boost')) audioRef.current?.quack();
  }, [events]);

  // Sieg: Siegesmusik und Ansage der Siegerfarbe.
  const victoryPlayedRef = useRef(false);
  useEffect(() => {
    if (!gameResult || victoryPlayedRef.current) return;
    victoryPlayedRef.current = true;
    const winner = rankedForLeader[0]?.seat ?? 0;
    audioRef.current?.victoryLap(getWinnerAnnounceFile(duckColorOf(winner)));
  }, [gameResult, rankedForLeader]);

  // „Neu starten“ ohne neues Spielfeld: Ein frisches Rennen setzt Ton und Countdown zurück.
  const wasFreshRef = useRef(freshRace);
  useEffect(() => {
    if (freshRace && !wasFreshRef.current) {
      audioRef.current?.stopVictory();
      audioRef.current?.setLeaderTrack(null);
      victoryPlayedRef.current = false;
      announcedLeaderRef.current = null;
      announcedProgressRef.current.clear();
      setCountdown(COUNTDOWN_FROM);
    }
    wasFreshRef.current = freshRace;
  }, [freshRace]);

  const countdownOverlay =
    countdown !== null ? (
      <div className="dr-countdown" aria-live="assertive">
        <span key={String(countdown)}>{countdown === 'LOS' ? 'LOS!' : countdown}</span>
      </div>
    ) : null;

  return (
    <div className="dr-root">
      {view.shared !== undefined && <SharedGoalBar done={rallyProgress(view).solved} max={rallyProgress(view).max} target={view.shared} label="Gelöste Aufgaben" over={Boolean(gameResult)} />}
      {gameResult ? (
        <VictoryPodium view={view} seatNames={seatNames} />
      ) : humanSeats && humanSeats.length > 1 ? (
        humanSeats.length <= 6 ? (
          /* Hot-Seat Splitscreen für 2–6 Spieler am selben Gerät / Smartboard */
          <div className="dr-layout">
            <div className="dr-cockpit-panel">
              {humanSeats.map((hs) => {
                const racer = view.racers[hs.seat];
                if (!racer) return null;
                return (
                  <RacerCockpit
                    key={hs.seat}
                    racer={racer}
                    target={view.target}
                    name={nameOf(hs.seat)}
                    canPlay={racing && hs.legalMoves.length > 0}
                    enableKeyboard={false}
                    compact={humanSeats.length >= 3}
                    shared
                    typed={view.typed}
                    onSubmit={(ans) => hs.onMove({ type: 'answer', ...ans })}
                    onType={(text) => hs.onMove({ type: 'typed', text })}
                  />
                );
              })}
            </div>
            <div
              className="dr-river"
              style={{
                borderColor: leaderSeat !== null ? duckColorOf(leaderSeat) : '#1d4ed8',
              }}
            >
              <div className="dr-river-waves" />
              {countdownOverlay}
              <div className="dr-bank-top" />
              <div className="dr-bank-bottom" />

              <div className="pointer-events-none absolute top-3 left-3 z-3 text-[11px] font-extrabold tracking-wider text-white/60">
                ◀ START
              </div>
              <div className="dr-finish-line" />
              <div className="pointer-events-none absolute right-2 bottom-3 z-3 text-[11px] font-extrabold text-white/85">
                ZIEL 🏁
              </div>

              {visibleLanes.map((racer) => {
                const progress = progressOf(racer, view.target);
                const color = duckColorOf(racer.seat);
                const leftCalc = `calc(14px + (${progress} / 100) * (100% - ${duckSizePx}px - 68px))`;

                return (
                  <div key={racer.seat} className="dr-lane">
                    <div className="dr-lane-info">
                      <span
                        className="inline-block h-2.5 w-2.5 flex-none rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate">{nameOf(racer.seat)}</span>
                      <span className="opacity-80">
                        {Math.floor(progress)} %
                      </span>
                    </div>

                    <div
                      className={`dr-duck-wrap ${racer.lastResult === 'correct' && racer.solvedCount > 0 ? 'dr-duck-boosting' : ''} ${surging(racer) ? 'dr-duck-surge' : ''}`}
                      style={{ left: leftCalc, width: duckSizePx, height: duckSizePx, ...(view.pace && !surging(racer) ? { transitionDuration: `${view.pace}s` } : {}) }}
                    >
                      <RubberDuckSVG color={color} size={duckSizePx} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Ab 7+ Menschen an einem Gerät: Schnellwahl-Leiste + aktives Cockpit */
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap gap-1.5">
              {humanSeats.map((hs) => {
                const r = view.racers[hs.seat];
                const selected = hs.seat === activeTabSeat;
                return (
                  <button
                    key={hs.seat}
                    type="button"
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      selected ? 'border-ink bg-surface text-ink shadow-xs' : 'border-line text-muted'
                    }`}
                    onClick={() => setActiveTabSeat(hs.seat)}
                  >
                    🦆 {nameOf(hs.seat)} ({r?.solvedCount ?? 0}/{view.target})
                  </button>
                );
              })}
            </div>
            {(() => {
              const activeHs = humanSeats.find((h) => h.seat === activeTabSeat) ?? humanSeats[0]!;
              const racer = view.racers[activeHs.seat];
              if (!racer) return null;
              return (
                <RacerCockpit
                  key={activeHs.seat}
                  racer={racer}
                  target={view.target}
                  name={nameOf(activeHs.seat)}
                  canPlay={racing && activeHs.legalMoves.length > 0}
                  enableKeyboard={true}
                  compact
                  typed={view.typed}
                  onSubmit={(ans) => activeHs.onMove({ type: 'answer', ...ans })}
                  onType={(text) => activeHs.onMove({ type: 'typed', text })}
                />
              );
            })()}
          </div>
        )
      ) : (
        /* Einzel-Cockpit (Solo, gegen Bots oder Online am eigenen Gerät) */
        <div className="dr-layout">
          <div className="dr-cockpit-panel">
            {view.racers[mySeat] && (
              <RacerCockpit
                racer={view.racers[mySeat]!}
                target={view.target}
                name={nameOf(mySeat)}
                canPlay={racing && legalMoves.length > 0}
                enableKeyboard={true}
                typed={view.typed}
                onSubmit={(ans) => onMove({ type: 'answer', ...ans })}
                onType={(text) => onMove({ type: 'typed', text })}
              />
            )}
          </div>
          <div
            className="dr-river"
            style={{
              borderColor: leaderSeat !== null ? duckColorOf(leaderSeat) : '#1d4ed8',
            }}
          >
            <div className="dr-river-waves" />
              {countdownOverlay}
            <div className="dr-bank-top" />
            <div className="dr-bank-bottom" />

            <div className="pointer-events-none absolute top-3 left-3 z-3 text-[11px] font-extrabold tracking-wider text-white/60">
              ◀ START
            </div>
            <div className="dr-finish-line" />
            <div className="pointer-events-none absolute right-2 bottom-3 z-3 text-[11px] font-extrabold text-white/85">
              ZIEL 🏁
            </div>

            {visibleLanes.map((racer) => {
              const progress = progressOf(racer, view.target);
              const color = duckColorOf(racer.seat);
              const leftCalc = `calc(14px + (${progress} / 100) * (100% - ${duckSizePx}px - 68px))`;

              return (
                <div key={racer.seat} className="dr-lane">
                  <div className="dr-lane-info">
                    <span
                      className="inline-block h-2.5 w-2.5 flex-none rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate">{nameOf(racer.seat)}</span>
                    <span className="opacity-80">
                      {Math.floor(progress)} %
                    </span>
                  </div>

                  <div
                    className={`dr-duck-wrap ${racer.lastResult === 'correct' && racer.solvedCount > 0 ? 'dr-duck-boosting' : ''} ${surging(racer) ? 'dr-duck-surge' : ''}`}
                    style={{ left: leftCalc, width: duckSizePx, height: duckSizePx, ...(view.pace && !surging(racer) ? { transitionDuration: `${view.pace}s` } : {}) }}
                  >
                    <RubberDuckSVG color={color} size={duckSizePx} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export const gameUi: GameUi<DuckRallyState, DuckRallyMove> = {
  /** Tastatur-Kürzel dieses Spiels (Anleitungsfenster, #1887). */
  keys: [{ keys: '0 bis 9', label: 'Antwort tippen' }, { keys: '/', label: 'Bruchstrich' }, { keys: 'Rücktaste oder Entf', label: 'Letztes Zeichen löschen' }, { keys: 'Enter', label: 'Antwort abgeben' }, { keys: '1 bis 4', label: 'Antwort bei Auswahlfragen wählen' }],
  Board,
  // Eigener Lernstoff (#1139): Auswahlfragen statt Rechenaufgaben, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={DUCK_LEARN_MIN} images="files" />,
  learning: { report: learningReport },
  SeatSymbol: SeatDuckSymbol,
  seatLabel: (seat) => `Ente ${seat + 1}`,
  seatDetail: (view, seat) => {
    const r = view.racers[seat];
    if (!r) return '';
    return `${Math.floor(progressOf(r, view.target))} %${r.streak >= 2 ? ` · 🔥${r.streak}` : ''}`;
  },
  // Das Quaken bei richtigen Antworten spielt die Oberfläche selbst (audio.ts).
  sounds: {
    mistake: 'kein-paar',
  },
};
