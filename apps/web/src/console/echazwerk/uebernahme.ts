/*
 * Alte Echazwerk-Stände in den Werkort der offenen Welt übernehmen. Die alten Plätze werden hier nur gelesen: Sie bleiben, wie
 * sie sind, und laufen für sich weiter. Noch an keiner Oberfläche angeschlossen (Masterplan D4).
 */
import { adoptFactory, type AdoptResult, type Worksite } from '@brett-und-blatt/werkort';
import type { SiteSpec } from '@brett-und-blatt/fabrik';
import { PLAETZE, type Platz } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { DATENBANK, inhaltVon, ladeStand, type PlatzInhalt } from './speicher';
import { Stufe } from './stufe';
import { ENINGEN, SPEC, stufenSpec } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

export type AlterPlatz = Exclude<Platz, 'gross'>;

export interface AlterStand extends PlatzInhalt {
  platz: AlterPlatz;
  /** Erreichte Spielstufe, `null` in der freien Fabrik. */
  stufe: number | null;
}

/** Liest einen Platz, ohne für einen nie benutzten eine Datenbank anzulegen. */
async function lies(platz: AlterPlatz): Promise<Record<string, string> | null> {
  const name = DATENBANK[platz];
  if (typeof indexedDB.databases === 'function' && !(await indexedDB.databases()).some((d) => d.name === name)) return null;
  return ladeStand(name);
}

/** Alle alten Plätze, auf denen etwas steht. Was sich nicht lesen lässt, fehlt in der Liste. */
export async function alteStaende(): Promise<AlterStand[]> {
  const staende: AlterStand[] = [];
  for (const platz of [...PLAETZE, 'stufe'] as const) {
    try {
      const stand = await lies(platz);
      const inhalt = inhaltVon(stand);
      if (inhalt && inhalt.haeuser > 0) staende.push({ platz, ...inhalt, stufe: platz === 'stufe' ? Stufe.epocheIn(stand!.stufe) : null });
    } catch {
      // Der Platz bleibt liegen.
    }
  }
  return staende;
}

/** Die Werkorte mit den Regeln, unter denen der alte Stand gebaut wurde. */
export function regelnFuer(platz: AlterPlatz, stufe: string | undefined): readonly SiteSpec[] {
  if (platz !== 'stufe') return [SPEC];
  const nummer = Stufe.epocheIn(stufe);
  return [stufenSpec(nummer), stufenSpec(nummer, ENINGEN)];
}

/** Legt eine Kopie des Platzes in den Werkort. `leer`: Dort steht nichts. */
export async function uebernimm(worksite: Worksite, platz: AlterPlatz, jetzt: number): Promise<AdoptResult | { ok: false; reason: 'leer' }> {
  const stand = await lies(platz);
  if (!stand) return { ok: false, reason: 'leer' };
  return adoptFactory(worksite, platz, stand, regelnFuer(platz, stand.stufe), jetzt);
}
