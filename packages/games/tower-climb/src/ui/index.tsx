import { toolDrawsImage, type GameEvent, type SeatId } from '@brett-und-blatt/engine';
import { AnswerPad, answerPartKind, answerSpeechParts, type BoardProps, type GameUi, LearnPicker, math, optionOfPart, QuestionMedia, questionSpeechParts, RoundWall, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  CAMP_EVERY,
  FLOOR,
  isPaused,
  LAKE_CREST,
  LAKE_STEP,
  learningReport,
  MAX_PAUSES,
  MAX_SURGES,
  rankClimbers,
  result,
  ticksLeft,
  TICK_MS,
  TOWER_LEARN_MIN,
  towerFloors,
  towerHeight,
  waterRate,
  type Climber,
  type Stage,
  type TowerMove,
  type TowerState,
} from '../rules';
import './styles.css';

const STAGE_INFO: Record<Stage, { icon: string; name: string; stone: string }> = {
  1: { icon: '🪨', name: 'Feldstein', stone: 'leicht · 2 Antworten' },
  2: { icon: '🧱', name: 'Ziegel', stone: 'mittel · 3 Antworten' },
  3: { icon: '✨', name: 'Marmor', stone: 'schwer · 4 Antworten' },
};
const LETTERS = ['A', 'B', 'C', 'D'];

/** Bis zu 30 gut unterscheidbare Farben (goldener Winkel). */
export const seatColor = (seat: SeatId): string => `hsl(${Math.round((seat * 137.508 + 20) % 360)} 70% 48%)`;
const initials = (name: string | undefined, seat: SeatId) => (name ?? `Platz ${seat + 1}`).replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 2) || String(seat + 1);
const clock = (ticks: number) => {
  const s = Math.ceil((ticks * TICK_MS) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Rekord je Stoff und Spielart auf diesem Gerät (keine Daten je Kind, nichts auf dem Server). */
function recordKey(view: TowerState): string {
  const stuff = view.own ?? `kopfrechnen-${view.topic}`;
  return `brett-und-blatt:turmbau-rekord:${view.flood?.tempo ?? 'climb'}:${stuff}`;
}
function readRecord(key: string): number {
  try {
    return Number(localStorage.getItem(key) ?? '0') || 0;
  } catch {
    return 0;
  }
}

/** Fliegende Steine und Stürze kurz nach einem Ereignis (nur Schmuck, die Sicht bleibt maßgeblich). */
function useFlights(events: GameEvent[]) {
  const [flights, setFlights] = useState<{ id: number; type: string; seat: SeatId; stage: Stage }[]>([]);
  const next = useRef(0);
  useEffect(() => {
    const fresh = events
      .filter((e) => e.type === 'stone' || e.type === 'crumble')
      .map((e) => ({ id: next.current++, type: e.type, seat: Number(e.seat), stage: (Number(e.stage) || 1) as Stage }));
    if (fresh.length === 0) return;
    setFlights((old) => [...old, ...fresh].slice(-12));
    const timer = setTimeout(() => setFlights((old) => old.filter((f) => !fresh.includes(f))), 1_100);
    return () => clearTimeout(timer);
  }, [events]);
  return flights;
}

// ------------------------------------------------------------------ Hochwasser

function FloodScene({ view, events, big, record }: { view: TowerState; events: GameEvent[]; big: boolean; record: number }) {
  const flood = view.flood!;
  const floors = towerFloors(flood);
  const height = towerHeight(flood) / FLOOR;
  const water = flood.water / FLOOR;
  // Sichtfenster: etwa zehn Stockwerke. Die Turmkante bleibt unter 55 %, damit das Dach mit Fahne
  // (bis etwa 40 % der Szenenhöhe) ganz zu sehen ist; das Wasser rutscht notfalls nach unten aus dem Bild.
  const span = big ? 12 : 9;
  const bottom = Math.max(-2, Math.min(height, water) - span * 0.45, height - span * 0.55);
  const y = (h: number) => `${((h - bottom) / span) * 100}%`;
  const partial = flood.stones % flood.perFloor;
  const flights = useFlights(events);
  const danger = height - water < 1.2;
  const remaining = Math.max(0, height - water);
  return (
    <div className="tc-scene tc-flood" data-danger={danger || undefined}>
      <div className="tc-sky" />
      <div className="tc-island" style={{ bottom: `calc(${y(0)} - 1.2rem)` }} />
      <div className="tc-tower" style={{ bottom: y(0), height: `${(height / span) * 100}%` }}>
        <div className="tc-tower-floors" />
      </div>
      {/* Unfertiges Stockwerk: Plätze für die fehlenden Steine. */}
      <div className="tc-course" style={{ bottom: y(floors), height: `${(1 / span) * 100}%` }} aria-hidden="true">
        {Array.from({ length: flood.perFloor }, (_, i) => (
          <span key={i} className="tc-slot" data-full={i < partial || undefined} />
        ))}
      </div>
      <div className="tc-top" style={{ bottom: y(height) }} />
      {record > 0 && (
        <div className="tc-record" style={{ bottom: y(record) }}>
          <span>🏁 Rekord {record}</span>
        </div>
      )}
      {flights.map((f) => (
        <span key={f.id} className={`tc-flight tc-flight-${f.type}`} data-stage={f.stage} style={{ '--tc-seat': seatColor(f.seat), bottom: y(height) } as CSSProperties} />
      ))}
      <div className="tc-water" style={{ height: `max(0%, ${y(water)})` }} data-paused={isPaused(view) || undefined}>
        <div className="tc-water-crest" />
      </div>
      <div className="tc-gauge" role="status" aria-live="polite">
        <strong>{floors}</strong>
        <span>{floors === 1 ? 'Stockwerk' : 'Stockwerke'}</span>
        {flood.goal > 0 && <small>Ziel {flood.goal}</small>}
      </div>
      <div className="tc-waterinfo">
        {isPaused(view) ? '⏸ Wasser hält an' : view.ticks === 0 ? '🌊 Gleich steigt das Wasser …' : `🌊 ${remaining < 1 ? 'Gleich an der Spitze!' : `noch ${remaining.toFixed(1).replace('.', ',')} Stockwerke Abstand`}`}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Wettklettern

function ClimbScene({ view, seatNames, me, big }: { view: TowerState; seatNames: string[]; me: SeatId | null; big: boolean }) {
  const summit = view.climb?.summit ?? LAKE_CREST;
  const climbers = view.climbers.filter((c) => c.plays);
  const camps = view.climb ? Array.from({ length: Math.floor(summit / CAMP_EVERY) }, (_, i) => (i + 1) * CAMP_EVERY).filter((c) => c < summit) : [];
  const pct = (h: number) => `${(h / summit) * 92 + 2}%`;
  const water = view.lake ? view.lake.water / FLOOR : null;
  const ranked = rankClimbers(view);
  return (
    <div className="tc-scene tc-climb" data-big={big || undefined}>
      <div className="tc-sky" />
      <div className="tc-wall">
        {camps.map((camp) => (
          <div key={camp} className="tc-camp" style={{ bottom: pct(camp) }}>
            <span className="tc-camp-flag" />
            <span className="tc-camp-label">{camp}</span>
          </div>
        ))}
        <div className="tc-summit" style={{ bottom: pct(summit) }}>
          <span>{view.lake ? 'Dammkrone' : `⛳ ${summit}`}</span>
        </div>
        <div className="tc-lanes" style={{ gridTemplateColumns: `repeat(${climbers.length}, 1fr)` }}>
          {climbers.map((c) => (
            <div key={c.seat} className="tc-lane" data-me={c.seat === me || undefined}>
              <span className="tc-rope" style={{ height: pct(c.height) }} />
              <span
                className="tc-climber"
                data-out={c.out !== undefined || undefined}
                data-fell={c.falls > 0 && c.last?.ok === false && !c.last.led ? true : undefined}
                style={{ bottom: pct(c.height), '--tc-seat': seatColor(c.seat) } as CSSProperties}
                title={`${seatNames[c.seat] ?? `Platz ${c.seat + 1}`}: ${c.height}`}
              >
                {initials(seatNames[c.seat], c.seat)}
              </span>
            </div>
 ))}
        </div>
        {water !== null && water > 0 && (
          <div className="tc-water" style={{ height: pct(water) }} data-paused={isPaused(view) || undefined}>
            <div className="tc-water-crest" />
          </div>
        )}
      </div>
      <ol className="tc-leaders" aria-label="Die ersten fünf">
        {ranked.slice(0, 5).map((c, i) => (
          <li key={c.seat} data-me={c.seat === me || undefined}>
            <span>{i + 1}.</span>
            <span className="tc-leader-name">{seatNames[c.seat] ?? `Platz ${c.seat + 1}`}</span>
            <strong>{c.height}</strong>
          </li>
        ))}
      </ol>
      <div className="tc-gauge" role="status">
        <strong>{water === null ? clock(ticksLeft(view)) : Math.max(0, water).toFixed(1).replace('.', ',')}</strong>
        <span>{water === null ? 'Zeit' : 'Wasser (Stockwerke)'}</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Steuerung

export function Controls({ view, me, moves, onMove }: { view: TowerState; me: Climber; moves: TowerMove[]; onMove: (m: TowerMove) => void }) {
  const picks = moves.filter((m): m is Extract<TowerMove, { type: 'pick' }> => m.type === 'pick');
  const answers = moves.filter((m): m is Extract<TowerMove, { type: 'answer' }> => m.type === 'answer');
  const q = me.question;
  const blocked = me.plays && me.blockedUntil > view.ticks;
  const root = useRef<HTMLDivElement>(null);
  const step = `${me.phase}:${me.asked}:${blocked ? 1 : 0}`;
  const lastStep = useRef(step);
  // Fokus mitnehmen, wenn Stufen- und Antwortknöpfe wechseln (Controller, Tastatur)
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const el = root.current;
    const active = document.activeElement;
    if (!el || (active && active !== document.body && !el.contains(active))) return;
    el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [step]);
  // Vorlesen (#1508): die Frage mit den Antworten, nach der Antwort die Auflösung (nur aus der eigenen Sicht).
  const asking = me.phase === 'answer' && q ? q : null;
  const answered = !asking && me.phase === 'pick' ? me.last : null;
  const speechParts = asking ? questionSpeechParts(asking.prompt, asking.choices) : answered ? answerSpeechParts(answered.ok, answered.correct) : null;
  const speech = useSpokenParts(speechParts, asking ? `q:${asking.id}` : answered ? `a:${me.asked}:${answered.ok}` : 'none');
  const speakingOption = asking ? optionOfPart(speech.part) : null;
  const revealKind = answered ? answerPartKind(speech.part, answered.ok, false) : null;
  const reward = view.flood ? (s: Stage) => `+${s} ${s === 1 ? 'Stein' : 'Steine'}` : view.lake ? (s: Stage) => `+${String(s * LAKE_STEP).replace('.', ',')} Stockwerke` : (s: Stage) => `+${s} ${s === 1 ? 'Stockwerk' : 'Stockwerke'}`;
  return (
    <div className="tc-controls" ref={root}>
      {me.last && me.phase === 'pick' && (
        <p className="tc-feedback bub-speaking-target" data-ok={me.last.ok || undefined} data-speaking={revealKind !== null || undefined} role="status">
          {me.last.ok ? `✔ Richtig! ${reward(me.last.stage)}` : me.last.led ? <>Die Leitung hat aufgelöst. Richtig war: {math(me.last.correct)}</> : <>✘ Leider falsch{view.climb ? ' – zurück zum Lager' : ''}. Richtig war: {math(me.last.correct)}</>}
        </p>
      )}
      {me.out !== undefined && <p className="tc-wait" role="status">Das Wasser hat dich erreicht. Du schaust jetzt zu.</p>}
      {me.safe !== undefined && <p className="tc-wait" role="status">Geschafft, du bist auf der Dammkrone!</p>}
      {blocked && <p className="tc-wait">Kurz verschnaufen …</p>}
      {!blocked && me.phase === 'pick' && picks.length > 0 && (
        <div className="tc-stages" role="group" aria-label="Stufe wählen">
          {picks.map((m) => (
            <button key={m.stage} type="button" className="bub-game-button tc-stage" data-stage={m.stage} onClick={() => onMove(m)}>
              <span className="tc-stage-stone" aria-hidden="true">
                {STAGE_INFO[m.stage].icon}
              </span>
              <span className="tc-stage-text">
                <span className="tc-stage-name">
                  Stufe {m.stage}: {STAGE_INFO[m.stage].name}
                </span>
                <span className="tc-stage-gain">
                  {reward(m.stage)} · {view.typed ? STAGE_INFO[m.stage].stone.split(' · ')[0] : STAGE_INFO[m.stage].stone}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
      {me.phase === 'answer' && q && (
        <div className="tc-question" data-stage={q.stage}>
          <p className="tc-prompt bub-speaking-target" data-speaking={speech.part === 0 || undefined}>{math(q.prompt)}</p>
          <SpeakButton speak={speech.speak} label="Frage vorlesen" />
          {!(view.typed && toolDrawsImage(q.tool)) && <QuestionMedia image={q.image} alt={q.prompt} compact figureClassName="tc-figure" emojiClassName="tc-emoji" />}
          {view.typed && (
            <AnswerPad
              questionKey={q.id}
              question={q.prompt}
              image={q.image}
              tool={q.tool}
              form={q.form}
              hint={q.hint}
              signs={q.signs}
              numeric={q.numeric} words={q.words}
              disabled={!moves.some((m) => m.type === 'typed')}
              onSubmit={(text) => onMove({ type: 'typed', text })}
            />
          )}
          <div className="tc-answers" data-count={q.choices.length}>
            {q.choices.map((text, index) => {
              const m = answers.find((a) => a.index === index);
              return (
                <button key={index} type="button" className="bub-game-button bub-speaking-target tc-answer" data-speaking={speakingOption === index || undefined} disabled={!m} onClick={() => m && onMove(m)}>
                  <span className="tc-letter">{LETTERS[index]}</span>
                  <span>{math(text)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function HostPanel({ view, moves, onMove }: { view: TowerState; moves: TowerMove[]; onMove: (m: TowerMove) => void }) {
  const flood = view.flood ?? view.lake;
  if (!flood) return null;
  const pause = moves.find((m) => m.type === 'pause');
  const surge = moves.find((m) => m.type === 'surge');
  return (
    <div className="tc-host" role="group" aria-label="Spielleitung">
      <button type="button" className="bub-game-button" disabled={!pause} onClick={() => pause && onMove(pause)}>
        ⏸ Wasser anhalten ({MAX_PAUSES - flood.pauses})
      </button>
      <button type="button" className="bub-game-button" disabled={!surge} onClick={() => surge && onMove(surge)}>
        🌊 Wasser anheben ({MAX_SURGES - flood.surges})
      </button>
      <span className="tc-host-info">Wasser steigt {((waterRate(flood) * 30) / (view.pace ?? 1) / FLOOR).toFixed(1).replace('.', ',')} Stockwerke je Minute</span>
    </div>
  );
}

// ------------------------------------------------------------------ Spielfeld

function Board({ view, legalMoves, onMove, events, viewer, seatNames, display, invite }: BoardProps<TowerState, TowerMove>) {
  const me = typeof viewer === 'number' ? view.climbers[viewer] : undefined;
  const isHost = viewer === view.host;
  const wallOnly = display === true || me === undefined || (isHost && !me.plays);
  const [wall, setWall] = useState(false);
  const key = recordKey(view);
  const [record, setRecord] = useState(() => readRecord(key));
  const over = result(view) !== null;

  // Rekord: nur das Gerät der Spielleitung bzw. der Tisch-Bildschirm merkt ihn sich.
  useEffect(() => {
    if (!over || !view.flood || !(isHost || display)) return;
    const floors = towerFloors(view.flood);
    if (floors > readRecord(key)) {
      try {
        localStorage.setItem(key, String(floors));
      } catch {
        // Ohne Speicher eben ohne Rekord.
      }
    }
  }, [over, view.flood, isHost, display, key]);
  useEffect(() => setRecord(readRecord(key)), [key]);
  const newRecord = over && view.flood !== null && record > 0 && towerFloors(view.flood) > record;

  const scene = (big: boolean) =>
    view.flood ? <FloodScene view={view} events={events} big={big} record={record} /> : <ClimbScene view={view} seatNames={seatNames} me={typeof viewer === 'number' ? viewer : null} big={big} />;
  const title = view.flood ? '🌊 Turmbau – Hochwasser' : view.lake ? 'Turmbau – Stausee' : '🧗 Turmbau – Wettklettern';

  return (
    <div className="tc-root" data-mode={view.mode} data-wall={wallOnly || undefined}>
      <div className="tc-bar">
        <span className="tc-title">{title}</span>
        {view.own && <span className="tc-stuff">📚 {view.own}</span>}
        {view.ticks === 0 && !over && <span className="tc-countdown">3, 2, 1, los!</span>}
        {newRecord && <span className="tc-newrecord">🎉 Neuer Rekord!</span>}
        {!display && (
          <button type="button" className="bub-game-button tc-wallbtn" onClick={() => setWall(true)}>
            📺 Tafel
          </button>
        )}
      </div>
      <div className="tc-main">
        {scene(wallOnly)}
        {!wallOnly && me && <Controls view={view} me={me} moves={legalMoves} onMove={onMove} />}
      </div>
      {isHost && (view.flood || view.lake) && !over && <HostPanel view={view} moves={legalMoves} onMove={onMove} />}
      {wall && (
        <RoundWall title={title} link={invite?.link} onClose={() => setWall(false)}>
          <div className="tc-wallscene">
            {scene(true)}
          </div>
        </RoundWall>
      )}
    </div>
  );
}

function SeatSymbol({ seat, className }: { seat: SeatId; seats?: number; className?: string }) {
  return <span className={['tc-seat', className].filter(Boolean).join(' ')} style={{ background: seatColor(seat) }} aria-hidden="true" />;
}

export const gameUi: GameUi<TowerState, TowerMove> = {
  Board,
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={TOWER_LEARN_MIN} images="files" />,
  learning: { report: learningReport },
  SeatSymbol,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    const c = view.climbers[seat];
    if (!c) return null;
    if (!c.plays) return 'leitet';
    if (view.lake && c.out !== undefined) return 'nass';
    if (view.lake && c.safe !== undefined) return 'gerettet';
    return view.flood ? `${c.stones} Steine` : `${c.height} hoch${c.falls ? ` · ${c.falls}× gestürzt` : ''}`;
  },
  sounds: {
    stone: 'mauer-stein',
    floor: 'mauer-fertig',
    crumble: 'stein-fallen',
    wrong: 'quiz-falsch',
    climb: 'quiz-richtig',
    fall: 'stein-fallen',
    camp: 'punkte-sammeln',
    surge: 'wasser',
    pause: 'ansage-glocke',
    flooded: 'wasser',
    pumping: 'wasser',
    drowned: 'wasser',
    rescued: 'punkte-sammeln',
  },
};

