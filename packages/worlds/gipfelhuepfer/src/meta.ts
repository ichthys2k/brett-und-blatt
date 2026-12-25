import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief der 2.5D/3D-Jump'n'Run-Welt „Gipfelhüpfer“ (#1611, W6 #1618).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'gipfelhuepfer',
  name: 'Gipfelhüpfer',
  description:
    '2.5D- und 3D-Jump\'n\'Run über dreizehn Mutschelbacher Kurse (Mühlräder im Mühlental, rollende Kugeln im Kullerturm, ein ganzer Schneeberg im Gipfelsturm) mit Kurskarte und Medaillen, Geist-Bestzeit, Koop-Schaltern, optionalen Rätseltoren und VR-Diorama.',
  genre: 'jump-and-run',
  players: { min: 1, max: 8 },
  cameras: ['side25d', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Laufe mit A/D oder Pfeiltasten (im 3D-Verfolger auch W/S) bzw. mit dem linken Stick über die Plattformen zum Gipfelziel; Umschalt (Shift) oder der Stickdruck lässt dich rennen.',
    'Leertaste, A oder der Sprungknopf springt: kurz antippen hüpft flach, Halten springt hoch. In der Luft greift die Figur Kanten (hängen, hochziehen) und rutscht oder springt an Wänden ab.',
    'X oder C, Gamepad-X und der Knopf „Hecht“ lassen dich nach vorn hechten, am Boden und in der Luft; mit W bzw. dem Stick nach vorn steigst du Leitern hinauf. Kinderregel: Wer abrutscht, springt sanft zum letzten Checkpoint zurück.',
    'Eis, Förderbänder, Trampoline, Rutschen und Windzonen verändern den Lauf; Drehbalken und rollende Kugeln werfen dich nur ein Stück zurück. Im Online-Tisch kannst du Mitspielende anhechten – sie stolpern kurz, ohne Schaden.',
    'Die Zeit läuft im festen 60-Hz-Schritt vom ersten Schritt bis ins Ziel, alle Fahnen müssen in Reihenfolge erreicht sein. Deine Bestzeit bleibt auf dem Gerät, ihr Geist läuft beim nächsten Mal mit; Lern-Rätseltore (Taste F oder Linksklick, am Gamepad RT, am Handy der Knopf „Aktion“) öffnen Abkürzungen.',
  ],
  draft: false,
  hud: true,
};
