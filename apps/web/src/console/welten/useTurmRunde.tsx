import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoomMessage } from '@brett-und-blatt/online';
import type { TowerMove, TowerState } from '@brett-und-blatt/world-mutschelbach';
import type { Profile } from '../../lib/storage';
// Reine Datei ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket.
import { SEE_TISCH, TURM_TISCH, turmOptionen, turmPlaetze, type TurmOnline, type TurmRunde } from '../../../../../packages/worlds/mutschelbach/src/turm/gemeinsam';
import { GAME_SERVER, createRoom, onlineErrorKey, roomExists, useRoomConnection, type RoomConnection } from '../../lib/online';
import { t } from '../../i18n';
import { klasseDerStadt } from '../../lib/klassenstadt';
import { party } from '../../lib/party';
import { ConsoleEmojiKeypad } from '../ConsoleCodeEntry';

const SPIEL = 'tower-climb';

interface Ziel {
  code: string;
  /** Selbst eröffnet: Diese Einstellungen bekommt der neue Raum, sobald man darin ist. */
  auftrag?: { optionen: [string, string][]; plaetze: number };
  klasse: boolean;
  /** Platz der Klassenrunde in der Klassenstadt. */
  tisch: string;
  see: boolean;
}

/**
 * Turmbau zu mehreren am Turmplatz: ein gewöhnlicher, privater Turmbau-Raum neben dem Stadt-Raum. Man kommt mit dem
 * Code oder über die Klassenrunde hinein, nie über die offene Liste. Auf dem Server entsteht dadurch nichts Neues.
 */
export function useTurmRunde({ aktiv, profile, stadtRoom, lehrkraft, stadt }: {
  aktiv: boolean;
  profile: Profile | null;
  stadtRoom: RoomMessage | null;
  lehrkraft: boolean;
  /** Verbindung zum Stadt-Raum, für die Anzeige der Klassenrunde. */
  stadt: RoomConnection | null;
}): TurmOnline | undefined {
  const [ziel, setZiel] = useState<Ziel | null>(null);
  const [state, connection] = useRoomConnection(ziel?.code ?? '', profile);
  const eingerichtet = useRef<string | null>(null);
  const room = state?.room ?? null;
  const session = state?.game?.loaded.info.id === SPIEL ? state.game.session : null;
  const leitung = Boolean(room && state?.you && room.hostId === state.you);
  const fremd = Boolean(room?.lobby.gameId && room.lobby.gameId !== SPIEL);

  useEffect(() => {
    if (!ziel?.auftrag || !connection || !leitung || room?.phase !== 'lobby' || eingerichtet.current === ziel.code) return;
    eingerichtet.current = ziel.code;
    connection.send({ type: 'setGame', gameId: SPIEL });
    for (const [id, value] of ziel.auftrag.optionen) connection.send({ type: 'setOption', id, value });
    connection.send({ type: 'setSeatCount', count: ziel.auftrag.plaetze });
  }, [ziel, connection, leitung, room?.phase]);

  const sitzung = useMemo(
    () =>
      session
        ? {
            view: () => session.view() as TowerState,
            legalMoves: (seat: number) => session.legalMoves(seat) as TowerMove[],
            submit: (seat: number, move: TowerMove) => session.submit(seat, move),
            subscribe: (l: (change: { events: readonly unknown[] }) => void) => session.subscribe(l),
          }
        : null,
    [session],
  );

  const offen = (tisch: string) => {
    const r = stadtRoom?.klassenstadt ? (stadtRoom.tables?.[tisch] ?? null) : null;
    return r?.gameId === SPIEL && r.code !== ziel?.code ? r.code : null;
  };
  // Wer per Code kommt, erkennt die Art an den Einstellungen des Raums.
  const see = Boolean(ziel?.see) || room?.lobby.options.mode === 'lake' || (session?.view() as TowerState | undefined)?.mode === 'lake';

  const verlassen = useCallback(() => {
    // Wer die Klassenrunde geöffnet hat und geht, nimmt das Angebot wieder weg.
    if (ziel?.klasse && ziel.auftrag) stadt?.send({ type: 'tableRound', ort: ziel.tisch, code: null });
    connection?.leave();
    setZiel(null);
  }, [ziel, connection, stadt]);

  if (!aktiv || !GAME_SERVER) return undefined;

  // Wer nur den Code hat, klopft je nach Server erst an: Warten und Absage stehen im Warteraum.
  const tuer = state?.status === 'knocking' ? t('knock.waiting') : state?.status === 'knockDenied' ? t('knock.denied') : state?.status === 'knockTimeout' ? t('knock.timeout') : null;

  const runde: TurmRunde | null = ziel
    ? {
        code: ziel.code,
        see,
        status: session ? 'spiel' : state?.status === 'open' && room ? 'lobby' : 'verbinden',
        namen: session ? session.config.seats.map((s) => s.name) : fremd ? [] : (room?.members.filter((m) => m.connected).map((m) => m.name) ?? []),
        leitung,
        ich: session?.yourSeat ?? null,
        sitzung,
        meldung: tuer ?? (fremd ? 'Unter diesem Code läuft kein Turmbau.' : (state?.error ?? null)),
        anklopfende: leitung ? (room?.knocks?.map((k) => ({ id: k.id, name: `${k.avatar} ${k.name}` })) ?? []) : [],
        einlassen: (id, ok) => connection?.send({ type: 'answerKnock', id, ok }),
        start: () => connection?.send({ type: 'start' }),
        nochmal: () => connection?.send({ type: 'toLobby' }),
      }
    : null;

  return {
    runde,
    klassenstadt: Boolean(stadtRoom?.klassenstadt),
    lehrkraft,
    klassenrunde: offen(TURM_TISCH),
    seeKlassenrunde: offen(SEE_TISCH),
    async eroeffnen(wahl, gemeinsam, klasse) {
      const tisch = gemeinsam.art === 'lake' ? SEE_TISCH : TURM_TISCH;
      try {
        // Die Klasse (bzw. die eigene Party) kommt ohne Anklopfen hinein.
        const classCode = klasse && stadtRoom ? await klasseDerStadt(stadtRoom.code).catch(() => null) : null;
        const code = await createRoom({ isPublic: false, ...(klasse ? { classTable: true } : {}), ...(classCode ? { classCode } : {}), ...party.roomOption() });
        if (klasse) stadt?.send({ type: 'tableRound', ort: tisch, code, gameId: SPIEL });
        setZiel({ code, klasse, tisch, see: gemeinsam.art === 'lake', auftrag: { optionen: turmOptionen(wahl, gemeinsam), plaetze: turmPlaetze(gemeinsam.art) } });
        return null;
      } catch (e) {
        return t(onlineErrorKey(e));
      }
    },
    async beitreten(code) {
      try {
        if (!(await roomExists(code))) return 'Diesen Code gibt es nicht (mehr).';
      } catch (e) {
        return t(onlineErrorKey(e));
      }
      setZiel({ code, klasse: false, tisch: TURM_TISCH, see: false });
      return null;
    },
    verlassen,
    codeEingabe: (onCode) => <ConsoleEmojiKeypad onComplete={onCode} />,
  };
}
