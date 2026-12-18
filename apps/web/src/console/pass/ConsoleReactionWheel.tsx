import { figureReaction, FIGURE_REACTIONS, reactionClip, reactionUnlock, unlockedDances, type FigureSpec } from '@brett-und-blatt/engine';
import { KnsButton, KnsDialog, KnsToggleRow, PlayerFigure, figureReduced } from '@brett-und-blatt/ui';
import { useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { saveFigureCalm, useFigureCalm } from '../../lib/figureCalmStore';
import { useDanceRate } from '../../lib/danceRate';
import { figureClipMs } from '../../lib/danceRateCalc';
import { crestProgress } from '../../lib/crestStore';
import { assignWheelSlot, useWheel } from '../../lib/wheelStore';
import { speakMathText } from '../../lib/vorleser';

/*
 * Reaktionsrad (#1585, Stufe A): acht Plätze als 2 × 4-Raster. Antippen spielt die Reaktion an Kind und Begleittier;
 * „Plätze belegen“ wählt einen Platz und legt eine Reaktion aus dem Startpaket darauf. Alles echte Schaltflächen mit
 * Namen, damit Steuerkreuz + A, Tastatur und Vorleser funktionieren. Bei „Bewegung reduzieren“ bleibt die Figur
 * stehen, und die Beschriftung nennt die Reaktion.
 */

const reducedMotion = figureReduced;

export function ConsoleReactionWheel({ spec, name, speak, onClose }: { spec: FigureSpec; name: string; speak: boolean; onClose: () => void }) {
  const wheel = useWheel();
  const progress = useMemo(() => crestProgress(), []);
  const calm = useFigureCalm();
  const [clip, setClip] = useState<{ id: string; n: number }>({ id: 'stehen', n: 0 });
  const rate = useDanceRate(clip.id, figureClipMs(clip.id));
  const [editing, setEditing] = useState(false);
  const [slot, setSlot] = useState(0);
  const [shown, setShown] = useState('');
  const danceN = useRef(0);
  const dances = useMemo(() => unlockedDances(progress), [progress]);
  const say = (text: string) => {
    if (speak) speakMathText(text, { force: true });
  };

  return (
    <KnsDialog title={t('figure.wheel.title')} size="m" className="kns-rrad" onClose={onClose}>
      <div className="kns-rrad-stage">
        <PlayerFigure spec={spec} size="100%" clip={clip.id} play={clip.n} force={clip.id !== 'stehen'} rate={rate} label={t('figure.of', { name })} />
      </div>
      <p className="kns-rrad-caption" aria-live="polite">
        {shown || (editing ? t('figure.wheel.editHint') : t('figure.wheel.hint'))}
      </p>
      <div className="kns-rrad-grid" role="group" aria-label={t('figure.wheel.title')}>
        {wheel.map((id, index) => {
          const reaction = figureReaction(id)!;
          const lock = reactionUnlock(id, progress);
          const locked = lock.locked && !editing;
          return (
            <button
              key={index}
              type="button"
              className="kns-rrad-slot"
              aria-label={
                editing
                  ? t('figure.wheel.slotEdit', { n: index + 1, name: reaction.label })
                  : locked
                    ? t('figure.wheel.locked', { name: reaction.label, need: lock.text ?? '' })
                    : reaction.label
              }
              aria-pressed={editing ? slot === index : undefined}
              aria-disabled={locked || undefined}
              style={{ minHeight: 44, ...(locked ? { opacity: 0.6 } : null) }}
              onClick={() => {
                if (locked) {
                  setShown(t('figure.wheel.locked', { name: reaction.label, need: lock.text ?? '' }));
                  say(lock.text ?? '');
                  return;
                }
                if (editing) {
                  setSlot(index);
                  say(t('figure.wheel.slotN', { n: index + 1 }));
                  return;
                }
                // „Tanzen“ wechselt reihum durch die freigeschalteten Tänze und nennt, welcher gerade dran ist.
                const dance = id === 'tanzen' && dances.length > 1 ? dances[danceN.current++ % dances.length] : undefined;
                const text = dance ? `${reaction.label} ${dances.indexOf(dance) + 1}/${dances.length}` : reaction.label;
                setShown(text);
                say(text);
                if (!reducedMotion()) setClip((current) => ({ id: dance ?? reactionClip(id), n: current.n + 1 }));
              }}
            >
              <span className="kns-rrad-no" aria-hidden="true">
                {index + 1}
              </span>
              <span className="kns-rrad-label">{reaction.label}</span>
              {locked && (
                <span className="kns-rrad-lock" aria-hidden="true">
                  🔒 {lock.text}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {editing && (
        <div className="kns-rrad-pool" role="radiogroup" aria-label={t('figure.wheel.pool', { n: slot + 1 })}>
          {FIGURE_REACTIONS.map((reaction) => (
            <button
              key={reaction.id}
              type="button"
              role="radio"
              className="kns-rrad-pick"
              aria-checked={wheel[slot] === reaction.id}
              aria-label={reaction.label}
              onClick={() => {
                assignWheelSlot(slot, reaction.id);
                setShown(t('figure.wheel.set', { n: slot + 1, name: reaction.label }));
                say(reaction.label);
              }}
            >
              {reaction.label}
            </button>
          ))}
        </div>
      )}
      <KnsToggleRow label={t('figure.calm')} hint={t('figure.calm.hint')} checked={calm} onChange={saveFigureCalm} />
      <div className="kns-rrad-tools">
        <KnsButton
          aria-pressed={editing}
          onClick={() => {
            setEditing(!editing);
            setShown('');
          }}
        >
          {editing ? '✓' : '✎'} {t('figure.wheel.edit')}
        </KnsButton>
        <KnsButton variant="primary" onClick={onClose}>
          ✓ {t('crest.close')}
        </KnsButton>
      </div>
    </KnsDialog>
  );
}
