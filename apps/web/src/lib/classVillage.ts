import { classAct, loadClasses } from './classes';

/**
 * Klassen-Dorf (#1749): Summe der Dorf-Werte der Klassenkarten für die Klasse, deren
 * Klassenraum gerade offen ist. Nur Summen (Stempel, Einwohner), nie Werte einzelner Kinder.
 */
export async function classVillageTotals(roomCode: string): Promise<{ stamps: number; residents: number } | null> {
  for (const known of loadClasses()) {
    try {
      const reply = await classAct(known.code, 'view');
      if (!reply.ok) continue;
      const view = reply.view;
      if (!view.rooms?.some((r) => r.code === roomCode)) continue;
      let stamps = 0;
      let residents = 0;
      for (const m of view.members ?? []) {
        const v = m.card?.village;
        if (!v) continue;
        stamps += Number(v.stamps) || 0;
        residents += Number(v.residents) || 0;
      }
      return { stamps, residents };
    } catch {
      /* nächste Klasse */
    }
  }
  return null;
}
