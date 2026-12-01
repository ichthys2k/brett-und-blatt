import type { SeatId } from '@brett-und-blatt/engine';
import { useEffect, useState, type ReactNode } from 'react';
import type { BoardProps, QuietTable } from '../types';
import { ChatText } from './ChatText';

type Chatter = NonNullable<BoardProps<unknown, unknown>['chatter']>;

/** Ein Platz gegenüber: wer dort sitzt und was am Namensschild steht. */
export interface QuietSeat {
  seat: SeatId;
  /** Kurz am Namensschild, z. B. Leben oder Chips. */
  status: ReactNode;
  turn?: boolean;
  /** Ausgeschieden: Porträt grau. */
  out?: boolean;
  /** Etwas unter dem Porträt, z. B. ein kleiner Becher oder verdeckte Karten. */
  extra?: ReactNode;
}

const CHATTER_CHOICES = [
  ['chatty', 'viel'],
  ['sometimes', 'manchmal'],
  ['quiet', 'still'],
] as const;

/**
 * Ruhiger Tisch des Märchenstammtischs (#1069, Abschnitt 6a) als Baustein für weitere Spiele (F4: Mäxle, später Skat):
 * Figuren im Halbkreis oben mit Sprechblase, Zeile des Gastgebers, in der Mitte das Spiel, unten die eigene Leiste.
 * Zwischen den Runden „Tippen zum Weiterspielen“; Menü mit Gesprächigkeit, Stimmen, Kakao und „automatisch weiter“.
 * Das Spiel liefert nur Inhalte; Aussehen und Bedienung sind für alle gleich (Klassen `bub-quiet-*`).
 */
export function QuietStage({
  label,
  top,
  seats,
  seatNames,
  chatter,
  table,
  center,
  mine,
  actions,
  dealResult,
  dealLabel = 'Tippen zum Weiterspielen',
  help,
}: {
  label: string;
  top: ReactNode;
  seats: readonly QuietSeat[];
  seatNames: readonly string[];
  chatter?: Chatter;
  table: QuietTable;
  center: ReactNode;
  mine: ReactNode;
  actions: ReactNode;
  dealResult?: string;
  dealLabel?: string;
  /** Inhalt des Fensters „?“, z. B. die Rangfolge der Würfe. */
  help?: { title: string; content: ReactNode };
}) {
  const [panel, setPanel] = useState<'menu' | 'help' | null>(null);

  // Leertaste oder Eingabe spielt nach der Pause weiter.
  useEffect(() => {
    if (!table.dealPending) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        table.deal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [table]);

  return (
    <div className="bub-quiet" role="region" aria-label={label}>
      <div className="bub-quiet-top">
        <span>{top}</span>
        <span className="bub-quiet-grow" />
        {help && (
          <button type="button" className="bub-quiet-icon bub-game-button bub-game-icon" aria-label={help.title} aria-expanded={panel === 'help'} onClick={() => setPanel(panel === 'help' ? null : 'help')}>
            ?
          </button>
        )}
        <button type="button" className="bub-quiet-icon bub-game-button bub-game-icon" aria-label="Einstellungen am Tisch" aria-expanded={panel === 'menu'} onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>
          ⋯
        </button>
      </div>

      <div className={`bub-quiet-host ${chatter?.speaking === 'host' ? 'bub-quiet-host-speaking' : ''}`} role="status" aria-live="polite">
        {chatter?.host ? (
          <>
            <span className="bub-quiet-host-name">Rübezahl:</span> <ChatText text={chatter.host} />
          </>
        ) : null}
      </div>

      <div className="bub-quiet-table">
        <div className="bub-quiet-arc" style={{ ['--bub-quiet-count' as string]: String(Math.max(seats.length, 1)) }}>
          {seats.map((s, i) => {
            const figure = table.figures[s.seat];
            const name = figure?.name ?? seatNames[s.seat] ?? `Platz ${s.seat + 1}`;
            const edge = seats.length > 1 && i === 0 ? 'start' : seats.length > 1 && i === seats.length - 1 ? 'end' : 'mid';
            const said = chatter?.seats[s.seat];
            return (
              <div key={s.seat} className={`bub-quiet-figure ${chatter?.speaking === s.seat ? 'bub-quiet-speaking' : ''} ${s.turn ? 'bub-quiet-turn' : ''} ${s.out ? 'bub-quiet-out' : ''} bub-quiet-pos-${edge}`}>
                {said && (
                  <div className={`bub-quiet-bubble bub-quiet-bubble-${edge}`} role="status">
                    <ChatText text={said} />
                  </div>
                )}
                <div className="bub-quiet-portrait">
                  {figure?.portrait ? <img src={figure.portrait} alt="" draggable={false} /> : <span aria-hidden="true">🙂</span>}
                  {s.extra}
                </div>
                <div className="bub-quiet-tag">
                  <span className="bub-quiet-name">{name}</span>
                  <span className="bub-quiet-chips">{s.status}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="bub-quiet-felt">{center}</div>
      </div>

      <div className="bub-quiet-rail">
        <div className="bub-quiet-mine">{mine}</div>
        <div className="bub-quiet-actions">{actions}</div>
      </div>

      {table.dealPending && (
        <button type="button" className="bub-quiet-deal" data-bub-autofocus="quiet-deal" onClick={() => table.deal()}>
          {dealResult && <span className="bub-quiet-deal-result">{dealResult}</span>}
          <span className="bub-quiet-deal-cta">{dealLabel}</span>
        </button>
      )}

      {panel && (
        <div className="bub-quiet-panel bub-game-panel" role="dialog" aria-label={panel === 'menu' ? 'Einstellungen am Tisch' : help?.title}>
          <div className="bub-quiet-panel-head">
            <b>{panel === 'menu' ? 'Einstellungen am Tisch' : help?.title}</b>
            <button type="button" className="bub-quiet-icon bub-game-button bub-game-icon" aria-label="Schließen" onClick={() => setPanel(null)}>
              ✕
            </button>
          </div>
          {panel === 'help' ? (
            help?.content
          ) : (
            <>
              <div className="bub-quiet-row">
                <span>Figuren reden</span>
                <span className="bub-quiet-seg">
                  {CHATTER_CHOICES.map(([value, text]) => (
                    <button key={value} type="button" className="bub-game-button" aria-pressed={table.settings.chatter === value} onClick={() => table.setSettings({ chatter: value })}>
                      {text}
                    </button>
                  ))}
                </span>
              </div>
              <div className="bub-quiet-row">
                <span>Stimmen</span>
                <span className="bub-quiet-seg">
                  {([true, false] as const).map((on) => (
                    <button key={String(on)} type="button" className="bub-game-button" aria-pressed={table.settings.voices === on} onClick={() => table.setSettings({ voices: on })}>
                      {on ? 'an' : 'aus'}
                    </button>
                  ))}
                </span>
              </div>
              {table.cocoa && (
                <div className="bub-quiet-row">
                  <span>
                    Kakao beim Wirt
                    <small className="bub-quiet-note">{table.cocoa.served ? 'Steht auf dem Tisch: Die Figuren plaudern mehr und zeigen öfter ihre Marotten.' : `Macht die Figuren gesprächiger · ${table.cocoa.cost} 🥨 (du hast ${table.cocoa.balance})`}</small>
                  </span>
                  <button type="button" className="bub-game-button" disabled={table.cocoa.served || table.cocoa.balance < table.cocoa.cost} onClick={() => table.cocoa?.order()}>
                    {table.cocoa.served ? '☕ Serviert' : '☕ Bestellen'}
                  </button>
                </div>
              )}
              <div className="bub-quiet-row">
                <span>Automatisch weiter</span>
                <span className="bub-quiet-seg">
                  {([true, false] as const).map((on) => (
                    <button key={String(on)} type="button" className="bub-game-button" aria-pressed={table.settings.autoDeal === on} onClick={() => table.setSettings({ autoDeal: on })}>
                      {on ? 'an' : 'aus'}
                    </button>
                  ))}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
