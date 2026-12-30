# Jugendschutzkonzept für soziale Funktionen (Stand 18.12.2026)

Gilt für jede Funktion, über die Spielerinnen und Spieler einander wahrnehmen oder ansprechen können (Lobby, Dorf, Taverne, Welten, Raumchat). Quelle der Entscheidungen: Cornelius, 18.12.2026; Recherche und Plan im [Plan-Dokument](https://claude.ai/artifact/NZyVd51YjAoFaomQdYyE2K), Spezifikation in [`spiele/lobby-sozial.md`](spiele/lobby-sozial.md). Kein Rechtsgutachten: Ob § 24a JuSchG und die DSA-Leitlinien für uns verbindlich sind, ist offen; sie gelten hier als Maßstab. Träger kirchlich: DSG-EKD.

## Grundsatz
Alle werden wie Kinder behandelt. Es gibt keine Altersabfrage und keine Ausweis- oder Gesichtsprüfung. Die öffentliche Lobby ist für alle kindgerecht voreingestellt.

## Leitplanken
1. **Fremde sehen die selbst gewählten Namen (Entscheidung Cornelius 19.12.2026, Fantasienamen gestrichen) und nur feste Bausteine** (Schnellsätze, Emotes, Gesten), nie Freitext, Sprache, Bilder oder frei beschriftbare Objekte. Nichts, womit sich Namen, Zahlen oder Codes frei legen lassen (Lehre aus Toontown).
2. **Kommunikation ist abschaltbar:** je Person (Ausblenden, Stumm), je Raum (Leitung, Lehrkraft, Eltern) und als „Ruhemodus“. In Klassen schaltet die Lehrkraft den Ruhemodus ein; Standard aus.
3. **Melden, Ausblenden, Stummschalten und „Zurück an meinen Platz“** sind überall sichtbar, mit Touch, Maus und Controller bedienbar, Melden in höchstens 2 Klicks, ohne Konto, Begründung freiwillig, mit Hinweis auf Hilfe (Nummer gegen Kummer, TelefonSeelsorge; Rufnummern vor Aufnahme prüfen).
4. **Nichts wird gespeichert** außer Zählern (Meldungen mit Zeitpunkt und Kennung, ohne Inhalt). Sprache wird nie aufgezeichnet.
5. **Sprache und Freitext** nur in geschlossenen Kreisen (Raumcode, Familie, Klasse), hinter dem Schalter `FREIGABEN` (`packages/online/src/features.ts`), unter 14 nur mit Elternschalter. Freitext ist ein eigenes Vorhaben mit Datenschutz-Folgenabschätzung (#1874).
6. **Kein Kontakt per Namenssuche.** Einladungen gehen nur an Angesprochene in der Nähe; Gruppen bis 8.

## Namen über den Figuren (#2210, Entscheidung Cornelius 22.12.2026)
In allen gemeinsamen Welten steht der selbst gewählte Name über den Figuren der anderen: in öffentlichen Räumen nur ganz in der Nähe (8 m), in privaten Räumen und Klassenräumen bis 25 m. Je Gerät abschaltbar („Namen anzeigen“ im Weltmenü); Ausgeblendete bekommen kein Schild. Am Namensfeld steht der Hinweis, nicht den ganzen Namen zu nehmen; ein echter Name lässt sich technisch nicht erkennen.

## Spielfigur als Profilbild (26.12.2026)
Wer „Meine Figur“ als Profilbild wählt, wird anderen in Räumen, Lobby und Party als Figur gezeigt; die Wahl sagt das direkt an. Die Figur besteht nur aus festen Bausteinen (keine Fotos, kein Freitext), Gäste haben immer das Tier, und Klasse, Rangliste, Freunde, Organisation und Turnier zeigen weiter nur das Tier.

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

## Geprüft: Stillarbeits-Tiere (#1771, 18.12.2026)
Die Funktion misst im Klassenraum die Lautstärke (Mikrofon) und zeigt Tiere auf einer Wiese. Sie ist keine Kommunikationsfunktion zwischen Kindern; die Liste wurde trotzdem durchgegangen:
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Es gibt keine Verbindung zu anderen Geräten und keinen Server; die Wiese ist nur auf dem Gerät der Lehrkraft (Beamer) zu sehen. Sprache wird nicht aufgenommen, nur ein Pegelwert (Effektivwert) gelesen.
- [x] Abschaltbar? **Ja.** Das Mikrofon geht nur nach ausdrücklichem Tippen der Lehrkraft an, zeigt deutlich „Mikrofon an“, hat einen Knopf „Mikrofon ausschalten“ und endet beim Verlassen der Seite. Ohne Schalter `stillarbeit-mikrofon` in `FREIGABEN` (Produktion: aus) gibt es nur den Handmodus.
- [x] Melden, Ausblenden, Hilfe? **Nicht nötig:** Es sehen keine Fremden etwas voneinander; kein Kind wird einzeln gemessen oder genannt, es gibt keine Rangliste (Leitplanke 5 des Questsystems).
- [x] Ratenbegrenzung und Umkreis? **Nicht nötig,** keine Serveranfrage.
- [x] Wird etwas Personenbezogenes gespeichert? **Nein.** Gespeichert werden Einstellungen und je Klasse eine Tierzahl im Browser (`brett-und-blatt:stillarbeit`), nie Pegel, Aufnahmen, Namen oder Zeiten. Der Quest-Stand zählt nur ganze Tiere. Offen bleibt der Datenschutztext der Schule für den Mikrofonzugriff selbst; deshalb der Schalter.

## Geprüft: Passtiere der Klasse auf der Wiese (#1771, 19.12.2026)
Erweiterung der Stillarbeits-Wiese: Sie zeigt die Begleittiere der Kinder, die sich zuletzt in der Klasse angemeldet haben. Dafür speichert der Server je Mitglied Passtier und Anmeldezeit. Schalter `stillarbeit-klassentiere` (Produktion: aus, Freigabe steht aus).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Es geht nur ein streng geprüfter Kurztext (`<Art>.<Fell>.<Muster>` aus festen Listen); jeder andere Text wird verworfen. Kinder sehen die Tiere der anderen nicht, die Sicht enthält die Felder nur für die Klassenleitung, und die Wiese zeigt keine Namen.
- [x] Abschaltbar? **Ja.** Je Klasse über den Schalter (und Testliste); die Leitung kann die Tiere der Klasse in den Wiese-Einstellungen mit „Begleittiere“ abstellen. Aus: der Server speichert nichts, sendet nichts und löscht Reste; das Gerät des Kindes sendet nichts.
- [x] Melden, Ausblenden, Hilfe? **Nicht nötig:** Kein Kind sieht ein anderes; es gibt keinen Namen, keine Rangliste und keine Einzelauswertung auf der Wiese.
- [x] Ratenbegrenzung und Umkreis? **Ja, bestehend:** Die Aktion läuft über die Klassen-Route (Ratenbegrenzung des Servers); das Gerät meldet höchstens alle 30 Minuten je Klasse.
- [x] Wird etwas Personenbezogenes gespeichert? **Ja, wenig:** je Mitglied Tiertext und Zeitpunkt der letzten Anmeldung (Verhaltensdatum). Nichts davon ohne Schalter; nichts außer dem, was die Figur ohnehin an Tier hat (kein Name zusätzlich, kein Zubehör, nichts von der Figur des Kindes). Löschen: mit dem Mitglied (Verlassen, Entfernen), mit der Klasse (Auflösen, auch nach Ablauf), beim Ausschalten des Schalters. Offen: Datenschutztext der Schule für den Anmeldezeitpunkt; deshalb der Schalter.

## Geprüft: Ablegen und Kreiskiste (Item-System B, #2040, 19.12.2026)
Spieler können in privaten Welt-Räumen (Raumcode, Party, Klasse) Gegenstände ablegen und in eine gemeinsame Kiste legen. In öffentlichen Welten (auch in der Stadt Mutschelbach) und in der Taverne gibt es beides nicht (Server und Oberfläche prüfen es getrennt).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Nachrichten tragen nur die Kennung der Art, Zahlen, feste Rollen und Schalter; der Verlauf besteht aus festen Satzbausteinen mit dem selbst gewählten Namen. Kein Fremder kommt an die Kiste, nur der Kreis.
- [x] Abschaltbar? **Ja.** Die Leitung sperrt die Kiste (in Klassen die Lehrkraft) und bestimmt, wer nur einlegen darf; wer entfernt wird, verliert den Zugriff sofort; Rückschalter `WELT_BEUTE=0` am Server.
- [x] Melden, Ausblenden, Hilfe? **Wie in der Welt** (Menschenband); gemeldete und ausgeblendete Mitglieder werden vom Server abgewiesen (wie bei Weltgegenständen).
- [x] Ratenbegrenzung und Umkreis? **Ja:** höchstens 10 Schritte je Sekunde je Person; Ablegen nur nahe der eigenen Lage (12 Blöcke), Aufheben bis 5 Blöcke.
- [x] Personenbezogenes gespeichert? **Wenig, nur im Raum:** Inhalt, Einstellungen und ein Verlauf der letzten 40 Schritte mit Kennung und gewähltem Namen liegen im Schnappschuss des Raums und verschwinden mit ihm. Nichts je Kind außerhalb des Raums; offene Anteile eines Mitglieds fallen beim Verlassen in die Kiste zurück.

## Geprüft: Tauschfenster unter Freunden (Item-System C, #2041, 19.12.2026)
Zwei Personen im selben privaten Welt-Raum (Raumcode, Party, Klasse), die nah beieinander stehen, können Gegenstände tauschen, nur per Einladung mit Annahme. In öffentlichen Welten (auch in der Stadt Mutschelbach) und in der Taverne gibt es das nicht (Server und Oberfläche prüfen es getrennt). Hinter dem Schalter `welten-tausch`, in Produktion aus, bis Cornelius ihn bewusst freigibt.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Nachrichten tragen nur Kennungen von Gegenständen, Zahlen und feste Knöpfe; der Verlauf besteht aus festen Satzbausteinen mit dem selbst gewählten Namen. Keine Nachricht zwischen den Kindern, kein Fremder kommt heran.
- [x] Abschaltbar? **Ja:** Schalter `welten-tausch` (Server und Oberfläche), jeder Teilnehmer kann jederzeit abbrechen oder Einladungen ablehnen; nichts geht verloren (Rückgabe als Anteil).
- [x] Melden, Ausblenden, Hilfe? **Ja:** Knopf „Melden“ im Tauschfenster und im Verlauf (bestehende Melde-Funktion, blendet die Person aus); gemeldete und ausgeblendete Mitglieder werden vom Server abgewiesen.
- [x] Schutz vor Übervorteilung und Druck? **Ja:** Doppelbestätigung mit Prüffenster, jede Änderung setzt die Bestätigungen zurück, Hinweis bei stark ungleichem Tausch (kein Verbot, keine Zahl), Tageslimit von 10 Tauschen je Person, keine Zeitdruck-Anzeige.
- [x] Ratenbegrenzung und Umkreis? **Ja:** höchstens 10 Schritte je Sekunde je Person; Einladung nur bis 5 Blöcke, Abbruch jenseits von 8.
- [x] Personenbezogenes gespeichert? **Wenig, nur im Raum:** laufende Ablagen und offene Anteile (Kennung, Zahl) sowie der Tageszähler im Schnappschuss des Raums; der Verlauf (Namen, Gegenstände) nur im Speicher des Raums. Nichts je Kind außerhalb des Raums. Offen: Datenschutztext der Schule; deshalb der Schalter.


## Geprüft: Mitnehmen an der Hand (Movement-Reste #2064, Vorhaben #1758, 21.12.2026)
Eine Person kann eine andere im selben privaten Welt-Raum (Raumcode, Party, Klasse) bitten, sie „an der Hand“ mitzunehmen: Die Gefragte geht danach neben dem Halter her. Nur auf Einladung und Annahme, in öffentlichen Welten, im Dorf und in der Taverne gibt es das nicht (Server, Sender und Empfänger prüfen es getrennt). Kein eigener `FREIGABEN`-Schalter: Es werden keine Daten je Kind gespeichert, nur flüchtige Ereignisse im Raum.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Vier feste Ereignisse (`invite`, `ja`, `nein`, `los`) ohne Zusatzfelder; die Hinweise sind feste Sätze mit dem selbst gewählten Namen (`grabNoticeText`).
- [x] Abschaltbar? **Ja:** Wer eingeladen wird, kann ablehnen oder die Einladung verfällt nach 10 s; beide können jederzeit loslassen (Knopf „Loslassen“ immer sichtbar, ohne Bedingung und Wartezeit); der Ruhemodus blendet Einladungen aus. Der Griff endet von selbst bei Abstand über 5 Blöcken, nach 60 s, beim Verlassen und beim Wechsel in eine öffentliche Welt.
- [x] Melden, Ausblenden, Hilfe? **Ja:** Ausgeblendete und gemeldete Personen können nicht einladen, ihre Einladungen werden nicht gezeigt; Melden und Hilfe bleiben in der Personenkarte, in der auch der Knopf „An der Hand mitnehmen“ sitzt.
- [x] Schutz vor Zwang und Missbrauch? **Ja:** Ohne Annahme geschieht nichts; ein fremdes „ja“ oder „los“ zwingt niemanden (jede Seite folgt nur nach eigener Zustimmung). Kein Werfen, Schleudern oder Schaden, nur ein festes Maß (0,9 Blöcke) neben dem Halter mit Laufgeschwindigkeit; keine Ketten (wer hält oder gehalten wird, nimmt niemanden sonst), Pause von 5 s nach einem Nein.
- [x] Ratenbegrenzung und Umkreis? **Ja:** Einladungen wie Highfive begrenzt (höchstens 1 je Sekunde, 10 je 30 s), nur bis 2,5 Blöcke (plus Toleranz), höchstens 3 offene Einladungen an eine Person.
- [x] Personenbezogenes gespeichert? **Nein.** Weder auf dem Server noch im Pass; der Zustand lebt nur im Speicher der beiden Geräte.

## Geprüft: Portale der Stadt Mutschelbach und der externe VR-Link (Refs #2161, 21.12.2026)
Die Stadt Mutschelbach (Hauptlobby) führt über vierzehn feste Portale zu bekannten Zielen: Abenteuerviertel (Klötzchenland, Arena des Schneegestöbers (bis 24.12.2026 Schneeballwiese; private Räume mit Freunden, sonst Bots), Minigolf, Rumpelpfad, Sammelfieber, Gipfelhüpfer, seit 22.12.2026 auch Farbenland und Schneeball-Arena, geprüft im Abschnitt „Zeichen und Sätze“ unten), das Minigolf-Portal bleibt seit 24.12.2026 in der Stadt und führt in den Minigolf-Park (`docs/spiele/minigolf.md`): Über das Netz gehen dort nur ganze Zahlen (Schlag: Bahn, Lage, Richtung, Kraft, Takt; Karte: Schläge je Bahn), kein Text; Schläge von Ausgeblendeten entfallen, die Ergebniskarte zeigt in der öffentlichen Stadt nur die eigene Party, und sie kennt keine Rangfolge; Forschungslabor mit den „Experimenten“ (Mutschelland 3D, Dorf Mutschelland, Spielwiese, Bewegungslabor, VR-App) und die Bibliothek (`apps/web/src/lib/mutschelbachPortale.ts`). Die Schilder sind feste Texte aus Kennung und Zahl der Leute in offenen Runden, nie Freitext von Spielenden.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Name, Zeichen und Schildtext kommen aus einer festen Tabelle; die Zahl der Personen kommt nur als Summe aus der Liste offener Runden, ohne Namen.
- [x] Führen die Portale in Räume mit Fremden? **Nur in Ziele, die schon geprüft sind** (öffentliche Räume ohne Sprachchat, feste Bausteine, Fantasienamen sind gestrichen, Namen selbst gewählt). Beim Durchgehen verlässt man den Stadt-Raum; Rückweg und Ankunft stehen nur im `sessionStorage` des Geräts. Neue Portale kommen erst nach derselben Prüfung hinzu (Tabelle `STADT_PORTALE`, Test `apps/web/test/mutschelbachPortale.test.ts`).
- [x] Externer Link (VR-App, `https://vr.spiele.lipponer.de/`)? **Ja, einer, mit Rückfrage:** Ein Dialog „Du verlässt Brett & Blatt“ (`askConfirm`) nennt, dass die Seite in einem neuen Tab öffnet und eine VR-Brille braucht; „Bleiben“ lässt alles, wie es ist. Die Adresse gehört dem Betreiber (eigene Domain), es wird kein Pass, Name oder Stand mitgegeben, der Tab öffnet mit `noopener,noreferrer`. In der Übersicht `#/3d` trägt die Kachel den Zusatz „externe Seite“.
- [x] Experimente kenntlich? **Ja:** Schild und Kachel sagen „Experiment: unfertig, kann wackeln.“; Experimente stehen nicht mehr im Start-Regal und in der Bibliothek.
- [x] Personenbezogenes gespeichert? **Nein.**

## Geprüft: Eigene und gemeinsame Quests (Q6, #1658, 19.12.2026)
Eltern, Lehrkräfte und Kinder legen Quests aus Vorlagen an und geben sie per Link oder QR an Bekannte weiter; Lehrkräfte geben gemeinsame Quests an ihre Klasse. Der Editor hat auf Cornelius' Wort (19.12.2026) keinen Schalter in `FREIGABEN`.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Kurzer Freitext (Titel 40, Beschreibung 120, Name 24 Zeichen), aber nur im Link an Bekannte oder von der Lehrkraft an die eigene Klasse.** Es gibt keine Suche, keine Liste fremder Quests und keine Lobby-Funktion. Adressen, Mailadressen, Tags, lange Zahlenfolgen und Druckwörter werden beim Anlegen und beim Einlesen abgelehnt (`freeTextProblem`). **Quests von Kindern mit eigenem Text bleiben auf dem Gerät des Kindes** (kein Kanal von Kind zu Kind). Offen für Cornelius: Der Freitext der Lehrkraft in der Klasse folgt Leitplanke 5 (geschlossener Kreis, wie die Aufgabennotiz); ob er hinter `FREIGABEN` gehört, ist nicht entschieden.
- [x] Abschaltbar? Das Quest-Buch ist je Pass abschaltbar; eine geöffnete Quest lässt sich löschen, eine Klasse kann sie nur über die Leitung wegnehmen.
- [x] Melden, Ausblenden, Hilfe? Nicht nötig: Fremde sehen nichts voneinander; nur Bekannte tauschen Links.
- [x] Ratenbegrenzung und Umkreis? Ja, bestehend: die Klassen-Route des Servers; Meldungen sind reine Zahlen.
- [x] Wird etwas Personenbezogenes gespeichert? **Wenig:** je Mitglied eine anonyme Zahl je gemeinsamer Quest auf dem Server (nie ausgeliefert, auch nicht an die Leitung; die Sicht enthält nur die Summe), fällt mit dem Mitglied (Summe bleibt ohne Zuordnung) oder der Quest weg. Der Quest-Text der Lehrkraft liegt bei der Klasse. Eigene Quests liegen nur im Browser des Geräts.

## Geprüft: Quests von zu Hause und „erst Aufgabe, dann spielen“ (Q3, #1655, 19.12.2026)
Eltern schicken über den Backzeit-Briefkasten unterschriebene Aufgaben und schalten einen freundlichen Zwischenhalt vor Spielen ein. Auf Cornelius' Wort (19.12.2026) ohne eigenen Schalter in `FREIGABEN` (hängt an `briefkasten-pass`); Datenschutztext: `docs/datenschutz-quest-familie.md`, Entwurf zur Freigabe.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Kurzer Freitext (Titel 40, Text 120, Name 24 Zeichen) kommt nur von den Eltern an das eigene Kind, unterschrieben; die App prüft ihn wie bei eigenen Quests (keine Adressen, Telefonnummern, Druckwörter). Kein Kanal zwischen Kindern.
- [x] Abschaltbar? Der Schalter ist standardmäßig aus, nur Eltern setzen und heben ihn auf; das Lösen der Verbindung hebt ihn auf. Das Quest-Buch ist je Pass abschaltbar.
- [x] Druck oder Strafe? **Nein.** Der Zwischenhalt ist freundlich, nimmt nichts weg und löscht nichts; Lernspiele, Quest-Buch und Lernen bleiben offen, Gäste sind nie betroffen (Leitplanken 1, 2, 3 und 8 des Questsystems).
- [x] Wird etwas Personenbezogenes gespeichert oder weitergegeben? **Fast nichts:** aus der App nur Quest-Kennung und Zähler (höchstens zehn), kein Name, keine Antwort, kein Spielstand; im Briefkasten Aufgaben, Bestätigungen, Schalter und Zahlen unter einer Zufallskennung, bis zu 13 Monate ohne Zugriff.


## Geprüft: Öffentliche Instanzen der Stadt „Mutschelbach 1–7“, das Dorf nur noch privat (Refs #2161, D2, 21.12.2026)
Entscheidung von Cornelius (21.12.2026): Öffentlich treffen sich alle nur noch in Mutschelbach; das alte Dorf Mutschelland ist ein Experiment mit privaten Räumen (das Klassendorf ist seit 26.12.2026 abgeschafft, Klassen treffen sich in der Klassenstadt). Wer `#/welt/mutschelbach` ohne Raumcode öffnet und online ist, betritt automatisch die erste Instanz mit freiem Platz (`POST /mutschelbach`, `apps/web/src/console/welten/StadtEinstieg.tsx`), ohne Konto und ohne Rückfrage; der Raumtyp ist derselbe wie beim früheren öffentlichen Dorf (`Room.makeDorf`, `RoomMessage.dorf`).
- [x] Sprache und Freitext? **Nein.** `voiceOff: 'public'`, keine Raumleitung über Fremde, Ablegen, Kiste, Tausch und Mitnehmen sind in öffentlichen Welt-Räumen gesperrt (Server und Oberfläche prüfen es getrennt).
- [x] Melden und Ausblenden? **Ja, wie im Dorf:** zwei verschiedene Meldende blenden eine Person zehn Minuten für alle aus (`Room.moderated()`), Ausblenden nur für sich geht immer.
- [x] Höchstzahl? **64 je Instanz, sieben Instanzen** („Mutschelbach 1“ bis „Mutschelbach 7“), nacheinander gefüllt; eigene reservierte Raumcodes (`MUTSCHELBACH_CODES`, zwei Paare gleicher Emojis), die Dorf- und Taverne-Codes bleiben reserviert, zufällige Raumcodes meiden alle.
- [x] Personenbezogenes gespeichert? **Nein.** Der Raum merkt sich nichts über Besuchende, sobald sie gegangen sind; gezeigt wird nur der selbst gewählte Name. Die Texte in `LegalTexts.tsx` ändern nur den Ort („öffentliche Welten, auch die Stadt“), nicht den Inhalt.
- [x] Notbremse? **Ja:** Die Konstante `MUTSCHELBACH_PUBLIC` (`packages/online/src/mutschelbach.ts`, Standard an) schaltet den automatischen öffentlichen Einstieg ab; die Stadt startet dann allein, „Raum öffnen“ im Menü bleibt (privat oder offene Runde nach Rückfrage).
- [x] Dorf? **Nur privat:** `#/dorf` betritt keine öffentliche Instanz mehr (kein Endpunkt `/dorf`), bietet Rundgang allein und einen privaten Raum; laufende alte Dorf-Instanzen werfen niemanden hinaus.
## Geprüft: Zuschauen am Tisch in Mutschelbach (#2161, 21.12.2026, erweitert 22.12.2026)
Wer in der Stadt an einen Spieltisch geht, sieht auf den Bänken die Figuren und Namen der Spielenden dieser Runde und die Partie in 3D auf der Platte (`apps/web/src/console/stadt/useStadtTische.tsx`, `packages/worlds/mutschelbach/src/ui/TischGaeste.tsx`). Die Verbindung ist ein Tisch-Bildschirm des Protokolls (`display`, #100), keine Kommunikationsfunktion:
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Der Bildschirm ist kein Mitglied: kein Name, kein Chat, keine Reaktionen, keine Züge. Gezeigt werden nur der selbst gewählte Name, die Spielfigur (wenn die Person sie zeigt) und die öffentliche Zuschauersicht der Partie; Verdecktes schickt der Server nicht.
- [x] Wer sieht wen? In der öffentlichen Stadt nur öffentliche Tischrunden (`table: true`), an ihrem Tisch in ihrer Stadt. In der Klassenstadt sind die Tischrunden private Räume; nur die Klasse erfährt ihren Code, und nur dort sind sie zu sehen. Private Runden (Party, Code) bleiben unsichtbar.
- [x] Melden, Ausblenden, Hilfe? **Nicht nötig:** Zuschauende können nichts senden und niemanden ansprechen.
- [x] Ratenbegrenzung und Umkreis? **Ja.** Verbunden wird nur mit dem nächsten Tisch (bis etwa 8 m), höchstens eine Verbindung je Gerät; Tischrunden der Stadt und der Klasse lassen höchstens 64 Bildschirme zu (`MAX_TABLE_DISPLAYS`), andere Räume 3. Die Spielenden sehen die Zahl der Bildschirme.
- [x] Personenbezogenes gespeichert? **Nein.** Der Raum merkt sich nur, an welchem Tisch er steht; die Klassenstadt je Tisch den Raumcode der Runde. Keine Zählung einzelner Zuschauer.

## Geprüft: Zeichen und Sätze in Farbenland und Schneeball-Arena (21.12.2026)
Zwei Strategie-Spiele, Team gegen Team, mit privaten und offenen Räumen (Entscheidung von Cornelius, 21.12.2026: offene Räume mit Fremden erlaubt, Verständigung nur über feste Bausteine). Spezifikation: `docs/spiele/strategie-spiele.md`.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Vier feste Zeichen auf der Karte (Hierhin, Achtung, Hilfe bitte, Danke) und sechs feste Sätze (`packages/strategie/src/light/signals.ts`); über das Netz gehen nur Nummern, die Raumleitung prüft sie. Offene Räume haben keinen Sprachchat.
- [x] Wer sieht sie? **Nur das eigene Team.** Zum anderen Team gibt es keinen Kanal, also auch keinen Spott.
- [x] Melden und Ausblenden? **Ja, wie in allen Welten:** das Leuteband oben rechts mit Ausblenden und Melden; gezeigt wird nur der selbst gewählte Name.
- [x] Ratenbegrenzung? **Ja:** höchstens vier Zeichen oder Sätze je Person in zehn Sekunden (`PING_LIMIT`, `PING_WINDOW`), dazu die Bremse des Raums.
- [x] Gewalt und Druck? **Nein.** Wer getroffen wird, ist nass, läuft heim, trocknet und spielt weiter. Gewertet wird nur das Team; das Ergebnis zeigt den eigenen Beitrag ohne Vergleich, nie eine Rangliste. Keine Käufe, keine Serien, keine Belohnung fürs Wiederkommen.
- [x] Personenbezogenes gespeichert? **Nein.** Nur Einstellungen und gelesene Hinweise bleiben im Browser des Geräts.

## Geprüft: Gemeinsame Baustelle in Mutschelbach (#2116, 22.12.2026)
Eingeladene bauen live an der öffentlichen Stadt, alle anderen sehen jede Änderung sofort (Entscheidung Cornelius 22.12.2026, ohne Prüfung vor dem Sichtbarwerden). Schalter `stadtbau`.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Kein Text und keine Sprache.** Aber mit Bauteilen und Gelände lassen sich Formen legen, auch Buchstaben oder Zeichen. Deshalb baut nur, wer persönlich eingeladen ist (Link nur vom Betreiber). Namen sehen nur die Bauenden untereinander (Zeigerliste), Zuschauende sehen keine.
- [x] Abschaltbar? **Ja:** Schalter, Baustopp, Einladung sperren, alles einer Person aus einem Zeitraum zurücknehmen, Sicherung wiederherstellen.
- [x] Melden, Ausblenden, Hilfe? **Nur über den Betreiber.** Zuschauende können Gebautes nicht ausblenden. Das ist die offene Schwäche dieser Entscheidung; bei einem größeren oder fremden Bauteam neu prüfen.
- [x] Ratenbegrenzung und Umkreis? **Ja:** Nachrichten je Verbindung begrenzt, höchstens 24 Bauende, Baubudget je 32-m-Zone, Startplatz, Tore, Portale und Tische sind geschützt.
- [x] Wird etwas Personenbezogenes gespeichert? **Wenig:** je Einladung ein vergebenes Kürzel und der Prüfwert des Links, 30 Tage lang je Änderung Nummer der Einladung und Zeit. Passnamen und Zeiger werden nicht gespeichert.

## Geprüft: Rangliste der Tafelrunde (22.12.2026)
Zahlen (Partien, Siege, Punkte, Plätze) auf dem Gerät, optional im verschlüsselten Freundes-Zettel; Klassen- und öffentliche Liste hinter `tafelrunde-rangliste` und `tafelrunde-rangliste-offen` (Produktion aus).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Nur Zahlen und der selbst gewählte Name (Leitplanke 1); Klassen- und Profilbild nur in Klasse und Freundeskreis.
- [x] Abschaltbar? **Ja:** Freunde und öffentliche Liste sind je Pass Standard aus; die Klassenliste braucht „Rangliste anzeigen“ der Leitung.
- [ ] Melden, Ausblenden, Hilfe? **In der öffentlichen Liste noch nicht vorhanden**; vor dem Einschalten nachrüsten.
- [x] Ratenbegrenzung? Klassen-Route wie bisher; die öffentliche Liste nimmt nur vom Server bestätigte Ergebnisse an (je Partie einmal). Vor dem Einschalten eigene Bremse prüfen.
- [x] Personenbezogenes gespeichert? **Ja, hinter den Schaltern:** je Mitglied bzw. Eintrag Zahlen (öffentlich dazu Name, unter Prüfwert der Kennung, höchstens 500, ein Jahr). Löschen beim Verlassen der Klasse bzw. Austreten aus der Liste. Offen: Datenschutztext.


## Geprüft: Abstimmung über den Spielmodus (#2230, 22.12.2026, öffentliche Welten 23.12.2026)
In Welt-Räumen, seit 23.12.2026 auch in öffentlichen (Entscheidung Cornelius), stimmen die Anwesenden ab, ob die Welt friedlich ist oder „Überleben“ gilt. Seit 22.12.2026 für alle an (Notbremse je Gerät `?ueberleben=0`). In Taverne, Dorf und Tischrunden gibt es keine Abstimmung (`worldModeAllowed` in `packages/online/src/worldMode.ts`).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Feste Frage, nur Ja und Nein. In öffentlichen Welten steht statt des Namens „Jemand fragt“.
- [x] Abschaltbar? **Ja:** friedlich ist der Anfang jeder Welt, bei Gleichstand bleibt der Modus, und die Leitung einer Klasse stellt jederzeit auf friedlich zurück. Eine öffentliche Welt wird wieder friedlich, sobald niemand mehr darin ist; wer in eine Welt im Überlebensmodus kommt, sieht einen Hinweis und kann „friedlich“ vorschlagen oder gehen.
- [x] Gruppendruck? **Begrenzt:** Alle sehen nur Zahlen, nie wer wie gestimmt hat; nur in geschlossenen Räumen wird genannt, wer fragt. Über das Netz geht auch öffentlich die Raumkennung der fragenden Person. In sehr kleinen Runden lässt sich die Stimme trotzdem erschließen.
- [x] Ratenbegrenzung? **Ja:** eine Abstimmung zugleich, höchstens 45 s, nach einem Nein 30 s Pause; in öffentlichen Welten zwei Minuten, nach einem Wechsel 30 s, für alle zusammen. Gemeldete und ausgeblendete Personen stimmen nicht mit.
- [x] Können Fremde Bauten schaden? **Nein, nicht durch den Modus:** Wesen, Pfeile und Würfe ändern keine Blöcke; nur ein besiegter Boss lässt das Siegel seines Dungeons leuchten.
- [x] Personenbezogenes gespeichert? **Nur kurz:** Während der Abstimmung hält der Raum die Raumkennungen der Stimmen, danach nur den Modus und das Ende der Pause.

## Geprüft: Schneegestöber (#2204, 22.12.2026)
Runde mit bis zu 32 Plätzen (bis 22.12.2026: 16); neue Verständigung nur im eigenen Squad: Zeigen (vier feste Arten) und fünf feste Sätze.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Zeichen und Sätze sind feste Listen im Regelkern; die Raumleitung verwirft alles andere. Fremde Squads bekommen sie nie. Sprache gibt es nur, wo die Plattform sie im Raum ohnehin erlaubt.
- [x] Abschaltbar? **Je Raum** durch Verlassen bzw. privaten Raum; **je Person** blendet „Ausblenden“ im Leuteband auch Zeichen und Sätze dieser Person aus. Ein Schalter, der Zeichen für den ganzen Raum abstellt, fehlt.
- [x] Melden, Ausblenden, Hilfe? Leuteband wie in den anderen Welten, mit Maus, Finger und Controller erreichbar.
- [x] Ratenbegrenzung und Umkreis? Eine Marke oder ein Satz je Sperrzeit und Figur (`PING_COOLDOWN`), gerechnet von der Raumleitung; Empfänger ist nur das eigene Squad. Darüber liegt die Nachrichtenbremse des Raum-Servers.
- [x] Personenbezogenes gespeichert? **Nein.** Keine Liste, wer wen getroffen hat, keine Rangliste, kein Spielstand auf dem Server.

Spielart „Gemeinsam gegen Bots“ (23.12.2026): Alle Menschen im Raum sind ein Team. Marken (vier feste Arten) gehen dort ans ganze Team statt nur ans eigene Squad, höchstens 24 Personen; feste Sätze bleiben im Squad. Neue Inhalte, Freitext oder Vermittlung gibt es nicht, „Ausblenden“ und die Sperrzeit gelten unverändert. Die Ergebniskarte zeigt nur Summen des Teams.

In offenen Räumen können Unbekannte im selben Squad landen (Reihenfolge des Beitritts), bei „Gemeinsam gegen Bots“ im selben Team. Vor einer Freischaltung in der Bibliothek entscheidet Cornelius, ob der Modus auf private Räume beschränkt werden soll (Etappe S8).

## Geprüft: Zeiger am Spieltisch (22.12.2026)
Vorerst **nur in privaten Räumen**: In öffentlichen Räumen reicht der Server keine Zeiger weiter. Ob sie auch dort erscheinen sollen, entscheidet Cornelius.
In Online-Partien sieht man im 3D-Tisch der Web-App als Ring in Platzfarbe, worauf andere Plätze zeigen oder was sie greifen (`tableFocus`). Kein eigener `FREIGABEN`-Schalter: nichts wird gespeichert.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Es gehen nur eine Zonenkennung und eine Nummer über das Netz, nie ein Kartenwert; bei der eigenen Hand und Plättchenbank nicht einmal die Stelle. Offen: Wer einen Ring über das Brett führt, könnte damit flüchtig Formen nachzeichnen; es bleibt keine Spur, und sichtbar ist immer nur ein Punkt.
- [x] Abschaltbar? **Je Gerät** mit dem Knopf „Zeiger der anderen zeigen“ in den 3D-Werkzeugen (Standard an). **Je Person:** wer im Sprachchat gemeldet oder für mich stumm geschaltet ist, dessen Zeiger fehlt. Ein eigenes „Ausblenden“ je Person haben Spielräume nicht, und einen Schalter je Raum gibt es nicht.
- [x] Melden, Ausblenden, Hilfe? Der Zeiger bringt keinen neuen Kanal für Inhalte; der Knopf ist mit Maus, Finger und Controller erreichbar. Von anderen ausgeblendete Personen (zwei Meldende, Taverne und Welten) und „Ruhe bitte“ verwirft auch hier der Server.
- [x] Ratenbegrenzung und Umkreis? **Ja:** höchstens 8 je Sekunde und Person (das Gerät sendet höchstens 5), dazu die Bremse je Verbindung; nur Sitzende der laufenden Partie, nur an diesen Raum.
- [x] Personenbezogenes gespeichert? **Nein.** Weder am Server noch auf dem Gerät (dort nur die Wahl „Zeiger zeigen“); ein Zeiger verfällt nach etwa 3 s.


## Geprüft: Der große Preis, getippte Antworten an der Wand (#2297, 23.12.2026)
Quizshow im privaten Raum (Raumcode). Kinder tippen kurze Antworten, die nur die Leitung (Raumleitung) sieht. Dass sie einzelne ohne Namen an die Wand und auf die Handys freigibt, liegt hinter dem Schalter `grosser-preis-freitext` (in Produktion **aus**).
- [x] Freitext für Fremde? **Nein.** Die Räume sind nie öffentlich. Ohne Schalter sieht getippten Text nur die Leitung (und das Kind selbst); mit Schalter nur nach Freigabe je Antwort. Schätzzahlen (nur Zahlen) darf die Leitung auch ohne Schalter zeigen.
- [x] Abschaltbar? **Ja:** Der Schalter `grosser-preis-freitext` in `FREIGABEN` setzt beim Start die verborgene Option; Clients können sie nicht selbst setzen (der Server lehnt `setOption` ab und überschreibt beim Start). Auch mit Schalter erscheint ohne Antippen nichts. Melden und Ausblenden je Person bringt das Spiel nicht mit.
- [x] Ratenbegrenzung? Bestehend je Verbindung; je Kind und Frage genau eine Antwort.
- [x] Personenbezogenes gespeichert? Antworten stehen nur im laufenden Spielstand des Raums; die Partie wird nicht zum Nachspielen gespeichert.
- Offen für Cornelius: ob und wann der Schalter in Produktion an soll (vorher Datenschutztext).

## Geprüft: Abgabe zum digitalen Arbeitsblatt (#2247, Weg C, 23.12.2026)

Schalter `blatt-abgabe`, für alle aus, Probe nur mit einer Testklasse (`FREIGABEN_TEST`). Ein Kind schickt auf Knopfdruck seine Antworten (auch frei Geschriebenes) an die Leitung der eigenen, geschlossenen Klasse. Kein Kanal zwischen Kindern, keine Antwort zurück, keine Rangliste; nur die Leitung kann lesen (verschlüsselt), Fremde sehen nichts. Zurückziehen geht jederzeit, Löschung spätestens nach 90 Tagen. Einen Melde-Knopf gibt es nicht: Die Lehrkraft ist selbst die verantwortliche erwachsene Person. Datenschutztext: `docs/datenschutz-blatt-abgabe.md`.

## Geprüft: Schnelleingabe eigener Wörter (#2346, 23.12.2026)

Beim Aufbau lassen sich eigene Wörter eintippen (Galgenmännchen, Verboten!, Wer bin ich?, Bingo, Kategorien-Sprint, Mehrheitsfrage). Das ist Freitext und erreicht deshalb nie Fremde: nur lokal und in privaten Räumen. Der Server lehnt die Option in öffentlich gelisteten Räumen, Taverne, Dorf und Turnierpartien ab, ein Raum mit eigenen Wörtern lässt sich nicht öffentlich stellen, erscheint in keiner Raumliste und startet nicht unter Fremden (`packages/online/src/room.ts`, Test in `packages/online/test/room.test.ts`). Die Liste geht an keinen Client zurück (nur die Anzahl); im Spiel sehen die Mitspielenden nur die Wörter, die das Spiel gerade aufdeckt. Gespeichert wird sie nur im Raumstand, solange der Raum besteht. Keine neue Freigabe, kein Schalter.

## Geprüft: Freitext-Spiele und eigener Lernstoff (25.12.2026)

Entscheidung Cornelius: „In öffentlich gelisteten Räumen gibt es nur Auswahlmodus und mitgelieferten Stoff; Tippen und eigener Stoff bleiben in privaten Räumen.“ Spiele, in denen andere frei getippten Text sehen (`GameInfo.freeText`: „Verboten!“ und Kategorien-Sprint), Optionen mit `privateOnly` (getippte Antworten, `lern`, eigene Pakete, eingefügte Partien) und eigene Kartensets gibt es deshalb nur an privaten Tischen und in Turnieren mit Code, nie in öffentlichen Räumen, Tischrunden der Stadt, Gruppen vom Schwarzen Brett oder ausgeschriebenen Turnieren; das prüft der Server (`noOwnTexts` in `packages/online/src/room.ts`, Test `packages/online/test/private-texts.test.ts`). Das Schwarze Brett bietet Freitext-Spiele nicht an und nimmt keine Zettel dafür (`boardEligible` in `packages/online/src/seeking.ts`).

**Mitgelieferter Lernstoff** (Entscheidung Cornelius, 25.12.2026) ist auch an öffentlichen Tischen und unter Fremden erlaubt. Einem Text aus dem Browser sieht der Server nicht an, woher er stammt; deshalb schickt die Stoffauswahl dort nur einen Verweis auf ein Thema (Fach, Klasse, Thema, Lernart). Der Server sucht es im Themenverzeichnis der offiziellen Pakete, lädt diese selbst und setzt den Stoff ein (`packages/online/src/officialLearn.ts`, `apps/server/src/lernpakete.ts`). Nur so gesetzter Stoff zählt als mitgeliefert, auch beim Öffentlich-Stellen, beim Start und nach dem Laden eines gespeicherten Raums; ein eingeschickter Text gilt immer als eigener, selbst wenn er Wort für Wort aus einem Paket stammt. Getippte Antworten bleiben auch mit mitgeliefertem Stoff privat (Test `packages/online/test/official-learn.test.ts`).

## Geprüft: „Mit anderen spielen“ und Freunde einladen (23.12.2026)

„Mit anderen spielen“ setzt an einen Tisch aus der öffentlichen Liste oder eröffnet dort einen; Regeln wie bei jedem öffentlichen Tisch (keine Sprache, kein Freitext). Tische mit abweichenden Einstellungen oder eigenem Lernstoff werden übersprungen. Die Einladung steht nur im verschlüsselten Zettel an einen gegenseitigen Freund: Raumcode, Spiel-id, Zeit; die Meldung ist ein fester Satz. Sie gilt 15 Minuten. Kein eigener `FREIGABEN`-Schalter.
- [x] Freitext, Sprache, Bilder für Fremde? **Nein.**
- [x] Abschaltbar? Die Einladung lässt sich wegklicken; wer nicht eingeladen werden will, entfernt den Freund. Einen Schalter nur für Einladungen gibt es nicht.
- [x] Personenbezogenes am Server? **Nein** (nur unlesbarer Zettel wie bisher). Kein Push.
- [x] Ratenbegrenzung? Je Freund eine Einladung je Tisch in 15 Minuten (Gerät).

## Geprüft: Einladen an der Figur (24.12.2026)
In **privaten** Räumen der Stadt Mutschelbach kann man die Figur einer Person antippen (oder sie unter „Leute hier“ wählen) und sie in die eigene Party einladen (Entscheidung Cornelius: „Ja, nur privat“). Nie öffentlich und nie in Klassenräumen; das prüft der Server (`packages/online/src/partyInvite.ts`).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte? **Nein.** Feste Sätze mit dem selbst gewählten Namen; über das Netz gehen nur Mitgliedsnummer und Party-Code, und der Code nur an die eingeladene Person.
- [x] Abschaltbar? **Je Person:** Ausblenden bzw. Melden und der Ruhemodus verwerfen Einladungen. Einen eigenen Schalter je Raum gibt es nicht.
- [x] Druck? **Nein.** „Mitkommen“ oder „Nein“ (vorausgewählt), Ablehnen und Liegenlassen bleiben still, nach 3 Minuten verfällt die Einladung.
- [x] Mikrofon? Der Beitritt zur Party schaltet **kein** Mikrofon ein; Sprache in der Party bleibt ein eigener Knopf.
- [x] Ratenbegrenzung und Umkreis? Server: 10 s Abstand, 5 in 10 Minuten, je Person eine offene Einladung; nur an Personen im selben Raum. Antippen reicht 25 Blöcke weit, die Liste erreicht alle im Raum.
- [x] Personenbezogenes gespeichert? **Nein.** Zeitpunkte und Meldepaare liegen nur im Arbeitsspeicher des Raums.
- [x] Sprache? Die Party überdauert den Raum; Sprachchat gibt es darin nur unter Freunden, siehe den nächsten Abschnitt.
- [ ] Offen: Sehen kann man vorher nicht, wer in der Party ist.

## Geprüft: Sprache in der Party (25.12.2026)
Entscheidung Cornelius: „Ja, Ruhemodus fest“. Sprache unter Freunden ja, in Partys vom Schwarzen Brett nie.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Eine Party, die das Brett aus einem Treffer anlegt, und jede Party, die am Brett ausgeschrieben wurde („Party sucht Mitglieder“), ist dauerhaft still (`silent` in `packages/online/src/party.ts`): Niemand schaltet dort Sprache ein, auch nicht die Leitung und auch nicht nach dem Abnehmen des Zettels; der Server vermittelt darin keine Verbindungen zwischen Geräten.
- [x] Wer darf ausschreiben? Nur die Leitung der Party, nachgewiesen mit ihrem Schlüssel. Die Oberfläche sagt vorher, dass die Party danach ohne Sprache bleibt.
- [x] Private Partys (Einladung oder Code, nie am Brett) behalten den Sprachchat; das Mikrofon geht nur auf eigenen Knopfdruck an, die Leitung kann den Ruhemodus ein- und ausschalten, Melden schaltet eine Person stumm.
- [x] Personenbezogenes gespeichert? **Nein,** nur das Merkmal „still“ an der Party; es verschwindet mit ihr.
- [ ] Offen: Private Tische haben einen eigenen Sprachchat (#352), den die Raumleitung erlauben kann. Die App bietet ihn einer stillen Party an ihrem gemeinsamen Tisch nicht an; der Server erzwingt das am Tisch noch nicht. Das gilt auch für den Tisch, den das Brett nach einem Treffer anlegt.


## Geprüft: Mitteilung bei Einladung von Freunden (#2383, 24.12.2026)
Schalter `freunde-mitteilung` (Produktion aus).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Nur gegenseitige Freunde können die Kennung ableiten; der Text ist fest, ohne Name, Spiel und Tisch.
- [x] Abschaltbar? **Ja:** je Gerät Standard aus; je Person durch Entfernen des Freundes. Stummschalten eines einzelnen Freundes gibt es nicht.
- [x] Melden, Ausblenden, Hilfe? Wie bei den Freunden bisher (Entfernen).
- [x] Ratenbegrenzung? **Ja:** höchstens eine Mitteilung je Freundschaft und Richtung in 5 Minuten.
- [x] Personenbezogenes gespeichert? **Ja:** Push-Abos, siehe `docs/datenschutz-freundes-mitteilung.md`.

## Geprüft: Sätze und Gesten in Figurenzauber (26.12.2026)
Verdeckte Rollen in privaten Räumen (`#/figurenzauber`): 19 feste Sätze und 7 Gesten an Figuren in der Nähe mit Sicht.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Ins Netz geht nur die Nummer aus der festen Liste (`sayings.ts`); der Server verwirft alles andere. Keine Sprache, keine Verbindungen zwischen Geräten.
- [x] Abschaltbar? **Je Raum** durch die Raumleitung (Weltmenü „Sätze und Gesten am Tisch“, der Server lehnt dann ab). **Je Person** „Ausblenden“ im Leuteband und der Ruhemodus des Geräts.
- [x] Melden, Ausblenden, Hilfe? Leuteband wie in den Welten, auch für Verwandelte und Zuschauer: Wer meldet, bekommt von der Person nichts mehr; zwei Meldende halten sie zehn Minuten für alle zurück. Die Sperre wird niemandem angezeigt, damit Verwandelte darüber keine Zeichen geben können. „Hilfe“ im Leuteband und Weltmenü.
- [x] Ratenbegrenzung und Umkreis? **Ja:** 1,5 s Abstand, 8 je 30 s je Figur; 16 m und freie Sicht, gerechnet vom Server.
- [x] Personenbezogenes gespeichert? **Nein.** Nur im Arbeitsspeicher des Raums (Zeitpunkte, Lagen im Warteraum, Meldepaare); im Schnappschuss nur „Sätze aus“.

## Geprüft: Figurenzauber in der Bibliothek (27.12.2026)
Das Spiel bekommt Kacheln in Bibliothek, Start-Regal und „3D-Welten“; an den Funktionen ändert sich nichts.
- [x] Führt die Kachel in Räume mit Fremden? **Nein.** Tische sind immer privat (Code oder Einladungs-Link), stehen nicht in der Liste offener Tische; Sätze und Gesten wie oben geprüft.
- [x] Sperren für Kinder und Klassen? Wie bei den anderen eigenständigen 3D-Spielen und Welten (Minigolf, Rumpelpfad, Sammelfieber): Der Elternschalter „erst Aufgabe, dann spielen“ greift nur auf Spielseiten (`#/neu/<id>`), hier also nicht.

## Geprüft: Schlittenrennen mit Freunden (Mutschelbach, 28.12.2026)
Einladung zu einem Rennen im privaten Welt-Raum (Code, Klassenstadt) oder unter Leuten der eigenen Party; mitgenommen wird nur, wer zusagt.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Die Ereignisse tragen nur feste Arten, Kennungen und Zahlen; angezeigt werden die selbst gewählten Namen. Fremde in der öffentlichen Stadt bekommen keine Einladung zu sehen (die Oberfläche verwirft sie außerhalb der Party).
- [x] Abschaltbar? **Ja:** Einladungen kann man ablehnen oder liegen lassen; ausgeblendete Personen werden nicht angenommen.
- [x] Melden, Ausblenden, Hilfe? **Wie in der Welt** (Menschenband, Weltmenü).
- [x] Ratenbegrenzung und Umkreis? **Ja:** höchstens 10 Welt-Ereignisse je Sekunde und Person am Server; gesendet werden 5.
- [x] Wird etwas Personenbezogenes gespeichert? **Nein.** Zeiten und Plätze stehen nur auf der Ergebniskarte.

## Geprüft: Geteilte Welten (#1850, 28.12.2026)
Wer eine Einladung annimmt, baut an derselben Klötzchenland-Welt, meist zeitversetzt. Schalter `welten-teilen` (freigegeben am 28.12.2026).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nur Eingeladene** (höchstens 8, Einladungslink 24 Stunden gültig). Kein Chat, keine Sprache. Mit Blöcken lässt sich aber etwas legen, und ein weitergegebener Link lässt auch Unbekannte hinein, bis er abläuft.
- [x] Abschaltbar? Die Besitzerin oder der Besitzer nimmt heraus oder beendet die Freigabe, jedes Mitglied kann gehen.
- [ ] Melden, Ausblenden, Hilfe? **Kein eigener Melde-Knopf**; es bleiben Herausnehmen, Verlassen und Beenden.
- [x] Ratenbegrenzung? Beim Freigeben; Beitreten braucht den zufälligen Einladungsschlüssel. Kein Umkreis (nicht gleichzeitig).
- [x] Personenbezogenes? Selbst gewählter Name und Prüfwert des Schlüssels je Mitglied; Datenschutztext in `LegalTexts.tsx`, Löschen nach 400 Tagen oder beim Beenden.

## Geprüft: Gemeinsame Abbauberge (#2577, 28.12.2026)
Alle graben an denselben vier Bergen, auch Fremde, gleichzeitig oder nacheinander. Schalter `abbauberge` (freigegeben am 28.12.2026).
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein.** Seit 29.12.2026 steht man am Berg in einem öffentlichen Raum der Stadt: Zu sehen sind Figur, selbst gewählter Name und feste Gesten, wie überall dort. In den Boden lassen sich aber grobe Formen graben (Raster 2 m); der Betreiber kann einen Berg zurücksetzen.
- [x] Abschaltbar? Man geht einfach weg; außerhalb der Berge ist nichts davon zu sehen.
- [x] Melden, Ausblenden, Hilfe? **Wie in der Stadt** (Leuteband, Weltmenü).
- [x] Ratenbegrenzung? **Ja:** vier Stiche je Sekunde und Konto am Server.
- [x] Personenbezogenes? Mengen je zufälligem Schlüssel und Zeitpunkt des letzten Stichs, 90 Tage; Datenschutztext in `LegalTexts.tsx`.

## Vorgeprüft: Gemeinsame Stadt (#2577, 30.12.2026)
Alle graben und bauen am selben Stand: in der Klassenstadt die Mitglieder der Klasse, in der öffentlichen Stadt auch Fremde. Schalter `stadtwelt`, am 30.12.2026 von Cornelius für Klassen und öffentlich freigegeben; das Offene unten war ihm bekannt.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? Kein Text, keine Sprache, keine Bilder; zu sehen sind Figur, selbst gewählter Name und feste Gesten wie überall in der Stadt. **Ausnahme von Leitplanke 1 (öffentlich, Cornelius am 30.12.2026):** Mit Bahnen (Raster 1 m) und Gruben (2 m) lassen sich Buchstaben und Zahlen legen. Das ist erlaubt, weil sich jede Stelle melden lässt; Zurücknehmen und Sperren gehen erst hinterher, durch den Betreiber.
- [x] Abschaltbar? **Ja:** je Klasse und insgesamt über den Schalter; die Leitung sperrt einzelne Personen für einen Tag vom Bauen. Man geht einfach weg oder löscht öffentlich Beutel und Namen im Weltmenü.
- [x] Melden, Ausblenden, Hilfe? Personen **wie in der Stadt** (Leuteband, Weltmenü), Bauwerke und Gruben öffentlich über „Bauwerk hier melden“ im Weltmenü. Die Meldung nennt nur die Stelle; der Betreiber sieht sie, wenn er auf `#/betreiber` nachschaut, eine Benachrichtigung gibt es nicht.
- [ ] Ratenbegrenzung und Umkreis? Der Server beendet Verbindungen mit mehr als 20 Handgriffen je Sekunde (60 auf einmal). **Offen (öffentlich):** kein Umkreis, kein Tagesmaß. Eine Person allein kann alle acht Bauplätze oder alle vier Gleise belegen; die Leitung entfernt Plätze und nimmt Gleise zurück, aber erst hinterher.
- [x] Personenbezogenes? Beutel, Werkzeug und ein Protokoll je zufälligem Kürzel (30 Tage), öffentlich dazu der selbst gewählte Name; Text `docs/datenschutz-stadtwelt.md`, freigegeben am 30.12.2026. Meldungen speichern keine Person.

## Vorgeprüft: Private Welt mit Freunden (#2577, 30.12.2026)
Bis zu acht Personen bauen auf Einladung an einem eigenen Stand und treffen sich dabei in einem privaten Raum der Stadt. Schalter `freundeswelt`, am 30.12.2026 von Cornelius freigegeben.
- [x] Freitext, Sprache, Bilder oder frei beschriftbare Objekte für Fremde? **Nein:** Fremde kommen nicht hinein. Untereinander gilt dasselbe wie in jedem privaten Raum einer Welt (Chat und Sprache); gespeichert wird davon nichts.
- [x] Abschaltbar? **Ja:** insgesamt über den Schalter, für sich selbst jederzeit über „Welt verlassen“. Das Verlassen geht auch bei ausgeschaltetem Schalter.
- [x] Melden, Ausblenden, Hilfe? Ausblenden und Stummschalten wie in der Stadt. Die Leitung nimmt zurück, sperrt vom Bauen und nimmt heraus; danach gilt der alte Einladungslink nicht mehr.
- [x] Ratenbegrenzung? **Ja:** Anlegen und falsche Einladungen je IP-Adresse, Handgriffe wie in der gemeinsamen Stadt.
- [x] Personenbezogenes? Selbst gewählter Name, Beutel, Protokoll (30 Tage); Text `docs/datenschutz-freundeswelt.md`, freigegeben am 30.12.2026. Das Protokoll sieht hier ein anderes Kind, nämlich wer die Welt leitet.
- **Offen:** Der Link gilt 24 Stunden für alle, die noch hineinpassen. Wer ihn weitergibt, lässt auch Unbekannte ein; die Leitung sieht sie in der Liste und kann sie herausnehmen.
