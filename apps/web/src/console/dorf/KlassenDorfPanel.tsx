import type { ClassView, RoomMessage } from '@brett-und-blatt/online';
import { KnsButton, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { classAct, openClassRoom } from '../../lib/classes';
import { QUIET_TEXT, classTables, type VillageTools } from '../../lib/klassendorf';
import type { RoomConnection } from '../../lib/online';
import { navigate, paths } from '../../lib/router';
import { requestBackToSpawn } from '../../../../../packages/worlds/kloetzchenland/src/dorfOrt';

/**
 * Anzeige im Klassendorf (D5 #1906): Hinweis „Ruhe bitte“ für alle, das Schwarze Brett mit den Tischen der Klasse (Raumcodes
 * nur hier, nur für Mitglieder) und für die Leitung die Werkzeuge: Ruhe bitte, Tisch für die Klasse öffnen, Turnierbühne
 * (über den Ort im Dorf), Dorf schließen. Die Rechte prüft der Server (Raumleitung); die Leitung der Klasse ist die Raumleitung.
 */
export function KlassenDorfPanel({
  room,
  connection,
  classCode,
  view,
  tools,
  onRefresh,
  onJoinTable,
  onClosed,
}: {
  room: RoomMessage;
  connection: RoomConnection | null;
  classCode: string;
  view: ClassView;
  tools: VillageTools;
  onRefresh: () => void;
  onJoinTable: (roomCode: string) => void;
  onClosed: () => void;
}) {
  const [boardOpen, setBoardOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const quiet = room.klassendorf?.quiet === true;
  const tables = classTables(view);
  const present = room.members.filter((m) => m.connected).length;

  const openTable = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await openClassRoom(classCode);
      if ('error' in result) await askAlert({ title: 'Tisch nicht geöffnet', text: result.error });
      else {
        if (result.warning) await askAlert({ title: 'Hinweis', text: result.warning });
        setBoardOpen(true);
      }
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const closeVillage = async () => {
    if (!(await askConfirm({ title: 'Klassendorf schließen?', text: 'Alle verlassen das Dorf, niemand kommt mehr herein. Du kannst später ein neues Klassendorf öffnen.', action: 'Dorf schließen' }))) return;
    connection?.send({ type: 'closeVillage' });
    await classAct(classCode, 'closeRoom', { room: room.code });
    onClosed();
  };

  return (
    <div className="kns-dorf-panel kns-klassendorf" role="region" aria-label="Klassendorf" data-testid="klassendorf">
      <KnsButton variant="quiet" onClick={() => requestBackToSpawn()} aria-label="Zurück an meinen Platz (Brunnen)">
        ⌂ Zurück an meinen Platz
      </KnsButton>
      <KnsButton variant="quiet" onClick={() => navigate(paths.class(classCode))} data-testid="klassendorf-zurueck">
        ‹ Zur Klasse „{view.name}“
      </KnsButton>
      <p className="kns-dorf-hint" data-testid="klassendorf-anwesend">
        Klassendorf · {present} da
      </p>
      {quiet && (
        <p className="kns-dorf-bubble" role="status" data-testid="klassendorf-ruhe">
          {QUIET_TEXT}
        </p>
      )}
      <KnsButton variant="quiet" aria-expanded={boardOpen} onClick={() => setBoardOpen(!boardOpen)} data-testid="klassendorf-brett">
        {tables.length > 0 ? `Schwarzes Brett (${tables.length} Tisch${tables.length === 1 ? '' : 'e'})` : 'Schwarzes Brett'}
      </KnsButton>
      {boardOpen && (
        <ul className="kns-dorf-list kns-dorf-brett" data-testid="klassendorf-brett-liste" aria-label="Schwarzes Brett: Tische der Klasse">
          {tables.length === 0 && <li>Gerade ist kein Tisch für die Klasse offen.</li>}
          {tables.map((tisch) => (
            <li key={tisch.code} className="kns-dorf-person">
              <span>
                Tisch von {tisch.name} · Code {tisch.code}
              </span>
              <KnsButton size="m" variant="quiet" onClick={() => onJoinTable(tisch.code)} aria-label={`Zum Tisch von ${tisch.name}`}>
                Zum Tisch
              </KnsButton>
            </li>
          ))}
        </ul>
      )}
      {tools.tools && (
        <div className="kns-dorf-bubble" role="group" aria-label="Werkzeuge der Leitung" data-testid="klassendorf-werkzeuge">
          <KnsButton variant="quiet" aria-pressed={quiet} onClick={() => connection?.send({ type: 'setQuiet', on: !quiet })} data-testid="klassendorf-ruhe-knopf">
            {quiet ? 'Ruhe bitte: an' : 'Ruhe bitte'}
          </KnsButton>
          <KnsButton variant="quiet" disabled={busy} onClick={() => void openTable()} data-testid="klassendorf-tisch">
            Tisch für die Klasse öffnen
          </KnsButton>
          <KnsButton variant="quiet" onClick={() => void closeVillage()} data-testid="klassendorf-schliessen">
            Dorf schließen
          </KnsButton>
          <p className="kns-dorf-hint">Turnier und Spieleabend: Turnierbühne im Dorf (rechts vom Brunnen).</p>
        </div>
      )}
    </div>
  );
}
