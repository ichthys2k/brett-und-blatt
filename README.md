# Brett & Blatt

Eine freie Sammlung von Karten-, Brett-, Würfel- und Lernspielen für den Browser – für Handy, Tablet, Desktop, Controller und Fernseher.

**Online spielen:** https://spiele.lipponer.de

- **Allein** gegen Bots in mehreren Stärkestufen
- **Zu mehreren an einem Gerät** (Hot-Seat)
- **Online** mit Freunden, der Familie oder der Klasse über einen Raumcode, ohne eigenes Konto (eine Anmeldung mit Google oder Microsoft ist freiwillig)

Die App lässt sich auf dem Handy installieren; was dort schon einmal offen war, geht danach auch ohne Internet. Jedes Spiel hat eine kurze Anleitung und ist mit Finger, Maus, Tastatur und Controller (Steuerkreuz und A) spielbar.

## Spiele

66 Spiele stehen in der Bibliothek, sortiert in vier Rubriken:

- **Strategie- & Brettspiele (12):** Schach, Vierer-Schach, Dame, Drachentürme, Go, Gomoku, Mühle, Reversi, Sternhalma, Vier in einer Reihe, Ultimate Tic-Tac-Toe, Tic-Tac-Toe
- **Karten- & Stichspiele (19):** Skat, Schafkopf, Doppelkopf, Binokel, Poker, Eins!, Mau-Mau, Elf zuerst!, Marktstände, Drachenspiel, Der Weg zum Drachenei, Narrenhof, Solitaire (Klondike, FreeCell, Spider, Pyramide), Quartett, Schwarzer Peter, Kartenblitz, Speed, Präsident, Zehn Stufen
- **Familien-, Lege- & Gesellschaftsspiele (31):** Wortgitter, Wort-Salat, Galgenmännchen, Kategorien-Sprint, Verboten!, Wer bin ich?, Bibel-Quiz, Die Schatzleiter, Schätzmeister, Mehrheitsfrage, Zeitstrahl, Nicht ärgern!, Marktplatz, Rübenacker, Flüsterwald, Domino, Farbe & Form, Schiffe versenken, Mäxle, Würfelblock, Tiefflug, Fix gefunden!, Paare finden, Bingo, Wölfe im Schafspelz, Obstglocke, Grafschaft, Wissensrad, Maulwurfsgänge, Klostergarten, Turmbau
- **Mathe- & Rechenspiele (4):** Enten-Rallye, Zielzahl, Teiler-Duell, Rechenmauer

Dazu kommen Quiz-Fassungen von Tic-Tac-Toe, Vier in einer Reihe und Schiffe versenken (vor jedem Zug eine Frage aus dem Lernstoff), die über den Lernen-Bereich starten. Weitere Spiele lassen sich als Module ergänzen.

## Was die Plattform außerdem kann

- **Konsolen-Oberfläche:** Reiter, Kacheln und Zeilen, die mit Finger, Maus, Controller und auf dem Fernseher gleich gut funktionieren, auch auf dem Steam Deck.
- **Gemalte Grafik:** Porträts, Avatare, Spielfelder, Karten und Kulissen sind nach und nach gemalt statt Emoji; in der Porträtgalerie bewegen sich erste Avatare.
- **Lernen:** Ein Lernen-Bereich mit Lernstoff im Anki-Format (eigene Pakete lassen sich einlesen), darunter 139 Mathe-Themenpakete für die Klassen 1 bis 7 nach dem Bildungsplan Baden-Württemberg (Grundschule, Sekundarstufe, Gymnasium). Lernspiele wie **Turmbau** lassen eine ganze Klasse gleichzeitig spielen: gemeinsam gegen das Hochwasser oder im Wettklettern.
- **Klassen, Turniere und Beamer:** Klassen mit eigenem Code, Turniere und ein Tisch-Bildschirm für den Beamer. Die **Party-Lobby** auf dem Beamer zeigt QR-Code, Raumcode und die Plätze mit Avataren; die Raumleitung verteilt die Plätze dort und startet mit Countdown.
- **Datenschutz-Schalter für Schulen:** Funktionen, die eine Datenschutz-Freigabe der Schule brauchen (etwa Auswertung je Kind, KI oder Fotos), sind eingebaut, in der öffentlichen Fassung aber ausgeschaltet.
- **Brezelbach:** ein kleines Backstuben-Dorf neben den Spielen, das mit jeder Partie wächst; der Ausrufer stellt jeden Tag einen Auftrag, der auf dem Startbildschirm erscheint.
- **3D und VR:** Viele Spiele haben einen 3D-Tisch in der Web-App; eine eigene VR-App für die Meta Quest spielt über dasselbe Protokoll mit.
- **Offenes Protokoll:** Fremde Clients dürfen Räume anlegen und mitspielen ([Protokoll](docs/protokoll.md)). Dazu gehören ein Text-Client für die Kommandozeile, eine Browser-Erweiterung für Chrome und Edge, ein KDE-Plasma-Widget und ein SNES-ROM „Brett & Blatt 16“.

## Selbst starten

Benötigt werden Node.js ab Version 22 und pnpm über corepack:

```bash
corepack pnpm install
corepack pnpm --filter @brett-und-blatt/web dev      # Web-App auf http://localhost:5173
corepack pnpm --filter @brett-und-blatt/server dev   # Spieleserver auf http://127.0.0.1:8787
corepack pnpm check                                  # Typprüfung, Tests und Build
```

Die Klänge und die Musik liegen aus Lizenzgründen nicht in diesem Repository; ohne sie läuft die App stumm.

## Dokumentation

- [Konzept](docs/KONZEPT.md): Entscheidungen, Aufbau, Spielmodul-Schnittstelle, Bots, Zeitlimits, Datenschutz, Fahrplan
- [Spielpläne](docs/spiele/README.md): ein Plan pro Spiel mit Regeln, Bot, Oberfläche und Tests
- [Chronik](docs/CHRONIK.md): was wann umgesetzt wurde
- [Mitmachen](CONTRIBUTING.md): Aufbau des Codes und wie man ein neues Spiel hinzufügt
- [Wünsche und Fehler](https://github.com/ichthys2k/brett-und-blatt/issues): werden als GitHub Issues gesammelt ([Wegweiser](PLANUNG.md))
- [Steam Deck und Controller](docs/steam-deck.md), [VR-App](docs/vr.md), [Betrieb](docs/betreiber.md)

## Grundsätze

- Kostenlos, ohne Werbung und ohne Tracker
- Datensparsam: kein Pflichtkonto, kein freier Chat, Daten in der EU
- Jedes Spiel ist gegen Bots spielbar
- Offen: Code und Inhalte stehen unter freien Lizenzen

## Lizenz

- **Code:** [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0)
- **Inhalte** (Grafiken, Sounds, Kartenmotive, Kartensets, Wortlisten, Lernstoff), soweit nicht anders angegeben: [Creative Commons Namensnennung – Weitergabe unter gleichen Bedingungen 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de) (CC BY-SA 4.0)
- Fremdcode und fremde Werke mit eigener Lizenz: [THIRD_PARTY.md](THIRD_PARTY.md)
