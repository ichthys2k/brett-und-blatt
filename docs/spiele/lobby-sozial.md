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
- Die Oberfläche (Rad, Blasen, Ruhemodus) folgt in L1; bis dahin sendet kein Client Schnellsätze.
- Nicht zu verwechseln mit den Raum-Schnellnachrichten `PHRASES` in `protocol.ts` (Partie- und Raumchat).
