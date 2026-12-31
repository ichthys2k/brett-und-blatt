/*
 * Sichern und Laden der Fabrik im Gelände (#2577, Etappe D4), ohne React und DOM: was beim Öffnen gilt und wann geschrieben
 * wird. Die Einträge baut `save.ts`, die Ablage ist die des Werkorts unter einer eigenen Kennung.
 */
import '../../lib/growStore';
import { createWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { OLD_FACTORY } from '../../lib/factoryStore';
import type { LoadOutcome, SaveOutcome } from '../../lib/worksiteStore';
import { dauer, MELDEN_AB_MS } from '@brett-und-blatt/fabrik-gelaende/echazwerk/abwesenheit';
import type { Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { restoreWorks, storeWorks, withoutPlot } from '@brett-und-blatt/fabrik-gelaende/save';
import { exampleWorks, type Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** Die eine Fabrik je Gerät von früher; seither hat jeder Pass seine eigene Kennung (`soloFactory.ts`). */
export const SAVE_ID = OLD_FACTORY;

/** `foreign`: in einem anderen Fenster offen oder dort geändert. `blocked`: Der Browser speichert nicht. */
export type Trouble = 'newer' | 'broken' | 'foreign' | 'blocked' | 'full';

export const TROUBLE_TEXT: Record<Trouble, string> = {
  newer: 'Dein Stand kommt von einer neueren Version. Er bleibt unberührt; bauen geht erst nach dem Aktualisieren.',
  broken: 'Dein gespeicherter Stand lässt sich nicht lesen. Er bleibt unberührt; hier kannst du nicht bauen.',
  foreign: 'Die Fabrik ist noch in einem anderen Fenster offen. Hier kannst du nur zusehen.',
  blocked: 'Dieser Browser speichert nichts: Beim Neuladen beginnt die Fabrik von vorn.',
  full: 'Kein Platz mehr auf dem Gerät: Die letzten Änderungen sind nicht gespeichert.',
};
/** Bei diesen Störungen darf weiter gebaut werden; es wird nur (vorerst) nicht gespeichert. */
export const locks = (trouble: Trouble): boolean => trouble !== 'blocked' && trouble !== 'full';

export const GREETING = 'Deine Fabrik: Was du baust, bleibt auf diesem Gerät.';
export const awayText = (ms: number): string => (ms >= MELDEN_AB_MS ? `Du warst ${dauer(ms)} weg. Deine Fabrik hat weitergearbeitet.` : GREETING);

export interface Session {
  works: Works;
  /** Worauf die nächste Sicherung aufbaut. */
  worksite: Worksite;
  /** Liegt in der Ablage schon diese Fabrik? */
  stored: boolean;
  trouble: Trouble | null;
  /** So lange lag der geladene Stand. */
  awayMs: number;
}

/** Was beim Öffnen gilt. `id`: Kennung für einen neuen Stand. `alone`: Nur dieses Fenster hat die Fabrik offen. Lässt sich ein Stand nicht lesen, läuft die Beispielfabrik. `delivery`: Ein neuer Stand beginnt mit Anlieferung. */
export function openSession(read: LoadOutcome, alone: boolean, ground: Ground, now: number, id: string = SAVE_ID, delivery = false): Session {
  const fresh = (trouble: Trouble | null, worksite = createWorksite(id)): Session => {
    const works = exampleWorks(ground);
    // Nicht, wenn hier nur zugesehen wird, weil schon ein Stand da ist.
    if (delivery && (trouble === null || !locks(trouble))) starteAnlieferung(works);
    return { works, worksite, stored: false, trouble, awayMs: 0 };
  };
  if (!read.ok) return fresh(read.reason);
  const other = alone ? null : 'foreign';
  if (!read.worksite) return fresh(other);
  try {
    const restored = restoreWorks(read.worksite, ground, DIG_VERSIONS, now);
    if (!restored.ok) return restored.reason === 'none' ? fresh(other, read.worksite) : fresh(restored.reason);
    const until = read.worksite.plants.find((p) => p.computedUntil !== null)?.computedUntil ?? now;
    return { works: restored.works, worksite: read.worksite, stored: true, trouble: other, awayMs: Math.max(0, now - until) };
  } catch (error) {
    // Der Stand bleibt liegen, wie er ist.
    console.warn('Fabrik im Gelände: Laden ging nicht', error);
    return fresh('broken');
  }
}

/** Holt nach, was die Seite im Hintergrund versäumt hat, auf demselben Weg wie beim Neuladen. `null`: ging nicht. */
export function advanceWorks(works: Works, ground: Ground, since: number, now: number): Works | null {
  const stored = storeWorks(createWorksite(SAVE_ID), works, DIG_VERSIONS, since);
  if (!stored.ok) return null;
  const restored = restoreWorks(stored.worksite, ground, DIG_VERSIONS, now);
  return restored.ok ? restored.works : null;
}

/** Schreibt Stände der Reihe nach. Ohne `store` (nur zusehen, Messfabrik) geschieht nichts. */
export class FactorySaver {
  private last: Promise<void> = Promise.resolve();
  /** Solange ein Platz entfernt wird, darf keine Sicherung des alten Stands dazwischen. */
  private removing = false;

  constructor(
    private store: { save(worksite: Worksite): Promise<SaveOutcome> } | null,
    private worksite: Worksite,
    private stored: boolean,
    private readonly report: (trouble: Trouble | null) => void,
  ) {}

  /** `changes`: Umbauten in diesem Fenster; vor dem ersten entsteht kein Stand. `now`: bis dahin ist gerechnet. */
  save(works: Works, changes: number, now: number): Promise<void> {
    const { store } = this;
    if (!store || this.removing || (!this.stored && changes === 0)) return this.last;
    const next = storeWorks(this.worksite, works, DIG_VERSIONS, now);
    if (!next.ok) {
      this.store = null;
      this.report(next.reason === 'newer' ? 'newer' : 'broken');
      return this.last;
    }
    this.worksite = next.worksite;
    const written = store.save(next.worksite).then((outcome) => {
      if (outcome === 'saved') {
        this.stored = true;
        return this.report(null);
      }
      if (outcome === 'foreign') this.store = null;
      this.report(outcome);
    });
    // Die Ablage schreibt selbst nacheinander; fertig ist erst, wer auch auf die früheren gewartet hat.
    this.last = Promise.all([this.last, written]).then(() => undefined, () => undefined);
    return this.last;
  }

  /**
   * Sichert die Fabrik ohne diesen selbst angelegten Bauplatz, in einem einzigen Schreiben. Zurück kommt der neue Stand,
   * bei jedem Fehler `null`; dann bleibt alles, wie es war.
   */
  async without(works: Works, siteId: number, ground: Ground, now: number): Promise<Worksite | null> {
    const { store } = this;
    if (!store || this.removing) return null;
    const next = storeWorks(this.worksite, works, DIG_VERSIONS, now);
    const bare = next.ok ? withoutPlot(next.worksite, siteId, ground, DIG_VERSIONS) : null;
    if (!next.ok || !bare) return null;
    this.removing = true;
    const write = async (): Promise<Worksite | null> => {
      const outcome = await store.save(bare);
      if (outcome === 'saved') {
        this.worksite = bare;
        this.stored = true;
        this.report(null);
        return bare;
      }
      // Ein mit dem Graben geteilter Werkort merkt sich auch Misslungenes; darum den alten Stand wieder hineinlegen.
      await store.save(next.worksite);
      if (outcome === 'foreign') this.store = null;
      this.report(outcome);
      return null;
    };
    const done = write().catch(() => null).finally(() => { this.removing = false; });
    this.last = Promise.all([this.last, done]).then(() => undefined);
    return done;
  }

  /** Löscht den Stand mit `erase`; danach schreibt dieses Fenster nichts mehr. `false`: Es bleibt alles, wie es war. */
  async clear(erase: () => Promise<boolean>): Promise<boolean> {
    if (!this.store || this.removing) return false;
    this.removing = true;
    await this.last;
    const done = await erase().catch(() => false);
    if (done) this.store = null;
    this.removing = false;
    return done;
  }

  /** Wird wahr, wenn alles Angestoßene geschrieben ist. */
  settled(): Promise<void> {
    return this.last;
  }
}
