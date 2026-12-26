# Vorlesen in weiteren Spielen (26.12.2026)

- Enten-Rallye (`packages/games/duck-rally`): Lautsprecher je Cockpit, Antworten mit der Nummer ihres Knopfs; von selbst nur bei einem Cockpit, im geteilten Bildschirm auf Knopfdruck. Solange vorgelesen wird, ist die Rennmusik leise und Zwischenansagen entfallen (`onSpeechActive` in `packages/ui/src/speech.ts`).
- Großer Preis (Frage, Antworten, Auflösung), Turm im Drachenei, Fragekarte der 3D-Tische, Schublade zum Tippen (`AnswerPad`) und „So wird gespielt“ (Spielseite und Fenster in der Partie).
- Offen: Die eingebauten Rätsel (`packages/engine/src/raetsel`) und die Anleitungen haben noch keine Aufnahmen und kommen über die Browserstimme.
