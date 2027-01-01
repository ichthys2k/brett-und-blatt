/*
 * Die Wegweiser der alten Tore stünden in der neuen Stadt mitten in den Vierteln: Sie ziehen an die neuen Tore um
 * (`stadt=neu`). Gleiche Kennung und gleiche Ziele, Pfeile und Entfernungen werden neu gerechnet. Rein.
 */
import { mitBlockern, type Welt } from '../welt';
import { baueWegweiser, PFOSTEN } from '../wegweiser';

/** Neuer Wunschort je Pfosten, jeweils innen vor dem Tor. */
export const TOR_PFOSTEN: Readonly<Record<string, readonly [number, number]>> = { nordtor: [-3, -104], suedtor: [1.5, 106], gartentor: [104, -11] };

const IDS = Object.keys(TOR_PFOSTEN);

/** Nimmt die Pfosten an den alten Toren weg, samt Brettern und Hindernis: Die Häuserzeilen weichen ihnen nicht. */
export function ohneTorPfosten(welt: Welt): Welt {
  if (!welt.wegweiser) return welt;
  const alt = welt.wegweiser.filter((s) => IDS.some((id) => s.id === `pfosten-${id}-0`)).map((s) => s.boden!);
  const wegweiser = welt.wegweiser.filter((s) => !IDS.some((id) => s.id.startsWith(`pfosten-${id}-`) || s.id.startsWith(`wegweiser-${id}-`)));
  const blocker = welt.blocker.filter((q) => !(q.from === 'wegweiser' && alt.some(([x, z]) => Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z) < 0.3)));
  return { ...mitBlockern(welt, blocker), wegweiser };
}

/** Stellt die Pfosten an den neuen Toren auf; `welt` ist die fertige neue Stadt. */
export function mitTorPfosten(welt: Welt): Welt {
  if (!welt.wegweiser) return welt;
  const neu = baueWegweiser(
    welt,
    (x, z) => welt.relief.y(x, z),
    PFOSTEN.filter((p) => IDS.includes(p.id)).map((p) => ({ ...p, x: TOR_PFOSTEN[p.id]![0], z: TOR_PFOSTEN[p.id]![1] })),
  );
  return { ...mitBlockern(welt, [...welt.blocker, ...neu.blocker]), wegweiser: [...welt.wegweiser, ...neu.schilder] };
}
