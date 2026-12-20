# Drachenspiel: Lernmodus (Knappen durch Aufgaben verdienen)

Vorhaben #2075, Plan vom 20.12.2026. Entscheidung Cornelius: 1 Grundknappe je Zug, höchstens 5 Aufgaben je Zug.

## Regeln
- Option `knappen` = `quiz` plus Lernstoff (`lern`, Auswahlfragen, mindestens 8). Ohne Stoff spielt sich das Spiel wie bisher.
- Zugbeginn (`startTurn`): Knappen = 1 (Grundvorrat), danach bis zu `min(5, Obergrenze − 1)` Aufgaben. Richtig: +1 Knappe. Falsch: nichts, die Lösung samt Erklärung erscheint. „Genug, ich spiele“ und Zeitablauf beenden die Phase. Sternschnuppe, Karteneffekte und Erschöpfung wirken wie bisher.
- Lösungen stehen nur im Spielstand; die Sicht hat die Frage ohne Lösung, `lern` wird auf Name und Anzahl gekürzt.
- Bots: Zug `learnBot`, Trefferquote je Stufe wie in der Quiz-Hülle (50 / 70 / 90 %).

## Code
`packages/games/drachenspiel/src/lernmodus.ts` (Regeln der Aufgabenphase), Hooks in `rules.ts`, `ui/LearnPanel.tsx`, `QuizPanel` aus `packages/ui`. Tests `test/lernmodus.test.ts`.

## Offen
- L5 Balance (Partielänge, evtl. weniger Wimpel) mit Probespielen; Fragenreihenfolge nach Stufe; Ausgleich bei ungleichem Wissen.
- 3D-Tisch (`tisch.ts`) und VR zeigen die Aufgabenphase noch nicht.
- L6 Vorlernen: Aufgaben schon während des Gegnerzugs lösen (gleichzeitige Phase).
- Falsch beantwortete Fragen später im selben Spiel wiederholen.
