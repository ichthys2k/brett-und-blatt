import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'team-relay',
  name: 'Teamstaffel',
  description: 'Die Klasse bildet Gruppen: Alle sehen die Frage, aber die Antworten sind auf die Geräte der Gruppe verteilt. Wer zuerst eine lange Serie richtiger Antworten schafft, gewinnt.',
  emoji: '🏃',
  players: { min: 6, max: 30 },
  modes: ['solo', 'online'],
  patterns: ['simultaneous', 'hidden'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung.
  noUndo: true,
  // Fragen mit vier Antworten aus dem Lernen-Hub; ohne eigenen Stoff kommen sie aus dem Kompendium.
  learn: { kinds: ['choice'], min: 12 },
  howToPlay: [
    'Beim Start werden alle zufällig in Gruppen zu drei oder vier geteilt. Jede Gruppe läuft für sich durch dieselben Fragen.',
    'Die Frage sehen alle in der Gruppe. Von den vier Antworten hat aber jedes Gerät nur ein oder zwei: Sprecht miteinander, wer die richtige hat!',
    'Wer die richtige Antwort auf dem Gerät hat, wählt sie und tippt „Das ist unsere Antwort“. Danach zeigt das Spiel die Lösung, und jemand aus der Gruppe tippt „Weiter“.',
    'Eine richtige Antwort verlängert die Serie der Gruppe um eins, eine falsche setzt sie auf null.',
    'Wer zuerst die Zielserie erreicht (normal 12 richtige in Folge), gewinnt für die ganze Gruppe. Sind alle Fragen durch, zählt die beste Serie.',
    'Die Tafel am Beamer zeigt den Fortschritt jeder Gruppe, aber keine Fragen.',
    'Computerspieler raten nur und lassen sich Zeit: Eine Gruppe spielt am besten mit Menschen auf allen Plätzen.',
  ],
};
