/*
 * Ein Werkort, an dem Graben und Fabrik zugleich schreiben (#2577, D5). Beide halten ihren Teil im Speicher und sichern für sich;
 * hier wird daraus ein Stand: eine Ablage, eine Fenstersperre, jeder Teil ändert nur, was ihm gehört.
 *
 * Der Fabrik gehören `albtrauf` und die Gebiete `fabrik-…`, dem Graben alles Übrige. Übernommene Fabriken fasst keiner an.
 */
import { TERRAIN_PLANT } from '@brett-und-blatt/fabrik';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { changedEntries, createWorksite, loadWorksite, saveWorksite, type Pit, type Worksite } from '@brett-und-blatt/werkort';
import { lockAlone } from './windowLock';
import { WorksiteStore, type LoadOutcome, type SaveOutcome } from './worksiteStore';

/** Woher ein Stand kommt und wohin er geht: dieses Gerät oder eine Gruppe. */
export interface WorksiteBackend {
  load(): Promise<LoadOutcome>;
  save(worksite: Worksite): Promise<SaveOutcome>;
  /** Schreibt, was noch aussteht; danach kommt nichts mehr. */
  close?(): Promise<void>;
}

/** Zugang zu einem Stand für die Dauer eines Besuchs. */
export interface WorksitePort extends Omit<WorksiteBackend, 'close'> {
  /** Nur dieses Fenster hat den Stand offen; sonst darf niemand sichern. */
  readonly alone: boolean;
  /** Erst aufrufen, wenn alles Eigene gesichert ist. */
  release(): void;
}

export const deviceStore = (id: string, world: WorldVersions): WorksiteStore =>
  new WorksiteStore(id, { save: saveWorksite, load: (saved) => loadWorksite(saved, world), changes: changedEntries });

/** Ein Stand, den nur einer schreibt: die Proben. */
export async function openOwn(lock: string, id: string, world: WorldVersions, gone: AbortSignal): Promise<WorksitePort> {
  const release = await lockAlone(lock, gone);
  const store = deviceStore(id, world);
  return { alone: release !== null, load: () => store.load(), save: (worksite) => store.save(worksite), release: () => release?.() };
}

export type WorksitePart = 'dig' | 'factory';

const ofFactory = (pit: Pit): boolean => pit.region.id.startsWith('fabrik-');

/** Was ein Teil zu sehen bekommt. Der Fabrik fehlt nichts: Sie prüft, ob ihr Platz frei ist. */
export function partOf(worksite: Worksite, part: WorksitePart): Worksite | null {
  if (part === 'factory') return worksite;
  const pits = worksite.pits.filter((pit) => !ofFactory(pit));
  // Bisher steht hier nur die Fabrik: Das Graben beginnt neu.
  return pits.length === 0 ? null : { ...worksite, pits, plants: [] };
}

/** Trägt den Teil in den Stand ein; alles andere bleibt, wie es zuletzt war. */
export function withPart(whole: Worksite, part: WorksitePart, mine: Worksite): Worksite {
  const dug = (part === 'dig' ? mine : whole).pits.filter((pit) => !ofFactory(pit));
  const built = (part === 'factory' ? mine : whole).pits.filter(ofFactory);
  const pits = [...dug, ...built];
  if (part === 'dig') return { ...mine, id: whole.id, pits, plants: whole.plants };
  const plant = mine.plants.filter((p) => p.id === TERRAIN_PLANT);
  return { ...whole, pits, plants: [...whole.plants.filter((p) => p.id !== TERRAIN_PLANT), ...plant] };
}

class Hub {
  private loading: Promise<LoadOutcome> | null = null;
  private latest: Worksite;
  private last: Promise<unknown> = Promise.resolve();
  private users = 0;

  constructor(readonly alone: boolean, private readonly backend: WorksiteBackend, id: string, private readonly free: () => void) {
    this.latest = createWorksite(id);
  }

  port(part: WorksitePart): WorksitePort {
    this.users += 1;
    let open = true;
    return {
      alone: this.alone,
      load: async () => {
        const read = await (this.loading ??= this.backend.load().then((r) => {
          if (r.ok && r.worksite) this.latest = r.worksite;
          return r;
        }));
        return read.ok ? { ok: true, worksite: partOf(this.latest, part) } : read;
      },
      save: (worksite) => {
        this.latest = withPart(this.latest, part, worksite);
        const written = this.backend.save(this.latest);
        this.last = Promise.allSettled([this.last, written]);
        return written;
      },
      release: () => {
        if (!open) return;
        open = false;
        this.users -= 1;
        if (this.users > 0) return;
        hubs.delete(this.latest.id);
        void this.last.then(() => this.backend.close?.()).catch(() => undefined).then(this.free);
      },
    };
  }
}

const hubs = new Map<string, Promise<Hub>>();

/** Öffnet den Stand `id` für einen Teil; wer ihn als Zweiter öffnet, bekommt denselben. Freigegeben wird er mit dem Letzten. */
export async function openPart(part: WorksitePart, id: string, backend: () => WorksiteBackend): Promise<WorksitePort> {
  let hub = hubs.get(id);
  if (!hub) {
    hub = lockAlone(`brett-und-blatt:werkort:${id}`, new AbortController().signal).then((release) => new Hub(release !== null, backend(), id, () => release?.()));
    hubs.set(id, hub);
  }
  return (await hub).port(part);
}
