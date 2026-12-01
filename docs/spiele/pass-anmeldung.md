# Pass-Anmeldung – einfach auf jedes Gerät

Stand: 23.11.2026; Schritte #730–#737 umgesetzt (PR #739), Stand je Schritt in [`docs/CHRONIK.md`](../CHRONIK.md). Vorhaben-Issue [#729](https://github.com/ichthys2k/brett-und-blatt/issues/729), Schritte in Abschnitt 12. Baut auf dem [Spielerpass](spielerpass.md) (#135) und der [Konto-Anmeldung](konto-anmeldung.md) (#153, #154) auf.

## 1. Ziel

Den eigenen Pass auf ein Gerät zu holen, zwischen Pässen zu wechseln und ihn zu sichern, soll ohne Erklärung gelingen – für Familien mit Handy genauso wie für Schülerinnen und Schüler, die kein Handy haben und sich höchstens vier Emoji merken.

Cornelius' Anlass (23.11.2026):

> Ich finde es immer noch relativ umständlich und verwirrend, wie der Login auf einem Gerät funktioniert, um mit seinem Pass zu spielen. Auch das Speichern/Sichern des Passes ist nicht intuitiv. Evtl. gibt es hier auch zu viele Features, die sich doppeln.

## 2. Bestandsaufnahme (Stand 23.11.2026)

Heute gibt es **sieben Öffner**, verteilt auf zwei Seiten (`#/pass` Übersicht und `#/konto` „Konto & Sicherheit“, Code in `apps/web/src/console/ConsolePass.tsx`, `console/pass/PassAccount.tsx`, `lib/playerPass.ts`):

| Öffner | Was er öffnet | Wo |
|---|---|---|
| Spielercode (4 Emoji aus 16) | nur Name, Bild, Kennung, Turniere – **nicht** den Passschlüssel (`withoutPassKey` in `packages/ui/src/sync/player.ts`) | Konto: Feld „Spielercode oder Rettungscode eingeben“ |
| PIN/Passwort zum Spielercode | Passschlüssel, also Fortschritt und Einstellungen; legt stillschweigend einen Rettungscode an | eigener Abschnitt |
| Rettungscode (16 Zeichen), Rettungskarte | Ausweis-Block mit Passschlüssel | dasselbe Eingabefeld; Hinweis auf zwei Seiten (`ConsoleRescue`) |
| „Sicherung“ („In die Sicherung legen“) | Abgleich von Hand, obwohl er ohnehin automatisch läuft | Abschnitt „Rettungscode und Sicherung“ |
| Passkey | wie Rettungscode, geht erst, wenn es einen gibt | ebenda |
| Google/Microsoft | „Nur Konto“ oder „Konto + PIN“ | eigener Abschnitt, nur wenn der Server Anbieter kennt (bisher keiner eingerichtet) |
| Geräte-PIN beim Passwechsel | nur lokal geprüft; eine **andere** PIN als oben | „Wer spielt?“ (`console/pass/ConsolePassSwitch.tsx`) |

Dazu Klassenausweise (#152): Die Lehrkraft legt Pässe für die Klasse an und druckt Karten (`lib/classPasses.ts`, `printChildCards`, 95 × 50 mm, 10 je A4) mit QR-Code des **Spielercodes** und zufälliger **Start-PIN**.

**Probleme:**

1. **Falle:** Wer auf dem zweiten Gerät nur den Spielercode eingibt, hat Name und Bild, aber keine Stempel, Pokale, Einstellungen. Das merkt niemand.
2. Der Spielercode heißt „Namensschild“, ist aber geheim („Gib ihn nicht weiter“) und wird trotzdem als QR-Code gezeigt.
3. Unsichtbare Abhängigkeiten: PIN braucht Rettungscode, Passkey braucht Rettungscode, erst die PIN bringt den Fortschritt mit.
4. Doppelungen: Rettungshinweis zweimal, „Auf diesem Gerät abmelden“ (Konto) und „Pass entfernen“ (Wer spielt?), zwei Arten PIN, Sicherungsknopf trotz Automatik, sechs Begriffe (Ausweis, Pass, Spielercode, Rettungscode, Sicherung, Schloss).
5. Kinder müssen sich Spielercode **und** eine sechsstellige Zufalls-PIN merken.
6. Am Fernseher und mit Controller ist Emoji-Code + PIN + Passwort über die Bildschirmtastatur mühsam.

## 3. Grundsätze

- **Drei Begriffe:** **Pass** (alles über eine Person), **Gerät** (wo ein Pass liegt), **Rettungskarte** (Notfall; bei Klassen die Klassenkarte). „Ausweis“, „Spielercode“, „Sicherung“ und „Schloss“ verschwinden aus der Oberfläche (Bezeichner im Code dürfen bleiben).
- **Jeder Weg bringt den ganzen Pass mit** – nie nur Name und Bild.
- **Sichern geschieht von selbst**, sobald ein Pass online ist; die Oberfläche zeigt nur den Zustand.
- **Ein Geheimnis je Kind:** die vier Emoji. Sie gelten für die Anmeldung in der Klasse und für die Sperre in „Wer spielt?“.
- **Kein Weg setzt ein Handy voraus.** Der QR-Weg ist für alle der bequemste, aber gleichwertige Wege ohne Handy stehen gleich groß daneben.
- **Der Server sieht nichts:** Er reicht verschlüsselte Umschläge weiter und speichert Prüfwerte; die Einschränkung bei „Nur Konto“ (Abschnitt 7) steht ehrlich in der Datenschutzerklärung.

## 4. Wege auf ein Gerät

| Weg | Braucht | Für |
|---|---|---|
| 📲 **QR-Code oder Kurzcode** (auch mehrere Pässe auf einmal) | ein Gerät, auf dem der Pass schon liegt | alle, die eins haben: Familien, Erwachsene, Lehrkräfte |
| 🏫 **Mit Schulkonto (Microsoft) oder Google anmelden** | ein verknüpftes Konto; in Edge mit Schulkonto ein Klick | Schüler an wechselnden Geräten, alle mit Konto |
| 🙂 **Klasse + Gesicht + 4 Emoji** | das eigene Gedächtnis | Schüler ohne Handy und ohne verknüpftes Konto |
| 🆘 **Rettungskarte / Klassenkarte** | die Karte; QR mit der Kamera des Geräts selbst (`lib/qrScan.ts`) oder abtippen | Kinder ohne Handy, Notfall für alle |
| 👩‍🏫 **Lehrkraft bestätigt** | die Lehrkraft in der Nähe | wer Emoji und Karte vergessen hat |
| 🔑 **Passkey** | ein eigenes Gerät mit Fingerabdruck oder Gesicht | Bequemlichkeit |

### Bildschirm „Pass holen“

Erreichbar aus „Wer spielt?“ („📲 Pass holen“) und beim ersten Start ohne Pass über „Schon einen Pass? Hier holen“ auf der Startseite (seit #1081 steht dort der Hauptknopf „Loslegen“; Konto-Knöpfe gibt es nur noch hier).

- **Oben:** QR-Code und Kurzcode zum Bestätigen mit einem anderen Gerät (Abschnitt 5), darunter „Mit Microsoft anmelden“ und „Mit Google anmelden“ (nur, wenn der Server den Anbieter kennt).
- **Gleich groß darunter:** „🏫 Ich bin in einer Klasse“ (Abschnitt 6) und „🆘 Ich habe eine Karte“ (Kamera oder Abtippen).
- **Weitere Zeilen:** „🔑 Passkey“, „👩‍🏫 Lehrkraft fragen“ (nur, wenn eine Klasse gemerkt ist).
- „➕ Neuer Pass“ und „👤 Gast“ bleiben in „Wer spielt?“.

## 5. Pässe per QR-Code oder Kurzcode verteilen

Wie bei Steam oder Discord, aber ohne Konto und **für mehrere Pässe zugleich** (Familien-Gerät):

1. **Neues Gerät** (Tablet, Laptop, Fernseher, Steam Deck) erzeugt ein Einmal-Schlüsselpaar (ECDH P-256, wie `lib/classCrypto.ts`), legt beim Server einen **Kopplungsvorgang** an (neues Durable Object `PassPairing`, Lebensdauer 2 Minuten) und zeigt einen QR-Code (Link mit Vorgangskennung und öffentlichem Schlüssel) sowie einen **Kurzcode** (6 Zeichen ohne Verwechsler, für Geräte, die man nicht scannen kann).
2. **Gerät mit den Pässen** scannt den QR-Code (Kamera des Handys oder `qrScan.ts`) oder gibt den Kurzcode ein; ebenso über „Wer spielt?“ → „Pässe auf ein anderes Gerät schicken“.
3. Es fragt: **„Welche Pässe auf ‚Edge · Windows' holen?“** mit Kästchen je Pass (☑ Mama ☑ Lena ☑ Tom) und zeigt ein **Prüfbild aus drei Emoji** (12 Bit), das auch das neue Gerät zeigt. Der Gerätename stammt vom neuen Gerät (Browser und System, keine Ortung).
4. Nach dem Bestätigen verschlüsselt es je Pass Ausweis und Passschlüssel (ECDH mit eigenem Einmalschlüssel, HKDF, AES-GCM) und legt den Umschlag beim Vorgang ab. Das neue Gerät holt ihn (Abfrage alle 2 s oder WebSocket), entschlüsselt, legt die Pässe in seine Passliste (`lib/passes.ts`) und gleicht ab.
5. **Andersherum** geht es auch: Ein Gerät mit Pässen zeigt den QR-Code, ein Gerät mit Kamera scannt ihn. Die Rollen „gibt“ und „empfängt“ stehen im Vorgang.

**Regeln:**

- Bestätigt wird **immer auf dem Gerät, das die Pässe schon hat**. Ist dort ein Pass mit Emoji gesperrt, fragt es die Emoji ab, bevor dieser Pass mitgeht.
- Sperren reisen mit: Ein gesperrter Pass bleibt auf dem neuen Gerät gesperrt.
- Pässe ohne Code (nur lokal) lassen sich auch verteilen; danach liegen sie automatisch in der Sicherung.
- **Gegen QR-Phishing:** Prüfbild auf beiden Geräten, Gerätename im Bestätigungsfenster, Hinweis „Nur bestätigen, wenn das Gerät vor dir steht“, ein Vorgang nimmt nur einen Umschlag an und verfällt nach 2 Minuten, Begrenzung je IP-Adresse (`AttemptLimiter`).
- Der Server sieht nur Vorgangskennung, öffentliche Schlüssel und verschlüsselte Umschläge; nichts davon bleibt nach Ablauf.

## 6. Klassen-Login: Klasse + Gesicht + 4 Emoji

Entscheidung Cornelius (23.11.2026): **vier Emoji**, die zusätzliche Start-PIN der Klassenausweise fällt weg.

1. **Das Gerät kennt die Klasse.** Die Lehrkraft richtet es einmal über Klassencode oder Klassen-QR-Code ein („Klasse auf diesem Gerät merken“, Liste je Gerät). Für zu Hause steht derselbe Klassen-Link auf der Klassenkarte.
2. **Das Kind tippt sein Gesicht** (Bild und Spitzname aus der Mitgliederliste) an.
3. **Es gibt seine vier Emoji ein** (Emoji-Tastatur, mit Controller bedienbar) und bekommt den ganzen Pass.

**Technik:** Die vier Emoji werden zur Geheimzahl eines Schlosses je Kind: Benutzername ist die Klassenmitgliedschaft (Klassencode + Mitgliedskennung), Geheimzahl die Emoji. Ablauf wie das PIN-Schloss (`packages/online/src/lock.ts`: PBKDF2 im Browser → `auth` + `wrap`, Prüfwert mit Pfeffer, Serveranteil, Fehlversuchszähler je Kind). Ausweis und Passschlüssel liegen darin.

**Durchprobieren:** 65 536 Möglichkeiten je Kind, Wartezeiten nach dem 5. Fehler (1, 5, 15, 60 min) statt harter Sperre, damit niemand eine Klasse mutwillig aussperrt; die Lehrkraft setzt mit einem Tipp zurück (Lehrkraft-Schloss aus #152). Restrisiko: Wer den Klassencode kennt, kann bei jedem Kind ein paar Versuche machen (bei 30 Kindern und 9 Versuchen etwa 0,4 % Trefferchance je Durchgang). Das steht in der Datenschutzerklärung; die Begrenzung je IP-Adresse bleibt.

**Emoji vergeben:** Die Lehrkraft vergibt sie beim Anlegen (zufällig, ohne Dopplung innerhalb der Klasse) und ändert sie bei Bedarf („Neue Bilder“); Kinder ändern sie nicht selbst (Entscheidung Cornelius, 23.11.2026). Die Klassenkarte zeigt den aktuellen Stand.

**„Wer spielt?“-Sperre:** Dieselben vier Emoji sperren den Pass auf geteilten Geräten. Die bisherige Geräte-PIN (Ziffern) fällt weg bzw. wird beim Übergang durch die Emoji ersetzt.

## 7. Schulkonto: Microsoft 365 (und Google)

Entscheidungen Cornelius (23.11.2026): Die Schülerinnen und Schüler haben M365-Konten und melden sich an den wechselnden Geräten mit **eigenem Windows-/Edge-Profil** an. Die Anmeldung mit Microsoft und Google wird **eingerichtet und angeboten**, als **„Nur Konto“** (ein Klick, ohne Emoji), für **alle Microsoft-Konten** (Mehrmandanten-App), und Cornelius kann der App im Schul-Mandanten **selbst zustimmen** (Administrator-Einwilligung).

- **Verknüpfen direkt nach der ersten Anmeldung:** Hat sich ein Pass zum ersten Mal auf einem Gerät geöffnet (Klassen-Login, Klassenkarte, QR) und ist noch kein Konto verknüpft, kommt sofort: „Mit deinem Schulkonto verknüpfen? Dann brauchst du künftig keinen Code mehr.“ (Microsoft vorn, Google daneben, „Später“ fragt nach 7 Tagen wieder, „Nie“ fragt nicht mehr). Die Leitung kann in der Klasse „Schulkonto-Anmeldung vorschlagen“ ein- oder ausschalten.
- **An jedem weiteren Gerät:** „Mit Microsoft anmelden“ auf „Pass holen“. Edge mit angemeldetem Schulkonto meldet ohne Passwort an (einmalige Anmeldung); der Worker prüft das ID-Token, öffnet das Konto-Schloss (`AccountLockBox`) und gibt Ausweis und Passschlüssel heraus. Danach liegt der Pass im Edge-Profil des Kindes und bleibt dort.
- **Gebaut ist der Ablauf seit #154** (`apps/server/src/oidc.ts`, `packages/online/src/account.ts`, `packages/ui/src/sync/account.ts`, `lib/accountLogin.ts`), die Microsoft-App ist registriert und die Secrets sind gesetzt. Der erste echte Versuch (23.11.2026) scheiterte mit `token invalid_client AADSTS7000215` (ungültiges Client-Geheimnis – vermutlich Geheimnis-ID statt Wert in `MS_CLIENT_SECRET`). Nach dem Neusetzen des Geheimnisses (Wert statt ID) klappte das Verknüpfen mit Microsoft am selben Tag; **Google ist ebenfalls eingerichtet und funktioniert** (vor allem für den privaten Kontext, Schulen nutzen Microsoft). Zu tun nach [`konto-anmeldung-einrichtung.md`](konto-anmeldung-einrichtung.md), Secrets `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` im Worker, Administrator-Einwilligung im Schul-Mandanten, Probe mit einem Schüler- und einem Privatkonto (ist `sub` bei Schulkonten immer vorhanden?).
- **Optional:** `login_hint`/`domain_hint` aus der zuletzt genutzten Anmeldung, damit Edge das richtige Konto ohne Auswahl nimmt.
- **„Nur Konto“:** Der Betreiber könnte mit Datenbank und Pfeffer solche Schlösser öffnen (Abschnitt 4 in `konto-anmeldung.md`). „Konto + Emoji“ bleibt für Erwachsene unter „Weitere Wege“ wählbar.
- **Rechtliches:** Für Schulkonten ist die Schule verantwortlich; ein Satz dazu steht in der Klassenverwaltung, Microsoft und Google stehen als Empfänger der Anmeldung in der Datenschutzerklärung (`apps/web/src/screens/Legal.tsx`). Ablauf des Client-Geheimnisses bei Microsoft (höchstens 24 Monate) in `docs/betreiber.md` erinnern.

## 8. Lehrkraft bestätigt

Für Kinder, die Emoji und Karte vergessen haben und kein Konto verknüpft haben:

- Auf „Pass holen“ → „👩‍🏫 Lehrkraft fragen“ wählt das Kind sein Gesicht in der gemerkten Klasse. Das Gerät legt einen Kopplungsvorgang an (wie Abschnitt 5) und meldet ihn der Klasse (nur Mitgliedskennung und Prüfbild).
- In der Klassenansicht der Leitung erscheint „Mia möchte sich auf ‚Edge · Windows' anmelden“ mit Prüfbild; ein Tipp auf ✓ schickt den Pass des Kindes verschlüsselt an das Gerät. Die Leitung hat Ausweis und Passschlüssel der Kinder ihrer Klassenausweise (Block `klassen`).
- Gilt nur für Klassenausweise mit Lehrkraft-Schloss.

## 9. Klassenkarten

Entscheidung Cornelius (23.11.2026): **Die Klassenkarte ist die Rettungskarte**, im **Scheckkartenformat** (ISO/IEC 7810 ID-1, 85,6 × 54 mm, wie Personalausweis und Kreditkarte).

- **Inhalt je Karte:** Gesicht und Spitzname, die **vier Emoji** zum Merken, **QR-Code mit dem Rettungscode** (öffnet den ganzen Pass, mit der Kamera des Geräts selbst lesbar), darunter klein Rettungscode zum Abtippen, Klassenname und spiele.lipponer.de.
- **Bogen:** 10 Karten je A4 (2 × 5), Schnittmarken, alles im Browser (`printChildCards` ersetzen), nichts geht an den Server. QR-Größe am Probedruck mit einer Tablet-Kamera prüfen.
- **Auswahl drucken:** In der Klassenansicht Kästchen je Kind; „Ausgewählte drucken“ und „Alle drucken“. Der Druck zeigt immer den aktuellen Stand (Emoji, Rettungscode), nie überholte Start-Werte.
- **Neue Karte ausstellen** (verloren, gestohlen, weitergegeben): neuer Rettungscode, Ausweis-Block unter dem neuen Code ablegen, der alte wird **ungültig**. `BackupVault` kennt bisher kein Löschen; nötig ist eine Aktion „ungültig machen“ (Grabstein mit Schreibrecht des bisherigen Schlüssels) im Server.
- **Neue Emoji vergeben:** für Kinder, die ihre Emoji weitergesagt haben; Klassen-Schloss neu schreiben.
- **Hinweis im Druck:** „Dieser Bogen öffnet die Pässe der Klasse. Im Lehrerzimmer verwahren, Reste schreddern.“

## 10. „Wer spielt?“ und „Geräte & Sicherheit“ aufräumen

- **„Wer spielt?“** ist die einzige Übersicht der Pässe auf einem Gerät (seit #1083 als Kachelreihe wie bei Steam, die übrigen Aktionen unter „Weitere Optionen“): wechseln, ➕ neuer Pass, 📲 Pass holen, 📤 Pässe auf ein anderes Gerät schicken, 👤 Gast, entfernen. **„Auf diesem Gerät abmelden“ entfällt** (ist dasselbe wie „Pass entfernen“). Die Sperre heißt „Emoji-Sperre“ statt Geräte-PIN.
- **Eine Seite „Geräte & Sicherheit“** ersetzt Übersicht-Zeilen und `#/konto`:
  - **Zustand statt Knöpfe:** „✓ Wird automatisch gesichert (zuletzt vor 2 Minuten)“; der Knopf „In die Sicherung legen“ entfällt.
  - **Kästchen:** ☐ Rettungskarte gedruckt und weggelegt · ☐ Schulkonto/Google verknüpft · ☐ Zweites Gerät verbunden · ☐ Passkey eingerichtet. Der Rettungshinweis steht nur hier (mit einem Punkt am Reiter „Pass“), nicht mehr doppelt.
  - **Verbundene Geräte** (Name, zuletzt gesehen, „Entfernen“): Jedes Gerät meldet sich mit einer verschlüsselten Zeile im Pass-Block `geraete`; „Entfernen“ wirkt beim nächsten Abgleich jenes Geräts. Wer einem fremden Gerät den Pass entziehen will, braucht zusätzlich einen neuen Passschlüssel (eigener späterer Schritt).
  - **Weitere Wege:** Konto + Emoji, Passwort für Erwachsene.
- **Rettungscode entsteht automatisch**, sobald ein Pass das erste Mal online ist (heute nur über Knopf oder beim PIN-Setzen).

## 11. Übergang: Spielercode läuft als Schlüssel aus

Entscheidung Cornelius (23.11.2026): auslaufen lassen.

1. **Sofort (Fehler):** Wer einen Spielercode ohne PIN eingibt, bekommt den Hinweis, dass so nur Name und Bild mitkommen, und den Weg zum ganzen Pass (QR, Konto, Karte). Kein stilles Halb-Übernehmen mehr.
2. Neue Pässe bekommen keinen Spielercode mehr; die Oberfläche zeigt ihn nicht mehr an. Klassen, Turniere und Räume erkennen Pässe über die Kennung wie bisher.
3. Vorhandene Spielercode-Schlösser (mit und ohne PIN) öffnen noch **drei Monate**, bis zum **23.2.2027** (Entscheidung Cornelius, 23.11.2026; `lib/playerCodeSunset.ts`); danach nur noch über die Wege aus Abschnitt 4. Beim Öffnen von „Pass holen“ mit altem Code: „Sichere deinen Pass“ (Rettungskarte drucken, Konto verknüpfen).
4. Die alten Wege über den Sicherungscode für Narrenhof und Drachenspiel (#141) bleiben bis dahin; danach abschalten.

## 12. Schritte (Unter-Issues)

Alle Schritte als Unter-Issues mit `status: Idee`; Cornelius gibt jeden einzeln frei.

| # | Schritt | Wartet auf |
|---|---|---|
| P1 #730 | Spielercode ohne PIN: Falle sichtbar machen, Weg zum ganzen Pass zeigen (Fehler) | – |
| P2 #731 | Schulkonto: Microsoft und Google einrichten, Probe mit echten Konten, Verknüpfen nach der ersten Anmeldung anbieten | – (Cornelius legt die Apps an) |
| P3 #732 | Pässe per QR-Code oder Kurzcode verteilen, mehrere auf einmal | – |
| P4 #733 | Klassen-Login: Klasse + Gesicht + 4 Emoji, Start-PIN entfällt, Emoji-Sperre in „Wer spielt?“ | – |
| P5 #734 | Klassenkarten im Scheckkartenformat: Auswahl drucken, neue Karte ausstellen, neue Emoji | P4 |
| P6 #735 | Lehrkraft bestätigt Anmeldungen | P3, P4 |
| P7 #736 | „Pass holen“, „Wer spielt?“ und „Geräte & Sicherheit“ aufräumen, Begriffe vereinheitlichen | P3 (für die Zeile „Pass holen“), sonst unabhängig |
| P8 #737 | Spielercode als Schlüssel auslaufen lassen | P2–P5, P7 |

## 13. Was jeder Schritt beachten muss

- **Tests:** Kopplung, Klassen-Schloss und Ungültig-Machen als reine Logik in `packages/online/test/`; Verschlüsselung der Umschläge in `tests/` (wie `tests/class-crypto.test.ts`); Gegenproben mit Skripten unter `apps/server/scripts/` gegen den lokalen Server.
- **Konsole:** Alles mit Steuerkreuz und A bedienbar (Emoji-Tastatur, Gesichterliste, Kurzcode), Bausteine aus `packages/ui/src/konsole/`, `node scripts/konsole-gesamtprobe.mjs`.
- **Protokoll:** Neue Server-Routen in `docs/protokoll.md` nur, wenn sie zum offenen Protokoll gehören (Kopplung eher nicht; dann ausdrücklich nur für eingetragene Origins).
- **Datenschutz:** Jede neue Datenart (Kopplungsvorgang, Klassen-Schloss, Geräteliste) in `apps/web/src/screens/Legal.tsx`.
- **Doku:** Stand in `docs/CHRONIK.md` und hier; Begriffe in [`spielerpass.md`](spielerpass.md) nachziehen.

## 14. Entscheidungen (Cornelius, 23.11.2026)

- QR-Anmeldung für **alle** als bequemster Weg; gleichwertige Wege für Kinder ohne Handy.
- Familien: **mehrere Pässe je Gerät**, wechseln, und **mehrere Pässe auf einmal** per QR-Code auf ein anderes Gerät holen.
- Kinder-Login: **Klasse + Gesicht + 4 Emoji**, Start-PIN entfällt.
- **Klassenkarte = Rettungskarte**, im **Scheckkartenformat**; Lehrkräfte drucken für die ganze Klasse oder eine Auswahl und stellen neue Karten aus.
- **Spielercode** läuft als Schlüssel aus.
- **Microsoft und Google** einrichten und anbieten; Schüler haben M365-Konten und **eigene Windows-/Edge-Profile**; **„Nur Konto“** ist für sie in Ordnung; **alle Microsoft-Konten**; Cornelius erteilt die Administrator-Einwilligung selbst. Verknüpfen wird **direkt nach der ersten Anmeldung** angeboten.

## 15. Offen

- Wortlaut der Hinweise (QR-Phishing, „Nur Konto“, Druckbogen) mit Cornelius abstimmen.
- ~~Sollen Kinder ihre Emoji selbst wählen dürfen?~~ Entschieden (Cornelius, 23.11.2026): **Nur die Lehrkraft** vergibt und ändert die vier Bilder („Neue Bilder“).
- ~~Übergangsfrist für alte Spielercodes~~: entschieden, drei Monate bis 23.2.2027.
- Google ist eingerichtet und dient vor allem Familien; Schulen mit Google Workspace funktionieren technisch gleich.
