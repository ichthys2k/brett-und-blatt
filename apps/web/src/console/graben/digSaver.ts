/** Öffnet und sichert den Stand einer Grube, ohne React: ein Objekt je geöffneter Probe. */
import { changedEntries, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { DigWork, type WorkPlace } from '@brett-und-blatt/graben';
import { lockAlone } from '../../lib/windowLock';
import { WorksiteStore, type SaveOutcome } from '../../lib/worksiteStore';

/** `foreign`: In einem anderen Fenster offen oder dort geändert. `unreadable`: Der Stand bleibt unberührt liegen. */
export type SaveState = 'loading' | 'ok' | 'foreign' | 'unreadable' | Exclude<SaveOutcome, 'saved' | 'foreign'>;

/** Wo gegraben wird und unter welcher Kennung der Stand liegt; muss über alle Aufrufe dasselbe Objekt sein. */
export interface DigSource {
  id: string;
  world: WorldVersions;
  place: WorkPlace;
  fresh(): Worksite;
  /** Ergänzt einem älteren Stand, was es inzwischen gibt. */
  upgrade?(saved: Worksite): Worksite;
}

const openStore = (id: string, world: WorldVersions) => new WorksiteStore(id, { save: saveWorksite, load: (saved) => loadWorksite(saved, world), changes: changedEntries });

/** Liegt unter dieser Kennung ein Stand, der sich öffnen lässt? */
export async function hasWorksite(id: string, world: WorldVersions): Promise<boolean> {
  const read = await openStore(id, world).load();
  return read.ok && read.worksite !== null;
}

export class DigSaver {
  private readonly gone = new AbortController();
  private store: WorksiteStore | null = null;
  private work: DigWork | null = null;
  private saved = 0;
  private last: Promise<unknown> = Promise.resolve();
  private release: (() => void) | null = null;

  /** `onWork`: ein neuer Stand ist offen. `onState`: ob gesichert wird. Nach `leave` kommt nichts mehr. */
  constructor(private readonly source: DigSource, private readonly onWork: (work: DigWork) => void, private readonly onState: (state: SaveState) => void) {}

  async open(): Promise<void> {
    const { source } = this;
    const release = await lockAlone(`brett-und-blatt:graben:${source.id}`, this.gone.signal);
    if (this.gone.signal.aborted) return release?.();
    this.release = release;
    const store = openStore(source.id, source.world);
    const read = await store.load();
    if (this.gone.signal.aborted) return;
    if (!read.ok) return this.begin(source.fresh(), read.reason === 'blocked' ? 'blocked' : 'unreadable');
    if (release) this.store = store;
    this.begin(read.worksite ? (source.upgrade?.(read.worksite) ?? read.worksite) : source.fresh(), release ? 'ok' : 'foreign');
  }

  private begin(worksite: Worksite, state: SaveState): void {
    this.work = new DigWork(worksite, this.source.place);
    this.saved = this.work.changes;
    this.onWork(this.work);
    this.onState(state);
  }

  /** Sichert, wenn sich etwas geändert hat. Der Stand wird sofort abgenommen, geschrieben wird der Reihe nach. */
  save(): void {
    const { store, work } = this;
    if (!store || !work || work.changes === this.saved) return;
    this.saved = work.changes;
    const written = store.save(work.snapshot()).then((outcome) => {
      if (outcome === 'foreign') this.store = null;
      // Beim nächsten Mal noch einmal versuchen.
      else if (outcome !== 'saved') this.saved = -1;
      if (!this.gone.signal.aborted) this.onState(outcome === 'saved' ? 'ok' : outcome);
    });
    this.last = Promise.all([this.last, written]);
  }

  restart(): void {
    this.work = new DigWork(this.source.fresh(), this.source.place);
    this.saved = -1;
    this.onWork(this.work);
    this.save();
  }

  /** Sichert zuletzt und gibt das Schloss erst frei, wenn alles geschrieben ist: Wer danach öffnet, liest den neuen Stand. */
  leave(): Promise<void> {
    this.save();
    this.gone.abort();
    this.store = null;
    return this.last.then(() => undefined, () => undefined).finally(() => this.release?.());
  }
}
