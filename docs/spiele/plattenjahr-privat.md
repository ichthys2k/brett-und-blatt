# Plan: Plattenjahr – privates Lieder-Zeitstrahl-Spiel mit Spotify (unverlinkt)

Nov 23, 2026 · Umgesetzt am 23.11.2026 (Schritte 1–3, Spotify Connect als Ersatz noch offen) · [Issue #759](https://github.com/ichthys2k/brett-und-blatt/issues/759)

## Kurzfassung

Cornelius möchte ein Lieder-Zeitstrahl-Spiel mit echter Musik aus seinem Spotify-Premium-Konto **in Brett & Blatt**, aber nicht öffentlich angeboten: ohne QR-Codes, nicht in der Bibliothek, nur über einen Direktlink. Name **Plattenjahr**, Spiel-id `record-year`.

- **Musik nur aus eigenen Spotify-Playlists** – keine Liedliste im Repo, keine Klangdateien.
- **Unverlinkt:** neuer Steckbrief-Schalter `unlisted: true`. Das Spiel erscheint weder in der Bibliothek noch in Suche, Reitern, Bildschirmfotos oder Kacheln, öffnet aber über `#/neu/record-year`.
- **Die echte Sperre ist Spotify, nicht ein Geheimcode.** Der Quellcode ist öffentlich (AGPL), ein Code in der Seite wäre also für jeden lesbar. Eine Spotify-App im Entwicklermodus können aber nur die Premium-Konten benutzen, die der Besitzer der App von Hand einträgt (Stand 2026: höchstens 5 je App). Ohne eingetragenes Konto läuft kein einziges Lied.
- **Die Client-ID steht nicht im Repo:** Wer spielen will, legt im Spotify-Entwicklerbereich eine eigene App an und trägt deren Client-ID einmal im Spiel ein (nur auf dem Gerät gespeichert). Das Repo enthält damit nur eine allgemeine Anbindung „eigene Spotify-App verbinden“.
- **Nur an einem Gerät:** Solo, Hot-Seat und Tisch-Bildschirm. Nicht online, nicht in der VR-App, nicht im SNES-ROM.

## Bewusst getroffene Abweichung von Zeitband

[`zeitband.md`](zeitband.md) (W-040, Issue #58) legt für das öffentliche Spiel fest: „Keine echten Hits, kein Spotify.“ Das gilt dort weiter. Plattenjahr ist eine **private Ausnahme**, die Cornelius am 23.11.2026 ausdrücklich gewählt hat („Nur Spotify, unverlinkt“). Die Risiken stehen unten und bleiben bestehen.

## Risiken (ehrlich)

| Punkt | Stand (kein Rechtsrat) | Folge |
| --- | --- | --- |
| Spotify-Entwicklerregeln | Spiele und Quizze sind ausdrücklich verboten, als Beispiel nennt Spotify „Name that tune“ ([Policy](https://developer.spotify.com/policy/), [Compliance Tips](https://developer.spotify.com/compliance-tips)). Das gilt auch im Entwicklermodus. | Spotify kann die App (Client-ID) sperren. Für das Konto selbst ist kein Risiko bekannt. Erweiterter Zugang ist ausgeschlossen. |
| Öffentliches Repo | Die Anbindung ist im AGPL-Code sichtbar. | Das Spiel bleibt unverlinkt, wird nicht beworben und nicht in Changelog, Spielseite oder Bildschirmfotos gezeigt. |
| Entwicklermodus | Seit 2026 Premium-Pflicht für alle Nutzer, Obergrenze eingetragener Konten ([Februar 2026](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security), [Juli 2026](https://developer.spotify.com/blog/2026-07-23-web-api-quota-updates)). | Ein Spotify-Konto mit Premium reicht für einen Spieleabend: Musik spielt nur das Gerät des Gastgebers. |
| Endpunkte im Entwicklermodus | **Vor Arbeitsbeginn prüfen:** Ob „eigene Playlists lesen“, `release_date` der Alben, Web Playback SDK und „Wiedergabe starten“ im Entwicklermodus 2026 noch uneingeschränkt gehen. Die Cloud-Sitzung vom 23.11. konnte developer.spotify.com nicht abrufen. | Fällt einer davon weg, ist der Plan hinfällig. |
| Jugendschutz | Spotify-Konto und echte Liedtexte. | Nie für Klassen, nicht im Lernbereich, kein Übungslink. |

## Spielidee (seit 02.12.2026, #1104)

Auf Cornelius' Wunsch folgt Plattenjahr nicht mehr den Zeitband-Regeln, sondern den bekannten Regeln eines Musik-Zeitstrahl-Spiels. Spielprinzip übernommen; Name, Gestaltung und Texte sind eigene (kein fremder Spiel- oder Rufname, kein Rechtsrat).

- **Eigene Reihe** je Person oder Team, Start mit einem offenen Lied. Spielarten: jede Reihe für sich, zwei Teams (nach Sitzordnung im Wechsel), gemeinsam (eine Reihe).
- **Reihum:** Ein Lied läuft, wer dran ist, legt es in eine Lücke. Frage im Spiel: „Aus welchem Jahr stammt dieses Lied?“ (passt zu Erscheinungs- und Entstehungsjahr).
- **„Einwurf!“** (Name von Cornelius gewählt): Vor dem Aufdecken dürfen andere Parteien für 1 Marke eine andere Lücke wählen (jede Lücke nur einmal, je Partei ein Ruf). Liegt nur der Ruf richtig, geht das Lied dorthin.
- **Ansage:** Titel und Interpret werden laut gesagt, dann „Gilt“ oder „Gilt nicht“. Original: bringt 1 Marke (höchstens 5), auch bei falscher Lücke. Profi: nötig, um das Lied zu behalten oder zu bekommen. Experte: dazu das genaue Jahr.
- **Marken:** Start Original 2, Profi 5, Experte 3, gemeinsam 5. 1 = überspringen, 3 = Lied kaufen (nur wenn man dran ist). In Profi und Experte gibt es keine neuen.
- **Gemeinsam:** Ein verpasstes Lied kostet eine Marke; fehlt sie oder sind die Lieder aus, ist verloren.
- **Ende:** Zielzahl in der Reihe (5, 10, 15; Standard 10). Ist der Stapel leer, gewinnt die längste Reihe, bei Gleichstand die mit mehr Marken.
- **Probedeck:** Titel stehen offen, deshalb keine Ansage; es zählt nur die Lücke.
- **Abweichungen vom Vorbild:** Kaufen nur im eigenen Zug; bestätigt wird am einen Gerät auf Zuruf.

## Ablauf mit Spotify

1. **Einmalig verbinden:** Auf der Einrichtungsseite trägt man die Client-ID ein und meldet sich über Spotify an (OAuth mit PKCE, ohne Geheimnis im Browser; Rückleit-Adresse `https://spiele.lipponer.de/spotify/index.html` und `http://127.0.0.1:5173/spotify/index.html`). Der Zugangsschlüssel liegt nur im Browser (`localStorage`) und geht nie an den Spieleserver.
2. **Playlist wählen:** Liste der eigenen Playlists, oder einen Playlist-Link einfügen.
3. **Jahre prüfen:** Aus `album.release_date` kommt das Jahr. Bei Best-of-Alben und Remastern stimmt es oft nicht, deshalb gibt es eine Prüfliste (Titel, Interpret, Jahr), in der man Jahre korrigiert oder Titel ausschließt. Die Korrekturen speichert das Gerät je Playlist und kann sie als JSON aus- und einlesen. Sie kommen nicht ins Repo.
4. **Spielen:** Die Oberfläche füllt über `GameUi.prepareOptions` die verborgene Option `deck` (Muster wie bei den verborgenen Optionen anderer Spiele). Gemischt wird über den Seed-Zufall, der Spielstand bleibt reines JSON.
5. **Wiedergabe:**
   - **Bevorzugt Web Playback SDK** im Browser des Gastgebers (PC, Laptop, Fernseher). Geht nicht in Handy-Browsern und braucht DRM (Widevine): Chrome, Edge und Firefox gehen, ein reines Chromium unter Linux oft nicht.
   - **Ersatz Spotify Connect:** Das Spiel startet das Lied auf einem gewählten Gerät (Lautsprecher, Fernseher, Handy-App). Auf einem Handy zeigt die Spotify-App den Titel an. Das Spiel weist darauf hin, damit man es umdreht.
   - Jedes Lied startet an einer zufälligen Stelle (30 bis 60 s nach Beginn), damit nicht immer der bekannte Anfang kommt. Wiederholen, Pause und Lautstärke gibt es in der Kopfzeile.

## Umsetzung in Brett & Blatt

- **Schalter `unlisted`** in `GameInfo` (`packages/engine`): `registry.ts` blendet aus wie bei `draft`, `findGame` findet das Spiel weiter. Rauchtest, Bildschirmfotos, Platz-Messung und Controller-Audit überspringen `unlisted` wie `draft`. Die Konsolen-Eignung bekommt trotzdem eine Zeile in `controllerGrades.json` (mit Steuerkreuz und A spielbar). Die Spielseite und `#/spiele` zeigen es nicht, die Sitemap ebenfalls nicht.
- **Spielmodul `packages/games/record-year`** (Stand 23.11., Regeln ersetzt durch #1104): 1 bis 8 Plätze, `modes: ['solo', 'hotseat']`, gleichzeitige Züge `placeMark` und `confirm`. Jahr, Titel und Interpret der laufenden Karte stehen erst nach der Auflösung in der Sicht. Die Sicht nennt vor der Auflösung nur eine neutrale Kartenkennung. Die Oberfläche des Gastgebers sucht dazu die Spotify-URI in ihrem selbst geladenen Deck und spielt sie ab, zeigt aber nichts davon an. `describeMove` mit Zugtexten, Bot „Ohrwurm“ mit Unschärfe je Stufe (wie der Zeitfuchs).
- **Tests:** `gameContractChecks` mit einem erfundenen Testdeck ohne Spotify, Regeltests für Wertung, gleiche Jahre und Ansage-Bonus. Prüfstand mit `PRUEFSTAND_SPIELE=record-year`.
- **Spotify-Anbindung in eigener Datei** `packages/games/record-year/src/ui/spotify.ts`: PKCE-Anmeldung, Playlists, Prüfliste, Wiedergabe. Keine Fremdbibliothek. Das SDK lädt Spotify von `sdk.scdn.co`, das kommt in `THIRD_PARTY.md` als externer Dienst.
- **CSP:** Die Hauptseite (`apps/web/csp.ts`) erlaubt nur eigene Skripte. Damit sie streng bleibt, läuft die Spotify-Wiedergabe in einer **eigenen Seite `spotify/index.html`** mit eigener CSP (`script-src https://sdk.scdn.co`, `connect-src https://api.spotify.com https://accounts.spotify.com`, `frame-src https://sdk.scdn.co`). Das Spiel spricht mit ihr per `postMessage` über ein unsichtbares iframe. Die Seite ist zugleich die OAuth-Rückleitung.
- **Nicht dabei:** Spieleserver (`onlineGames`), VR-Katalog, SNES, Lernpakete, Turniere, Musik-Playlist der Plattform (`ownMusic: true`, die Hintergrundmusik verstummt).

## Stand der Umsetzung (23.11.2026)

- ✅ Schalter `unlisted`, Spielmodul mit Probedeck, Spotify-Brücke mit Anmeldung, Playlists, Prüfliste und Web Playback SDK.
- **Abweichung:** Die Ansage wird nicht per Abstimmung bestätigt, sondern als Text eingetippt und mit Titel und Interpreten verglichen (kleine Tippfehler erlaubt). Am einen Gerät im Hot-Seat ist das fairer, weil niemand die Antworten der anderen sieht.
- **Abweichung:** Kein Zuschlag für frühes Festlegen – der Baustein `makeRoundGame` kennt keine Zeitpunkte.
- ✅ **Spotify Connect (02.12.2026, #1112 D1):** In der Einrichtung „Wiedergabe“ wählt man „Dieser Browser“ oder ein Spotify-Gerät (`src/ui/devices.ts`, Wahl in `bub-plattenjahr:geraet`). Abspielen, Pause und Fortsetzen laufen dann über die Web API auf dem Gerät; die Lautstärke regelt man dort selbst. Bei Handy und Tablet warnt das Spiel, dass die Spotify-App den Titel zeigt.
- **Offen:** Die Spotify-Schnittstellen sind nicht mit einem echten Konto geprüft – das muss Cornelius einmal am PC tun.
- Spotify erlaubt im Entwicklermodus seit Februar 2026 höchstens **5** eingetragene Konten je App (nicht 25).

## Umbau auf die neuen Regeln (02.12.2026, #1104)

- ✅ `src/rules.ts` als eigenes reihum gespieltes Modul (nicht mehr `makeRoundGame`), `ruleVersion` 2, `privateViews: false`, Bot „Ohrwurm“ mit Bedenkpausen, damit Menschen zuerst rufen können.
- ✅ Oberfläche mit eigener Reihe, Rufen, Bestätigen; getippte Ansage entfällt.
- Jahre für die eigene Playlist: Korrekturdatei außerhalb des Repos, über „Jahre prüfen“ → „Korrekturen laden“.
- Die Abschnitte „Entscheidungen“ zur Wertung (Band, Punkte, Ansage-Bonus) sind damit überholt.

**Recherchierte Jahre im Code (02.12.2026, Cornelius' Wunsch):** Die Jahre von Edition 1 stehen in `src/edition1-years.ts`, je Lied nur als Fingerabdruck der Spotify-URI (`src/song-key.ts`) mit Jahr – weiterhin keine lesbare Liedliste im Repo. Vorrang: eigene Korrektur am Gerät, dann Edition 1, dann Albumjahr. Neu erzeugen nach Änderungen an der Tabelle (außerhalb des Repos): `node scripts/plattenjahr-jahre.mjs <hitster-edition1-jahre.csv>`.

**Druckversion (02.12.2026, Idee):** QR-Karten zum Ausdrucken und ein Scanner am Handy, Plan [`plattenjahr-druck.md`](plattenjahr-druck.md), [Issue #1112](https://github.com/ichthys2k/brett-und-blatt/issues/1112).

## Fahrplan

1. **Vorab:** Endpunkte im Entwicklermodus 2026 prüfen (Tabelle oben). Eine Spotify-App für Cornelius anlegen und das eigene Konto eintragen.
2. **Schritt 1:** `unlisted` in Engine, Web-App und Skripten, mit Tests.
3. **Schritt 2:** Spielmodul mit Testdeck, ohne Spotify spielbar, mit Platzhalter statt Musik.
4. **Schritt 3:** `spotify/index.html` mit Anmeldung, Playlist-Wahl, Prüfliste und Web Playback SDK.
5. **Schritt 4:** Spotify Connect als Ersatz, Tisch-Bildschirm, Feinschliff.

Jeder Schritt auf eigenem Zweig mit `corepack pnpm check`, Rauchtest der übrigen Spiele, Prüfstand und Blick im Browser.

## Entscheidungen (23.11.2026)

- **Wiedergabe:** Web Playback SDK im Browser des Gastgebers (PC, Fernseher). Spotify Connect nur als Ersatz, deshalb in Schritt 4 nachrangig.
- **Geräte:** Hot-Seat an einem Gerät. Tisch-Bildschirm mit Handys entfällt vorerst.
- **Wertung:** Jahr (Lücke im Band) plus Ansage-Bonus für Titel oder Interpret, die anderen bestätigen per Abstimmung.
- **Ausliefern:** im öffentlichen Build auf spiele.lipponer.de, nur unverlinkt (`unlisted`). Kein eigener Bauschalter.

## Offene Fragen an Cornelius

- [x] Name: **Plattenjahr**, id `record-year` (23.11.2026; Arbeitstitel war „Hörband“).
