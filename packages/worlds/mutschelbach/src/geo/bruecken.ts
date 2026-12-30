import { NEUE_LANDSCHAFT } from './landschaft';

/** Wo die Brücken stehen (rein, ohne weitere Abhängigkeiten: auch das Relief liest sie für die Zufahrten). */
export interface BrueckenOrt {
  id: 'echaz' | 'neckar' | 'west' | 'betzingen' | 'bahn-echaz' | 'bahn-goenningen' | 'bahn-neckaralb' | 'bahn-oferdingen' | 'bahn-altenburg' | 'neckar-west' | 'tuebingen' | 'erms' | 'donau' | 'poltringen';
  /** Bahnbrücke auf einem freigehaltenen Streifen (`trassen.ts`): ganz eben auf Höhe 0, ohne Stufen und ohne Gleise. */
  eben?: boolean;
  fluss: 'echaz' | 'neckar' | 'erms' | 'donau' | 'ammer';
  /** Mitte. */
  x: number;
  z: number;
  /** Richtung, in die man hinübergeht. */
  achse: 'x' | 'z';
  /** Halbe Länge der ebenen Mitte in Metern. */
  mitteHalb: number;
  /** Höhe der Stegoberkante, wenn sie höher als üblich sein muss (Kähne fahren darunter durch). */
  oben?: number;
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
  // Die Bahnbrücken: so lang, dass beide Enden auf ebenem Land liegen.
  { id: 'bahn-echaz', fluss: 'echaz', x: 80, z: 288, achse: 'z', mitteHalb: 18, zufahrt: 0, eben: true },
  { id: 'bahn-goenningen', fluss: 'echaz', x: -252, z: 24, achse: 'x', mitteHalb: 20, zufahrt: 0, eben: true },
  { id: 'bahn-neckaralb', fluss: 'echaz', x: -372, z: -116, achse: 'x', mitteHalb: 22, zufahrt: 0, eben: true },
  { id: 'bahn-oferdingen', fluss: 'neckar', x: -75, z: -690, achse: 'z', mitteHalb: 23, zufahrt: 0, eben: true },
  { id: 'bahn-altenburg', fluss: 'neckar', x: -200, z: -690, achse: 'z', mitteHalb: 23, zufahrt: 0, eben: true },
  // Neue Landschaft: Statt der Pässe führen Brücken zu den Bambusbergen und in die Wüste.
  ...(NEUE_LANDSCHAFT
    ? [
        { id: 'neckar-west', fluss: 'neckar', x: -1026, z: -237, achse: 'x', mitteHalb: 12, zufahrt: 50 } as const,
        // Die Neckarbrücke vor der Tübinger Altstadt: höher, damit die Stocherkähne darunter durchfahren.
        { id: 'tuebingen', fluss: 'neckar', x: -1139, z: -858, achse: 'x', mitteHalb: 14, zufahrt: 45, oben: 2.4 } as const,
        { id: 'erms', fluss: 'erms', x: 1090, z: -240, achse: 'x', mitteHalb: 9, zufahrt: 80 } as const,
        // Die zweibogige Steinbrücke über die Ammer bei Poltringen.
        { id: 'poltringen', fluss: 'ammer', x: -1708, z: -1684, achse: 'x', mitteHalb: 10, zufahrt: 24 } as const,
        // Der Albweg über die Donau in die Savanne.
        { id: 'donau', fluss: 'donau', x: -200, z: 1768, achse: 'z', mitteHalb: 26, zufahrt: 60 } as const,
      ]
    : []),
];
