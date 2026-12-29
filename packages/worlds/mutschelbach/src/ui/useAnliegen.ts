/** Aufträge der Leute beim Graben: was offen ist, woran man gerade steht und wie weit es ist. */
import type { JobState } from '@brett-und-blatt/anliegen';
import type { JobSite } from '@brett-und-blatt/graben';
import { useEffect, useMemo, useRef, useState } from 'react';
import { jobEntries, jobNear, jobsOpen } from '../anliegenBau';
import type { DigBinding } from '../graben';
import type { KartenEintrag } from '../karte/namen';

/** So oft wird nachgesehen, ob sich am Platz etwas getan hat. */
const EVERY_MS = 500;
/** Erst redet Mats zu Ende. */
const AFTER_GUIDE_MS = 15_000;

export interface AnliegenLage { site: JobSite; state: JobState }

export interface Anliegen {
  offen: readonly JobSite[];
  geschafft: number;
  /** Der offene Auftrag, an dem man steht. */
  nah: AnliegenLage | null;
  eintraege: readonly KartenEintrag[];
}

const KEINE: readonly KartenEintrag[] = [];

/** Zählt mit, sobald sich am Werkort etwas ändert, höchstens zweimal je Sekunde; auch Rutschen und Wachsen. */
export function useChanges(work: DigBinding['work'] | undefined): number {
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    if (!work) return undefined;
    const look = () => setChanges(work.changes);
    look();
    const timer = window.setInterval(look, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [work]);
  return changes;
}

/** `feet`: wo die Figur zu Fuß steht, sonst `null`. */
export function useAnliegen(graben: DigBinding | undefined, feet: readonly [number, number] | null, melde: (text: string) => void): Anliegen {
  const work = graben?.work;
  const changes = useChanges(work);
  const da = work !== undefined && jobsOpen(work);
  const { offen, geschafft } = useMemo(() => {
    const alle = da ? work.jobSites : [];
    const fehlt = alle.filter(({ job }) => !work!.jobRecord(job.id)?.done);
    return { offen: fehlt, geschafft: alle.length - fehlt.length };
  }, [work, da, changes, graben?.bag]);
  const site = feet && jobNear(offen, { x: feet[0], z: feet[1] });
  const nah = useMemo(() => (work && site ? { site, state: work.checkSite(site) } : null), [work, site, changes, graben?.bag]);
  const eintraege = useMemo(() => (da ? jobEntries(work) : KEINE), [work, da, geschafft]);

  // Nur wer gerade fertig wurde, hört davon; wer später wiederkommt, weiß es schon.
  const vorher = useRef<{ work: typeof work; da: boolean } | null>(null);
  const meldeRef = useRef(melde);
  meldeRef.current = melde;
  useEffect(() => {
    const neu = da && vorher.current?.work === work && !vorher.current.da;
    vorher.current = { work, da };
    if (!neu) return undefined;
    const timer = window.setTimeout(() => meldeRef.current('Die Leute brauchen deine Hilfe! Wo sie warten, zeigen die Karte und deine Werkstatt.'), AFTER_GUIDE_MS);
    return () => window.clearTimeout(timer);
  }, [work, da]);

  return { offen, geschafft, nah, eintraege };
}
