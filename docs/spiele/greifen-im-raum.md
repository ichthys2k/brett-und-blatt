# Greifen zwischen Freunden: Mitnehmen an der Hand (Movement-Reste #2064, Vorhaben #1758)

**Stand 21.12.2026:** Logik, Netz und Oberfläche gebaut, Pilot Klötzchenland (privater Raum).

## Regeln (nicht verhandelbar)
- Nur in privaten Räumen (Raumcode, Party, Klasse; der Raum ist der Kreis), nie in Dorf, Taverne oder offenen Räumen.
- Nur auf Einladung und Annahme; ohne Antwort verfällt die Einladung nach 10 s, nach einem Nein 5 s Pause.
- Jederzeit loslassen, von beiden Seiten, ohne Bedingung; der Knopf „Loslassen“ ist solange sichtbar, wie der Griff dauert.
- Kein Werfen, Schleudern, Schaden; keine Ketten; Ende bei Abstand über 5 Blöcken, nach 60 s, beim Verlassen oder bei Wechsel in eine öffentliche Welt.
- Keine Texte, nur feste Bausteine (vier Ereignisse, feste Hinweissätze).

## Bausteine
| Teil | Datei |
| --- | --- |
| Regeln, `GrabHost`, `grabHandPose` | `packages/welt3d/src/light/playerGrab.ts` |
| Verbindung zum Raum (`GrabLink`, Hinweistexte) | `packages/welt3d/src/light/grabLink.ts` |
| Drahtform und Servergrenzen | `packages/online/src/grab.ts`, `room.ts` (`receiveWorld`) |
| Klötzchenland: Ereignis, Folgen, Oberfläche | `packages/worlds/kloetzchenland/src/net.ts`, `ui/WorldStage.tsx` (`grabActions`, Schritt `grabFollowRef`), `ui/SozialMenue.tsx` |

## Ablauf
1. A öffnet die Personenkarte von B (oder wählt „Mitnehmen“ im Rad „Mehr Gesten“, nächste Person im Umkreis) und lädt ein (`invite`).
2. B sieht die Einladungsleiste („Ja“ / „Nein“) und antwortet (`ja` / `nein`). Beide prüfen unabhängig mit ihrer eigenen Sicht auf den Raum (privat, Abstand, belegt).
3. Nach „Ja“ folgt B dem Halter (Platz rechts neben A, `GRAB_HAND_OFFSET` 0,9 Blöcke, höchstens 6 Blöcke je Sekunde); A und B sehen die Leiste „… geht an deiner Hand“ mit „Loslassen“ (`los`).
4. Jede Seite beendet bei Abstand, Ablauf oder öffentlicher Welt von selbst und meldet es mit `los`.

## Schalter
Kein `FREIGABEN`-Schalter nach dem Vorbild von `features.ts`: Es wird nichts je Kind gespeichert und kein Plattform-Schlüssel genutzt (Begründung und Prüfliste in `docs/jugendschutz.md`). Sollte die Schule es doch freigeben müssen, wäre der Weg ein Schalter `welten-greifen` in `packages/online/src/features.ts` mit `featureOn` an der Server-Stelle in `receiveWorld` und `useFeature` bei `grabOn`.

## Steuerung
Keine neue feste Controller-Belegung (`PAD_EXCEPTIONS` unverändert): erreichbar über das Sozial-Rad und die fokussierbaren Knöpfe der Einladungsleiste.

## Offen
- Andere Welten mit privaten Räumen (Brezelbach 3D, Sammelfieber, Minigolf) binden denselben `GrabLink` an; die Welt liefert nur Lagen, Kreis (`GrabContext`) und Sendeweg.
- Freundschaft aus der Freundesliste (`areFriends`) statt Raum als Kreis, sobald Mitglieds- und Freundeskennung zusammenfallen.
- Kollision des Gehaltenen: er folgt der Lage am Boden, Wände prüft die normale Bewegung nur beim nächsten Schritt; Treppen und Sprünge folgen noch nicht.
- Ton und Animation der Hand (Arm zum Halter) fehlen; die Figur geht nur neben dem Halter her.
- VR: eigener Fächer-/Tafel-Knopf noch offen; Mitnehmen über das Sozial-Rad.
