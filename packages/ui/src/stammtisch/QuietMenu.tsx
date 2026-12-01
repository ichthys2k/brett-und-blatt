import type { ReactNode } from 'react';
import { GameMenuSection } from '../gameMenu';
import type { QuietTable } from '../types';
import { QuietExtras } from './QuietExtras';

const CHATTER_CHOICES = [
  ['chatty', 'viel'],
  ['sometimes', 'manchmal'],
  ['quiet', 'still'],
] as const;

/** Die Einstellungen am ruhigen Tisch: Gesprächigkeit, Stimmen, Raum und Kakao, automatisch weiter. */
export function QuietSettings({ table, rowClass, segClass, noteClass }: { table: QuietTable; rowClass: string; segClass: string; noteClass: string }) {
  return (
    <>
      <div className={rowClass}>
        <span>Figuren reden</span>
        <span className={segClass}>
          {CHATTER_CHOICES.map(([value, text]) => (
            <button key={value} type="button" className="bub-game-button" aria-pressed={table.settings.chatter === value} onClick={() => table.setSettings({ chatter: value })}>
              {text}
            </button>
          ))}
        </span>
      </div>
      <div className={rowClass}>
        <span>Stimmen</span>
        <span className={segClass}>
          {([true, false] as const).map((on) => (
            <button key={String(on)} type="button" className="bub-game-button" aria-pressed={table.settings.voices === on} onClick={() => table.setSettings({ voices: on })}>
              {on ? 'an' : 'aus'}
            </button>
          ))}
        </span>
      </div>
      <QuietExtras table={table} rowClass={rowClass} segClass={segClass} noteClass={noteClass} />
      {!table.online && (
      <div className={rowClass}>
        <span>Automatisch weiter</span>
        <span className={segClass}>
          {([true, false] as const).map((on) => (
            <button key={String(on)} type="button" className="bub-game-button" aria-pressed={table.settings.autoDeal === on} onClick={() => table.setSettings({ autoDeal: on })}>
              {on ? 'an' : 'aus'}
            </button>
          ))}
        </span>
      </div>
      )}
    </>
  );
}

/**
 * Ruhiger Tisch im Menü ☰ (statt eigenem ⋯ und ?): Abschnitt „Am Tisch“ mit den Einstellungen, dazu eine aufklappbare
 * Spielhilfe (bei Poker die Rangfolge der Hände).
 */
export function QuietMenu({ table, help }: { table: QuietTable; help?: { title: string; content: ReactNode } }) {
  return (
    <GameMenuSection title="Am Tisch">
      <div className="bub-quiet-menu">
        <QuietSettings table={table} rowClass="bub-quiet-menu-row" segClass="bub-quiet-menu-seg" noteClass="bub-quiet-menu-note" />
        {help && (
          <details className="bub-quiet-menu-help">
            <summary>{help.title}</summary>
            <div className="bub-quiet-menu-help-body">{help.content}</div>
          </details>
        )}
      </div>
    </GameMenuSection>
  );
}
