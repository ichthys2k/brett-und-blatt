import { playLesson, type GameEvent, type Lesson, type LessonSet } from '@brett-und-blatt/engine';
import { CardInspectProvider, KnsButton, useInputIntent, useInputSource } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { useGameScene } from '../lib/gameScene';
import { loadGame, type LoadedGame } from '../lib/registry';
import { navigate, paths } from '../lib/router';
import { ConsoleFailed, ConsoleLoading } from './ConsoleState';

/**
 * Geführter Einstieg (#2384): Lektionen eines Spiels nacheinander auf dem gewöhnlichen Spielbrett. Läuft ganz auf dem
 * Gerät und speichert nichts.
 */
export function ConsoleLesson({ gameId, setId }: { gameId: string; setId: string }) {
  useGameScene(gameId);
  const [game, setGame] = useState<LoadedGame | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadGame(gameId).then(
      (loaded) => alive && setGame(loaded),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [gameId]);
  const back = () => navigate(paths.setup(gameId));
  useInputIntent((intent) => {
    if (intent !== 'cancel') return false;
    back();
    return true;
  }, 1);

  const set = game?.ui.lessons?.find((entry) => entry.id === setId);
  if (failed || (game && !set)) return <ConsoleFailed onRetry={back} />;
  if (!game || !set) return <ConsoleLoading title={t('setup.loading')} />;
  return <Course key={set.id} game={game} set={set} onClose={back} />;
}

function Course({ game, set, onClose }: { game: LoadedGame; set: LessonSet; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const lesson = set.lessons[index]!;
  const last = index === set.lessons.length - 1;
  return (
    <Step
      key={lesson.id}
      game={game}
      set={set}
      lesson={lesson}
      count={`${index + 1}/${set.lessons.length}`}
      onClose={onClose}
      onBack={index > 0 ? () => setIndex(index - 1) : undefined}
      onNext={last ? undefined : () => setIndex(index + 1)}
    />
  );
}

interface StepProps {
  game: LoadedGame;
  set: LessonSet;
  lesson: Lesson;
  count: string;
  onClose: () => void;
  onBack?: () => void;
  onNext?: () => void;
}

function Step({ game, set, lesson, count, onClose, onBack, onNext }: StepProps) {
  const { module, ui, info } = game;
  const seat = lesson.seat ?? 0;
  const explanation = lesson.solution === undefined;
  const [position] = useState<unknown>(() => lesson.position());
  const [state, setState] = useState<unknown>(position);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [outcome, setOutcome] = useState<'open' | 'wrong' | 'solved'>('open');
  const [showMove, setShowMove] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const { inputSource } = useInputSource();
  const solved = outcome === 'solved';

  // Controller und Tastatur: am Anfang aufs Brett, nach der Lösung auf „Weiter“.
  useEffect(() => {
    if (inputSource === 'pointer') return undefined;
    const frame = requestAnimationFrame(() => {
      const target = solved || explanation ? footRef.current?.querySelector<HTMLElement>('[data-lesson-next]') : boardRef.current?.querySelector<HTMLElement>('button:not([disabled])');
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [inputSource, solved, explanation]);

  const move = (chosen: unknown) => {
    if (solved) return;
    const done = playLesson(module, lesson, state, chosen);
    if (!done) return setOutcome('wrong');
    setState(done.state);
    setEvents(done.events);
    setShowMove(false);
    setOutcome('solved');
  };

  const names = set.names ? [...set.names] : Array.from({ length: set.seats }, (_, i) => (i === seat ? t('lesson.you') : t('lesson.other')));
  return (
    <div className="kns-lesson" data-outcome={outcome}>
      <header className="kns-lesson-head">
        <KnsButton onClick={onClose}>{t('lesson.close')}</KnsButton>
        <h1 className="kns-lesson-title">
          {info.name}: {lesson.title}
        </h1>
        <span className="kns-lesson-count">{count}</span>
      </header>
      <p className="kns-lesson-text">{lesson.text}</p>
      <p className="kns-lesson-feedback" role="status">
        {solved ? lesson.success : outcome === 'wrong' ? (lesson.retry ?? t('lesson.retry')) : ''}
      </p>
      <div ref={boardRef} className="kns-lesson-board">
        <CardInspectProvider>
          <ui.Board
            view={module.playerView(state, seat)}
            legalMoves={solved || explanation ? [] : module.legalMoves(state, seat)}
            onMove={move}
            events={events}
            activeSeat={module.currentPlayers(state).find((actor) => actor !== 'system') ?? null}
            hint={showMove ? lesson.solution : null}
            viewer={seat}
            seatNames={names}
            practice
            audio={{ muted: true, music: 0, effects: 0 }}
          />
        </CardInspectProvider>
      </div>
      <div ref={footRef} className="kns-lesson-foot">
        {onBack && <KnsButton onClick={onBack}>{t('lesson.previous')}</KnsButton>}
        {!explanation && !solved && <KnsButton onClick={() => setShowMove(true)}>{t('lesson.show')}</KnsButton>}
        {(solved || explanation) && (
          <KnsButton variant="primary" data-lesson-next="" onClick={onNext ?? onClose}>
            {onNext ? t('lesson.next') : t('lesson.done')}
          </KnsButton>
        )}
        {!explanation && !solved && onNext && <KnsButton onClick={onNext}>{t('lesson.skip')}</KnsButton>}
      </div>
    </div>
  );
}
