import type { LessonPlan, PlanPart, PlanPhase, Worksheet } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, math, type InputIntent, type InputSourceMode } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { gameInfos } from '../../../lib/modules';
import { paths } from '../../../lib/router';
import { ConsoleRandom, ConsoleStarter } from '../../helpers/HelperTools';
import { PresentFrame } from './PresentFrame';
import { PresentSheet } from './PresentSheet';
import { PresentTimer, useTimer } from './PresentTimer';
import { fieldsOf, TOOLS, toolProblem } from './toolInput';
import { ToolView } from './ToolView';

/*
 * Eine Unterrichtsstunde am Beamer (#2247, Etappe 5): Phase für Phase, je Phase ein eigener Zeitschalter, der beim Blättern weiterläuft.
 * Werkzeuge und die Spielhelfer für Gruppen und Zufall erscheinen auf derselben Bühne (das Vollbild bleibt), ein Arbeitsblatt darüber,
 * ein Spiel in einem neuen Tab. Tastatur und Controller wie beim Vorführen eines Blatts; Esc bzw. B führen erst zur Stunde zurück.
 */

type Sub = { type: 'sheet'; sheet: Worksheet } | { type: 'tool'; part: Extract<PlanPart, { type: 'tool' }>; round: number } | { type: 'groups' } | { type: 'random' };

const ZOOM = [0.8, 1, 1.25, 1.5];

export function LessonShow({ lesson, sheets, onClose }: { lesson: LessonPlan; sheets: readonly Worksheet[]; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [sub, setSub] = useState<Sub | null>(null);
  const [zoom, setZoom] = useState(1);
  const [blocked, setBlocked] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const toggleTimer = useRef<(() => void) | null>(null);
  const count = lesson.phases.length;
  const index = Math.max(0, Math.min(at, count - 1));
  const phase = lesson.phases[index];

  const go = (delta: number) => {
    setAt(Math.max(0, Math.min(count - 1, index + delta)));
    setBlocked(null);
  };
  useEffect(() => {
    stage.current?.scrollTo({ top: 0 });
  }, [index, sub?.type]);

  const goRef = useRef(go);
  goRef.current = go;
  const open = sub !== null;
  useEffect(() => {
    if (open) return;
    // Die Leertaste blättert, auch wenn gerade ein Knopf den Fokus hat.
    const down = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) goRef.current(1);
    };
    const up = (event: KeyboardEvent) => event.key === ' ' && event.preventDefault();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, [open]);

  const onIntent = (intent: InputIntent, source: InputSourceMode): boolean => {
    // Werkzeuge, Helfer und das Blatt bekommen ihre Eingaben selbst.
    if (sub) return false;
    const onButton = document.activeElement instanceof HTMLButtonElement;
    switch (intent) {
      case 'zoneNext':
      case 'zonePrev':
        go(intent === 'zoneNext' ? 1 : -1);
        return true;
      case 'left':
      case 'right':
        if (source === 'gamepad' && onButton) return false;
        go(intent === 'right' ? 1 : -1);
        return true;
      case 'confirm':
        if (onButton) return false;
        go(1);
        return true;
      case 'secondary':
        toggleTimer.current?.();
        return true;
      default:
        return false;
    }
  };

  const openGame = (gameId: string) => {
    const url = new URL(paths.setup(gameId), window.location.href).href;
    // Neuer Tab, damit die Stunde stehen bleibt. Ohne `noopener` im Aufruf, sonst ließe sich eine Sperre nicht erkennen.
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
    setBlocked(tab ? null : url);
  };

  const part = (p: PlanPart) => {
    switch (p.type) {
      case 'text':
        return p.text.trim() ? <p className="kns-vf-part-text">{math(p.text)}</p> : null;
      case 'sheet': {
        const sheet = sheets.find((s) => s.id === p.sheetId);
        if (!sheet) return <KnsBanner tone="warning" title="Arbeitsblatt fehlt">„{p.title || 'Arbeitsblatt'}“ gibt es auf diesem Gerät nicht (mehr).</KnsBanner>;
        return <KnsButton size="l" onClick={() => setSub({ type: 'sheet', sheet })}>Arbeitsblatt zeigen: {sheet.title || 'Arbeitsblatt'}</KnsButton>;
      }
      case 'tool': {
        const label = TOOLS.find((t) => t.value === p.tool)!.label;
        const problem = toolProblem(p.tool, fieldsOf(p.input));
        if (problem) return <KnsBanner tone="warning" title={`${label}: So geht es nicht`}>{problem}</KnsBanner>;
        return <KnsButton size="l" onClick={() => setSub({ type: 'tool', part: p, round: 0 })}>Werkzeug zeigen: {label}</KnsButton>;
      }
      case 'game': {
        const game = gameInfos.find((g) => g.id === p.gameId);
        if (!game) return <KnsBanner tone="warning" title="Spiel nicht gefunden">„{p.title || p.gameId}“ gibt es in dieser Fassung der App nicht.</KnsBanner>;
        return <KnsButton size="l" onClick={() => openGame(game.id)}>Spiel öffnen (neuer Tab): {game.name}</KnsButton>;
      }
    }
  };

  const title = sub?.type === 'tool' ? TOOLS.find((t) => t.value === sub.part.tool)!.label : sub?.type === 'groups' ? 'Startspieler und Gruppen' : sub?.type === 'random' ? 'Zufall' : lesson.title || 'Unterrichtsstunde';
  const inStage = sub !== null && sub.type !== 'sheet';

  return (
    <PresentFrame
      title={title}
      onClose={() => (sub ? setSub(null) : onClose())}
      onIntent={onIntent}
      controls={
        <>
          {inStage ? (
            <>
              <KnsButton variant="primary" onClick={() => setSub(null)}>
                Zur Stunde
              </KnsButton>
              {sub.type === 'tool' && sub.part.tool !== 'plot' && (
                <KnsButton variant="quiet" onClick={() => setSub({ ...sub, round: sub.round + 1 })}>
                  Von vorn
                </KnsButton>
              )}
            </>
          ) : (
            <>
              <KnsButton variant="quiet" onClick={() => setSub({ type: 'groups' })}>
                Gruppen
              </KnsButton>
              <KnsButton variant="quiet" onClick={() => setSub({ type: 'random' })}>
                Zufall
              </KnsButton>
              <KnsButton variant="quiet" aria-label="Schrift kleiner" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>
                A−
              </KnsButton>
              <KnsButton variant="quiet" aria-label="Schrift größer" disabled={zoom === ZOOM.length - 1} onClick={() => setZoom(zoom + 1)}>
                A+
              </KnsButton>
            </>
          )}
          {lesson.phases.map((p, i) => (
            <PhaseTimer key={`${p.id}:${p.minutes}`} phase={p} active={i === index} control={toggleTimer} />
          ))}
        </>
      }
    >
      <div ref={stage} className="kns-vf-stage" data-scroll-container="">
        {inStage ? (
          sub.type === 'tool' ? (
            <ToolView key={`${sub.part.id}:${sub.round}`} tool={sub.part.tool} fields={fieldsOf(sub.part.input)} />
          ) : (
            <div className="kns-tool kns-vf-helper">{sub.type === 'groups' ? <ConsoleStarter /> : <ConsoleRandom />}</div>
          )
        ) : phase ? (
          <div className="kns-vf-slide kns-vf-lesson" style={{ fontSize: `calc(clamp(1.25rem, 0.6rem + 2.2vw, 2.6rem) * ${ZOOM[zoom]})` }}>
            <p className="kns-vf-small">
              Phase {index + 1} von {count}
              {phase.minutes > 0 && ` · ${phase.minutes} Minuten`}
            </p>
            <h2>{phase.name || `Phase ${index + 1}`}</h2>
            {phase.parts.map((p) => (
              <div key={p.id} className="kns-vf-part">
                {part(p)}
              </div>
            ))}
            {blocked && (
              <KnsBanner tone="warning" title="Der neue Tab wurde blockiert">
                <a href={blocked} target="_blank" rel="noopener noreferrer">
                  Spiel hier antippen
                </a>
              </KnsBanner>
            )}
          </div>
        ) : (
          <div className="kns-vf-slide kns-vf-center">
            <p>Diese Stunde hat noch keine Phase.</p>
          </div>
        )}
      </div>
      {!inStage && (
        <div className="kns-vf-nav">
          <KnsButton aria-label="Vorige Phase" disabled={index === 0} onClick={() => go(-1)}>
            Zurück
          </KnsButton>
          <span className="kns-vf-count" role="status">
            {count ? index + 1 : 0} / {count}
          </span>
          <KnsButton variant="primary" disabled={index >= count - 1} onClick={() => go(1)}>
            Weiter
          </KnsButton>
        </div>
      )}
      {sub?.type === 'sheet' && <PresentSheet sheet={sub.sheet} onClose={() => setSub(null)} />}
    </PresentFrame>
  );
}

/** Je Phase ein eigener Zeitschalter: Er bleibt eingehängt, damit er beim Blättern weiterläuft; gezeigt wird nur der der Phase. */
function PhaseTimer({ phase, active, control }: { phase: PlanPhase; active: boolean; control: RefObject<(() => void) | null> }) {
  const timer = useTimer(phase.minutes);
  if (!active) return null;
  control.current = timer.toggle;
  return <PresentTimer timer={timer} />;
}
