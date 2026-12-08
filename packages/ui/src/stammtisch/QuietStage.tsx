import type { SeatId } from '@brett-und-blatt/engine';
import { useEffect, useState, type ReactNode } from 'react';
import type { BoardProps, QuietTable } from '../types';
import { ChatText } from './ChatText';
import { useGameMenu } from '../gameMenu';
import { QuietMenu, QuietSettings } from './QuietMenu';
import { useLatestBubble } from './useLatestBubble';
import { FigureMotion } from './FigureMotion';
import { RoomVideo } from './RoomVideo';
import { hasMotion, motionFor } from './motion';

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
  // In der Partie liegen Einstellungen und Hilfe im Menü ☰; ein eigenes ⋯ gibt es nur ohne ☰.
  const inMenu = useGameMenu();

  // Es steht immer nur die jüngste Sprechblase da, damit sich Nachbarn nicht überdecken.
  const bubbleSeat = useLatestBubble(chatter?.seats);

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
    <div className="bub-quiet" role="region" aria-label={label} data-room={table.room?.image ? table.room.id : undefined} style={table.room?.image ? { ['--bub-quiet-room' as string]: `url("${table.room.image}")` } : undefined}>
      <RoomVideo src={table.room?.video} className="bub-quiet-room-video" />
      <div className="bub-quiet-top">
        <span>{top}</span>
        <span className="bub-quiet-grow" />
        {help && !inMenu && (
          <button type="button" className="bub-quiet-icon bub-game-button bub-game-icon" aria-label={help.title} aria-expanded={panel === 'help'} onClick={() => setPanel(panel === 'help' ? null : 'help')}>
            ?
          </button>
        )}
{!inMenu && (
                <button type="button" className="bub-quiet-icon bub-game-button bub-game-icon" aria-label="Einstellungen am Tisch" aria-expanded={panel === 'menu'} onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>
          ⋯
        </button>
        )}
      </div>

      <div className={`bub-quiet-host ${chatter?.speaking === 'host' ? 'bub-quiet-host-speaking' : ''}`} role="status" aria-live="polite">
        {chatter?.host ? (
          <>
            <span className="bub-quiet-host-name">{chatter.hostName ?? 'Rübezahl'}:</span> <ChatText text={chatter.host} />
          </>
        ) : null}
      </div>

      <div className="bub-quiet-table">
        <div className="bub-quiet-arc" style={{ ['--bub-quiet-count' as string]: String(Math.max(seats.length, 1)) }}>
          {seats.map((s, i) => {
            const figure = table.figures[s.seat];
            const name = figure?.name ?? seatNames[s.seat] ?? `Platz ${s.seat + 1}`;
            const edge = seats.length > 1 && i === 0 ? 'start' : seats.length > 1 && i === seats.length - 1 ? 'end' : 'mid';
            const said = bubbleSeat === s.seat ? chatter?.seats[s.seat] : undefined;
            return (
              <div key={s.seat} className={`bub-quiet-figure ${chatter?.speaking === s.seat ? 'bub-quiet-speaking' : ''} ${s.turn ? 'bub-quiet-turn' : ''} ${s.out ? 'bub-quiet-out' : ''} bub-quiet-pos-${edge}`}>
                {said && (
                  <div className={`bub-quiet-bubble bub-quiet-bubble-${edge}`} role="status">
                    <ChatText text={said} />
                  </div>
                )}
                <div className="bub-quiet-portrait">
                  {figure?.portrait ? (
                    <>
                      <img src={figure.portrait} alt="" draggable={false} />
                      {/* Bewegte Figur (#1395, #1423): Lippensync-Clip je Zeile oder Ruhe-Schleife + Bewegung. */}
                      {!s.out && hasMotion(figure.figure) && <FigureMotion figure={figure.figure} motion={motionFor(figure.figure, said)} said={said} />}
                    </>
                  ) : table.people?.[s.seat]?.portrait ? (
                    <img src={table.people[s.seat]!.portrait} alt="" draggable={false} />
                  ) : (
                    <span className="bub-quiet-person" aria-hidden="true">{table.people?.[s.seat]?.emoji ?? '🙂'}</span>
                  )}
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

      {inMenu && <QuietMenu table={table} help={help} />}

      {panel && !inMenu && (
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
            <QuietSettings table={table} rowClass="bub-quiet-row" segClass="bub-quiet-seg" noteClass="bub-quiet-note" />
          )}
        </div>
      )}
    </div>
  );
}
