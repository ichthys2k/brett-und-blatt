# Löschkonzept

Stand: 26.12.2026 (#2574). Welche Daten wo liegen, wie lange und wie sie gelöscht werden. Die Fassung für Nutzende steht in der Datenschutzerklärung (`apps/web/src/components/LegalTexts.tsx`). Fristen stehen als Konstanten im Code (`packages/online/src/`); wer eine ändert, zieht Datenschutzerklärung und diese Tabelle nach.

Rechtsgrundlagen (DSGVO, kurz): **b** = Art. 6 Abs. 1 lit. b (gewünschte Funktion), **a** = lit. a (Einwilligung, bei Kindern unter 16 die der Eltern, Art. 8), **f** = lit. f (Sicherheit, Missbrauchsschutz, Fehlersuche).

## Datenspeicher des Spieleservers (Cloudflare, EU)

| Speicher | Zweck | Aufbewahrung | Löschung | Grundlage |
|---|---|---|---|---|
| Spielraum (`GameRoom`) | Online-Partie, Klassenstadt-Chat | 24 h nach der letzten Aktivität; Fernpartien 3 Tage; Tisch ohne Mitspielende 24 h; Chat-Text 24 h | Wecker | b |
| Party (`PartyRoom`) | Gruppe über Partien hinweg | 15 min, nachdem niemand mehr verbunden ist | Wecker, „Verlassen“ | b |
| Offene Räume, Schwarzes Brett (`LobbyRegistry`) | Mitspielende finden | Zettel 30 min (verlängerbar), Hinweis-Abo dort höchstens 3 h | Wecker, Zurückziehen | b, a (Hinweise) |
| Öffentliche Rangliste (`LobbyRegistry`, nur nach Freischaltung) | Vergleich | 365 Tage nach der letzten Meldung | Wecker und Zeitplan, Austragen | a |
| Fehlerzähler (`LobbyRegistry`) | Fehlersuche | 30 Tage | Wecker | f |
| Sicherungen (`BackupVault`), verschlüsselt | Abgleich zwischen Geräten, Passkey-Ablage | 400 Tage ohne Zugriff | Wecker; „Pass überall löschen“ und Betreiber ersetzen den Block durch einen leeren Vermerk | b |
| PIN- und Klassen-Anmeldeschloss (`PassLock`) | Schutz mit PIN | 400 Tage ohne Abruf; nie befüllt 24 h | Wecker, Entfernen, „Pass überall löschen“, Betreiber | b, f |
| Konto-Schloss (`AccountLockBox`), Anmeldevorgang (`AccountFlow`) | Anmeldung mit Google oder Microsoft | 400 Tage ohne Abruf; Vorgang 10 min, Ticket 5 min | „Verknüpfung lösen“ (mit Anmeldung), Wecker | a |
| Kopplung (`PassPairing`) | Pass auf ein anderes Gerät | 3 min | Abholen, Abbruch, Wecker | b |
| Geteilter Pass (`PassShare`), Pakete und Bauten (`PackageShare`, R2) | Teilen per Link | 1 Jahr ohne Abruf | „Teilen beenden“, „Pass überall löschen“, Wecker | b |
| Freundesfächer (`FriendBoard`) | Freunde, Einladungen, Mitteilung | Notizen 120 Tage ohne Änderung; Push-Abo rund 30 Tage | Freund entfernen, Ausschalten, Wecker | b, a (Mitteilung) |
| Klasse (`ClassRoom`) | Mitglieder, Klassenkarte, Lernstand, Abgaben, Passtier, gemeinsame Quests, Klassenwelten | Klasse 1 Jahr ohne Aktivität; Abgaben 90 Tage; Raumliste 6 h; Anmeldeanfrage 3 min | Verlassen, Entfernen, Auflösen, Widerruf, Wecker, Betreiber | b; Lernstand und Abgaben a |
| Schule oder Verein (`OrgRoom`) | Rollen, Klassenliste, Bibliothek der Schule | 1 Jahr ohne Aktivität; Einladung 1 Tag; Klassenantrag 30 Tage; Raumliste 6 h | Austreten, Zurückziehen, Auflösen, Wecker, Betreiber | b, f |
| Anträge auf Gruppen (`OrgDesk`) | Freigabe neuer Gruppen | entschieden 30 Tage, unentschieden 90 Tage | Zurückziehen, Wecker und Zeitplan | b, f |
| Turnier (`TournamentRoom`) | Turnierbetrieb | nie gespielt oder liegengeblieben 7 Tage (bei längeren Rundenfristen eine Rundenfrist); beendet 30 Tage; Liga oder verlängert 1 Jahr | Löschen durch Leitung oder Betreiber, Namen ersetzen, Wecker | b |
| Serie (`SeriesRoom`) | Gesamtwertung | 1 Jahr nach der letzten Aktivität | Löschen durch Leitung oder Betreiber, Namen ersetzen, Wecker | b, f |
| Gutscheine und Briefkasten (`RedeemLedger`) | Backzeit, Lob und Quests von zu Hause | eingelöste Kennungen dauerhaft (Kennung, Zeitpunkt, Hashwert); Briefkasten 13 Monate ohne Zugriff | „Verbindung lösen“, „Pass überall löschen“, Eltern, Frist | b; Quests von zu Hause a |
| Welt-Plätze (`WorldVault`) | Welten sichern | 400 Tage ohne Zugriff | Platz oder alle löschen, „Pass überall löschen“, Wecker | b |
| Öffentliche Bibliothek (`PublicLibrary`, R2) | Lernpakete für alle | Spitzname und Schulcode 1 Jahr nach Freigabe; Paket bis zum Zurückziehen; unvollständiger Upload 1 h | Zurückziehen, Ablehnung, „Pass überall löschen“, Wecker und Zeitplan | a |
| Gruppe im Aufbauspiel (`WorkGroup`, nur nach Freischaltung) | gemeinsam bauen | 400 Tage ohne Zugriff; Werkort herausgenommener Personen 30 Tage; Einladung 24 h | Verlassen, Werkort löschen, Wecker | b |
| Konto am Abbauberg (`MineSite`, nur nach Freischaltung) | Gegrabenes genau einmal gutschreiben | 90 Tage nach dem letzten Stich | Konto löschen, Wecker | b |
| Gemeinsame Baustelle (`BuildSite`) | Stadt Mutschelbach | Änderungsprotokoll 30 Tage, Sicherungen 14 Tage, Gebautes bis zum Entfernen, Einladung bis zum Löschen durch den Betreiber | Aufräumlauf, Betreiber | a |
| KI-Zählung (`AiBudget` und Klasse/Schule) | Kosten begrenzen | bis zum neuen Monat bzw. zur neuen Woche | beginnt neu | b, f |
| Bremse (`AttemptLimiter`) | Gegen Durchprobieren und Missbrauch, Zähler je IP-Adresse | höchstens 24 h nach dem letzten gezählten Vorgang | Wecker | f |
| Vorleser-Dateien, Standardstadt (R2) | Inhalte | ohne Personenbezug | Betreiber | – |

Hinweis-Abos (Web Push) liegen beim jeweiligen Turnier oder Raum und gehen mit ihm oder mit dem Ausschalten.

## Außerhalb dieser Speicher

| Ort | Daten | Aufbewahrung und Löschung |
|---|---|---|
| Gerät (Local Storage, IndexedDB) | Pass, Spielstände, Einstellungen, Lernpakete | bis die Person löscht („Nur von diesem Gerät entfernen“, „Pass überall löschen“, Websitedaten löschen) |
| Cloudflare: Verlauf der Durable Objects | frühere Stände aller Speicher oben | 30 Tage, läuft von selbst ab |
| Cloudflare und GitHub: Verbindungsdaten, Protokoll des Workers | IP-Adresse beim Anbieter; eigene Meldungen ohne Namen, Codes gekürzt | Frist des Anbieters |
| Hausautomation der Familie | was Eltern dort speichern | liegt bei der Familie |

## Ablauf der Löschung

### In der App: „Pass überall löschen“ (Ich → Pass → Meine Daten)

1. Übersicht vorher mit Angebot, die Daten herunterzuladen. Wer allein eine Klasse oder Gruppe mit weiteren Mitgliedern oder ein laufendes Turnier leitet, klärt das zuerst. Verknüpfung mit Google oder Microsoft und Passkey-Schloss löst die Person selbst (neuer Ausweis nötig), sonst verfallen sie nach 400 Tagen ohne Nutzung.
2. Zuerst alles, wofür der Server den Pass erkennen muss: Mitteilungen und Party, Freundschaften, Klassen, Gruppen, Anträge, Namen in Turnieren und Serien, eigene Bibliothekspakete, geteilte Links, öffentliche Rangliste, Welten, Briefkasten, PIN-Schloss.
3. Erst wenn alles geklappt hat: die verschlüsselten Sicherungen, der Ausweis zuletzt.
4. Dann die Daten auf dem Gerät. Fehlgeschlagene Schritte bleiben gemerkt und laufen später weiter.

Ablauf: `apps/web/src/lib/passDelete.ts`, `packages/ui/src/sync/delete.ts`.

Es bleiben: Ergebnisse unter „Gelöschter Pass“, gemeinsame Summen und Maibaum-Schilder ohne Namen, Pakete in der Bibliothek einer Schule, Gebautes an der Baustelle, Hashwerte eingelöster Gutscheine, Kopien bei anderen, leere Vermerke an Stelle der Sicherungen. Löscht sich ein Kind mit einem von der Lehrkraft angelegten Klassenausweis selbst, bleiben das Klassen-Anmeldeschloss (400 Tage ohne Nutzung) und die Codes im Pass der Lehrkraft.

### Klassenausweise durch die Leitung

Beim Entfernen eines Kindes und beim Auflösen der Klasse kann die Leitung die auf ihrem Gerät liegenden Ausweise mit löschen (Anmeldeschlösser und Sicherungen; `apps/web/src/lib/classPassDelete.ts`).

## Anfragen bearbeiten

- Eingang: E-Mail-Adresse im Impressum. **Antwort innerhalb eines Monats** (Art. 12 Abs. 3 DSGVO), auch wenn nur um Nachfragen oder eine begründete Verlängerung geht.
- Zuerst auf die App verweisen (Herunterladen, Löschen). Bei Kindern handeln die Eltern bzw. im Schulrahmen die Lehrkraft.
- Ohne Zugang zum Pass: Sicherungen sind nur über Spielercode oder Rettungscode auffindbar. Berechtigung prüfen; Codes nicht länger aufheben als für die Löschung nötig.
- Werkzeug: `OPERATOR_KEY=… SPIELERCODE=… RETTUNGSCODE=… node apps/server/scripts/betreiber.mjs <Server-Adresse> pass` (ein Code genügt, Einzelheiten in [`betreiber.md`](betreiber.md)). Er löscht Sicherungen und Schlösser; Klassen, Gruppen, Turniere und Serien werden bei Bedarf über ihre Codes gesondert behandelt, alles Übrige löscht die Person in der App oder es verfällt nach der Tabelle.
- Erledigung mit Datum notieren (ohne Codes), damit sie nach einem Zurückspulen wiederholt werden kann.

## Regel nach einem Zurückspulen

Zurückspulen (`betreiber.md`, „Wiederherstellen“) holt auch zurück, was seither bewusst gelöscht wurde. Deshalb nach jedem Zurückspulen die bekannten Löschungen und Austritte für dieses Objekt **erneut ausführen**: notierte Anfragen durchsehen, bei Klassen und Gruppen die Leitung fragen.
