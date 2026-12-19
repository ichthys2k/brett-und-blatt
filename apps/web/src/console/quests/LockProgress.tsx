import { KnsPadlock } from '@brett-und-blatt/ui';
import { t } from '../../i18n';

/**
 * Die Schlösser einer Rätselkette als Reihe (#1770): offene Schlösser mit aufgesprungenem Bügel, das aktuelle hervorgehoben, die übrigen zu.
 * Rein zur Anzeige; die Namen sagen nur den Zustand („offen“, „jetzt dran“, „noch zu“), nie eine Lösung.
 */
export function LockProgress({ total, opened, label }: { total: number; opened: number; label: string }) {
  return (
    <ol className="kns-riddle-steps" aria-label={label}>
      {Array.from({ length: total }, (_, i) => {
        const state = i < opened ? 'open' : i === opened ? 'now' : 'closed';
        return (
          <li key={i} className="kns-riddle-step" data-state={state} aria-label={t(state === 'open' ? 'riddle.stepOpen' : state === 'now' ? 'riddle.stepNow' : 'riddle.stepClosed', { n: i + 1 })}>
            <KnsPadlock open={state === 'open'} />
            <span className="kns-riddle-step-n" aria-hidden="true">
              {i + 1}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
