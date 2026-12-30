/** Lob beim Bauen und Graben: merkt, wann ein Teilziel neu geschafft ist. Was beim Ankommen schon erfüllt war, zählt nicht. */
import { needText } from '@brett-und-blatt/anliegen';
import { deedHint, type Deed, type Goal } from '@brett-und-blatt/graben';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnliegenLage } from './useAnliegen';

export interface Lob { id: number; title: string; text?: string }

const ZEIGEN_MS = 3500;

export function useTeilziele(nah: AnliegenLage | null, ziel: Goal | null, klang: () => void): { lob: Lob | null; taten: (deeds: readonly Deed[]) => void } {
  const [lob, setLob] = useState<Lob | null>(null);
  const nummer = useRef(0);
  const klangRef = useRef(klang);
  klangRef.current = klang;
  const loben = useCallback((title: string, text?: string) => {
    klangRef.current();
    setLob({ id: ++nummer.current, title, ...(text ? { text } : {}) });
  }, []);
  useEffect(() => {
    if (!lob) return undefined;
    const timer = window.setTimeout(() => setLob(null), ZEIGEN_MS);
    return () => window.clearTimeout(timer);
  }, [lob]);

  // Je Gruppe (ein Auftrag, ein Werkzeugziel), was schon erfüllt war: So wird nichts zweimal gelobt, auch wenn es kurz wieder fehlt.
  const gemerkt = useRef(new Map<string, Set<string>>());
  const neu = useCallback((gruppe: string, erfuellt: readonly string[]): string[] => {
    const alt = gemerkt.current.get(gruppe);
    if (!alt) {
      gemerkt.current.set(gruppe, new Set(erfuellt));
      return [];
    }
    const frisch = erfuellt.filter((key) => !alt.has(key));
    frisch.forEach((key) => alt.add(key));
    return frisch;
  }, []);

  // Waren meldet schon das Abgeben selbst.
  const fertig = nah ? nah.state.needs.flatMap((n, i) => (n.done && n.need.kind !== 'goods' ? [String(i)] : [])) : [];
  useEffect(() => {
    if (!nah) return;
    for (const key of neu(`auftrag:${nah.site.job.id}`, fertig)) loben('Teilziel geschafft!', needText(nah.state.needs[Number(key)]!.need));
  }, [nah?.site.job.id, fertig.join(), neu, loben]);

  const gruppe = ziel?.step.split(':')[0];
  const voll = ziel?.lines.filter((l) => l.have >= l.need).map((l) => l.label) ?? [];
  useEffect(() => {
    if (!ziel) return;
    for (const label of neu(`ziel:${gruppe}`, voll)) loben(`${label}: genug gesammelt!`, ziel.title);
  }, [gruppe, voll.join(), neu, loben]);

  const taten = useCallback((deeds: readonly Deed[]) => {
    for (const deed of deeds) {
      if (deed.kind === 'helped') loben('Auftrag geschafft!', deed.title);
      else if (deed.kind === 'crafted' || deed.kind === 'built') loben('Super gemacht!', deedHint(deed) ?? undefined);
      else if (deed.kind === 'brought') loben('Prima, abgegeben!', deedHint(deed) ?? undefined);
    }
  }, [loben]);

  return { lob, taten };
}
