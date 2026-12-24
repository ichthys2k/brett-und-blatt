import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief der Team-Welt „Sammelfieber“ (#1690, Vorhaben #1611).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 * `draft: true`, bis Cornelius die Welt freigibt (dann `draft` entfernen und `releaseDates.json` ergänzen).
 */
export const meta: WorldInfo = {
  id: 'sammelfieber',
  name: 'Sammelfieber',
  description:
    'Drei Minuten Teamspiel auf einer Wiesen-Insel: Mutscheln und goldene Mutscheln einsammeln, zum Korb tragen und gemeinsam den Vorrat füllen – mit Bots oder online mit bis zu 8 Spielern.',
  genre: 'adventure',
  players: { min: 1, max: 8 },
  cameras: ['topdown', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  // HUD aus `@brett-und-blatt/hud` (H5 #1808): Reaktionen im Radialmenü der Welt, kein Reaktionsknopf der Web-App.
  hud: true,
  howToPlay: [
    'Lauf mit WASD, den Pfeiltasten oder dem linken Stick über die Wiese und sammle Mutscheln ein; goldene Mutscheln zählen dreifach. Mit Shift sprintest du.',
    'Du trägst höchstens vier Mutscheln. Bring sie zum Korb in der Mitte, dann landen sie im gemeinsamen Vorrat des Teams.',
    'Leertaste oder Sprungknopf: Halte sie länger für einen höheren Sprung; kurz vor der Landung gedrückt, springst du sofort wieder ab. X oder der Hecht-Knopf macht einen Hechtsprung – damit schubst du andere Spieler, ohne ihnen wehzutun. F winkt deinem Team zu, G öffnet die Reaktionen.',
    'Auf dem Eis rutschst du, Förderbänder tragen dich mit (das Wechselband dreht im Takt um), das Sprungfeld schleudert dich hoch und der Aufwind trägt dich zum Turm. Auf dem Turm liegen zwei goldene Mutscheln: Klettere an der Leiter hoch (Stick nach vorn), greife die Kante im Sprung oder lass dich vom Sprungfeld und vom Aufwind hinaufwerfen.',
    'Der Drehbalken und das Schiebetor werfen dich nur zurück; spring drüber oder warte den Takt ab. Wer stolpert, lässt höchstens eine Mutschel fallen – sie liegt dann wieder auf dem Feld, nichts geht verloren.',
    'Nach drei Minuten zählt der gemeinsame Vorrat: Je mehr, desto mehr Sterne gibt es für alle. Bot-Punkte zählen für die Sterne höchstens so viel wie eure eigenen.',
    'Allein oder mit wenigen Leuten helfen dir Bots beim Sammeln; online spielt ihr zu zweit bis zu acht am selben Tisch.',
    'Mit C (am Controller LB, am Handy der Modusknopf) wechselst du ins Befehlen: Wähle Helfer mit einem Rahmen (Maus ziehen), einem Lasso (Finger), per Antippen, mit „Alle“ oder „Nähe“ und schick sie los – „Sammeln“ lässt sie frei sammeln, „Zum Korb“ bringt ihre Mutscheln heim, „Bei mir“ oder ein Rechtsklick bzw. Tippen auf den Boden schickt sie zum Sammeln dorthin. Umschalt + 1–4 merkt eine Gruppe, 1–4 ruft sie wieder. M öffnet die Karte.',
  ],
};
