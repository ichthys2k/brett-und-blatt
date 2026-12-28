import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief der Mini-Voxel-Welt „Klötzchenland“ (#1611, W8 #1620).
 * Strikt frei von `three`, `@react-three/*` und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'kloetzchenland',
  name: 'Klötzchenland',
  description:
    'Bunte Voxel-Bauwelt mit Hügeln, Bäumen, Seen und Höhlen: in Ego- oder 3rd-Person-Sicht erkunden, frei bauen und gemeinsam mit bis zu 8 Spielern gestalten.',
  genre: 'voxel',
  players: { min: 1, max: 8 },
  cameras: ['first', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Laufe mit WASD oder den Pfeiltasten über Hügel, springe mit Leertaste und schwimme im blauen Wasser.',
    'Wähle mit den Tasten 1–9 oder über die Bauliste unten einen Blocktyp aus Gras, Erde, Stein, Holz, Pflaster, Fachwerk, Ziegel, Wasser, Laub, Sand, Schnee, Planken, Backstein, Glas oder Erz (dazu Eis, Sprungpilz, Förderband und Leiterblock).',
    'Springen mit Leertaste: kurz antippen hüpft klein, gehalten springt höher; kurz nach einer Kante geht der Sprung noch. X (am Handy der Knopf „Hecht“ im Modus Laufen, am Gamepad X) wirft dich nach vorn in einen Hecht. An einer Wand rutschst du langsamer, mit Sprung stößt du dich ab; Einen einzelnen Block läufst du einfach hinauf. Ist eine Wand höher, spring dagegen: Du greifst die Kante und kletterst hoch, solange du weiter nach vorn steuerst.',
    'Fällst du von Bergen oder Türmen, halte die Sprungtaste: Dein Gleitschirm öffnet sich, loslassen klappt ihn ein.',
    'Im Spielplatz östlich vom Dorf gibt es Eis (rutschig), Sprungpilze (federn hoch, mit gedrückter Sprungtaste noch höher), Förderbänder und einen Leiterturm: vor einen Leiterblock stellen und nach vorn steuern, dann kletterst du; Sprung springt ab, X lässt los. Diese Blöcke kannst du auch selbst basteln.',
    'Wenn du im Hecht oder im Lauf in eine andere Figur stößt, stolpert sie kurz – ohne Schaden, nur ein kleines Stolpern.',
    'Linksklick (oder F) baut den anvisierten Block ab; Rechtsklick (oder R) setzt deinen gewählten Block direkt an die freie Seite; Rechtsziehen oder Komma und Punkt drehen den Blick. E öffnet den Beutel, C wechselt zwischen Laufen und Bauen, V dreht eine Bauvorlage, G öffnet die Reaktionen.',
    'Am Controller: A springt, X hechtet, RT baut ab, LT setzt, L3 rennt, LB/RB wählen den Block, Y öffnet den Beutel; Steuerkreuz hoch wechselt den Modus, runter öffnet die Reaktionen, links dreht die Vorlage, rechts öffnet den Spieltisch. Am Handy liegen im Modus Laufen Sprung, Hecht und Abbauen unter dem Daumen, im Modus Bauen Sprung, Setzen und Abbauen.',
    'Jede Welt beginnt friedlich: Die Klötzchen-Wesen hüpfen nur herum. Im Weltmenü unter „Spielmodus“ kannst du auf „Überleben“ wechseln, am Tisch stimmt ihr darüber ab. Dann schubsen die Wesen im Dunkeln und kosten Mut, Licht hält sie fern. An der Werkbank entstehen Schwert, Bogen und Schild: Linksklick (oder F, RT) schlägt, gedrückt halten spannt den Bogen, Rechtsklick (oder R, LT) hebt den Schild. Ein Schwert kannst du auch friedlich in der Hand tragen, dort ist es nur Schmuck. Verloren geht nie etwas, und Bauten bleiben, wie sie sind. In öffentlichen Welten entscheidet ebenfalls die Mehrheit der Anwesenden; sind alle weg, ist die Welt wieder friedlich.',
    'Neue Welten sind tief: Holztore und kleine Häuschen mit Laternen führen hinunter in Höhlen und Dungeons. Deine bisherige Welt bleibt genau, wie sie ist.',
    'Wechsle jederzeit zwischen Ego-Ansicht, 3rd-Person mit Figur samt Passtier und VR-Ansicht (mit optionalem VR-Ego-Komfort via 30°-Drehung und Vignette).',
    'Im Online-Tisch entscheidet die Tischleitung live, ob Gäste mitbauen dürfen – alle Blockänderungen werden kompakt als Chunks-Deltas synchronisiert.',
  ],
  draft: false,
  requiresServerSaveFeature: true,
  hud: true,
};
