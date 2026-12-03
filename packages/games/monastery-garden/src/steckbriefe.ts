/**
 * Steckbriefe der 15 Pflanzen (#1015, Konzept Abschnitt 9): kurz, für Kinder ab etwa 8 Jahren. Die Grundpflanzen sind an echte
 * Pflanzen angelehnt (Honigblume = Bienenweide wie die Phazelie, Salzkraut = Queller); die Kreuzungen sind erfunden, ihre
 * Merkmale folgen der festen Regel (Wuchs vom ersten, Gabe vom zweiten Elternteil). Dieselben Texte liegen als Anki-Text unter
 * `content/klostergarten/pflanzen.txt` (ein Test hält beides gleich).
 */
import type { GardenCatalogData } from '@brett-und-blatt/engine';
import { PLANTS, type PlantId } from '@brett-und-blatt/hof';

export interface Steckbrief {
  /** Ein Satz: was die Pflanze ist. */
  text: string;
  /** Weitere kurze Hinweise (Saat, Ernte, Nutzen, Nachbarn). */
  facts: string[];
}

export const STECKBRIEFE: Record<PlantId, Steckbrief> = {
  weizen: {
    text: 'Weizen ist ein Getreide: Aus seinen Körnern mahlt die Mühle Mehl für Brot und Brezeln.',
    facts: ['Sommerweizen sät man im Frühling und erntet ihn im Hochsommer.', 'Auf dem Acker wächst Getreide in langen Reihen.', 'Wuchs: hoch · Gabe: Korn'],
  },
  honig: {
    text: 'Die Honigblume ist eine Bienenweide wie die Phazelie, die man auch „Bienenfreund“ nennt.',
    facts: ['Sie blüht schon wenige Wochen nach der Saat, im Frühling oder Sommer gesät.', 'Bienen holen dort Nektar und bestäuben dabei Apfelbäume und Kürbisse in der Nähe.', 'Wuchs: niedrig · Gabe: süß'],
  },
  salz: {
    text: 'Das Salzkraut ist wie der Queller: eine Pflanze, die am Wattenmeer auf salzigem Boden wächst.',
    facts: ['Man sät es im Frühling und erntet es im Herbst.', 'Es braucht volle Sonne; im Schatten von Bäumen kümmert es.', 'Wuchs: niedrig · Gabe: salzig'],
  },
  aepfel: {
    text: 'Der Apfelbaum ist ein Obstbaum. Seine Blüten müssen von Bienen bestäubt werden, sonst gibt es keine Äpfel.',
    facts: ['Obstbäume pflanzt man im Frühling oder im Herbst.', 'Äpfel reifen im Herbst. Ein Baum, der im Herbst gepflanzt wird, trägt erst im nächsten Jahr.', 'Wuchs: hoch · Gabe: Frucht'],
  },
  kuerbis: {
    text: 'Der Kürbis ist eine Rankpflanze mit großen Früchten.',
    facts: ['Er verträgt keinen Frost und wird erst spät im Frühling gesät, nach den Eisheiligen Mitte Mai.', 'Geerntet wird im Herbst. Kürbisse ranken weit und brauchen viel Platz.', 'Wuchs: rankend · Gabe: Frucht'],
  },
  honigweizen: {
    text: 'Honigkorn ist eine Kreuzung aus Weizen und Honigblume.',
    facts: ['Vom Weizen erbt es den hohen Wuchs, von der Honigblume die süße Gabe.', 'Kinder erben Merkmale von beiden Eltern – das hat Gregor Mendel im Klostergarten mit Erbsen herausgefunden.'],
  },
  salzweizen: {
    text: 'Die Salzähre ist eine Kreuzung aus Weizen und Salzkraut.',
    facts: ['Hoch wie der Weizen, salzig wie das Salzkraut.'],
  },
  apfelweizen: {
    text: 'Die Apfelähre ist eine Kreuzung aus Weizen und Apfelbaum.',
    facts: ['Hoch wie der Weizen, sie trägt Frucht wie der Apfelbaum.'],
  },
  kuerbisweizen: {
    text: 'Das Kürbiskorn ist eine Kreuzung aus Weizen und Kürbis.',
    facts: ['Hoch wie der Weizen, es trägt Frucht wie der Kürbis.'],
  },
  honigsalz: {
    text: 'Die Salzblüte ist eine Kreuzung aus Honigblume und Salzkraut.',
    facts: ['Niedrig wie die Honigblume, salzig wie das Salzkraut.'],
  },
  honigapfel: {
    text: 'Der Honigapfel ist eine Kreuzung aus Honigblume und Apfelbaum.',
    facts: ['Niedrig wie die Honigblume, er trägt Frucht wie der Apfelbaum.'],
  },
  honigkuerbis: {
    text: 'Der Honigkürbis ist eine Kreuzung aus Honigblume und Kürbis.',
    facts: ['Niedrig wie die Honigblume, er trägt Frucht wie der Kürbis.'],
  },
  salzapfel: {
    text: 'Der Salzapfel ist eine Kreuzung aus Salzkraut und Apfelbaum.',
    facts: ['Niedrig wie das Salzkraut, er trägt Frucht wie der Apfelbaum.'],
  },
  salzkuerbis: {
    text: 'Der Salzkürbis ist eine Kreuzung aus Salzkraut und Kürbis.',
    facts: ['Niedrig wie das Salzkraut, er trägt Frucht wie der Kürbis.'],
  },
  apfelkuerbis: {
    text: 'Die Herbstfrucht ist eine Kreuzung aus Apfelbaum und Kürbis.',
    facts: ['Hoch wie der Apfelbaum, sie trägt Frucht wie der Kürbis.'],
  },
};

/** Die Steckbriefe als Katalog im Anki-Format von `klostergarten/pflanzen` (für Datei und Test). */
export function gardenCatalog(): GardenCatalogData {
  return {
    packs: [
      {
        id: 'pflanzen',
        name: 'Pflanzen',
        plants: PLANTS.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, explanation: STECKBRIEFE[p.id].text, hints: STECKBRIEFE[p.id].facts })),
      },
    ],
  };
}
