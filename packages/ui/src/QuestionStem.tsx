import { isMusicFigure, isTextImage, mathToPlain } from '@brett-und-blatt/engine';
import { useState, type ReactNode } from 'react';
import { useInspect, useInspectProps, type InspectContent } from './inspect/CardInspect';
import { math } from './math/MathText';
import { isMathFigure, LearnFigure } from './math/LearnFigure';

/*
 * Der Fragenkopf aller Quizspiele (#2216): Bild (erzeugte Zeichnung, Landkarte, Bildzonen, Noten mit Ton, Bilddatei oder
 * Emoji), darunter die Frage mit Formeln. Zeichnungen und Bilddateien lassen sich über `CardInspect` groß ansehen; so dürfen
 * sie auf engen Schirmen klein bleiben. Stufe 2 setzt darunter getippte Antworten und Werkzeuge an (über `children`).
 */

export interface QuestionMediaProps {
  image?: string;
  /** Beschreibung des Bildes, meist die Frage. Nie die Lösung und nie der Dateiname. */
  alt?: string;
  /** Titel der Großansicht. */
  title?: string;
  /** Antippen vergrößert (Zeichnungen und Bilddateien). Aus, wo es keine Großansicht gibt. */
  enlarge?: boolean;
  /** Kleiner halten, damit die Antworten auf dem Schirm bleiben. */
  compact?: boolean;
  wrapClassName?: string;
  figureClassName?: string;
  imgClassName?: string;
  emojiClassName?: string;
  /** Abspielknopf bei Noten und Hörbeispielen (aus, wo das Bild in einem Knopf steckt). */
  sound?: boolean;
}

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** Antippbare Hülle um ein Bild: Klick, Enter und die Gesten der Großansicht öffnen es groß. */
function Enlargeable({ content, label, className, children }: { content: () => InspectContent; label: string; className: string; children: ReactNode }) {
  const inspectApi = useInspect();
  const inspect = useInspectProps(content, {
    tabIndex: 0,
    role: 'button',
    'aria-label': `Bild vergrößern: ${label}`,
    onClick: (e) => inspectApi.open(content(), e.currentTarget),
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inspectApi.open(content(), e.currentTarget);
      }
    },
  });
  return (
    <div className={className} {...inspect}>
      {children}
    </div>
  );
}

function ImageFile({ file, alt, title, enlarge, wrapClassName, imgClassName }: { file: string; alt: string; title: string; enlarge: boolean; wrapClassName: string; imgClassName: string }) {
  const src = `${import.meta.env?.BASE_URL ?? '/'}kompendium/bilder/${file}`;
  const [aspect, setAspect] = useState(4 / 3);
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === file) return <p className="bub-stem-missing">Das Bild zu dieser Frage konnte nicht geladen werden.</p>;
  const img = (
    <img
      src={src}
      alt={alt}
      className={imgClassName}
      draggable={false}
      onError={() => setFailed(file)}
      onLoad={(e) => {
        const { naturalWidth, naturalHeight } = e.currentTarget;
        if (naturalWidth > 0 && naturalHeight > 0) setAspect(naturalWidth / naturalHeight);
      }}
    />
  );
  if (!enlarge) return <div className={wrapClassName}>{img}</div>;
  return (
    <Enlargeable className={wrapClassName} label={alt} content={() => ({ title, image: { src, aspect }, lines: [alt] })}>
      {img}
    </Enlargeable>
  );
}

export function QuestionMedia({ image, alt = '', title = 'Bild zur Frage', enlarge = true, compact, wrapClassName, figureClassName, imgClassName, emojiClassName, sound }: QuestionMediaProps) {
  if (!image) return null;
  if (isTextImage(image))
    return (
      <p className={join(emojiClassName ?? 'bub-stem-emoji', compact && 'bub-stem-compact')} aria-label={`Emojis: ${image}`}>
        {image}
      </p>
    );
  const label = mathToPlain(alt) || title;
  const wrap = join('bub-stem-media', enlarge && 'bub-stem-zoom', compact && 'bub-stem-compact', wrapClassName);
  if (!isMathFigure(image)) return <ImageFile file={image} alt={label} title={title} enlarge={enlarge} wrapClassName={wrap} imgClassName={imgClassName ?? 'bub-stem-img'} />;
  const figure = <LearnFigure code={image} className={figureClassName} sound={sound} />;
  // Noten und Hörbeispiele tragen einen eigenen Abspielknopf; in eine antippbare Hülle gehört er nicht.
  if (!enlarge || isMusicFigure(image)) return <div className={join('bub-stem-media', compact && 'bub-stem-compact', wrapClassName)}>{figure}</div>;
  return (
    <Enlargeable className={wrap} label={label} content={() => ({ title, body: <LearnFigure code={image} className="bub-stem-big" sound={false} /> })}>
      {figure}
    </Enlargeable>
  );
}

export interface QuestionStemProps extends Omit<QuestionMediaProps, 'alt'> {
  question: string;
  textClassName?: string;
  /** Gerade vorgelesen: hervorheben. */
  speaking?: boolean;
  /** Vorlese-Knopf des Spiels, unter der Frage. */
  speakButton?: ReactNode;
  children?: ReactNode;
}

export function QuestionStem({ question, textClassName, speaking, speakButton, children, ...media }: QuestionStemProps) {
  return (
    <>
      <QuestionMedia {...media} alt={question} />
      {question && (
        <p className={join(textClassName, 'bub-speaking-target')} data-speaking={speaking || undefined}>
          {math(question)}
        </p>
      )}
      {speakButton}
      {children}
    </>
  );
}
