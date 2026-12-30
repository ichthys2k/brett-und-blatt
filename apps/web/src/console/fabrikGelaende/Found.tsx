/* Einen Bauplatz anlegen (#2577, „Fabrik überall“): zeigt vorher, was der Ort hergibt, oder warum es hier nicht geht. */
import { WARES } from '@brett-und-blatt/fabrik';
import { AREA_SIDE, areaAt } from '@brett-und-blatt/fabrik-gelaende/area';
import { MAX_PLOTS, type FoundMove } from '@brett-und-blatt/fabrik-gelaende/plots';
import { foundingMove } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { offenerAuftragIn } from '@brett-und-blatt/world-mutschelbach/fremdbauten';
import { KnsButton, KnsDialog, KnsEmpty, KnsInfoRow } from '@brett-und-blatt/ui';
import { useMemo } from 'react';
import { num } from '../abbauProbe/measure';

export interface Tile {
  tx: number;
  tz: number;
}

/** Nummer des Platzes auf dieser Kachel. */
export const plotAt = (works: Works, { tx, tz }: Tile): number => Math.max(0, works.hills.findIndex(({ area }) => area.plot?.tx === tx && area.plot.tz === tz));

export type Offer = { move: FoundMove; name: string; soil: string; water: string; keep: boolean; quest: string | undefined } | { reason: string };

/** Was ein Platz auf dieser Kachel hergäbe, in Worten. */
export function offerAt(works: Works, { tx, tz }: Tile, group: boolean): Offer {
  const move = foundingMove(works, tx, tz, group);
  if (typeof move === 'string') return { reason: move };
  const area = areaAt(tx, tz);
  if (!area.buildable || area.existing !== null) return { reason: 'Hier geht es nicht.' };
  const goods = [
    ...area.unlimited.map((ware) => `${WARES[ware]!.name} (geht nie aus)`),
    ...area.deposits.map((d) => `${WARES[d.ware]!.name} (${num(d.amount)})`),
  ];
  return {
    move, name: move.word, keep: move.keep,
    quest: offenerAuftragIn({ x0: area.corner.x, z0: area.corner.z, x1: area.corner.x + AREA_SIDE, z1: area.corner.z + AREA_SIDE })?.titel,
    soil: goods.length > 0 ? goods.join(', ') : 'nichts Besonderes',
    water: area.water.length > 0 ? 'ja, für Wasserräder' : 'nein',
  };
}

export function FoundDialog({ works, tile, group, onFound, onClose }: {
  works: Works; tile: Tile;
  /** Bauen hier alle aus einer Gruppe? */
  group: boolean;
  onFound: (move: FoundMove) => void; onClose: () => void;
}) {
  const count = works.hills.length - 2;
  const { tx, tz } = tile;
  const offer = useMemo(() => offerAt(works, { tx, tz }, group), [works, tx, tz, group, count]);
  if ('reason' in offer) {
    return (
      <KnsDialog title="Hier geht kein Bauplatz" size="s" onClose={onClose} actions={<KnsButton variant="primary" data-bub-autofocus="" onClick={onClose}>Verstanden</KnsButton>}>
        <KnsEmpty title="Such eine andere Stelle" text={offer.reason} />
      </KnsDialog>
    );
  }
  return (
    <KnsDialog
      title={`Bauplatz anlegen: ${offer.name}`} size="s" onClose={onClose} data-testid="bauplatz-neu"
      actions={<KnsButton variant="primary" data-bub-autofocus="" onClick={() => onFound(offer.move)}>Bauplatz anlegen</KnsButton>}
    >
      <KnsInfoRow label="Im Boden" value={offer.soil} />
      <KnsInfoRow label="Fluss oder See" value={offer.water} />
      <KnsInfoRow label={group ? 'Plätze eurer Gruppe' : 'Eigene Plätze'} value={`${count} von ${MAX_PLOTS}`} />
      {offer.quest && <p className="hfa-neu-text">Hier wartet noch der Auftrag „{offer.quest}“. Baust du darauf, zieht er ein Stück weiter.</p>}
      <p className="hfa-neu-text">
        {offer.keep ? 'An dieser Stelle graben Leute von Hand. Bauen geht, aber die Fabrik verändert den Boden nicht. ' : ''}
        Holz, Korn und Brunnenwasser gibt es überall. {group ? 'Alle in deiner Gruppe können hier mitbauen.' : ''} Ein Bauplatz lässt sich nicht wieder entfernen.
      </p>
    </KnsDialog>
  );
}

/** Alle Plätze zum Hinspringen, dazu ein neuer. */
export function PlacesDialog({ works, active, onGo, onNew, onClose }: {
  works: Works; active: number; onGo: (area: number) => void; onNew: () => void; onClose: () => void;
}) {
  return (
    <KnsDialog title="Bauplätze" size="s" onClose={onClose} actions={<KnsButton onClick={onNew}>Neuer Bauplatz</KnsButton>}>
      <div className="hfa-plaetze">
        {works.hills.map(({ area, site }, i) => (
          <KnsButton key={area.name} variant={i === active ? 'primary' : undefined} data-bub-autofocus={i === active ? '' : undefined} onClick={() => onGo(i)}>
            {area.name} · {site.buildings.size === 0 ? 'noch leer' : site.buildings.size === 1 ? '1 Haus' : `${site.buildings.size} Häuser`}
          </KnsButton>
        ))}
      </div>
    </KnsDialog>
  );
}
