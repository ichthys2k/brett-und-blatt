# Soziale Lobby-Funktionen für bis zu 64 Spieler

Vorhaben [#1865](https://github.com/ichthys2k/brett-und-blatt/issues/1865), Stand 18.12.2026. Plan-Dokument mit Recherche (Club Penguin, Toontown, Rec Room, Roblox, VRChat, Horizon u. a.) und Quellen: <https://claude.ai/artifact/NZyVd51YjAoFaomQdYyE2K>. Regeln: [`../jugendschutz.md`](../jugendschutz.md). Baut auf der Dorf-Lobby ([`welten-engine.md`](welten-engine.md), PR 1853) und dem Nahsprachchat (PR 1838).

## Entscheidungen (Cornelius, 18.12.2026)
- Öffentliche Lobby für Fremde: **Schnellsätze und Emotes**, kein Freitext, keine Sprache.
- Sprache in geschlossenen Kreisen (Raumcode, Familie, Klasse): ja, hinter `FREIGABEN`, unter 14 nur mit Elternschalter.
- Freitext für Klassen mit Lehrkraft: eigenes Vorhaben mit Datenschutz-Folgenabschätzung ([#1874](https://github.com/ichthys2k/brett-und-blatt/issues/1874)).
- Gruppen ab L4: bis 8, nur per Einladung.
- Ruhemodus in Klassen: Lehrkraft schaltet ein, Standard aus.
- L7 und L0 werden zuerst gebaut; L1 und L2 gehen nur zusammen live.

## Etappen
| Etappe | Issue | Inhalt |
| --- | --- | --- |
| L7 | #1866 | `docs/jugendschutz.md` |
| L0 | #1867 | Katalog und Netzregel (`packages/online/src/phrases.ts`) |
| L1 | #1868 | Schnellsatz-Rad, Blasen, Ruhemodus |
| L2 | #1869 | Personenkarte: Ausblenden, Stumm, Melden, Hilfeseite |
| L3 | #1870 | Neue Emotes, Highfive, Zeigemarkierung |
| L4 | #1871 | Gruppen bis 8 per Einladung |
| L5 | #1872 | Warte-Aktivitäten, Marktplatz-Tafel |
| L6 | #1873 | Sprache in geschlossenen Kreisen |
| – | #1874 | Freitext für Klassen (Konzept) |

## Schnellsätze (L0)
- 24 feste Sätze in vier Gruppen (Grüßen, Spielen, Hilfe, Danke), `LOBBY_PHRASES` in `packages/online/src/phrases.ts`. Neue Sätze nur **anhängen** (Nummern bleiben stabil); keine Zahlen, Links, Treffen oder Kontaktdaten (`packages/online/test/welt-schnellsaetze.test.ts` prüft das).
- Im Netz geht nur die Nummer: Welt-Ereignis `{ type: 'phrase', id, by }`, nie gerichtet. Der Server (`Room.receiveWorld`, `worldEventAllowed`) verwirft falsche Formen, begrenzt je Absender auf 1 Satz je 1,5 s und 8 je 30 s und verteilt nur an Mitglieder im Umkreis von 25 Blöcken (`PHRASE_RADIUS`; ohne bekannte Lage an alle).
- Die Oberfläche (Rad, Blasen, Ruhemodus) steht seit L1 in Klötzchenland (siehe unten); andere Welten senden noch keine Schnellsätze.
- Nicht zu verwechseln mit den Raum-Schnellnachrichten `PHRASES` in `protocol.ts` (Partie- und Raumchat).

## L1 und L2 in Klötzchenland (Stand 18.12.2026, Branch `claude/lobby-sozial-l1`)
**Schnellsätze (L1):** Öffnen über das Reaktionsrad (`G`, Steuerkreuz runter, Reaktionsknopf; im Raum mit dem Eintrag „Sagen und Leute“) oder den Knopf „Sagen und Leute“ in der Kopfzeile. Das Rad zeigt die vier Gruppen aus `LOBBY_PHRASE_GROUPS`, dazu „Leute“ und „Ruhemodus“; eine Gruppe öffnet ihre Sätze (je Gruppe bis zu 8 passen ins Rad). Gesendet wird nur `{ type: 'phrase', id, by }` über den Weg der Emotes, Abkühlzeit 1,5 s. Eigene und fremde Blasen stehen über den Köpfen (3,5 s, höchstens 6, nächste zuerst, `src/phrasen.ts`); zusätzlich läuft der Satz als Zeile im Ereignisband, damit Vorleser ihn hören. Eine eigene HUD-Aktion mit Taste gibt es bewusst nicht: `hudContractChecks` verlangt für jede Aktion einen Touch-Knopf im HUD-Raster, und die Daumenzone ist voll. Die Taste `G` und der Kopfzeilenknopf decken Tastatur, Controller und Touch ab.
**Ruhemodus:** lokaler Schalter (Knopf in der Kopfzeile oder im Rad), gespeichert unter `brett-und-blatt:ruhemodus`. Er blendet fremde Blasen und fremde Emotes aus (auch die Zeilen im Ereignisband); Senden bleibt erlaubt, eigene Blasen bleiben sichtbar. Die Erzwingung durch Lehrkräfte (Raumleitung schaltet den Ruhemodus für alle ein) folgt später.
**Personenkarte (L2):** „Leute“ im Rad listet die Personen in der Welt; Antippen öffnet „Diese Person“ mit **Ausblenden** (Figur, Emotes, Blasen und Sätze weg, nur lokal und nur für diese Sitzung; Wieder-Einblenden geht an gleicher Stelle), **Melden** (Knopf, dann „Ja, melden“: zwei Klicks, ohne Konto, ohne Begründung; die Person ist danach auch lokal ausgeblendet) und einem dauerhaft sichtbaren Hilfehinweis mit Nummer gegen Kummer **116 111** und TelefonSeelsorge **0800 111 0 111** (`src/personen.ts`, `HELP_CONTACTS`). **Cornelius prüft beide Rufnummern und die Texte vor dem Livegang.** **Stumm** entfällt: Klötzchenland hat noch keinen Sprachchat (kommt mit L6, dann an `packages/rtc/src/voice.ts` anbinden).
**Server:** Bisher konnten nur Tavernen `reportMember`. Seit L2 gilt dieselbe Regel (`TavernReports`, zwei verschiedene Meldende, 10 Minuten, `hiddenUntil` in der Mitgliederliste, Welt-Ereignisse und Posen der Person werden verworfen) auch in Welt-Räumen (`Room.moderated()`); normale Räume lehnen Melden weiter ab. Test: `packages/online/test/welt-melden.test.ts`.
**Offen:** Zurück-an-meinen-Platz-Knopf, Ruhemodus durch Lehrkräfte, Schnellsätze in Gipfelhüpfer und anderen Welten, Prüfung im echten Browser (Blasen-Lage, Controller-Fokus im Rad), Wiederholte Meldungen mit Ausschluss bis zum nächsten Tag, Meldungen an den Betreiber mit Zeitpunkt und Kennung (L7-Zusage, noch kein Server-Protokoll).
