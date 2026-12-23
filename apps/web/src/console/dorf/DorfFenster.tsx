import { dorfNumber, mutschelbachFill, mutschelbachNumber } from '@brett-und-blatt/online';
import type { RoomMessage } from '@brett-und-blatt/online';
import type { PeopleBandAction, WorldMenuItem } from '@brett-und-blatt/hud';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
// Reine Datei ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket, sondern findet sie über eine Glob-Suche.
import { getBubblePref, setBubblePref, subscribeBubblePref } from '../../../../../packages/worlds/kloetzchenland/src/schutzblase';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { BoardEntry } from '../../lib/dorfTische';
import type { HeuteZeile } from '../../lib/dorfMarkt';

/*
 * Fenster im öffentlichen Dorf (#1837, seit G2 #1967 auf Abruf statt als feste Fläche): Schwarzes Brett mit den offenen
 * Runden und „Wer sitzt wo“ an den Tischen, „Heute im Dorf“ und die Schutzblase. Aufgerufen werden sie aus dem Weltmenü
 * (Abschnitt „Diese Welt“) und dem Leuteband; der Füllstand („Dorf 1 · 12/32“) steht in der Ortsanzeige oben links,
 * „Zurück an meinen Platz“ als Knopf daneben (immer sichtbar). Die Liste der Anwesenden mit Melden und Ausblenden steht im
 * Leuteband (G1).
 */

export type DorfFensterArt = 'brett' | 'heute';

export interface DorfFensterDaten {
  /** Das Dorf (öffentlich, mit Raum); sonst nur „Heute im Dorf“. */
  room: RoomMessage | null;
  capacity: number;
  /** Schwarzes Brett (D2 #1896): offene und laufende Runden der Tischspiele aus `/rooms/open`. */
  board: readonly BoardEntry[];
  /** Die Tische im Dorf mit Zustand („Frei, 2 Plätze“, „1 von 2 Plätzen belegt …“). */
  tables: readonly { game: string; name: string; rubrik: string; text: string }[];
  /** Marktrufer „Heute“ (D4 #1905): nur lesen. */
  heute: readonly HeuteZeile[];
  onJoinBoard?: (code: string) => void;
  onSit?: (game: string) => void;
}

/**
 * Füllstand „Mutschelbach 1 · 12/32“ für die Ortsanzeige; ohne öffentlichen Raum leer. Seit D2 (#2161) gibt es keine
 * öffentlichen Dorf-Instanzen mehr: In einer alten Dorf-Instanz (noch laufende Räume) steht nur die Zahl.
 */
export function dorfFuellstand(room: RoomMessage | null, capacity: number): string | null {
  if (!room) return null;
  const count = room.members.filter((m) => m.connected).length;
  const stadt = mutschelbachNumber(room.code);
  if (stadt !== null) return mutschelbachFill({ number: stadt, count, capacity });
  return `${dorfNumber(room.code) !== null ? 'Dorf' : 'Raum'} · ${count}/${capacity}`;
}

/** Einträge fürs Weltmenü (Abschnitt „Diese Welt“): Füllstand, Schwarzes Brett, Heute im Dorf, Schutzblase. */
export function useDorfMenu(daten: DorfFensterDaten, open: (art: DorfFensterArt) => void): { items: WorldMenuItem[]; actions: PeopleBandAction[] } {
  const bubble = useSyncExternalStore(subscribeBubblePref, getBubblePref, () => true);
  const { room, capacity, board, heute, onJoinBoard, onSit } = daten;
  const fill = dorfFuellstand(room, capacity);
  const hasBoard = Boolean(room && (onSit || onJoinBoard));
  return useMemo(() => {
    const brettLabel = board.length > 0 ? `Schwarzes Brett (${board.length} offen)` : 'Schwarzes Brett';
    const items: WorldMenuItem[] = [
      ...(fill ? [{ id: 'dorf-fuellstand', label: room && mutschelbachNumber(room.code) !== null ? 'Stadt' : 'Dorf', value: fill, attrs: { 'data-testid': 'dorf-fuellstand' } }] : []),
      ...(hasBoard ? [{ id: 'dorf-brett', label: brettLabel, hint: 'Offene Runden und wer heute an welchem Tisch sitzt', onSelect: () => open('brett'), attrs: { 'data-testid': 'dorf-brett' } }] : []),
      ...(heute.length > 0 ? [{ id: 'dorf-heute', label: 'Heute im Dorf', hint: 'Tagesauftrag, neue Spiele, Tische und Portale', onSelect: () => open('heute'), attrs: { 'data-testid': 'dorf-heute' } }] : []),
      ...(room ? [{ id: 'dorf-schutzblase', label: 'Schutzblase', hint: 'Fremde in deiner Nähe werden durchsichtig.', checked: bubble, onToggle: (on: boolean) => setBubblePref(on), attrs: { 'data-testid': 'dorf-schutzblase' } }] : []),
    ];
    const actions: PeopleBandAction[] = hasBoard ? [{ id: 'dorf-brett', label: brettLabel, hint: 'Offene Runden und Tische', onSelect: () => open('brett') }] : [];
    return { items, actions };
  }, [board.length, bubble, fill, hasBoard, heute.length, open, room]);
}

export function DorfFenster({ art, onClose, daten, heuteTitel = 'Heute im Dorf' }: { art: DorfFensterArt; onClose: () => void; daten: DorfFensterDaten; /** In der Stadt heißt es „Ausrufer“. */ heuteTitel?: string }) {
  const { board, tables, heute, onJoinBoard, onSit } = daten;
  if (art === 'heute') {
    return (
      <KnsDialog title={heuteTitel} onClose={onClose} size="m" className="kns-dorf-fenster">
        <ul className="kns-dorf-list kns-dorf-heute" data-testid="dorf-heute-liste" aria-label={heuteTitel}>
          {heute.map((z) => (
            <li key={z.id}>
              <strong>{z.label}:</strong> {z.text}
            </li>
          ))}
        </ul>
      </KnsDialog>
    );
  }
  return (
    <KnsDialog title="Schwarzes Brett" onClose={onClose} size="m" className="kns-dorf-fenster">
      <ul className="kns-dorf-list kns-dorf-brett" data-testid="dorf-brett-liste" aria-label="Schwarzes Brett: offene Tische">
        {board.length === 0 && <li>Gerade ist keine Runde offen. Setz dich an einen Tisch und starte eine.</li>}
        {board.map((e) => (
          <li key={e.code} className="kns-dorf-person">
            <span>
              {e.gameName} · {e.filled}/{e.total} {e.running ? '· läuft' : '· wartet'}
            </span>
            <KnsButton size="m" variant="quiet" onClick={() => onJoinBoard?.(e.code)} aria-label={`${e.gameName} ${e.running ? 'zuschauen' : 'mitspielen'}`}>
              {e.running ? 'Zuschauen' : 'Mitspielen'}
            </KnsButton>
          </li>
        ))}
        {tables.length > 0 && <li className="kns-dorf-hint">Heute an den Tischen</li>}
        {tables.map((tisch) => (
          <li key={tisch.game} className="kns-dorf-person">
            <span>
              {tisch.name} · {tisch.rubrik} · {tisch.text}
            </span>
            <KnsButton
              size="m"
              variant="quiet"
              onClick={() => {
                onSit?.(tisch.game);
                onClose();
              }}
              aria-label={`${tisch.name}: Platz nehmen`}
            >
              Platz nehmen
            </KnsButton>
          </li>
        ))}
      </ul>
    </KnsDialog>
  );
}

/** Fenster samt Zustand: `open` öffnet, das Ergebnis `window` gehört neben die Welt. */
export function useDorfFenster(): { art: DorfFensterArt | null; open: (art: DorfFensterArt) => void; close: () => void } {
  const [art, setArt] = useState<DorfFensterArt | null>(null);
  return useMemo(() => ({ art, open: setArt, close: () => setArt(null) }), [art]);
}

/** Der Raum, gefiltert: lokal ausgeblendete Leute zählen für die Bühne als ausgeblendet (`hiddenUntil`). */
export function withHiddenMembers(room: RoomMessage, hidden: ReadonlySet<string>): RoomMessage {
  if (hidden.size === 0) return room;
  return { ...room, members: room.members.map((m) => (hidden.has(m.id) ? { ...m, hiddenUntil: Number.MAX_SAFE_INTEGER } : m)) };
}

