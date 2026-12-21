import type { TeamId } from './map';

/*
 * Aufstellung einer Runde: Wer spielt in welchem Team, womit füllt der Rest auf. Verteilt wird nach Beitrittsreihenfolge
 * (nie nach Können); wer wechseln will, sagt es dem Host, der auf ausgeglichene Teams achtet.
 */

export type BotLevel = 'leicht' | 'mittel' | 'schwer';
export const BOT_LEVELS: readonly BotLevel[] = ['leicht', 'mittel', 'schwer'];
export const BOT_LEVEL_NAMES: Readonly<Record<BotLevel, string>> = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };

export interface RosterEntry {
  /** Mitglieds-Kennung im Raum, im Einzelspiel `ich`. */
  id: string;
  name: string;
  team: 1 | 2;
  /** Wahl des Spiels, z. B. die Heldin; leer = noch keine. */
  pick: string;
}

export const LOCAL_ID = 'ich';

const count = (roster: readonly RosterEntry[], team: TeamId): number => roster.filter((r) => r.team === team).length;

/** Gleicht die Aufstellung mit den Anwesenden ab: Weggegangene fallen heraus, Neue gehen ins kleinere Team. */
export function syncRoster(roster: readonly RosterEntry[], present: readonly { id: string; name: string }[], perTeam: number): RosterEntry[] {
  const out: RosterEntry[] = [];
  for (const r of roster) {
    const p = present.find((m) => m.id === r.id);
    if (p) out.push({ ...r, name: p.name });
  }
  for (const p of present) {
    if (out.some((r) => r.id === p.id)) continue;
    const a = count(out, 1);
    const b = count(out, 2);
    const team = a <= b ? 1 : 2;
    if (count(out, team) >= perTeam) continue;
    out.push({ id: p.id, name: p.name, team, pick: '' });
  }
  return out;
}

/** Teamwechsel auf Wunsch, wenn im anderen Team Platz ist. */
export function moveToTeam(roster: readonly RosterEntry[], id: string, team: 1 | 2, perTeam: number): RosterEntry[] {
  const me = roster.find((r) => r.id === id);
  if (!me || me.team === team || count(roster, team) >= perTeam) return [...roster];
  return roster.map((r) => (r.id === id ? { ...r, team, pick: '' } : r));
}

export function sameRoster(a: readonly RosterEntry[], b: readonly RosterEntry[]): boolean {
  return a.length === b.length && a.every((r, i) => r.id === b[i]!.id && r.name === b[i]!.name && r.team === b[i]!.team && r.pick === b[i]!.pick);
}
