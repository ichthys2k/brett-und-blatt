/*
 * Gebautes, das nicht zur Welt selbst gehört, zurzeit die Fabrik (#2577): Wer es zeichnet, meldet hier die Grundflächen
 * (je Gebäude und Bandfeld, nicht das ganze Baugebiet). Aufträge und die Orte der Geschichten weichen ihnen aus
 * („überall bauen“). Rein, ohne three und DOM. Gilt nur für dieses Gerät, gespeichert wird nichts.
 */
export interface Grundflaeche {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export class FremdBauten {
  private boxen: readonly Grundflaeche[] = [];
  private readonly hoerer = new Set<() => void>();

  readonly get = (): readonly Grundflaeche[] => this.boxen;

  readonly subscribe = (hoerer: () => void): (() => void) => {
    this.hoerer.add(hoerer);
    return () => this.hoerer.delete(hoerer);
  };

  /** Gleiche Flächen lösen nichts aus: Die Fabrik meldet nach jedem Bauschritt. */
  set(boxen: readonly Grundflaeche[]): void {
    const gleich = boxen.length === this.boxen.length && boxen.every((b, i) => { const a = this.boxen[i]!; return a.x0 === b.x0 && a.z0 === b.z0 && a.x1 === b.x1 && a.z1 === b.z1; });
    if (gleich) return;
    this.boxen = boxen.map((b) => ({ ...b }));
    for (const h of this.hoerer) h();
  }
}

/** Die Flächen der gespielten Welt. */
export const fremdBauten = new FremdBauten();

/** Die Bauplätze der Fabrik als ganze Flächen: Darunter weichen die Wohnhäuser (`haeuserWeichen.ts`). */
export const bauplaetze = new FremdBauten();

export const schneiden = (a: Grundflaeche, b: Grundflaeche): boolean => a.x1 > b.x0 && a.x0 < b.x1 && a.z1 > b.z0 && a.z0 < b.z1;

/** Der Platz eines Auftrags, an dem noch etwas zu tun ist (die Welt meldet sie, der Bauzeiger fragt). */
export interface OffenerAuftrag extends Grundflaeche {
  id: string;
  titel: string;
}

let offen: readonly OffenerAuftrag[] = [];

export const offeneAuftraege = {
  set(liste: readonly OffenerAuftrag[]): void {
    offen = liste;
  },
};

/** Der erste offene Auftrag, dessen Platz die Grundfläche (Weltmeter) berührt: Für den Hinweis vor dem Bauen. */
export const offenerAuftragIn = (flaeche: Grundflaeche): OffenerAuftrag | undefined => offen.find((a) => schneiden(a, flaeche));
