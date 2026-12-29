/** Öffnet den gemeinsamen Berg, dem die Figur nahe ist, und bucht in den Beutel, was der Server gutschreibt. */
import { TILE_M } from '@brett-und-blatt/gelaende';
import type { DigWork, WorkPlace } from '@brett-und-blatt/graben';
import { SHARED_MINES, SHARED_MINE_REGIONS } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFeature } from '../../lib/features';
import { MineLink, type MineLinkState } from '../../lib/mineLink';
import { MINE_IDS, forgetMines } from '../../lib/minePurge';
import { dropMineOwner, mineOwner, mineOwnerHere } from '../../lib/worksiteStore';

/** Ab dieser Entfernung vom Gebiet wird verbunden, etwas weiter weg wieder getrennt (Meter). */
const OPEN_M = 200;
const CLOSE_M = 300;
/** So weit außerhalb gilt noch die Bedienung zum Graben. */
const AROUND_M = 3;
/** Wer allein unterwegs ist, wird nicht verbunden: Der Hinweis kommt erst am Berg selbst und geht kurz danach. */
const ALONE_M = { open: AROUND_M, close: 20 } as const;

const NOTES: Partial<Record<MineLinkState, string>> = {
  lost: 'Der Berg ist gerade nicht erreichbar. Ich versuche es weiter.',
  outdated: 'Es gibt eine neue Fassung. Lade die Seite neu, dann kannst du hier graben.',
};

function away(n: number, x: number, z: number): number {
  const r = SHARED_MINE_REGIONS[n]!;
  const over = (v: number, from: number, size: number) => Math.max(from * TILE_M - v, v - (from + size) * TILE_M, 0);
  return Math.hypot(over(x, r.tx, r.tw), over(z, r.tz, r.th));
}

export interface Mines {
  /** Steht die Figur an einem offenen Berg? Einmal je Bild gefragt. */
  near(x: number, z: number): boolean;
  note: string | undefined;
  /** Kennung des nächsten Bergs. */
  here: string | null;
}

/** Löscht die Konten dieses Passes beim Server; danach beginnt er dort neu. */
export function forgetMineAccounts(): void {
  const owner = mineOwnerHere();
  if (!owner) return;
  void forgetMines(owner, MINE_IDS);
  dropMineOwner();
}

/** `on`: Hier sind andere dabei. Allein gräbt am Berg niemand, sonst sähe man Löcher ohne die, die sie graben. `refresh`: Der Beutel hat sich ohne Tat geändert. */
export function useMines(on: boolean, work: DigWork | null, place: WorkPlace | null, saves: boolean, refresh: () => void): Mines {
  const allowed = useFeature('abbauberge');
  const [at, setAt] = useState<number | null>(null);
  const [state, setState] = useState<MineLinkState>('connecting');
  const current = useRef<number | null>(null);
  /** Je Berg eine Verbindung für die ganze Zeit: Ihre Fassungen zählen weiter, sonst bliebe altes Gelände stehen. */
  const links = useRef(new Map<number, MineLink>());
  const latest = useRef({ work, refresh });
  latest.current = { work, refresh };

  useEffect(() => {
    const owner = on && allowed && saves && work && place && at !== null ? mineOwner() : null;
    if (!work || !place || at === null || !owner) return undefined;
    let link = links.current.get(at);
    if (!link) {
      link = new MineLink(SHARED_MINES[at]!.id, place.base, {
        onState: setState,
        onNews({ account, refused }) {
          const now = latest.current;
          if (account) now.work?.credit(account);
          if (refused === 'ground' || refused === 'bounds') now.work?.refused('floor');
          else if (refused === 'full') now.work?.refused('offline');
          now.refresh();
        },
      });
      links.current.set(at, link);
    }
    work.share(link.pit);
    link.open(owner);
    return () => {
      link.close();
      work.share(null);
    };
  }, [on, allowed, saves, work, place, at]);

  const near = useCallback((x: number, z: number) => {
    let next = current.current;
    if (next !== null && away(next, x, z) > (on ? CLOSE_M : ALONE_M.close)) next = null;
    next ??= SHARED_MINES.map((_, n) => n).find((n) => away(n, x, z) < (on ? OPEN_M : ALONE_M.open)) ?? null;
    if (next !== current.current) {
      current.current = next;
      setAt(next);
    }
    return on && next !== null && (links.current.get(next)?.mine.ready ?? false) && away(next, x, z) < AROUND_M;
  }, [on]);
  const note = at === null ? undefined : !allowed ? (on ? 'Dieser Berg ist noch nicht freigegeben.' : undefined) : !on ? 'Hier graben alle zusammen. Im Menü kommst du dazu, dein Beutel kommt mit.' : NOTES[state];
  return { near, note, here: at === null ? null : SHARED_MINES[at]!.id };
}
