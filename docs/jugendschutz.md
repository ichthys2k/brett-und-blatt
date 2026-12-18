# Jugendschutzkonzept für soziale Funktionen (Stand 18.12.2026)

Gilt für jede Funktion, über die Spielerinnen und Spieler einander wahrnehmen oder ansprechen können (Lobby, Dorf, Taverne, Welten, Raumchat). Quelle der Entscheidungen: Cornelius, 18.12.2026; Recherche und Plan im [Plan-Dokument](https://claude.ai/artifact/NZyVd51YjAoFaomQdYyE2K), Spezifikation in [`spiele/lobby-sozial.md`](spiele/lobby-sozial.md). Kein Rechtsgutachten: Ob § 24a JuSchG und die DSA-Leitlinien für uns verbindlich sind, ist offen; sie gelten hier als Maßstab. Träger kirchlich: DSG-EKD.

## Grundsatz
Alle werden wie Kinder behandelt. Es gibt keine Altersabfrage und keine Ausweis- oder Gesichtsprüfung. Die öffentliche Lobby ist für alle kindgerecht voreingestellt.

## Leitplanken
1. **Fremde sehen nur Fantasienamen und feste Bausteine** (Schnellsätze, Emotes, Gesten), nie Freitext, Sprache, Bilder oder frei beschriftbare Objekte. Nichts, womit sich Namen, Zahlen oder Codes frei legen lassen (Lehre aus Toontown).
2. **Kommunikation ist abschaltbar:** je Person (Ausblenden, Stumm), je Raum (Leitung, Lehrkraft, Eltern) und als „Ruhemodus“. In Klassen schaltet die Lehrkraft den Ruhemodus ein; Standard aus.
3. **Melden, Ausblenden, Stummschalten und „Zurück an meinen Platz“** sind überall sichtbar, mit Touch, Maus und Controller bedienbar, Melden in höchstens 2 Klicks, ohne Konto, Begründung freiwillig, mit Hinweis auf Hilfe (Nummer gegen Kummer, TelefonSeelsorge; Rufnummern vor Aufnahme prüfen).
4. **Nichts wird gespeichert** außer Zählern (Meldungen mit Zeitpunkt und Kennung, ohne Inhalt). Sprache wird nie aufgezeichnet.
5. **Sprache und Freitext** nur in geschlossenen Kreisen (Raumcode, Familie, Klasse), hinter dem Schalter `FREIGABEN` (`packages/online/src/features.ts`), unter 14 nur mit Elternschalter. Freitext ist ein eigenes Vorhaben mit Datenschutz-Folgenabschätzung (#1874).
6. **Kein Kontakt per Namenssuche.** Einladungen gehen nur an Angesprochene in der Nähe; Gruppen bis 8.

## Folgen bei Meldungen
Zwei verschiedene Meldende blenden eine Person 10 Minuten für alle aus (wie in der Taverne). Wiederholt: Ausschluss bis zum nächsten Tag. Meldungen gehen mit Zeitpunkt und Kennung an den Betreiber (`docs/betreiber.md`).

## Zuständigkeiten
- Betreiber: Cornelius Lipponer. Meldungen prüfen, Vorfälle dokumentieren, bei Verdacht auf Grooming oder Selbstgefährdung: Beweise sichern (Kennung, Zeit), Betroffene schützen, Strafverfolgung und die kirchliche Präventionsstelle einbeziehen.
- Dieses Konzept wird vor jeder neuen sozialen Funktion geprüft und angepasst; ein Pull Request mit neuer Kommunikation verweist hier.

## Prüfliste für neue Funktionen
- [ ] Gibt es Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? (Dann nein.)
- [ ] Ist die Funktion je Raum und je Person abschaltbar?
- [ ] Erreicht man Melden, Ausblenden und Hilfe mit jedem Eingabegerät?
- [ ] Gibt es eine Ratenbegrenzung am Server und einen Umkreis?
- [ ] Wird etwas Personenbezogenes gespeichert? (Dann Datenschutztext und `docs/betreiber.md` anpassen.)
