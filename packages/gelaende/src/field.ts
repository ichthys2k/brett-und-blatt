/**
 * Lesezugriff auf das fertige Gelände für Bühne, Physik, Fabrik und Bahnplanung. Wer zeichnet oder rechnet, kennt nur dieses
 * Höhenfeld und weiß nicht, aus welcher Schicht eine Höhe kommt.
 */
import { CELL_M, CM_PER_M, type Cm } from './grid';
import type { MaterialId } from './material';

export interface HeightField {
  /** Oberkante am Punkt, samt lockerem Material. */
  cm(i: number, j: number): Cm;
  /**
   * Oberster Stoff am Punkt, `null` = unberührtes Grundgelände außerhalb jedes Gebiets. `grown` (0 bis 1, nur fürs Aussehen):
   * Wie weit der Punkt wieder zugewachsen ist; ab 1 sieht man ihm nichts mehr an.
   */
  surface(i: number, j: number): { material: MaterialId; loose: boolean; grown?: number } | null;
  /** Steigt, sobald sich in der Kachel etwas ändert; nur dann bauen Netz und Physik sie neu. */
  revision(tx: number, tz: number): number;
}

/**
 * Höhenfeld mit Abbaugebieten. `cm` gilt überall (außerhalb der Gebiete das Grundgelände), Bühne und Physik lesen es aber nur in
 * den Kacheln, die `covers` nennt; ringsum zeigen sie die Welt aus ihrer eigenen, feineren Höhenfunktion.
 */
export interface LiveField extends HeightField {
  /** Kommen die Höhen dieser Kachel aus dem Feld? Gilt, sobald ein Gebiet offen ist, auch wenn dort noch nichts gegraben wurde. */
  covers(tx: number, tz: number): boolean;
}

/**
 * Höhe in Metern an beliebiger Stelle, genau auf den Dreiecken des Geländenetzes (Teilung von (i + 1, j) nach (i, j + 1)).
 * Nur fürs Bild und die Figuren, das Ergebnis fließt nie in gespeicherte Zahlen zurück.
 */
export function heightAt(field: Pick<HeightField, 'cm'>, x: number, z: number): number {
  const i = Math.floor(x / CELL_M);
  const j = Math.floor(z / CELL_M);
  const u = x / CELL_M - i;
  const v = z / CELL_M - j;
  const b = field.cm(i + 1, j);
  const c = field.cm(i, j + 1);
  if (u + v <= 1) {
    const a = field.cm(i, j);
    return (a + (b - a) * u + (c - a) * v) / CM_PER_M;
  }
  const d = field.cm(i + 1, j + 1);
  return (d + (c - d) * (1 - u) + (b - d) * (1 - v)) / CM_PER_M;
}
