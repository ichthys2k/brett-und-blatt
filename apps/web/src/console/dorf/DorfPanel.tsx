import { dorfFill, dorfNumber } from '@brett-und-blatt/online';
import type { RoomMessage } from '@brett-und-blatt/online';
import { KnsButton } from '@brett-und-blatt/ui';
// Reine Datei ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket, sondern findet sie über eine Glob-Suche.
import { getBubblePref, setBubblePref, subscribeBubblePref } from '../../../../../packages/worlds/kloetzchenland/src/schutzblase';
import { requestBackToSpawn } from '../../../../../packages/worlds/kloetzchenland/src/dorfOrt';
import type { BoardEntry } from '../../lib/dorfTische';
import type { HeuteZeile } from '../../lib/dorfMarkt';
import { useState, useSyncExternalStore } from 'react';
import type { RoomConnection } from '../../lib/online';

/**
 * Anzeige im öffentlichen Dorf (#1837): Füllstand „Dorf 1 · 12/32“, dazu eine Liste der Anwesenden mit
 * „Melden“ (Server) und „Ausblenden“ (nur für mich). Nur im öffentlichen Dorf sichtbar, privat gibt es sie nicht.
 */
export function DorfPanel({
  room,
  you,
  capacity,
  connection,
  hidden,
  onToggleHidden,
  board = [],
  tables = [],
  onJoinBoard,
  onSit,
  heute = [],
  heuteOpen = false,
  onHeuteToggle,
}: {
  room: RoomMessage;
  you: string | null;
  capacity: number;
  connection: RoomConnection | null;
  hidden: ReadonlySet<string>;
  onToggleHidden: (id: string) => void;
  /** Schwarzes Brett (D2 #1896): offene und laufende Runden der Tischspiele aus `/rooms/open`. */
  board?: readonly BoardEntry[];
  /** Die Tische im Dorf mit Zustand („Frei, 2 Plätze“, „1 von 2 Plätzen belegt …“). */
  tables?: readonly { game: string; name: string; rubrik: string; text: string }[];
  onJoinBoard?: (code: string) => void;
  onSit?: (game: string) => void;
  /** Marktrufer „Heute“ (D4 #1905): nur lesen. `heuteOpen` steuert die Liste von außen (Schwarzes Brett öffnet sie). */
  heute?: readonly HeuteZeile[];
  heuteOpen?: boolean;
  onHeuteToggle?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const bubble = useSyncExternalStore(subscribeBubblePref, getBubblePref, () => true);
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const present = room.members.filter((m) => m.connected);
  const number = dorfNumber(room.code) ?? 1;
  const others = present.filter((m) => m.id !== you);
  return (
    <div className="kns-dorf-panel" role="region" aria-label="Öffentliches Dorf">
      {/* „Zurück an meinen Platz“ (Jugendschutz, Leitplanke 3): immer sichtbar, Touch, Maus, Controller (Fokus) und Taste Rücktaste. */}
      <KnsButton variant="quiet" onClick={() => requestBackToSpawn()} data-testid="dorf-zurueck" aria-label="Zurück an meinen Platz (Brunnen)">
        ⌂ Zurück an meinen Platz
      </KnsButton>
      <KnsButton variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        {dorfFill({ number, count: present.length, capacity })}
      </KnsButton>
      {(onSit || onJoinBoard) && (
        <KnsButton variant="quiet" aria-expanded={boardOpen} onClick={() => setBoardOpen(!boardOpen)} data-testid="dorf-brett">
          {board.length > 0 ? `Schwarzes Brett (${board.length} offen)` : 'Schwarzes Brett'}
        </KnsButton>
      )}
      {heute.length > 0 && (
        <KnsButton variant="quiet" aria-expanded={heuteOpen} onClick={() => onHeuteToggle?.()} data-testid="dorf-heute">
          Heute im Dorf
        </KnsButton>
      )}
      {heuteOpen && heute.length > 0 && (
        <ul className="kns-dorf-list kns-dorf-heute" data-testid="dorf-heute-liste" aria-label="Heute im Dorf">
          {heute.map((z) => (
            <li key={z.id}>
              <strong>{z.label}:</strong> {z.text}
            </li>
          ))}
        </ul>
      )}
      {boardOpen && (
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
              <KnsButton size="m" variant="quiet" onClick={() => onSit?.(tisch.game)} aria-label={`${tisch.name}: Platz nehmen`}>
                Platz nehmen
              </KnsButton>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <>
          <div className="kns-dorf-bubble">
            <KnsButton variant="quiet" aria-pressed={bubble} onClick={() => setBubblePref(!bubble)} data-testid="dorf-schutzblase">
              {bubble ? 'Schutzblase: an' : 'Schutzblase: aus'}
            </KnsButton>
            <p className="kns-dorf-hint">Schutzblase: Fremde in deiner Nähe werden durchsichtig.</p>
          </div>
        <ul className="kns-dorf-list">
          {others.length === 0 && <li>Sonst ist noch niemand da.</li>}
          {others.map((m) => (
            <li key={m.id} className="kns-dorf-person">
              <span>{m.name}</span>
              <KnsButton size="m" variant="quiet" onClick={() => onToggleHidden(m.id)} aria-label={`${m.name} ${hidden.has(m.id) ? 'wieder einblenden' : 'für mich ausblenden'}`}>
                {hidden.has(m.id) ? 'Einblenden' : 'Ausblenden'}
              </KnsButton>
              <KnsButton
                size="m"
                variant="quiet"
                disabled={reported.has(m.id)}
                onClick={() => {
                  connection?.send({ type: 'reportMember', member: m.id });
                  setReported(new Set([...reported, m.id]));
                }}
                aria-label={`${m.name} melden`}
              >
                {reported.has(m.id) ? 'Gemeldet' : 'Melden'}
              </KnsButton>
            </li>
          ))}
        </ul>
        </>
      )}
    </div>
  );
}

/** Der Raum, gefiltert: lokal ausgeblendete Leute zählen für die Bühne als ausgeblendet (`hiddenUntil`). */
export function withHiddenMembers(room: RoomMessage, hidden: ReadonlySet<string>): RoomMessage {
  if (hidden.size === 0) return room;
  return { ...room, members: room.members.map((m) => (hidden.has(m.id) ? { ...m, hiddenUntil: Number.MAX_SAFE_INTEGER } : m)) };
}
