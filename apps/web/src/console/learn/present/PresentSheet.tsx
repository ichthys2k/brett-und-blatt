import { matchLetter, renderWorksheet, slideHasSolution, worksheetSlides, type Slide, type Worksheet } from '@brett-und-blatt/engine';
import { KnsButton, LearnFigure, math, type InputIntent, type InputSourceMode } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PresentFrame } from './PresentFrame';
import { PresentTimer, useTimer } from './PresentTimer';

/*
 * Ein Arbeitsblatt am Beamer (#2247): Folie für Folie, große Schrift, Lösung auf Knopfdruck, Zeitschalter. Tastatur: ← → blättern,
 * Leertaste oder Eingabe decken auf und gehen weiter, Esc beendet. Controller: Steuerkreuz bzw. LB/RB blättern, A deckt auf, Y startet
 * die Zeit, B beendet.
 */

const ZOOM = [0.8, 1, 1.25, 1.5];

export function PresentSheet({ sheet, onClose }: { sheet: Worksheet; onClose: () => void }) {
  const rendered = useMemo(() => renderWorksheet(sheet), [sheet]);
  const [label, setLabel] = useState<'A' | 'B'>('A');
  const version = rendered.versions.find((v) => v.label === label) ?? rendered.versions[0]!;
  const slides = useMemo(() => worksheetSlides(sheet, version), [sheet, version]);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [zoom, setZoom] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const timer = useTimer();
  const index = Math.min(at, slides.length - 1);
  const slide = slides[index]!;
  const solvable = slideHasSolution(slide);
  const revealed = open.has(index);

  const go = (delta: number) => setAt(Math.max(0, Math.min(slides.length - 1, index + delta)));
  const toggle = () => {
    const next = new Set(open);
    if (!next.delete(index)) next.add(index);
    setOpen(next);
  };
  /** Leertaste, Eingabe, A: erst aufdecken, dann weiter. */
  const advance = () => (solvable && !revealed ? toggle() : go(1));

  useEffect(() => {
    stage.current?.scrollTo({ top: 0 });
  }, [index]);

  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  useEffect(() => {
    // Die Leertaste gehört dem Vorführen, auch wenn gerade ein Knopf den Fokus hat (sonst drückt sie „Zurück“ noch einmal).
    const down = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) advanceRef.current();
    };
    const up = (event: KeyboardEvent) => event.key === ' ' && event.preventDefault();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  const onIntent = (intent: InputIntent, source: InputSourceMode): boolean => {
    const focused = document.activeElement;
    const onButton = focused instanceof HTMLButtonElement;
    switch (intent) {
      case 'zoneNext':
      case 'zonePrev':
        go(intent === 'zoneNext' ? 1 : -1);
        return true;
      case 'left':
      case 'right':
        // Mit dem Controller läuft das Steuerkreuz in der Knopfleiste von Knopf zu Knopf.
        if (source === 'gamepad' && onButton) return false;
        go(intent === 'right' ? 1 : -1);
        return true;
      case 'up':
      case 'down':
        if (source !== 'keyboard') return false;
        stage.current?.scrollBy({ top: intent === 'down' ? 120 : -120 });
        return true;
      case 'confirm':
        if (onButton) return false;
        advance();
        return true;
      case 'secondary':
        timer.toggle();
        return true;
      default:
        return false;
    }
  };

  return (
    <PresentFrame
      title={sheet.title || 'Arbeitsblatt'}
      onClose={onClose}
      onIntent={onIntent}
      controls={
        <>
          {rendered.versions.length > 1 && (
            <KnsButton
              variant="quiet"
              aria-label={`Fassung ${version.label}, umschalten`}
              onClick={() => {
                setLabel(version.label === 'A' ? 'B' : 'A');
                setOpen(new Set());
              }}
            >
              Fassung {version.label}
            </KnsButton>
          )}
          <KnsButton variant="quiet" aria-label="Schrift kleiner" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>
            A−
          </KnsButton>
          <KnsButton variant="quiet" aria-label="Schrift größer" disabled={zoom === ZOOM.length - 1} onClick={() => setZoom(zoom + 1)}>
            A+
          </KnsButton>
          <PresentTimer timer={timer} />
        </>
      }
    >
      <div ref={stage} className="kns-vf-stage" data-scroll-container="" style={{ fontSize: `calc(clamp(1.25rem, 0.6rem + 2.6vw, 3rem) * ${ZOOM[zoom]})` }}>
        <SlideView slide={slide} solution={revealed} />
      </div>
      <div className="kns-vf-nav">
        <KnsButton aria-label="Zurück blättern" disabled={index === 0} onClick={() => go(-1)}>
          ‹ Zurück
        </KnsButton>
        <span className="kns-vf-count" role="status">
          {index + 1} / {slides.length}
        </span>
        <KnsButton disabled={!solvable} aria-pressed={revealed} onClick={toggle}>
          👁️ {revealed ? 'Verbergen' : 'Lösung'}
        </KnsButton>
        <KnsButton variant="primary" disabled={index === slides.length - 1} onClick={() => go(1)}>
          Weiter ›
        </KnsButton>
      </div>
    </PresentFrame>
  );
}

const Figure = ({ code }: { code: string }) => (code.startsWith('figur:') ? <LearnFigure code={code} sound={false} /> : <span className="kns-vf-emoji">{code}</span>);
const letter = (no: number) => (no <= 26 ? String.fromCharCode(96 + no) : String(no));

function SlideView({ slide, solution }: { slide: Slide; solution: boolean }) {
  if (slide.type === 'title')
    return (
      <div className="kns-vf-slide kns-vf-center">
        {slide.about && <p className="kns-vf-small">{slide.about}</p>}
        <h2>{math(slide.title)}</h2>
        {slide.intro && <p>{math(slide.intro)}</p>}
      </div>
    );
  if (slide.type === 'text')
    return (
      <div className={`kns-vf-slide${slide.note ? ' kns-vf-note' : ''}`}>
        {slide.heading && <h2>{math(slide.heading)}</h2>}
        {slide.text && <p>{math(slide.text)}</p>}
      </div>
    );
  const { exercise } = slide;
  const head = (
    <p className="kns-vf-small">
      <strong>
        Aufgabe {exercise.no}
        {slide.type === 'question' && exercise.questions.length > 1 && ` ${letter(slide.question.no)})`}
      </strong>{' '}
      {math(exercise.prompt)}
    </p>
  );
  if (slide.type === 'match') {
    const match = exercise.match!;
    return (
      <div className="kns-vf-slide">
        {head}
        <div className="kns-vf-match">
          <ol>
            {match.left.map((left, i) => (
              <li key={i}>
                <b>{i + 1}.</b>
                <span>
                  {math(left.text)}
                  {left.figure && <Figure code={left.figure} />}
                </span>
                <span className="kns-vf-box" aria-label={solution ? undefined : 'offen'}>
                  {solution ? matchLetter(match.solution[i]!) : ''}
                </span>
              </li>
            ))}
          </ol>
          <ol>
            {match.right.map((right, i) => (
              <li key={i}>
                <b>{matchLetter(i)}</b>
                <span>{math(right)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }
  const q = slide.question;
  return (
    <div className="kns-vf-slide">
      {head}
      <p className="kns-vf-question">{math(q.prompt)}</p>
      {q.figure && <Figure code={q.figure} />}
      {q.options && (
        <ul className="kns-vf-options">
          {q.options.map((option, i) => (
            <li key={i} className={solution && i === q.correct ? 'kns-vf-right' : undefined}>
              <span aria-hidden="true">{solution && i === q.correct ? '☒' : '☐'}</span> {math(option)}
            </li>
          ))}
        </ul>
      )}
      <div className="kns-vf-solution" role="status">
        {solution && (q.options ? q.correct === undefined && <p>(keine Musterlösung)</p> : <p>{math(q.answer || '(keine Musterlösung)')}</p>)}
      </div>
    </div>
  );
}
