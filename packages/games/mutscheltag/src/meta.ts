import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'mutscheltag',
  name: 'Mutscheltag',
  description: 'Würfeln um die Mutschel nach dem Reutlinger Brauch: drei Würfel, fünf Spiele, wer verliert, bekommt Striche.',
  emoji: '🎲',
  players: { min: 2, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  // Die Würfel unter dem Becher (Wächter) sehen nur die, die gewürfelt haben, sonst ist alles offen; die Sicht
  // verbirgt sie trotzdem (Test), nur der Vertragscheck für „verdeckt“ passt nicht auf die anderen vier Spiele.
  patterns: ['open'],
  hiddenInformation: false,
  ruleVersion: 1,
  howToPlay: [
    'Am Mutscheltag würfelt man in Reutlingen um die Mutschel. Alle Spiele laufen mit drei Würfeln und reihum.',
    'Wer in einer Runde verliert, bekommt einen Strich. Nach den eingestellten Runden gewinnt, wer die wenigsten Striche hat.',
    'Wähle eines der fünf Spiele: Nacket\'s Luisle (die Zahlen 1 bis 10 hinauf und wieder hinunter würfeln), Der Wächter bläst vom Turm (zwei Würfel unter dem Becher, der dritte wird geblasen), Langer Entenschiss (1, 2 und 3 gleichzeitig), Pasch oder Kleine Hausnummer (die kleinste dreistellige Zahl).',
    'Beim Wächter hebst du heimlich den Becher an, um deine zwei Würfel zu sehen; gewertet wird erst, wenn der dritte Würfel weggeblasen ist.',
    'Genaue Regeln der einzelnen Spiele und die Annahmen dazu stehen in der Spielbeschreibung.',
  ],
};
