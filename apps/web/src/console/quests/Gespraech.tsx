import { gesteZu, geberVon, type Geste } from '@brett-und-blatt/figur3d/geber';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { mathToPlain } from '@brett-und-blatt/engine';
import { KnsButton, MathText } from '@brett-und-blatt/ui';
import type { StoryLine } from '@brett-und-blatt/quests';
import { Suspense, lazy, useEffect, useState } from 'react';
import { t } from '../../i18n';
import { QUEST_FIGURES } from '../../lib/questFigures';

/*
 * Ein Gespräch wie im Abenteuerspiel: Die Figur steht lebendig daneben, sagt Satz für Satz, macht dazu eine Geste und bewegt
 * beim Sprechen das Maul. „Mehr“ führt zum nächsten Satz, „Alles lesen“ zeigt die ganze Liste.
 */

const Buehne = lazy(() => import('@brett-und-blatt/figur3d').then((m) => ({ default: m.GeberStage })));

/** Zeichen je Sekunde, so schnell schreibt sich die Sprechblase. */
const TEMPO = 45;
const still = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Schreibt `text` nach und nach; Formeln und „Bewegung reduzieren“ erscheinen sofort. */
function useSchreiben(key: string, text: string): { n: number; fertig: () => void } {
  const sofort = still() || mathToPlain(text) !== text;
  const [stand, setStand] = useState({ key, n: sofort ? text.length : 0 });
  const n = stand.key === key ? stand.n : sofort ? text.length : 0;
  useEffect(() => {
    if (sofort) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      const next = Math.min(text.length, Math.floor(((performance.now() - start) / 1000) * TEMPO));
      setStand((s) => (s.key === key && s.n >= next ? s : { key, n: next }));
      if (next >= text.length) window.clearInterval(timer);
    }, 40);
    return () => window.clearInterval(timer);
  }, [key, text, sofort]);
  return { n, fertig: () => setStand({ key, n: text.length }) };
}

export interface GespraechProps {
  lines: readonly StoryLine[];
  /** Der Satz, bei dem man gerade ist. */
  index: number;
  onIndex: (index: number) => void;
  /** Wer die Geschichte vergibt: steht da, wenn gerade niemand mit Gestalt spricht. */
  giver: string;
  /** Die Figur, deren Aufnahme gerade läuft. */
  spricht: string | null;
  /** Antwort auf die letzte Eingabe: Jubel oder Nachdenken. */
  echo: { geste: Geste; n: number } | null;
  onSay?: ((line: StoryLine) => void) | undefined;
  onAll: () => void;
  /** Neben einer Aufgabe: nur die Figur, ohne Sprechblase und Knöpfe. */
  klein?: boolean;
}

export function Gespraech({ lines, index, onIndex, giver, spricht, echo, onSay, onAll, klein = false }: GespraechProps) {
  const at = Math.min(index, Math.max(0, lines.length - 1));
  const line = lines[at];
  // Die zuletzt sprechende Figur bleibt stehen, auch wenn man selbst etwas sagt.
  const wer = [...lines.slice(0, at + 1)].reverse().find((l) => geberVon(l.speaker))?.speaker ?? giver;
  const geber = geberVon(wer);
  const text = line?.text ?? '';
  const { n, fertig } = useSchreiben(`${at}|${text}`, text);
  const schreibt = n < text.length;
  const redet = !!line && line.speaker === wer && (spricht ? spricht === wer : schreibt);

  // Die Reaktion auf eine Antwort gilt, bis man weiterliest.
  const [alt, setAlt] = useState({ n: echo?.n ?? 0, at });
  const zeigtEcho = !!echo && (echo.n !== alt.n || at === alt.at);
  useEffect(() => setAlt({ n: echo?.n ?? 0, at }), [echo?.n]);
  const geste: Geste = zeigtEcho ? echo.geste : line?.speaker === wer ? gesteZu(text) : 'stehen';

  const portrait = QUEST_FIGURES[wer]?.full;
  return (
    <div className="kns-talk" data-figur={geber ? 'ja' : 'nein'} data-klein={klein || undefined}>
      {geber &&
        (canUseWebGL() ? (
          <Suspense fallback={<div className="kns-talk-figure" />}>
            <Buehne className="kns-talk-figure" geber={geber} label={wer} geste={geste} play={at + (echo?.n ?? 0) * 1000} talking={redet} />
          </Suspense>
        ) : (
          portrait && <img className="kns-talk-figure" src={portrait} alt={wer} />
        ))}
      {!klein && <div className="kns-talk-box">
        {line && (
          <div className="kns-talk-bubble" data-speaker={line.speaker === 'Du' ? 'self' : 'other'} onClick={fertig}>
            <strong>{line.speaker}</strong>
            <p aria-live="polite">{schreibt ? <span aria-label={text}>{text.slice(0, n)}</span> : <MathText text={text} />}</p>
          </div>
        )}
        <div className="kns-talk-bar">
          {at < lines.length - 1 && (
            <KnsButton variant="primary" size="l" onClick={() => (schreibt ? fertig() : onIndex(at + 1))}>
              {t('story.more', { n: at + 1, total: lines.length })} ›
            </KnsButton>
          )}
          {at > 0 && (
            <KnsButton aria-label={t('story.before')} onClick={() => onIndex(at - 1)}>
              ‹
            </KnsButton>
          )}
          {onSay && line && (
            <KnsButton className="kns-story-say" aria-label={t('story.say', { name: line.speaker })} onClick={() => onSay(line)}>
              🔊
            </KnsButton>
          )}
          {lines.length > 1 && (
            <KnsButton variant="quiet" onClick={onAll}>
              {t('story.all')}
            </KnsButton>
          )}
        </div>
      </div>}
    </div>
  );
}
