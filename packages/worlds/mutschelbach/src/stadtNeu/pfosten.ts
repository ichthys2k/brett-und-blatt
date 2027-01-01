/*
 * Die Wegweiser der alten Tore stünden in der neuen Stadt mitten in den Vierteln: Sie ziehen an die neuen Tore um
 * (`stadt=neu`). Gleiche Kennung und gleiche Ziele, Pfeile und Entfernungen werden neu gerechnet. Rein.
 */
import { mitBlockern, type Welt } from '../welt';
import { baueWegweiser, PFOSTEN } from '../wegweiser';

/** Neuer Wunschort je Pfosten, jeweils innen vor dem Tor. */
export const TOR_PFOSTEN: Readonly<Record<string, readonly [number, number]>> = { nordtor: [-3, -104], suedtor: [1.5, 106], gartentor: [104, -11] };

const IDS = Object.keys(TOR_PFOSTEN);
/** Pfosten in der Stadt, die stehen bleiben; ihre Bretter rechnen auf der neuen Stadt neu. */
const INNEN = ['markt', 'nord', 'sued', 'ost', 'west'];

const standVon = (welt: Welt, id: string) => welt.wegweiser?.find((s) => s.id === `pfosten-${id}-0`)?.boden;

/** Nimmt Pfosten samt Brettern und Hindernis weg. */
function ohnePfosten(welt: Welt, ids: readonly string[]): Welt {
  if (!welt.wegweiser) return welt;
  const alt = ids.flatMap((id) => (standVon(welt, id) ? [standVon(welt, id)!] : []));
  const wegweiser = welt.wegweiser.filter((s) => !ids.some((id) => s.id.startsWith(`pfosten-${id}-`) || s.id.startsWith(`wegweiser-${id}-`)));
  const blocker = welt.blocker.filter((q) => !(q.from === 'wegweiser' && alt.some(([x, z]) => Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z) < 0.3)));
  return { ...mitBlockern(welt, blocker), wegweiser };
}

/** Nimmt die Pfosten an den alten Toren weg: Die Häuserzeilen weichen ihnen nicht. */
export const ohneTorPfosten = (welt: Welt): Welt => ohnePfosten(welt, IDS);

/**
 * Stellt die Pfosten an den neuen Toren auf und rechnet die Bretter der inneren Pfosten an ihrem Platz neu (Pfeile und
 * Fußwege durch die Häuserzeilen); `welt` ist die fertige neue Stadt.
 */
export function mitTorPfosten(welt: Welt): Welt {
  if (!welt.wegweiser) return welt;
  const wunsch = PFOSTEN.flatMap((p) => {
    const stand = IDS.includes(p.id) ? TOR_PFOSTEN[p.id] : INNEN.includes(p.id) ? standVon(welt, p.id) : undefined;
    return stand ? [{ ...p, x: stand[0], z: stand[1] }] : [];
  });
  const frei = ohnePfosten(welt, INNEN);
  const neu = baueWegweiser(frei, (x, z) => frei.relief.y(x, z), wunsch);
  return { ...mitBlockern(frei, [...frei.blocker, ...neu.blocker]), wegweiser: [...frei.wegweiser!, ...neu.schilder] };
}
