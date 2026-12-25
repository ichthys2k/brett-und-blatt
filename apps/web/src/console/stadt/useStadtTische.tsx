import { mutschelbachNumber, type ClientMessage, type OpenRoomListing, type RoomMessage } from '@brett-und-blatt/online';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { isTableRoom, pickOpenRoom, pickTableRoom, tableStatus, type TableStatus } from '../../lib/dorfTische';
import { useTischLive } from '../../lib/tischLive';
import { tischeVerteilen, wartendeTische } from '../../lib/stadtTische';
import { useKlassenTische } from '../../lib/useKlassenTische';
import { seatMember } from '../../lib/seatIdentity';
import type { RoomState } from '../../lib/online';
import { TISCH_SPIELE } from '../../../../../packages/worlds/dorf/src/tische';

/*
 * Spieltische in Mutschelbach (#2161): Eine Runde gehört zu einem Tisch einer Stadt. In der öffentlichen Stadt steht sie im
 * Verzeichnis der offenen Runden, in der Klassenstadt merkt sie sich die Stadt selbst (private Räume, nur für die Klasse).
 * Wartende Tische ohne festen Platz (aus dem Menü bzw. von der Klassenseite) rücken an freie Plätze (`tischeVerteilen`).
 * Der nächste Tisch wird als Tisch-Bildschirm verbunden: Die Stadt zeigt die Sitzenden und die Partie in 3D.
 */

const TischSzene = lazy(() => import('./TischSzene'));
/** Kantenlänge, in die die Partie auf der 2 × 2 m großen Tischplatte passt. */
const SZENE_KANTE = 1.8;

export interface TischGast {
  name: string;
  figure?: string;
  bot: boolean;
  turn: boolean;
}

export interface TischRunde {
  code: string;
  gameId: string;
}

/** Die Runde an diesem Tisch: in der Klassenstadt aus der Stadt selbst, sonst aus dem Verzeichnis. */
export function roundAt(ort: string, stadt: number | null, klasse: RoomMessage['tables'] | null, rooms: readonly OpenRoomListing[] | null): TischRunde | null {
  if (klasse) return klasse[ort] ?? null;
  const hier = (rooms ?? []).filter((r) => isTableRoom(r) && r.table?.ort === ort && (stadt === null || r.table.stadt === stadt));
  const first = hier[0]?.table;
  const room = first ? pickTableRoom(hier, stadt === null ? first : { stadt, ort }) : null;
  return room ? { code: room.code, gameId: room.gameId } : null;
}

/** Plätze einer verbundenen Runde in Sitzreihenfolge; freie Plätze sind `null`. */
export function tischGaeste(state: RoomState): (TischGast | null)[] {
  const room = state.room;
  if (!room) return [];
  const session = state.game?.session ?? null;
  const turn = session && !session.result ? session.currentSeats() : [];
  const names = session ? session.config.seats.map((s) => s.name) : null;
  return room.lobby.seats.map((seat, i) => {
    const member = seatMember(seat, room.members);
    const bot = seat.kind === 'bot';
    const name = names?.[i] ?? member?.name ?? (bot ? 'Bot' : null);
    if (name === null) return null;
    return { name, bot, turn: turn.includes(i), ...(member?.figure ? { figure: member.figure } : {}) };
  });
}

function useSessionVersion(state: RoomState | null): number {
  const session = state?.game?.session ?? null;
  return useSyncExternalStore(
    useCallback((changed: () => void) => session?.subscribe(changed) ?? (() => {}), [session]),
    () => session?.version ?? -1,
  );
}

export function useStadtTische({ enabled, code, room, openRooms, connection, onJoin }: {
  enabled: boolean;
  code: string | undefined;
  room: RoomMessage | null;
  openRooms: readonly OpenRoomListing[] | null;
  connection: { send(message: ClientMessage): void } | null;
  /** Einer offenen Runde beitreten (mit Rückweg in die Stadt). */
  onJoin: (ort: string, code: string) => void;
}) {
  const stadt = code ? mutschelbachNumber(code) : null;
  const inKlasse = enabled && Boolean(room?.klassenstadt);
  const klassenTische = useKlassenTische(code, inKlasse);
  const eigene = room?.klassenstadt ? (room.tables ?? {}) : null;
  const klasse = eigene
    ? { ...tischeVerteilen(klassenTische.tische.filter((t) => !Object.values(eigene).some((r) => r.code === t.code)), new Set(Object.keys(eigene))), ...eigene }
    : null;
  // Öffentliche Stadt: Tische aus dem Menü an freie Plätze; an Plätzen mit eigener Runde ändert sich nichts.
  const offen = klasse ? [] : wartendeTische(openRooms ?? []);
  const belegt = new Set((openRooms ?? []).filter((r) => isTableRoom(r) && r.table && (stadt === null || r.table.stadt === stadt)).map((r) => r.table!.ort));
  const gesetzt = enabled ? tischeVerteilen(offen, belegt) : {};
  const rundeAn = (ort: string): TischRunde | null => roundAt(ort, stadt, klasse, openRooms) ?? gesetzt[ort] ?? null;
  const [near, setNear] = useState<string | null>(null);
  const listed = enabled && near ? rundeAn(near) : null;
  // Nach dem Ende fällt die Runde aus dem Verzeichnis: Wer noch am Tisch steht, sieht das Schlussbild weiter.
  const [held, setHeld] = useState<{ ort: string; code: string } | null>(null);
  useEffect(() => {
    if (near && listed) setHeld((h) => (h?.ort === near && h.code === listed.code ? h : { ort: near, code: listed.code }));
    else setHeld((h) => (h && h.ort !== near ? null : h));
  }, [near, listed?.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const watchCode = listed?.code ?? (held && held.ort === near ? held.code : null);
  const live = useTischLive(watchCode, inKlasse);
  const version = useSessionVersion(live.state);
  const liveRoom = live.state?.room ?? null;
  const seats = useMemo(() => (live.state ? tischGaeste(live.state) : []), [live.state, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    if (!enabled || klasse) return out;
    for (const r of openRooms ?? []) {
      if (isTableRoom(r) && r.table && (stadt === null || r.table.stadt === stadt)) out[r.table.ort] = Math.max(out[r.table.ort] ?? 0, r.filledSeats);
    }
    return out;
  }, [enabled, klasse !== null, openRooms, stadt]); // eslint-disable-line react-hooks/exhaustive-deps
  const alleCounts = { ...counts };
  for (const [ort, runde] of Object.entries(gesetzt)) alleCounts[ort] = offen.find((r) => r.code === runde.code)!.filledSeats;

  const watched =
    near && watchCode && live.state && liveRoom
      ? {
          ortId: near,
          seats,
          scene: live.state.game ? (
            <Suspense fallback={null}>
              <TischSzene state={live.state} size={SZENE_KANTE} />
            </Suspense>
          ) : null,
        }
      : null;

  const game = (ort: string): string | null => rundeAn(ort)?.gameId ?? (ort === near && watchCode ? (liveRoom?.lobby.gameId ?? null) : null);

  const status = (gameId: string, ort: string): Pick<TableStatus, 'text' | 'action'> => {
    const spiel = TISCH_SPIELE.find((s) => s.id === gameId);
    if (klasse) {
      const round = klasse[ort];
      const fertig = Boolean(ort === near && live.state?.game?.session.result);
      if (!round || fertig) return tableStatus(null, gameId, spiel?.min, spiel?.max);
      const laeuft = ort === near && liveRoom !== null && liveRoom.phase !== 'lobby';
      return laeuft ? { text: 'Partie läuft, nur Zuschauen', action: 'watch' } : { text: 'Deine Klasse hat hier einen Tisch eröffnet', action: 'join' };
    }
    const wartet = offen.find((r) => r.code === gesetzt[ort]?.code);
    if (wartet) return tableStatus([wartet], gameId, spiel?.min, spiel?.max);
    const round = roundAt(ort, stadt, null, openRooms);
    const at = stadt ?? openRooms?.find((r) => r.code === round?.code)?.table?.stadt ?? null;
    return tableStatus(openRooms, gameId, spiel?.min, spiel?.max, at === null ? undefined : { stadt: at, ort });
  };

  /** Ist dieser Tisch frei, wartet aber anderswo jemand auf dasselbe Spiel: dort dazukommen. */
  const elsewhere = (gameId: string, ort: string) => {
    if (klasse || !openRooms) return null;
    const open = pickOpenRoom(openRooms, gameId);
    if (!open) return null;
    const label = open.table && open.table.stadt !== stadt ? `In Mutschelbach ${open.table.stadt} mitspielen` : 'Offenem Tisch beitreten';
    return { label, run: () => onJoin(ort, open.code) };
  };

  return {
    /** Die Runde, der man sich an diesem Tisch setzt; null: eine neue eröffnen. */
    roundFor: (ort: string): TischRunde | null => (ort === near && live.state?.game?.session.result ? null : rundeAn(ort)),
    /** Nur in der öffentlichen Stadt mit bekannter Nummer: die Bindung für eine neue Runde. */
    seatOf: (ort: string) => (stadt === null || klasse ? null : { stadt, ort }),
    isClass: klasse !== null,
    /** Klassenstadt: den neuen Tisch in der Stadt und auf der Klassenseite zeigen. */
    announce: async (ort: string, roomCode: string, gameId: string) => {
      connection?.send({ type: 'tableRound', ort, code: roomCode, gameId });
      await klassenTische.melden(roomCode);
    },
    status,
    tables: enabled ? { game, counts: alleCounts, watched, onNear: setNear, elsewhere } : null,
  };
}
