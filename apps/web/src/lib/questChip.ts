import type { QuestChipData } from '@brett-und-blatt/hud/light';
import { useMemo } from 'react';
import { questWorldId } from '../console/quests/questBook';
import { passBook } from './passes';
import { useQuestEntries, type QuestEntry } from './questSources';
import { useQuests } from './questStore';

/*
 * Questanzeige der Welten (G5 #1970): Aus den Quests dieses Passes sucht die Web-App die, die in der Welt `worldId` gezählt
 * wird, und reicht sie dem HUD als `QuestChipData`. Die Welt und das HUD kennen kein Quest-Paket; hier entsteht nichts Neues,
 * es werden nur der vorhandene Stand und die vorhandenen Texte gelesen (keine neue Datenerhebung, kein Serververkehr).
 */

/** Wie viele Ziele schon begonnen sind (0 bis 1): bevorzugt wird, was das Kind schon angefangen hat. */
function started(entry: QuestEntry): number {
  const n = entry.view.goals.reduce((sum, g) => sum + g.n, 0);
  const target = entry.view.goals.reduce((sum, g) => sum + g.target, 0);
  return n > 0 && n < target ? n / target : 0;
}

/**
 * Die Quest dieser Welt für den Chip: eine offene Quest mit Ziel in dieser Welt, zuerst die schon begonnene, sonst die erste in
 * der Reihenfolge des Quest-Buchs. `null`, wenn es keine gibt (die Welt zeigt dann ihre eigene Anzeige bzw. nichts).
 */
export function questChipFor(worldId: string, entries: readonly QuestEntry[]): QuestChipData | null {
  const open = entries.filter((e) => e.view.status === 'open' && questWorldId(e.def) === worldId);
  const first = open.reduce<QuestEntry | null>((best, e) => (best === null || started(e) > started(best) ? e : best), null);
  if (!first) return null;
  return {
    id: first.def.id,
    title: first.def.title,
    ...(first.def.giver ? { giver: first.def.giver } : {}),
    ...(first.def.binding ? { binding: first.def.binding.label } : {}),
    goals: first.view.goals.map((g) => ({ id: g.id, text: g.text, n: g.n, target: g.target })),
    ...(open.length > 1 ? { more: open.length - 1 } : {}),
  };
}

/**
 * Hook für die Welt: `undefined`, wenn der Pass keine Quests zählt (Gast) oder das Quest-Buch ausgeblendet ist – dann zeigt die
 * Welt ihre eigene Anzeige –, sonst die aktive Quest oder `null`.
 */
export function useWorldQuestChip(worldId: string): QuestChipData | null | undefined {
  const state = useQuests();
  const entries = useQuestEntries();
  const guest = passBook.activeIsGuest();
  return useMemo(() => {
    if (guest || state.hidden === true) return undefined;
    return questChipFor(worldId, entries);
  }, [worldId, entries, guest, state.hidden]);
}
