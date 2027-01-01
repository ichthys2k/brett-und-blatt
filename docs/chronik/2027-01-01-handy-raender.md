## Handy: Ränder und „Weiter“-Knöpfe (1.1.2027)

- Eingeklappter Spieltisch (`apps/web/src/screens/Play.tsx`, `styles.css`): 4 px Innenabstand, der Zugrahmen pulsiert dort nur noch im Schein und verdeckt nichts mehr.
- Quizspiele rollen „Weiter“ bzw. „Das ist unsere Antwort“ ins Bild (`intoViewOnMount`, `packages/ui/src/intoView.ts`).
- Schiffe versenken quer: eigene Flotte mit Überschrift statt Knopf, dadurch ganz sichtbar. Wörter-Legespiel: Abstand zum Rand. Staffellauf: Vorlese-Knopf klein.
