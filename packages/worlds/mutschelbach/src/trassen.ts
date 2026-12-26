/*
 * Historische Bahntrassen rund um Reutlingen als ebene, baumfreie Streifen (ohne Gleise): Platz, falls später Züge kommen.
 * `ortschaften.ts` ebnet sie und hält die Pflanzen fern. Über die Flüsse führen ebene Brücken ohne Gleise (`brueckenOrte.ts`); dort laufen die Streifen rechtwinklig zur Himmelsrichtung. Rein, ohne three und DOM.
 */

/** Breite des freien Streifens in Metern. */
export const TRASSE_STREIFEN = 12;

export interface Trasse {
  id: string;
  name: string;
  punkte: readonly (readonly [number, number])[];
}

/**
 * Zahnstange der Echazbahn: ab dem Ende des ebenen Streifens den Albtrauf hinauf zum Schloss Lichtenstein, westlich um
 * den Fußweg herum. Das einzige steile Stück: gleichmäßig etwa 16 %, oben ein ebener Halt (`albtrauf.ts`). Ohne Gleise.
 */
export const ZAHNSTANGE: readonly (readonly [number, number])[] = [[222, 995], [198, 1008], [174, 1022], [161, 1042], [170, 1062], [192, 1082], [232, 1090], [268, 1078], [296, 1052]];
/** Ab diesem Stützpunkt der Zahnstange liegt der ebene Halt auf der Hochfläche. */
export const ZAHNSTANGE_OBEN = 7;

export const TRASSEN: readonly Trasse[] = [
  { id: 'echazbahn', name: 'Echazbahn', punkte: [[44, 76], [68, 150], [74, 240], [80, 264], [80, 312], [68, 380], [68, 580], [130, 705], [190, 830], [232, 940], [232, 975], [222, 995]] },
  { id: 'goenningen', name: 'Gönninger Bahn', punkte: [[-64, 24], [-130, 40], [-225, 24], [-282, 24], [-330, -10], [-420, 2], [-462, 60], [-520, 118], [-556, 150], [-560, 300], [-600, 518], [-545, 640], [-501, 700]] },
  { id: 'neckaralb', name: 'Neckar-Alb-Bahn', punkte: [[595, -534], [540, -545], [300, -470], [190, -430], [105, -350], [40, -215], [20, -135], [-80, -130], [-180, -115], [-300, -86], [-340, -116], [-405, -116], [-520, -170], [-570, -230], [-575, -290], [-640, -335]] },
  { id: 'meter-eningen', name: 'Meterspur nach Eningen', punkte: [[64, 30], [110, 42], [250, 96], [340, 112], [480, 108]] },
  { id: 'meter-altenburg', name: 'Meterspur nach Altenburg', punkte: [[20, -135], [-30, -300], [-45, -420], [-55, -520], [-75, -625], [-75, -722], [-200, -722], [-200, -655], [-290, -650]] },
  { id: 'meter-orschel', name: 'Meterspur nach Orschel-Hagen', punkte: [[-30, -300], [-89, -408]] },
];
