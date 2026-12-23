import { useCallback, useEffect, useState } from 'react';
import { classAct } from './classes';
import { classTables } from './klassendorf';
import { klasseDerStadt } from './klassenstadt';
import { roomGame } from './online';
import { pollWhileVisible } from './pollVisible';
import type { WartenderTisch } from './stadtTische';

/*
 * Klassenstadt und Klassenseite zeigen dieselben Tische: Die Stadt liest die Liste der Klasse (nur Mitglieder bekommen sie)
 * und meldet dort auch die Tische, die in der Stadt eröffnet werden. Alles über die bestehende Klassen-Anfrage.
 */

const INTERVALL_MS = 30_000;

export function useKlassenTische(stadtCode: string | undefined, active: boolean) {
  const [tische, setTische] = useState<readonly WartenderTisch[]>([]);
  useEffect(() => {
    setTische([]);
    if (!active || !stadtCode) return;
    let alive = true;
    // Verschwundene Tische nicht wieder erfragen: Fehlgriffe zählen beim Server gegen das Durchprobieren.
    const weg = new Set<string>();
    const laden = async () => {
      const klasse = await klasseDerStadt(stadtCode);
      if (!klasse) return;
      const reply = await classAct(klasse, 'view');
      if (!reply.ok) return;
      const found: WartenderTisch[] = [];
      for (const entry of classTables(reply.view)) {
        if (weg.has(entry.code)) continue;
        const info = await roomGame(entry.code).catch(() => null);
        if (info && !info.exists) weg.add(entry.code);
        else if (info?.gameId) found.push({ code: entry.code, gameId: info.gameId, createdAt: entry.at });
      }
      if (alive) setTische(found);
    };
    void laden();
    const stop = pollWhileVisible(() => void laden(), INTERVALL_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [active, stadtCode]);
  /** Einen in der Stadt eröffneten Tisch auch auf der Klassenseite zeigen. */
  const melden = useCallback(
    async (room: string) => {
      const klasse = stadtCode ? await klasseDerStadt(stadtCode) : null;
      if (klasse) await classAct(klasse, 'announceRoom', { room });
    },
    [stadtCode],
  );
  return { tische, melden };
}
