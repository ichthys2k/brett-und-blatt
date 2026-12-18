import { dorfFill, dorfNumber } from '@brett-und-blatt/online';
import type { RoomMessage } from '@brett-und-blatt/online';
import { KnsButton } from '@brett-und-blatt/ui';
// Reine Datei ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket, sondern findet sie über eine Glob-Suche.
import { getBubblePref, setBubblePref, subscribeBubblePref } from '../../../../../packages/worlds/kloetzchenland/src/schutzblase';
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
}: {
  room: RoomMessage;
  you: string | null;
  capacity: number;
  connection: RoomConnection | null;
  hidden: ReadonlySet<string>;
  onToggleHidden: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const bubble = useSyncExternalStore(subscribeBubblePref, getBubblePref, () => true);
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const present = room.members.filter((m) => m.connected);
  const number = dorfNumber(room.code) ?? 1;
  const others = present.filter((m) => m.id !== you);
  return (
    <div className="kns-dorf-panel" role="region" aria-label="Öffentliches Dorf">
      <KnsButton variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        {dorfFill({ number, count: present.length, capacity })}
      </KnsButton>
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
