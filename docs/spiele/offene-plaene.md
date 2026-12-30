# Offene Pläne (Stand 1.11.2026, ältere Übergabe)

**Was gerade Sache ist, steht in [`../UEBERGABE.md`](../UEBERGABE.md).** Diese Seite hält nur ältere Pläne und ihre Links fest.

Diese Seite enthält fachliche Übergaben und Links zu Detailplänen, aber **keinen maßgeblichen Aufgabenstatus**. Wünsche, Fehler, Prompts und Freigaben werden ausschließlich als [GitHub Issues](https://github.com/ichthys2k/brett-und-blatt/issues) verwaltet; [`PLANUNG.md`](../../PLANUNG.md) ist der Wegweiser mit fertigen Filter-Links; die frühere Liste liegt im Archiv #72. Alle früheren Claude-Dokumente sind jetzt als Markdown im Repo.

Vor der Arbeit ein von Cornelius auf `status: Ready` gesetztes Issue auswählen und im Issue mit Konto und Zweig kommentierend reservieren; keine Assignees oder Labels als Reservierung. Nur Cornelius erteilt Ready-Freigaben. Tests + `corepack pnpm check` + Rauchtest + Prüfstand und Blick im Browser bleiben Pflicht. Den eigenen Arbeitszweig committen und hochladen Agenten selbst (PR mit `Refs #…`); nach `main` und damit veröffentlicht wird nur auf Cornelius' Wort „deploy“. Keine Nachbauten bestimmter Verlagsspiele: eigene Namen, eigene Kernregel.

## 1. Marktplatz (W-041) – veröffentlicht (4817a5e)

Spiel: `packages/games/marketplace`, Plan: [`marktplatz.md`](marktplatz.md), Probe: [`marktplatz-probe.md`](marktplatz-probe.md). Verbleibende optionale Abschlussarbeiten sind in [Issue #73](https://github.com/ichthys2k/brett-und-blatt/issues/73); Status und Freigabe ausschließlich dort.

## 2. Grafschaft (W-039, Paket C; Marktstände ist fertig) – Spielmodul umgesetzt

**Stand 10.11.2026:** Das Spielmodul `packages/games/grafschaft` ist vollständig umgesetzt (Sechseck-Legespiel, 20 Hofaufträge, Bot „Landvogt“, SVG-Oberfläche mit Tavernen-Look, Server-Registrierung). Alle Tests, Vertragsprüfungen, Prüfstand und Rauchtests sind grün (PR für Issue #57).

Pakete A und B aus diesem Plan sind fertig und veröffentlicht (Nicht ärgern! zu sechst, Elf zuerst!, Sternhalma, Rübenacker; Kategorien-Sprint, Wer bin ich?, Verboten!).

## 3. Fehler

- **F-011** Kleine Bildschirme: die Grundkorrektur ist veröffentlicht. Verbliebene Enge und Handy-Abnahme sind in [Issue #68](https://github.com/ichthys2k/brett-und-blatt/issues/68) dokumentiert.

## 4. Kleine Wünsche

- **W-020** Spieler rund um einen Tisch: Pilot ausgerollt; verbleibender Umfang und Prüfung stehen in [Issue #53](https://github.com/ichthys2k/brett-und-blatt/issues/53) und im [Plan](spieler-am-tisch.md).
- W-048 Bildkarten mit Porträts ist erledigt; der historische Eintrag bleibt im [Migrationsarchiv #72](https://github.com/ichthys2k/brett-und-blatt/issues/72).

## 5. Klang und Musik (brauchen Cornelius' Auswahl)

Ablauf in [`klaenge-alle-spiele.md`](klaenge-alle-spiele.md), Werkzeuge im privaten Klang-Repo. Neue Klänge nur nach seiner Auswahl.

- **W-005** Narrenhof: Sprachaufnahmen der Kombis ([Issue #50](https://github.com/ichthys2k/brett-und-blatt/issues/50)).
- **W-007** Eins! Flip: eigene Musik je Kartenseite ([Issue #51](https://github.com/ichthys2k/brett-und-blatt/issues/51)).
- **W-014** weitere Stücke für die Playlists ([Issue #52](https://github.com/ichthys2k/brett-und-blatt/issues/52)).
- **W-047** Suno-Playlists einbinden ([Issue #59](https://github.com/ichthys2k/brett-und-blatt/issues/59)).

## 6. Konzepte (Pläne fertig, warten auf Entscheidung)

- **W-025/W-026** Taverne-Aussehen und Drachenspiel im Mittelalter: [Issue #55](https://github.com/ichthys2k/brett-und-blatt/issues/55), [Issue #56](https://github.com/ichthys2k/brett-und-blatt/issues/56), [`taverne-und-drachenspiel.md`](taverne-und-drachenspiel.md).
- **W-027** Spiele für viele Spieler: Welle 1 fertig ([`klassenspiele.md`](klassenspiele.md)); weitere Themen in [`spiele-fuer-viele.md`](spiele-fuer-viele.md) sind Referenzen, keine Arbeitsfreigaben. Vor einer Umsetzung braucht jedes Thema ein eigenes Issue und Cornelius’ Ready-Freigabe.
- **W-044** Drachenspiel-Ausbau abgeschlossen: [`drachenspiel-ausbau.md`](drachenspiel-ausbau.md); historischer Eintrag im [Migrationsarchiv #72](https://github.com/ichthys2k/brett-und-blatt/issues/72).
- **Turniere (W-053):** [Issue #62](https://github.com/ichthys2k/brett-und-blatt/issues/62) enthält den Prüfstatus; [`turnier.md`](turnier.md) bleibt die fachliche Referenz.
- **Spielerpass (Vorhaben #135, 8.11.2026):** Fortschritt, Familie an einem Gerät, Klassen mit Profilen, Klassenausweise, PIN/Passwort, Google/Microsoft und Lernen hinter dem Spielerausweis; Plan in [`spielerpass.md`](spielerpass.md), Schritte #136–#159 sowie #101 und #103.
- **Anki-kompatible Lernpakete (#101):** Schritte L1 bis L8 (#218 bis #225) sind umgesetzt und warten auf Cornelius' Prüfung, ebenso der Rundlauf mit echten Anki-Paketen und die Einrichtung von R2; Stand und Dateien in [`spielerpass.md`](spielerpass.md) (Abschnitte „Stand #101"), Bericht und Entscheidungen in [`anki-recherche.md`](anki-recherche.md). Folge: einheitliches Kartensystem (#270).
- **KI-Lernpakete für Klassen (Vorhaben #1051, 30.11.2026):** Konzept in [`ki-lernpakete.md`](ki-lernpakete.md). Schritte P1 Zeitfenster (#1052), P2 KI im Browser mit eigenem Schlüssel (#1053), P3 Foto als Vorlage (#1054), P4 Plattform-Schlüssel und Kontingente (#1055, erst nach Datenschutz-Klärung), P5 Schul-Bibliothek (#1056), P6 Schüler-KI (#1057, nach P4); alle `status: Idee`.
- **Spielersuche „Ich will spielen“ (W-063, [Issue #65](https://github.com/ichthys2k/brett-und-blatt/issues/65), 12.11.2026):** Konzept ohne freien Chat (Zettel, Zustimmung, automatischer Raum) in [`spielersuche.md`](spielersuche.md); alle Fragen sind entschieden. Teil 1 (Abstimmung am Rundenende, #298) und Teil 2 (Anfrage für Neue, #299) sind veröffentlicht, Teil 3 (Schwarzes Brett, #65) ist veröffentlicht, die zweite Stufe (Ausblenden, Raum-Zettel, Filter) ist umgesetzt; alle warten auf Cornelius' Prüfung.
- **Web Push für Turniere und Fernpartien (#242):** Fragen entschieden am 10.11.2026, Schritt-für-Schritt-Fahrplan zur Übergabe an einen anderen Agenten in [`web-push.md`](web-push.md); steht auf `status: Ready` (freigegeben am 10.11.2026), begonnen ist es noch nicht. Die Kalenderdatei (#243) ist fertig.
- **Turniersoftware (W-058):** Recherche und Gesamtkonzept für Online- und Vor-Ort-Turniere in [`turniersoftware.md`](turniersoftware.md) ([Issue #63](https://github.com/ichthys2k/brett-und-blatt/issues/63)). Stufe 0–2 fertig; Stufe 3 ([Issue #127](https://github.com/ichthys2k/brett-und-blatt/issues/127)): Teil 1 Turnierabend, Teil 2 Spieleabend (#129), Teil 3 Tischrunden und Teil 5 Best of N (#131) fertig, offen nur Teil 4 Teams (Übergabe-Hinweise im Konzept). Danach Stufe 4–6.

- **Maulwurfsgänge (#457, Glied M5):** Wappen (#568), Bot-Porträt „Wühlmaus“ (#567), Klangauswahl und Prüfliste vor dem Freischalten: [`maulwurfsgaenge-freischalten.md`](maulwurfsgaenge-freischalten.md).
- **Konsolen-Oberfläche (Vorhaben #607, 20.11.2026):** zuschaltbare Darstellung für Controller, Steam Deck und Fernseher (Bibliothek mit Regalen, feste Tasten, Controller-Eignung je Spiel). Plan in [`konsole.md`](konsole.md), Maße und Tasten in [`konsole-styleguide.md`](konsole-styleguide.md), Schritte K0–K11 als Unter-Issues #608–#625 (alle `status: Idee`).
- **Konsole überall (Vorhaben #635, 21.11.2026):** Die Konsolen-Oberfläche wird Standard auf jedem Gerät (mit Hochformat), und alle Menüs außerhalb der Partie werden aus gemeinsamen Bausteinen neu gebaut. Plan in [`konsole-ueberall.md`](konsole-ueberall.md), Muster und Bausteine im [Styleguide](konsole-styleguide.md) (Abschnitte 9–13), Schritte U1–U16 als Unter-Issues #636–#654 (alle `status: Idee`). Die Oberfläche in den Partien ist Phase 2.
- **Questsystem (Vorhaben #1648, 17.12.2026):** Plan [`quests.md`](quests.md). Phase Q1 (#1649 bis #1653) ist umgesetzt; Q2 bis Q7 (#1654 bis #1659) sind `status: Idee`.
- **Belohnungen (#324):** Die Schritte 1 bis 8 sind umgesetzt (Konzept und Stand: [`belohnungen.md`](belohnungen.md)). Offen: Rahmenbilder ([Issue #598](https://github.com/ichthys2k/brett-und-blatt/issues/598)) und eine Quelle für den Rahmen im Online-Profil.

## 7. Welten & Abenteuer (vorhaben #1611, Stand 17.12.2026)

Plan und Stand: [`welten-engine.md`](welten-engine.md) (Abschnitt „Stand 17.12.2026“). Etappen W0 bis W9 sind umgesetzt; die Pilotspiele Gipfelhüpfer, Brezelbach 3D und Klötzchenland sind in der Bibliothek unter „Welten & Abenteuer“.

Offen:
- [Issue #1672](https://github.com/ichthys2k/brett-und-blatt/issues/1672): Weltzustand auf dem Server speichern und Nachzüglern schicken (`status: Idee`).
- Questsystem Q5 Welten-Quests ([Issue #1657](https://github.com/ichthys2k/brett-und-blatt/issues/1657), `status: Idee`): nur Q5.1 (#1668) ist umgesetzt.
- [Issue #1689](https://github.com/ichthys2k/brett-und-blatt/issues/1689): Klötzchenland lebendig machen (Tiere, Tag und Nacht, Emotes), `status: In progress`.
- [Issue #1690](https://github.com/ichthys2k/brett-und-blatt/issues/1690): viertes Echtzeitspiel „Sammelfieber“ (Teamspiel), `status: In progress`.
- Geräteprüfung auf Meta Quest 3 und Handy durch Cornelius.

## 8. Zurückgestellt

- **W-024** Discord: zurückgestellt in [Issue #54](https://github.com/ichthys2k/brett-und-blatt/issues/54); [`discord.md`](discord.md). Wichtig: Discord in Deutschland erst ab 16, also nie für Schulklassen.
- **W-040** Zeitband: kein eigenes Spiel (Entscheidung 5.12.2026), die Regeln sind die Spielart „Zeitband“ im Zeitstrahl ([#1360](https://github.com/ichthys2k/brett-und-blatt/issues/1360)); [Issue #58](https://github.com/ichthys2k/brett-und-blatt/issues/58) geschlossen. Musikpakete bleiben mit #52 zurückgestellt.
- **Plattenjahr** (privat, unverlinkt, Musik aus eigenen Spotify-Playlists): Idee, Plan [`plattenjahr-privat.md`](plattenjahr-privat.md); [Issue #759](https://github.com/ichthys2k/brett-und-blatt/issues/759); umgesetzt bis auf Spotify Connect, in Prüfung. **Druckversion** mit QR-Karten und Scanner: umgesetzt (D1–D5), in Prüfung, Plan [`plattenjahr-druck.md`](plattenjahr-druck.md), [Issue #1112](https://github.com/ichthys2k/brett-und-blatt/issues/1112).

## Weitere Unterlagen

- [`abarbeitungsplan.md`](abarbeitungsplan.md) – historischer Etappenstand vom 31.10.; nicht mehr maßgeblich für offene Aufgaben oder Freigaben.
