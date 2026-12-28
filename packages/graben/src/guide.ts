/**
 * Der Einstieg: Maulwurf Mats sagt zu jedem Handgriff einen Satz, vom ersten Loch bis zum ersten Werkzeug aus Eisen. Wo man ist,
 * ergibt sich allein aus Beutel, Werkzeug und Werkstatt; gemerkt wird nichts, und wer etwas schon hat, überspringt den Satz.
 * Die Sätze sind eingesprochen: Wer einen ändert, braucht eine neue Aufnahme (Klang-Repo `quests/`).
 */
import type { Bag, Gear, Station } from '@brett-und-blatt/werkort';
import { carriedUnits } from './carry';
import { nextGoal } from './goal';

export const GUIDE_SPEAKER = 'Maulwurf Mats';

/** Handgriff → Satz (`away`: neben dem Gebiet, `iron:way`: unterwegs zum Bohnerz), höchstens 90 Zeichen (drei Zeilen am Handy). Keine Tasten nennen: Er gilt für Finger, Maus und Controller. */
export const GUIDE_LINES: Readonly<Record<string, string>> = {
  dig: 'Hallo, ich bin Mats! Ziel auf den Boden und halte gedrückt: Schon gräbst du ein Loch.',
  'axe:wood': 'Alles landet in deinem Beutel. Jetzt brauchen wir Holz: Schlag einen Baum um.',
  'axe:limestone': 'Holz haben wir genug. Grab jetzt bei den grauen Felsen, dort liegt Kalkstein.',
  'axe:make': 'Das reicht für eine Axt! Öffne die Werkstatt und bau sie dir.',
  'bench:wood': 'Mit der Axt fällst du Bäume viel schneller. Hol Holz für eine Werkbank.',
  'bench:make': 'Genug Holz! Öffne die Werkstatt und stell die Werkbank auf.',
  'hoe:wood': 'An der Werkbank baust du eine Steinhacke. Dafür fehlt noch Holz.',
  'hoe:limestone': 'Für die Steinhacke fehlt nur noch Kalkstein von den grauen Felsen.',
  'hoe:make': 'Alles beisammen! Geh zur Werkbank und bau die Steinhacke.',
  'oven:clay': 'Jetzt gräbst du doppelt so schnell! Folge der Fahne zum Lehm für einen Ofen.',
  'oven:limestone': 'Lehm haben wir. Für den Ofen fehlt noch Kalkstein.',
  'oven:make': 'Das reicht für den Ofen! Öffne die Werkstatt und stell ihn auf.',
  'iron:way': 'Dein Ofen steht! Jetzt fehlt noch Bohnerz. Die Fahne zeigt dir den weiten Weg.',
  'iron:bog-iron': 'Hier sind wir richtig! Die rostroten Klumpen sind Bohnerz. Daraus wird Eisen.',
  'iron:wood': 'Der Ofen braucht auch Holz, sonst wird er nicht heiß.',
  'iron:stoke': 'Geh zum Ofen und füll ihn. Dann warten wir kurz.',
  'iron:take': 'Das Eisen ist fertig. Hol es aus dem Ofen!',
  'iron:make': 'Du hast Eisen! An der Werkbank wird daraus ein starkes Werkzeug.',
  away: 'Hier kannst du nicht graben. Folge der Fahne, dann kommst du zurück zu mir!',
  done: 'Dein erstes Werkzeug aus Eisen! Von hier an schaffst du es allein. Viel Spaß!',
};

/** Der Handgriff, der gerade dran ist; `done` ab dem ersten Werkzeug aus Eisen. */
export function guideStep(bag: Bag, gear: Gear, stations: readonly Station[], now: number): string {
  if (gear.tools.axe === 2 || gear.tools.hoe === 2) return 'done';
  if (gear.tools.axe === 0 && stations.length === 0 && carriedUnits(bag) === 0) return 'dig';
  return nextGoal(bag, gear, stations, now)!.step;
}
