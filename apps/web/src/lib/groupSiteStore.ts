/*
 * Ablage eines Werkorts in einer Gruppe (#2577, Schalter `aufbau-gruppen`): jede Änderung sofort auf dieses Gerät, zum Server
 * höchstens einmal je Minute, beim Verlassen und wenn die Seite in den Hintergrund geht.
 *
 * Nichts geht verloren und nichts zählt doppelt: Neben der Kopie liegt ein Zettel mit der Fassung des Servers, auf der sie beruht, und
 * der Kennung der Sicherung, die gerade unterwegs ist. Bricht die Verbindung ab, geht dieselbe Sicherung noch einmal hinaus; der
 * Server zählt sie einmal. Hat inzwischen ein anderes Gerät gesichert, entscheidet beim Laden die Person, welcher Stand gilt.
 */
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { changedEntries, loadWorksite, saveWorksite, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { newToken, type GroupAnswer } from './workGroups';
import { deviceStore, type WorksiteBackend } from './worksiteHub';
import { readNote, writeNote, type LoadOutcome, type SaveOutcome, type WorksiteStore } from './worksiteStore';

export const PUSH_EVERY_MS = 60_000;
const RETRY_MS = 15_000;

interface Note {
  /** Fassung am Server, auf der die Kopie beruht; `null`: Dort gab es noch keinen Stand. */
  base: number | null;
  /** Die Kopie enthält Neues. */
  dirty: boolean;
  /** Kennung der Sicherung, deren Antwort noch fehlt. */
  sending: string | null;
}

/**
 * `offline`: keine Verbindung, Gebautes bleibt auf dem Gerät. `left`: nicht mehr in der Gruppe. `other`: Ein anderes Gerät hat
 * weitergebaut. `refused`: Der Server nimmt den Stand nicht an.
 */
export type GroupTrouble = 'offline' | 'left' | 'other' | 'refused';

export interface GroupSiteOptions {
  /** Kennung der Kopie auf dem Gerät: `<Werkort des Passes>/<Gruppe>/<Ort>`. */
  local: string;
  site: string;
  world: WorldVersions;
  call(action: string, more: Record<string, unknown>): Promise<GroupAnswer | null>;
  /** Hier und am Server wurde weitergebaut: `true` behält den Stand dieses Geräts und ersetzt den am Server. */
  keepMine(): Promise<boolean>;
  onTrouble?(trouble: GroupTrouble | null): void;
  everyMs?: number;
}

const unreachable = (answer: GroupAnswer | null): answer is null => !answer || answer.status >= 500 || answer.status === 429;

export class GroupSiteStore implements WorksiteBackend {
  private readonly copy: WorksiteStore;
  private note: Note = { base: null, dirty: false, sending: null };
  /** Was am Server steht; `null`: noch nicht gelesen (ohne Verbindung begonnen). */
  private remote: SavedWorksite | null = null;
  private latest: Worksite | null = null;
  private pushing: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pushedAt = 0;
  private trouble: GroupTrouble | null = null;
  /** Danach geht nichts mehr zum Server, bis neu geladen wird; auf dem Gerät wird weiter gesichert. */
  private stopped = false;
  private closed = false;

  constructor(private readonly options: GroupSiteOptions) {
    this.copy = deviceStore(options.local, options.world);
  }

  /** `blocked` ohne Kopie auf dem Gerät: Der Grund steht in `onTrouble`. */
  async load(): Promise<LoadOutcome> {
    const { world, keepMine } = this.options;
    const local = await this.copy.load();
    if (!local.ok) return local;
    this.pushedAt = Date.now();
    this.note = parseNote(await readNote(this.noteId));
    this.listen();
    // Solange offen ist, ob die letzte Sicherung ankam, ließe sich eine neuere Fassung nicht deuten.
    const clear = !this.note.sending || (await this.settle());
    const answer = clear ? await this.call('siteLoad', { catchUp: false }) : null;
    if (unreachable(answer)) {
      this.report('offline');
      if (!local.worksite) return { ok: false, reason: 'blocked' };
      if (this.note.dirty) this.changed(local.worksite);
      return local;
    }
    if (!answer.ok && !(answer.status === 404 && answer.value.error === 'site')) {
      this.stop('left');
      return { ok: false, reason: 'blocked' };
    }
    const at = revisionOf(answer);
    this.remote = entriesOf(answer);

    if (local.worksite && this.note.dirty && (at === this.note.base || (await keepMine()))) {
      this.note = { ...this.note, base: at };
      await this.keep();
      this.changed(local.worksite);
      await this.push();
      return local;
    }
    if (at === null) {
      this.note = { base: null, dirty: false, sending: null };
      await this.keep();
      return { ok: true, worksite: null };
    }
    // Erst jetzt nachholen lassen: Vorher hätte die neue Fassung wie ein Umbau von anderswo ausgesehen.
    const fresh = await this.call('siteLoad', { revision: at });
    const caughtUp = fresh?.ok && fresh.value.unchanged !== true;
    const entries = caughtUp ? entriesOf(fresh) : this.remote;
    const read = loadWorksite(entries, world);
    if (!read.ok) return read;
    this.remote = entries;
    await this.copy.save(read.worksite);
    this.note = { base: caughtUp ? revisionOf(fresh) : at, dirty: false, sending: null };
    await this.keep();
    this.report(null);
    return read;
  }

  async save(worksite: Worksite): Promise<SaveOutcome> {
    this.changed(worksite);
    // Erst der Vermerk, dann der Stand: Endet die Seite dazwischen, geht höchstens Bekanntes noch einmal hinaus.
    if (!this.note.dirty) {
      this.note.dirty = true;
      await this.keep();
    }
    return this.copy.save(worksite);
  }

  /** Schickt jetzt, was aussteht. */
  push(): Promise<void> {
    return (this.pushing ??= this.send().finally(() => {
      this.pushing = null;
    }));
  }

  async close(): Promise<void> {
    this.closed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.hidden);
    await this.push();
    // Während des Sendens kam noch etwas dazu.
    if (this.note.dirty && !this.trouble) await this.push();
    if (this.timer) clearTimeout(this.timer);
  }

  private changed(worksite: Worksite): void {
    this.latest = worksite;
    this.schedule(this.pushedAt + (this.options.everyMs ?? PUSH_EVERY_MS) - Date.now());
  }

  private schedule(inMs: number): void {
    if (this.timer || this.stopped || this.closed) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.push();
    }, Math.max(0, inMs));
  }

  private async send(): Promise<void> {
    if (this.stopped || !this.latest || !this.note.dirty) return;
    // Vom letzten Versuch fehlt die Antwort: erst klären, ob er ankam.
    if (this.note.sending && !(await this.settle())) return this.later();
    if (!this.remote) {
      const answer = await this.call('siteLoad', { catchUp: false });
      if (unreachable(answer)) return this.later();
      if (!answer.ok && !(answer.status === 404 && answer.value.error === 'site')) return this.stop('left');
      if (revisionOf(answer) !== this.note.base) return this.stop('other');
      this.remote = entriesOf(answer);
    }
    const { latest } = this;
    const entries = saveWorksite({ ...latest, revision: this.note.base === null ? 0 : this.note.base + 1 });
    const { put, remove } = changedEntries(this.remote, entries);
    this.note.sending = newToken();
    await this.keep();
    this.pushedAt = Date.now();
    const answer = await this.call('siteSave', { base: this.note.base, save: this.note.sending, put: Object.fromEntries(put), remove });
    if (unreachable(answer)) return this.later();
    this.note.sending = null;
    if (!answer.ok) {
      await this.keep();
      return this.stop(answer.status === 404 || answer.status === 403 ? 'left' : answer.value.error === 'revision' ? 'other' : 'refused');
    }
    this.note.base = revisionOf(answer);
    this.remote = entries;
    this.note.dirty = this.latest !== latest;
    await this.keep();
    this.report(null);
    if (this.note.dirty) this.schedule(this.options.everyMs ?? PUSH_EVERY_MS);
  }

  /**
   * Kam die Sicherung an, deren Antwort fehlt? Der Server erkennt sie an ihrer Kennung; die leeren Änderungen nimmt er sonst nicht
   * an, denn die Fassung stiege dabei nicht. `false`: noch keine Verbindung.
   */
  private async settle(): Promise<boolean> {
    const answer = await this.call('siteSave', { base: this.note.base, save: this.note.sending, put: {}, remove: [] });
    if (unreachable(answer)) return false;
    if (answer.ok) {
      this.note.base = revisionOf(answer);
      this.remote = null;
    }
    this.note.sending = null;
    await this.keep();
    return true;
  }

  private later(): void {
    this.report('offline');
    this.schedule(RETRY_MS);
  }

  private stop(trouble: GroupTrouble): void {
    this.stopped = true;
    this.report(trouble);
  }

  private report(trouble: GroupTrouble | null): void {
    if (trouble === this.trouble) return;
    this.trouble = trouble;
    this.options.onTrouble?.(trouble);
  }

  private call(action: string, more: Record<string, unknown>): Promise<GroupAnswer | null> {
    return this.options.call(action, { site: this.options.site, ...more });
  }

  private get noteId(): string {
    return `${this.options.local}/abgleich`;
  }

  private keep(): Promise<void> {
    // Speichert der Browser nichts, gilt der Vermerk für diesen Besuch.
    return writeNote(this.noteId, JSON.stringify(this.note)).catch(() => undefined);
  }

  private readonly hidden = (): void => {
    if (document.visibilityState === 'hidden') void this.push();
  };

  private listen(): void {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.hidden);
  }
}

const revisionOf = (answer: GroupAnswer): number | null => (typeof answer.value.revision === 'number' ? answer.value.revision : null);
const entriesOf = (answer: GroupAnswer): SavedWorksite => (answer.value.entries as SavedWorksite | undefined) ?? {};

function parseNote(text: string | null): Note {
  const none: Note = { base: null, dirty: false, sending: null };
  try {
    const { base, dirty, sending } = JSON.parse(text ?? 'null') as Partial<Note>;
    return { base: typeof base === 'number' ? base : null, dirty: dirty === true, sending: typeof sending === 'string' ? sending : null };
  } catch {
    return none;
  }
}
