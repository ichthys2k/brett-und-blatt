import type { PeopleBandAction, WorldMenuItem } from '@brett-und-blatt/hud';
import type { ClassView, RoomMessage } from '@brett-und-blatt/online';
import { KnsButton, KnsDialog, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { classAct, openClassRoom } from '../../lib/classes';
import { QUIET_TEXT, classTables, type VillageTools } from '../../lib/klassendorf';
import type { RoomConnection } from '../../lib/online';
import { navigate, paths } from '../../lib/router';

/*
 * Klassendorf (D5 #1906, seit G2 #1967 auf Abruf): „Ruhe bitte“ steht für alle in der Ortsanzeige (Hinweis, Text im Menü), das
 * Schwarze Brett mit den Tischen der Klasse (Raumcodes nur hier, nur für Mitglieder) ist ein Fenster, und für die Leitung
 * stehen die Werkzeuge im Weltmenü (Abschnitt „Diese Welt“): Ruhe bitte, Tisch für die Klasse öffnen, Dorf schließen
 * (Turnierbühne über den Ort im Dorf). Die Rechte prüft der Server (Raumleitung); die Leitung der Klasse ist die Raumleitung.
 */

export interface KlassenDorfDaten {
  room: RoomMessage;
  connection: RoomConnection | null;
  classCode: string;
  view: ClassView;
  tools: VillageTools;
  onRefresh: () => void;
  onJoinTable: (roomCode: string) => void;
  onClosed: () => void;
}

/** Zustand des Klassendorfs: Menü-Einträge, Aktion fürs Leuteband, Hinweis für die Ortsanzeige und das Brett-Fenster. */
export function useKlassenDorf(daten: KlassenDorfDaten | null): { items: WorldMenuItem[]; actions: PeopleBandAction[]; note: string | null; window: ReactNode } {
  const [boardOpen, setBoardOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const room = daten?.room ?? null;
  const connection = daten?.connection ?? null;
  const classCode = daten?.classCode ?? '';
  const view = daten?.view ?? null;
  const toolsOn = daten?.tools.tools === true;
  const onRefresh = daten?.onRefresh;
  const onClosed = daten?.onClosed;
  const quiet = room?.klassendorf?.quiet === true;
  const tables = useMemo(() => (view ? classTables(view) : []), [view]);
  const present = room ? room.members.filter((m) => m.connected).length : 0;

  const openTable = useCallback(async () => {
    if (busy || !room) return;
    setBusy(true);
    try {
      const result = await openClassRoom(classCode);
      if ('error' in result) await askAlert({ title: 'Tisch nicht geöffnet', text: result.error });
      else {
        if (result.warning) await askAlert({ title: 'Hinweis', text: result.warning });
        setBoardOpen(true);
      }
      onRefresh?.();
    } finally {
      setBusy(false);
    }
  }, [busy, classCode, onRefresh, room]);

  const closeVillage = useCallback(async () => {
    if (!room) return;
    if (!(await askConfirm({ title: 'Klassendorf schließen?', text: 'Alle verlassen das Dorf, niemand kommt mehr herein. Du kannst später ein neues Klassendorf öffnen.', action: 'Dorf schließen' }))) return;
    connection?.send({ type: 'closeVillage' });
    await classAct(classCode, 'closeRoom', { room: room.code });
    onClosed?.();
  }, [classCode, connection, onClosed, room]);

  const items = useMemo<WorldMenuItem[]>(() => {
    if (!room || !view) return [];
    const brettLabel = tables.length > 0 ? `Schwarzes Brett (${tables.length} Tisch${tables.length === 1 ? '' : 'e'})` : 'Schwarzes Brett';
    return [
      { id: 'klassendorf-anwesend', label: 'Klassendorf', value: `${present} da`, attrs: { 'data-testid': 'klassendorf-anwesend' } },
      ...(quiet ? [{ id: 'klassendorf-ruhe', label: 'Ruhe bitte', hint: QUIET_TEXT, value: 'an', attrs: { 'data-testid': 'klassendorf-ruhe' } }] : []),
      { id: 'klassendorf-brett', label: brettLabel, hint: 'Die Tische der Klasse', onSelect: () => setBoardOpen(true), attrs: { 'data-testid': 'klassendorf-brett' } },
      { id: 'klassendorf-zurueck', label: `Zur Klasse „${view.name}“`, onSelect: () => navigate(paths.class(classCode)), attrs: { 'data-testid': 'klassendorf-zurueck' } },
      ...(toolsOn
        ? [
            { id: 'klassendorf-ruhe-knopf', label: 'Ruhe bitte', hint: 'Schnellsätze, Emotes und Gesten für alle aus', checked: quiet, onToggle: (on: boolean) => connection?.send({ type: 'setQuiet', on }), attrs: { 'data-testid': 'klassendorf-ruhe-knopf' } },
            { id: 'klassendorf-tisch', label: 'Tisch für die Klasse öffnen', disabled: busy, onSelect: () => void openTable(), attrs: { 'data-testid': 'klassendorf-tisch' } },
            { id: 'klassendorf-schliessen', label: 'Dorf schließen', danger: true, onSelect: () => void closeVillage(), attrs: { 'data-testid': 'klassendorf-schliessen' } },
            { id: 'klassendorf-turnier', label: 'Turnier und Spieleabend', value: 'Turnierbühne im Dorf, rechts vom Brunnen' },
          ]
        : []),
    ];
  }, [busy, classCode, closeVillage, connection, openTable, present, quiet, room, tables.length, toolsOn, view]);

  const actions = useMemo<PeopleBandAction[]>(() => (room && view ? [{ id: 'klassendorf-brett', label: 'Schwarzes Brett', hint: 'Die Tische der Klasse', onSelect: () => setBoardOpen(true) }] : []), [room, view]);

  const dialog =
    boardOpen && room && view ? (
      <KnsDialog title="Schwarzes Brett" onClose={() => setBoardOpen(false)} size="m" className="kns-dorf-fenster">
        <ul className="kns-dorf-list kns-dorf-brett" data-testid="klassendorf-brett-liste" aria-label="Schwarzes Brett: Tische der Klasse">
          {tables.length === 0 && <li>Gerade ist kein Tisch für die Klasse offen.</li>}
          {tables.map((tisch) => (
            <li key={tisch.code} className="kns-dorf-person">
              <span>
                Tisch von {tisch.name} · Code {tisch.code}
              </span>
              <KnsButton
                size="m"
                variant="quiet"
                onClick={() => {
                  setBoardOpen(false);
                  daten?.onJoinTable(tisch.code);
                }}
                aria-label={`Zum Tisch von ${tisch.name}`}
              >
                Zum Tisch
              </KnsButton>
            </li>
          ))}
        </ul>
      </KnsDialog>
    ) : null;

  return { items, actions, note: room && view ? `Klassendorf · ${present} da${quiet ? ' · Ruhe bitte' : ''}` : null, window: dialog };
}
