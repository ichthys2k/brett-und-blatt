/** Wo die Brücken stehen (rein, ohne weitere Abhängigkeiten: auch das Relief liest sie für die Zufahrten). */
export interface BrueckenOrt {
  id: 'echaz' | 'neckar' | 'west' | 'betzingen';
  fluss: 'echaz' | 'neckar';
  /** Mitte. */
  x: number;
  z: number;
  /** Richtung, in die man hinübergeht. */
  achse: 'x' | 'z';
  /** Halbe Länge der ebenen Mitte in Metern. */
  mitteHalb: number;
  /** Bis zu diesem Abstand vom Fluss läuft die ebene Zufahrt aus (Meter). */
  zufahrt: number;
}

export const BRUECKEN: readonly BrueckenOrt[] = [
  // Zum Albweg nach Süden.
  { id: 'echaz', fluss: 'echaz', x: 0, z: 280, achse: 'z', mitteHalb: 9, zufahrt: 24 },
  // Weg nach Norden über den Neckar (bei Oferdingen).
  { id: 'neckar', fluss: 'neckar', x: -110, z: -690, achse: 'z', mitteHalb: 12, zufahrt: 50 },
  // Weg nach Westen über die Echaz.
  { id: 'west', fluss: 'echaz', x: -547.4, z: -316, achse: 'x', mitteHalb: 9, zufahrt: 60 },
  // In Betzingen über die Echaz.
  { id: 'betzingen', fluss: 'echaz', x: -362.5, z: -105, achse: 'x', mitteHalb: 9, zufahrt: 30 },
];
