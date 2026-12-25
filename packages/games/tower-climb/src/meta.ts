import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief des Spiels. Die Plattform liest ihn für das Menü, ohne das ganze
 * Spiel zu laden – deshalb steht er in einer eigenen, kleinen Datei.
 */
export const meta: GameInfo = {
  id: 'tower-climb',
  name: 'Turmbau',
  description: 'Klassenspiel mit Lernstoff: gemeinsam einen Turm gegen das steigende Hochwasser bauen, um die Wette klettern oder sich aus dem volllaufenden Stausee retten – mit Wagnis bei jeder Frage.',
  emoji: '🏰',
  players: { min: 1, max: 32 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['simultaneous', 'parallel', 'cooperative'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // Zurücknehmen würde nach der Auflösung die richtige Antwort verraten.
  noUndo: true,
  // Eigener Lernstoff über die Option `lern`: Auswahlfragen (auch Mathe-Vorlagen mit typischen Fehlern).
  learn: { kinds: ['choice'], min: 12 },
  howToPlay: [
    'Vor jeder Frage wählst du die Stufe: 🪨 Stufe 1 bringt einen Stein bzw. ein Stockwerk, 🧱 Stufe 2 zwei, ✨ Stufe 3 drei. Je höher die Stufe, desto schwerer die Frage und desto mehr Antworten stehen zur Wahl.',
    'Hochwasser: Alle bauen zusammen einen Turm. Jede richtige Antwort setzt Steine, eine falsche lässt einen Stein bröckeln. Das Wasser steigt erst langsam, dann immer schneller – baut höher als beim letzten Mal!',
    'Die Spielleitung (Platz 1) kann das Wasser dreimal für 30 Sekunden anhalten und dreimal anheben.',
    'Wettklettern: Jeder klettert am eigenen Turm. Richtig bringt dich nach oben, falsch heißt Sturz bis zum letzten Lager. Lager gibt es alle fünf Stockwerke.',
    'Wer am Ende am höchsten ist (bei Gleichstand mit weniger Stürzen), gewinnt; wer den Gipfel erreicht, beendet die Runde sofort.',
    'Stausee: Alle stehen auf dem Grund des leeren Beckens, jeder baut am eigenen Turm (je Stufe ein halbes Stockwerk). Nach 10 Sekunden wird Wasser hineingepumpt. Wen es erreicht, der ist raus; wer 24 Stockwerke schafft, ist auf der Dammkrone und gerettet.',
    'Nach einer falschen Antwort gibt es eine kurze Pause. Ohne eigenen Lernstoff gibt es Kopfrechenaufgaben.',
  ],
};
