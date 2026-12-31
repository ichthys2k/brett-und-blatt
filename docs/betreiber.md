# Betreiber-Schlüssel

Für den Betreiber (Cornelius) gibt es kein Konto, sondern einen **Schlüssel**: ein langes Geheimwort, das als Secret im Spieleserver liegt. Er erlaubt Aufräumbefehle und das Zurückspulen einzelner Objekte (Abschnitt „Wiederherstellen“), sonst nichts.

- **Einrichten (einmal):** `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put OPERATOR_KEY` und ein langes Zufallswort (mindestens 16 Zeichen, besser 40) eingeben – oder in Cloudflare unter Workers → Einstellungen → Variablen und Secrets. Lokal in `apps/server/.dev.vars`. **Nie** ins Repo, in einen Chat oder in einen Commit. Ohne das Secret gibt es die Endpunkte nicht (`404`).
- **Im Browser (9.11.2026):** Seite `https://spiele.lipponer.de/#/betreiber` (nirgends verlinkt). Schlüssel eingeben, „Anmelden und Turniere laden“ zeigt alle dem Server bekannten Turniere (offene, laufende, beendete, auch nicht öffentliche) mit 🗑️ Löschen; darunter „Per Code löschen“ für Turniere und Klassen. Turniere melden sich der Liste bei jeder Änderung, beim Öffnen und wenn eine Frist sie weckt (26.12.2026). Der Schlüssel bleibt nur im Speicher der Seite. Der Server liefert die Liste unter `GET /betreiber/liste`.
- **Turnier löschen (Kommandozeile):** `OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs https://brett-und-blatt.lipponer.workers.dev turnier <Code>` (der Code steht in der Adresse der Turnierseite `#/turnier/<Code>`). Das Turnier verschwindet auch aus „Offene Runden“.
- **Klasse auflösen:** dasselbe mit `klasse` und dem Klassencode (sechs Emoji).
- **Pass löschen (auf Wunsch der Person):** `OPERATOR_KEY=… SPIELERCODE=… RETTUNGSCODE=… node apps/server/scripts/betreiber.mjs https://brett-und-blatt.lipponer.workers.dev pass` (ein Code genügt; Codes nur als Umgebungsvariable, danach aus dem Shell-Verlauf entfernen). Der Spielercode löscht Spielercode-Ablage und PIN-Schloss. Der Rettungscode löscht die Sicherungen und liest dafür den Ausweis, um auch alle Blöcke aus dem Passschlüssel zu löschen. Sicherungen werden zu einem leeren Vermerk, damit kein zweites Gerät sie neu hochlädt. Nicht erfasst: Konto-Schloss (Google/Microsoft), Passkey-Ablage, Klassen-Login-Schloss, Klassen, Gruppen, Briefkasten, Freundesfächer, Welten, geteilte Links; diese löscht die Person in der App oder sie verfallen. Das Zurückspulen (30 Tage) könnte Gelöschtes zurückholen: nach einem Pass-Löschen nicht anwenden bzw. die Löschung danach erneut ausführen. Fristen, Ablauf und Bearbeiten von Anfragen: [`loeschkonzept.md`](loeschkonzept.md).
- **Standardstadt von Mutschelbach (21.12.2026, #2116):** Im Welt-Editor (`#/mutschelbach/bauen`, nur Desktop) veröffentlichen „Für alle veröffentlichen“ und „Veröffentlichung zurückziehen“ den Bau als Klartext-Datei auf dem Server (`PUT`/`DELETE /welt-standard/mutschelbach`, Header `Authorization: Bearer <OPERATOR_KEY>`, R2 `PACKAGES`, Schlüssel `welt-standard/mutschelbach-2.json`, höchstens 600 000 Zeichen); der Editor fragt den Schlüssel bei jedem Mal verdeckt ab und speichert ihn nie. Lesen (`GET`) darf jede Seite der eigenen Web-App; die Mehrspieler-Welt lädt den Stand beim Öffnen und zeigt ihn allen (ohne Stand gelten die lokalen Änderungen des Geräts). Keine Personendaten, nur Bauteile.
- **Was er nicht kann:** Ausweise, Sicherungen, Schlösser, geteilte Pässe oder Partien lesen. Eine Pass-Sicherung kann er nur ungelesen auf einen früheren Stand zurückspulen.
- **Schutz:** Falsche Schlüssel zählt der Server wie Fehlversuche beim Spielercode (gemeinsame Bremse je Absender, `packages/online/src/brake.ts`, #321). Erreicht das Anlegen von Räumen, Turnieren, Klassen oder Serien die Obergrenze für alle zusammen, steht `{"bremse":"global",…}` im Protokoll des Workers; die Grenzen stehen in `BRAKE_GLOBAL_RULES`. Jeder Löschbefehl steht ohne den Schlüssel im Protokoll des Workers (Art, Ziel, Zeit).
- **Protokolle (seit 25.12.2026):** `observability` in `apps/server/wrangler.jsonc` schreibt die Meldungen des Workers (`console.*`, Fehler) dauerhaft mit; ansehen im Cloudflare-Dashboard unter Workers → Spieleserver → Logs. Aufruf-Protokolle (`invocation_logs`) sind aus, damit keine Adressen einzelner Anfragen gespeichert werden; Meldungen enthalten keine Namen, Codes nur gekürzt.
- **Schlüssel getauscht oder verloren:** neues Secret setzen, der alte gilt sofort nicht mehr.

## Geheimnisse des Servers

Nur Namen, Zweck und Ort; die Werte stehen nirgends im Repo. **Cloudflare zeigt ein gesetztes Secret nicht mehr an:** Wer es nur dort hat, kann es bei einem Verlust des Kontos nicht zurückholen. Deshalb gehört jedes Secret, das sich nicht neu erzeugen lässt, zusätzlich in den Passwortspeicher des Betreibers. Was gesetzt ist, zeigt `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret list` (nur Namen).

**Secrets der Veröffentlichung bei GitHub (Umgebung `produktion`):** Die Jobs, die den Spieleserver, die VR-App und die Web-App zu Cloudflare bringen, laufen in der Umgebung `produktion`. Damit GitHub ihre Secrets nur Läufen auf `main` gibt: Settings → Environments → `produktion` → „Deployment branches and tags“ auf „Selected branches and tags“ stellen und nur `main` eintragen; dann dort unter „Environment secrets“ `CLOUDFLARE_API_TOKEN`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` und `R2_SECRET_ACCESS_KEY` neu anlegen und danach die gleichnamigen Repository-Secrets löschen (GitHub zeigt Werte nicht an; den Cloudflare-Token dafür am besten neu erzeugen). Solange die Repository-Secrets noch stehen, läuft alles wie bisher. `KLAENGE_DEPLOY_KEY` bleibt ein Repository-Secret, weil auch die Probe-Builds der PRs die Klänge brauchen.

**Wrangler-Secrets am Worker** (setzen mit `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put <NAME>`, lokal in `apps/server/.dev.vars`; Deploys lassen sie stehen):

| Name | Zweck | Ohne ihn |
|---|---|---|
| `PASS_PEPPER` | Pfeffer der Ausweis-Schlösser. **Nie ändern, unbedingt aufbewahren:** Mit einem anderen Wert sind alle vorhandenen Schlösser unbrauchbar | Schloss-Endpunkte antworten 503, der Rest läuft |
| `OPERATOR_KEY` | Betreiber-Routen (Löschen, Anträge, Bibliothek, Baustelle, Zurückspulen); würzt auch die Absender-Hashes der Organisations-Anträge | alle Betreiber-Routen 404; neu setzen genügt |
| `BACKZEIT_KEY` | Prüft Backzeit-Gutscheine und den Briefkasten; dieselben Bytes liegen in Home Assistant | `/einloesen` und `/briefkasten` 404; bei neuem Wert auch Home Assistant ändern |
| `VAPID_PRIVATE_KEY` | Web Push, Gegenstück zu `VAPID_PUBLIC_KEY` | keine Hinweise aufs Gerät; mit neuem Paar müssen alle Geräte neu zustimmen |
| `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` | Umweg-Server (Cloudflare Realtime) für Sprache und VR | nur STUN: Sprache scheitert in manchen Netzen, die öffentliche Taverne bleibt zu |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | Anmeldung mit Google und Microsoft | der jeweilige Anbieter fehlt |
| `ANTHROPIC_API_KEY` | Plattform-KI | Plattform-KI fehlt, eigener Schlüssel im Browser geht |
| `AI_ALLOWED_ORGS` | Plattform-KI nur für genannte Schulen und Klassen | **keine Eingrenzung**: gilt für alle, für die der Schalter an ist |
| `FREIGABEN_TEST`, `FREIGABEN_TEST_MITTEILUNG` | Testlisten für Schalter | nur `FREIGABEN` gilt |

**Variablen am Worker** (`vars` in `apps/server/wrangler.jsonc`, nicht geheim): `ALLOWED_ORIGINS` (erlaubte Seiten; ohne sie kommt keine Seite herein), `ROOM_JURISDICTION` (`eu`; **nie ändern**, sonst sucht der Server alle Daten an einem anderen Ort), `INHALTE_URL` (mitgelieferter Lernstoff an öffentlichen Tischen), `FREIGABEN` (freigegebene Schalter). Aus GitHub-Variablen setzt die CI `VAPID_PUBLIC_KEY` und `VAPID_SUBJECT`. Freiwillig, mit Vorgabe im Code: `AI_BUDGET_USD_CENTS`, `AI_TEACHER_MONTHLY`, die Rückschalter `WELT_PRUEFUNG`, `WELT_STAND`, `WELT_BEUTE` (`0` = aus). Nur lokal: `TAVERN_WITHOUT_TURN`, `ANTHROPIC_BASE_URL`.

**GitHub** (Repo → Settings → Secrets and variables → Actions):

| Name | Art | Zweck | Ohne ihn |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Secret | Veröffentlichen von Spieleserver, VR-App und Web-App bei Cloudflare | keine Veröffentlichung |
| `KLAENGE_DEPLOY_KEY` | Secret | Lesezugriff auf das private Klang-Repo | Build ohne Klänge, Musik und neue Vorleser-Dateien |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Secret | Vorleser-Dateien nach R2 laden | neue Texte werden nicht vorgelesen |
| `PROJECT_TOKEN` | Secret | Abgleich der Issue-Labels mit dem GitHub-Projekt | Projekt und Labels laufen auseinander |
| `GITHUB_TOKEN` | von GitHub gestellt | Zugriff der Actions auf das Repo | nichts zu tun |
| `GAME_SERVER` | Variable | Adresse des Spieleservers für Web-App, VR-App und Probeaufruf | Web-App ohne Online-Spiele, keine Probe nach dem Deploy |
| `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | Variable | öffentlicher Teil von Web Push (Web-App und Server) | kein Web Push; ohne `VAPID_SUBJECT` gilt die Adresse der Seite |
| `WEB_CLOUDFLARE` | Variable | `1`: Web-App auch bei Cloudflare Pages veröffentlichen | nur GitHub Pages |
| `PROJECT_NUMBER` | Variable | Nummer des GitHub-Projekts | kein Abgleich mit dem Projekt |

## Wiederherstellen

Cloudflare hält für jedes gespeicherte Objekt (eine Klasse, eine Schule, eine Pass-Sicherung, die Welt-Plätze eines Passes, die Baustelle) **30 Tage Verlauf** vor. Der Betreiber kann ein einzelnes Objekt auf einen Zeitpunkt darin zurückspulen. Alles, was danach in **diesem** Objekt gespeichert wurde, verschwindet; andere Objekte bleiben unberührt.

```bash
export OPERATOR_KEY=…   # nicht in der Befehlszeile der Aufrufe selbst
S=https://brett-und-blatt.lipponer.workers.dev
node apps/server/scripts/betreiber.mjs $S zeitpunkt klasse <Code> 2026-12-24T10:00       # nur nachsehen, ändert nichts
node apps/server/scripts/betreiber.mjs $S zuruecksetzen klasse <Code> 2026-12-24T10:00   # mit Rückfrage
node apps/server/scripts/betreiber.mjs $S zuruecksetzen klasse <Code> <lesezeichenDavor> # rückgängig
```

- **Arten:** `klasse` und `org` (sechs Emoji), `sicherung` und `welt` (32 Zeichen, die Kennung aus der Adresse `/sicherung/…` bzw. `/welten/…`; die App zeigt sie nicht an, sie steht nur in den Entwicklerwerkzeugen des Browsers der betroffenen Person unter „Netzwerk“), `baustelle mutschelbach`, `abbauberg` (Kennung des Bergs, siehe „Abbauberg“), `stadt` (`offen` oder der Klassencode: gemeinsamer Stand der Stadt, #2577).
- **Zeit:** ohne Zeitzone gilt die Uhr des eigenen Rechners. Lieber etwas zu früh als zu spät wählen.
- **Antwort:** `lesezeichenDavor` **sofort notieren**, es ist der einzige Rückweg (es steht auch im Protokoll des Workers: `"betreiber":"zuruecksetzen"`). `vorhanden: false` heißt: Zu dem Zeitpunkt gab es das Objekt noch nicht oder nicht mehr; dann mit `lesezeichenDavor` zurück und eine andere Zeit nehmen.
- **Routen:** `GET /betreiber/zeitpunkt/<Art>/<Kennung>?zeit=<ISO mit Zeitzone>` und `POST /betreiber/zuruecksetzen/<Art>/<Kennung>` mit `{"zeit":"…","bestaetigt":"<Kennung>"}` (oder `lesezeichen` statt `zeit`); Code in `apps/server/src/rewind.ts`.
- **Datenschutz:** Zurückspulen bringt auch zurück, was jemand seither **bewusst gelöscht** hat (ausgetretene Mitglieder, zurückgezogene Abgaben, eine gesperrte Sicherung). Nur auf Wunsch der Betroffenen bzw. der Klassenleitung zurückspulen und danach prüfen, was erneut zu löschen ist.

**(a) Ein Objekt enthält falsche Daten** (z. B. eine Klasse nach einem Fehler): 1. Zeitpunkt bestimmen, zu dem noch alles stimmte. 2. `zeitpunkt` aufrufen. 3. Betroffene bitten, die Seite zu schließen. 4. `zuruecksetzen`, `lesezeichenDavor` notieren. 5. Ergebnis ansehen lassen. Bei einer Pass-Sicherung führen die Geräte ihren eigenen Stand beim nächsten Abgleich wieder mit der Sicherung zusammen; sitzt der Fehler auch auf dem Gerät, kommt er von dort zurück. Für die Baustelle zuerst die eigenen Sicherungen nutzen (Welt-Editor → „Baustelle leiten“).

**(b) Eine Veröffentlichung ist fehlerhaft:** 1. Vorige Fassung zurückholen: Cloudflare → Workers → Spieleserver → Deployments → „Rollback“ oder `corepack pnpm --filter @brett-und-blatt/server exec wrangler rollback`. Daten ändert das nicht. Es geht **nicht**, wenn die neue Fassung eine neue Klasse mitgebracht hat (Migration); dann den Fehler im Code zurücknehmen und neu veröffentlichen. 2. Den Fehler auf `main` beheben, sonst bringt ihn der nächste Termin wieder. 3. Hat die fehlerhafte Fassung Daten verdorben, die betroffenen Objekte einzeln nach (a) zurückspulen. Eine Liste aller Objekte oder ein Zurückspulen für alle zusammen gibt es nicht.

**(c) Eine Klasse wurde versehentlich aufgelöst:** 1. Den Klassencode besorgen (Lehrkraft, Aushang, Gerät eines Kindes). 2. Klären, wann sie aufgelöst wurde; die Klasse **nicht** neu anlegen. 3. `zuruecksetzen klasse <Code>` auf eine Zeit kurz davor. 4. Bei `vorhanden: true` sind Mitglieder, Einstellungen und Klassenwelten wieder da. Eine Zuordnung zur Schule muss die Schule neu bestätigen, weil sie die Klasse beim Auflösen aus ihrer eigenen Liste genommen hat. Nach 30 Tagen ist nichts mehr zu holen.

**Wovor das nicht schützt:**

- **Löschen einer ganzen Datenart** (`deleted_classes`, umbenannte Klasse, entferntes Binding in `wrangler.jsonc`): endgültig, mit allem Verlauf. Davor schützt nur der Test `apps/server/test/wrangler-schutz.test.ts`, der solche Änderungen in der CI ablehnt.
- **Verlust des Cloudflare-Kontos** (Zugang, Sperre, Kündigung): alles weg. Zwei-Faktor-Anmeldung einschalten, Wiederherstellungscodes und die Geheimnisse oben getrennt aufbewahren.
- **Dateien in R2** (`anki-brett-blatt`: geteilte Pakete, öffentliche Bibliothek, Standardstadt; `vorleser-brett-und-blatt`: Vorleser-MP3s): R2 kennt keinen Verlauf und **keine Objekt-Versionierung** (Stand 25.12.2026, `PutBucketVersioning` wird nicht unterstützt). Handgriff für den Betreiber: Sperrregeln (Cloudflare → R2 → Bucket → Settings → „Bucket lock rules“) verhindern Löschen und Überschreiben für eine Frist. Sinnvoll nur für `vorleser-brett-und-blatt`; in `anki-brett-blatt` würden sie das vorgeschriebene Löschen von Paketen und das Neuveröffentlichen der Stadt blockieren. Vorleser-Dateien lassen sich auch aus dem Klang-Repo neu hochladen.
- **Alles, was älter als 30 Tage ist.**
- **Eine zweite Kopie** der Serverdaten an einem anderen Ort ist bewusst (noch) nicht gebaut (Entscheidung vom 25.12.2026).

**Geprüft und ungeprüft:** Der lokale Server (`wrangler dev`) kennt den Verlauf nicht; beide Routen antworten dort mit `501` und `"error":"verlauf"`, geändert wird nichts. Lokal geprüft sind Schlüssel, Bestätigung, Zeitangaben, Rückfrage im Skript und der Neustart eines Objekts. **Nur in Produktion prüfbar** ist das Zurückspulen selbst. Einmal nach dem Deploy durchspielen: eine Testklasse anlegen, eine Minute warten, umbenennen, auf die Zeit davor zurücksetzen (alter Name), mit `lesezeichenDavor` wieder vor (neuer Name), dann auflösen und noch einmal zurückholen.

## Freigabepflichtige Schulfunktionen (#1359)

Funktionen, die für den Schuleinsatz eine Datenschutz-Freigabe brauchen (#1180), sind fertig gebaut, in Produktion aber **aus**, bis Cornelius sie freigibt. Derzeit an: `briefkasten-pass` (Freigabe am 14.12.2026, Merge #1715), `stillarbeit-mikrofon` (Freigabe am 19.12.2026, #1771), `welten-speichern` (Freigabe am 19.12.2026, #1850), `stillarbeit-klassentiere` (Freigabe am 19.12.2026, #1771) `mitleitung` (Freigabe am 22.12.2026, #743) und `stadtbau` (Freigabe am 22.12.2026, #2116), außerdem `welten-teilen` (Freigabe am 28.12.2026, #1850), `abbauberge` (Freigabe am 28.12.2026, #2577), `stadtwelt` und `freundeswelt` (beide Freigabe am 30.12.2026, #2577). Die Liste mit Text und Issue je Schalter steht in `packages/online/src/features.ts`:

| Schalter | Funktion |
|---|---|
| `auswertung` | Lernstand je Kind für die Leitung, anonyme fällige Karten der Klasse, Klassensicht im Hub (#224, #1176) |
| `ki-lehrkraefte` | KI über den Plattform-Schlüssel für Lehrkräfte (#1055); `AI_ALLOWED_ORGS` grenzt danach weiter ein |
| `ki-schueler` | KI über den Plattform-Schlüssel für Schüler (#1057) |
| `fotos` | Foto als KI-Vorlage, mit eigenem und mit Plattform-Schlüssel (#1054) |
| `freunde-mitteilung` | Mitteilung bei Einladung von Freunden (#2383): Push-Abo je Freundschaft unter abgeleiteter Kennung (`PUT`/`DELETE`/`POST /freunde/klingel/<Kennung>`, Durable Object `FriendBoard`), 30 Tage. Aus: Melden und Klingeln antworten 403, nichts wird gespeichert; Löschen geht immer. Braucht zusätzlich die VAPID-Schlüssel. **In Produktion an** (Freigabe 25.12.2026, Datenschutzabsatz aus `docs/datenschutz-freundes-mitteilung.md` in `LegalTexts.tsx`); eingeschaltet wird je Gerät auf der Freunde-Seite. Ohne globalen Schalter ginge eine Probe über das eigene Secret `FREIGABEN_TEST_MITTEILUNG` (nicht über `FREIGABEN_TEST`) |
| `push-hinweise` | Web-Push-Hinweise zu Turnier, Fernpartie und Schwarzem Brett (#242). Aus: auch mit VAPID-Schlüsseln werden keine solchen Abos angenommen, nichts verschickt und kein Schalter gezeigt; die Freundes-Mitteilung hat ihren eigenen Schalter. **In Produktion aus** |
| `mitleitung` | Mitleitung in Schulklassen und geteilte Klassenausweise (#743); **in Produktion an** |
| `stadtbau` | Gemeinsame Baustelle in Mutschelbach (#2116); **in Produktion an** |
| `stadtwelt` | Gemeinsamer Stand je Stadt (#2577): `/stadtwelt/offen`, `/stadtwelt/klasse/<Code>`, für den Betreiber `POST /betreiber/stadtwelt`, Durable Object `CityWork`. **In Produktion an**, für Klassen und die öffentliche Stadt (Freigabe 30.12.2026). Regeln: [`spiele/stadtwelt.md`](spiele/stadtwelt.md), [`datenschutz-stadtwelt.md`](datenschutz-stadtwelt.md) |
| `freundeswelt` | Private Welt mit Freunden (#2577): `/stadtwelt/freunde`, `/stadtwelt/freunde/<Kennung>`, Durable Object `CityWork`. **In Produktion an** (Freigabe 30.12.2026, Text `docs/datenschutz-freundeswelt.md`). |
| `stadt-anlieferung` | Baustellen und Träger in Städten und privaten Welten (#2577), die nach dem Einschalten neu angelegt werden; bestehende bleiben, wie sie sind, und begonnene behalten es nach dem Ausschalten. Nur global, nicht über `FREIGABEN_TEST`. **In Produktion aus**; vor dem Einschalten: Datenschutztext. Regeln: [`spiele/stadtwelt.md`](spiele/stadtwelt.md) |
| `stadt-gleisplan` | Gleise in Klassenstädten, der öffentlichen Stadt und privaten Welten erst planen, dann bauen (#2577, Bahn B8). Aus: Der Server nimmt Planen, Verwerfen und Bauen nicht an, und es entsteht kein Eintrag im Stand oder Protokoll. Beim Ausschalten bleiben offene Planungen stehen, bis die Leitung sie zurücknimmt oder der Beutel gelöscht wird; bestelltes Material wird noch verbaut. Nur global, nicht über `FREIGABEN_TEST`. **In Produktion aus**; vor dem Einschalten: Datenschutztext für Stadt und private Welt (Vorschläge in [`plaene/fabrik/bahn.md`](plaene/fabrik/bahn.md)). Regeln: [`spiele/stadtwelt.md`](spiele/stadtwelt.md) |
| `abbauberge` | Gemeinsame Abbauberge (#2577): `GET /abbauberge/<Kennung>` (WebSocket), Durable Object `MineSite`. Das eigene Konto löschen geht immer. Regeln: [`spiele/abbauberge.md`](spiele/abbauberge.md) |
| `grosser-preis-freitext` | „Der große Preis“: Die Leitung darf getippte Kinder-Antworten ohne Namen an die Wand freigeben (#2297). Aus: nur Leitung und das Kind selbst sehen den Text; Schätzzahlen gehen weiterhin |
| `schulzuordnung` | Klasse einer Schule zuordnen, Schulsicht, Klassenliste für Schulgeräte (#740–#744); Lösen und Ablehnen gehen immer |
| `briefkasten-pass` | Passbild, Dorfstand und Lob über den Backzeit-Briefkasten (#1575–#1578); **in Produktion an** |
| `blatt-abgabe` | Antworten zum digitalen Arbeitsblatt an die Klassenleitung abgeben (#2247, Weg C): Speicher der Klasse, je Abgabe ein Eintrag `abgabe:<Blatt>:<Mitglied>` mit dem für die Leitung verschlüsselten Block, dazu in der Klasse Blatt-Titel, Linkschlüssel und je Mitglied der Abgabezeitpunkt. Höchstens 10 Blätter je Klasse und 30 000 Zeichen je Abgabe (rund 18 MB je Klasse im schlimmsten Fall). Aus: Geben, Abgeben und Lesen antworten 403, die Sicht enthält keine Blätter; Zurückziehen und Zurücknehmen (Löschen) gehen immer, Vorhandenes verfällt spätestens nach 90 Tagen. In Produktion für alle aus; Cornelius probt mit einer Testklasse (`FREIGABEN_TEST`, 23.12.2026); Datenschutztext `docs/datenschutz-blatt-abgabe.md` |
| `bibliothek` | Einreichen in die öffentliche Paketbibliothek; Ansehen und Herunterladen gehen immer (#1144) |
| `klassenstadt-sprache` | Sprache (Nahsprachchat) nur in der Klassenstadt, sonst wie `weltsprache`; von Cornelius am 25.12.2026 für alle Klassen freigegeben und in Produktion an |
| `klassenstadt-freitext` | Freitext im Klassenchat der Klassenstadt (#1874); Prüfung und Grenzen in `packages/online/src/chatFilter.ts` |
| `weltsprache` | Sprache (Nahsprachchat) in privaten Welt-Räumen mit Raumcode (#1873, Vorhaben #1865); die weiteren Schalter der Liste (`briefkasten-pass`, `welten-speichern`, `speedrun-liste`) stehen mit Text in `features.ts` |
| `stillarbeit-mikrofon` | Mikrofon für die Stillarbeits-Tiere (`#/stillarbeit`, #1771): Der Browser misst nur den Pegel im Klassenraum (nichts wird aufgenommen, gespeichert oder gesendet). Aus: nur Handmodus (Lehrkraft tippt „leise“ oder „laut“). Rein im Browser, der Server sieht nichts davon; der Schalter steuert nur das Angebot der Oberfläche. Vor dem Einschalten: Datenschutztext der Schule klären (Mikrofonzugriff im Klassenraum, auch wenn nichts übertragen wird) |
| `welten-speichern` | Eigene Welt-Plätze auf dem Server (#1850): bis zu zehn Plätze je Pass, seit #1850 mit automatischem Abgleich der Klötzchenland-Welt für Pässe mit Geräte-Abgleich (`apps/web/src/lib/worldSync.ts`; `POST /welten/<Kennung>`, Durable Object `WorldVault`, Kennung = Prüfwert eines Geheimnisses im Pass) und drei Klassenwelten je Klasse (`POST /klassen/<Code>`, im Speicher der Klasse). Gespeichert werden nur Welt-Art, Startwert, Generator-Version, Blöcke als Chunk-Abbilder und Kisteninhalt – keine Namen, kein Chat, kein Verlauf, nicht wer was gebaut hat, keine gezähmten Tiere (Besitzer). Aus: der Server lehnt Liste, Laden und Sichern mit 403 ab und speichert nichts; Löschen (Platz, alle Plätze des Passes, Klassenwelt durch die Leitung) geht immer. Klasse auflösen löscht ihre Welten mit; Welt-Kisten eines Passes verschwinden nach 400 Tagen ohne Zugriff. Keine öffentliche Galerie. **in Produktion an** (Freigabe 19.12.2026); Datenschutztext: Abschnitt 3D-Welten in `LegalTexts.tsx` |
| `welten-teilen` | Geteilte Welten (#1850): bis zu acht Personen bauen auf Einladung an einer Klötzchenland-Welt (`POST /welten-geteilt`, Durable Object `SharedWorld`). Aus: kein Freigeben, Beitreten, Laden oder Sichern; Verlassen und Beenden gehen immer. Gelöscht nach 400 Tagen ohne Zugriff. **in Produktion an** (Freigabe 28.12.2026); Datenschutztext: Abschnitt 3D-Welten in `LegalTexts.tsx`, `docs/datenschutz-welten-teilen.md` |
| `stillarbeit-klassentiere` | Passtiere der Klasse auf der Stillarbeits-Wiese (`#/stillarbeit`, #1771): Der Server merkt sich je Mitglied das Passtier als kurzen Text (Art, Fell, Muster, z. B. `fuchs.3.punkte`) und den Zeitpunkt der letzten Anmeldung (`ClassMember.pet`, `seenAt`; Aktion `seen`, beim Beitritt und höchstens alle 30 Minuten vom Gerät des Kindes) und gibt beides nur der Klassenleitung in der Klassen-Sicht; die Wiese zeigt die zwölf zuletzt angemeldeten Tiere ohne Namen. Aus: nichts wird gesendet oder gespeichert, die Aktion antwortet 403, vorhandene Reste werden beim nächsten Aufruf gelöscht, die Sicht enthält die Felder nie. Löschen: mit dem Mitglied beim Verlassen oder Entfernen, mit der ganzen Klasse beim Auflösen. Wirkt je Klassencode, `FREIGABEN_TEST` genügt zum Erproben. Vor dem Einschalten: Datenschutztext der Schule klären (Anmeldezeitpunkt je Kind, auch wenn kein Name gezeigt wird) |
| `tafelrunde-rangliste` | Rangliste der Tafelrunde in Klassen: je Mitglied Partien, Siege, Punkte, Plätze (Klassen-Speicher `rank`); Ergebnis liest der Server aus dem Spielraum (`rankReport`, `rankBoard`). Zusätzlich muss die Leitung „Rangliste anzeigen“ einschalten. Vor dem Einschalten: Datenschutztext |
| `tafelrunde-rangliste-offen` | Öffentliche Rangliste der Tafelrunde (`POST /rangliste/tafelrunde`, Speicher `rang:tafelrunde` im Verzeichnis, höchstens 500 Einträge, ein Jahr). Zusätzlich Zustimmung je Pass; Austreten geht auch ohne Schalter. Vor dem Einschalten: Datenschutztext, Melden und eine eigene Bremse |

- **Einschalten:** in `apps/server/wrangler.jsonc` unter `vars` die Variable `FREIGABEN` füllen (Namen durch Komma, z. B. `"auswertung,fotos"`, oder `"alle"`) und über einen PR nach `main` bringen. Bewusst **nicht** im Cloudflare-Dashboard: Jeder Deploy überschreibt die Variablen dort mit `wrangler.jsonc`. So steht im Repo, was gerade an ist.
- **Nur für einzelne Klassen oder Schulen testen (Testliste `FREIGABEN_TEST`):** z. B. die eigene Familien-Klasse mit den eigenen Kindern, für die kein Schulrahmen gilt. Die Emoji-Codes der Klassen (bzw. Schulen) durch Komma getrennt als **Secret** setzen: `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put FREIGABEN_TEST` und z. B. `🦊🍀☀️🎲🐢🌙` eingeben (Leerzeichen zwischen den Emojis stören nicht). Für diese Codes sind alle Schalter an (außer `freunde-mitteilung`, die nur über `FREIGABEN_TEST_MITTEILUNG` geht, gleiches Format, und `stadt-gleisplan`, der nur global gilt), überall sonst gilt `FREIGABEN`. Für eine Klasse zählt nur ihr eigener Code (eine Schule auf der Liste schaltet ihre Klassen nicht mit ein). Secret statt Variable, weil ein Klassencode zugleich der Zugang zur Klasse ist; es bleibt bei Deploys erhalten. Beenden: `wrangler secret delete FREIGABEN_TEST`. Für die KI braucht es zusätzlich `ANTHROPIC_API_KEY`; ist `AI_ALLOWED_ORGS` gesetzt, muss der Code auch dort stehen.
- **Klassenstadt: Freitext und Sprache einschalten (nur auf Cornelius' Wort):** Sprache in der Klassenstadt ist seit 25.12.2026 über den engen Schalter `klassenstadt-sprache` für alle Klassen an (Elternschalter je Gerät bleibt nötig; `weltsprache` für die übrigen privaten Welt-Räume bleibt aus). Der Freitext liegt weiter hinter seinem Schalter und ist in Produktion aus. `klassenstadt-freitext` und `weltsprache` wirken in der Klassenstadt auch über die Testliste `FREIGABEN_TEST` mit dem **Klassencode** (nur diese Klasse; die 6c steht nicht darauf). Vor dem Einschalten von `klassenstadt-freitext`: Datenschutz-Folgenabschätzung mit dem DSB der Schule (#1874, `docs/spiele/lobby-sozial.md`), Eltern informieren. Der Freitext (höchstens 140 Zeichen, ohne Links, Telefonnummern, E-Mail-Adressen und grobe Schimpfwörter) bleibt nur im Speicher des Raums und endet nach 24 Stunden; die Klassenleitung sieht denselben Verlauf wie alle. Sprache: wie unten, im Klassenstadt-Raum von Anfang an erlaubt.
- **`weltsprache` einschalten (nur auf Cornelius' Wort):** Vorher (1) den Datenschutz-Absatz „Sprache in 3D-Welten“ in `apps/web/src/components/LegalTexts.tsx` prüfen und freigeben (ist ein Entwurf), (2) die Rufnummern der Hilfe in der Personenkarte (`packages/worlds/kloetzchenland/src/personen.ts`) prüfen, (3) mit zwei Geräten im echten Browser testen (Sprechtaste P, Lautstärke nach Abstand, Stumm, Melden). Dann `"weltsprache"` in `FREIGABEN` eintragen. Gilt nur für **private** Welt-Räume; die öffentlichen Instanzen der Stadt (Mutschelbach 1–7), Taverne und offene Runden bleiben ohne Sprache. Kinder: Auf jedem Gerät muss zusätzlich der Elternschalter „Sprache auf diesem Gerät erlauben“ (Pass → Geräte & Sicherheit, Standard aus) eingeschaltet werden; das Alter wird **nicht** geprüft (siehe `docs/spiele/lobby-sozial.md`, L6). Für Klassen vorher klären, ob die Schule Sprache zulässt. Zum Ausschalten genügt es, den Namen wieder zu entfernen; laufende Sprache in Welt-Räumen endet dann beim nächsten Raumstand, neue Verbindungen scheitern sofort.
- **Ausschalten:** Namen wieder aus `FREIGABEN` entfernen. Widerrufen, Löschen und Ausschalten bleiben für alle immer möglich, damit niemand auf Daten sitzen bleibt. **Bereits Gespeichertes bleibt dabei liegen** (Ausnahme: die Passtiere der Klasse); was wo liegt und wie es sich löschen lässt, steht unten in „Daten ausgeschalteter Funktionen löschen“.
- **Wirkung:** Der Server prüft jede betroffene Route und antwortet ausgeschaltet mit `403` und `{ error, feature }`; die Web-App fragt `GET /freigaben` und zeigt an der Stelle „Noch nicht freigeschaltet“ (`apps/web/src/lib/features.ts`, `console/FeatureOff.tsx`).
- **Lokal:** `corepack pnpm --filter @brett-und-blatt/server dev` setzt `FREIGABEN=alle`. Zum Ausprobieren des Produktionszustands `wrangler dev` mit `--var FREIGABEN:` starten.
- **Bewusst ohne Schalter:** die freiwillige Anmeldung mit Google oder Microsoft (#154, Entscheidung Cornelius 5.12.2026).
- **Neue Funktion, die eine Freigabe braucht:** Schalter in `features.ts` ergänzen, Server-Route mit `featureOn` prüfen, Oberfläche mit `useFeature`.

### Daten ausgeschalteter Funktionen löschen

Ein Schalter in `FREIGABEN` sperrt nur den Zugriff. Was die Funktion bis dahin gespeichert hat, bleibt liegen, bis es verfällt, jemand es in der App löscht oder der Betreiber aufräumt. So geht beim kurzen Aus- und Wiedereinschalten nichts verloren.

| Schalter | Was bleibt liegen | Wo | Von selbst weg | Einzeln löschen |
|---|---|---|---|---|
| `auswertung` | verschlüsselter Lernstand je Kind, gemeldete fällige Karten, Zeitpunkt der Meldung, Einstellungen der Leitung | Klasse | mit der Klasse | Kind widerruft oder Leitung schaltet aus |
| `ki-schueler` | Zahl der KI-Anfragen je Woche (Einstellung) | Klasse | mit der Klasse | Leitung stellt auf 0 |
| `mitleitung` | verschlüsselte Klassenausweise und Angaben dazu; wer Mitleitung ist, bleibt es | Klasse | wenn eine Leitung geht | Leitung entzieht die Mitleitung |
| `speedrun-liste` | Bestzeiten mit Aufzeichnung, begonnene Läufe | Klasse | mit der Klasse | Mitglied verlässt die Klasse |
| `tafelrunde-rangliste` | Partien, Siege, Punkte je Mitglied | Klasse | mit der Klasse | Mitglied verlässt die Klasse |
| `stillarbeit-klassentiere` | Passtier und letzte Anmeldung je Mitglied | Klasse | bei der nächsten Änderung an der Klasse | Mitglied verlässt die Klasse |
| `blatt-abgabe` | verschlüsselte Abgaben, Blatt-Titel und Zeitpunkte | Klasse | nach 90 Tagen | Kind zieht zurück, Leitung nimmt das Blatt zurück |
| `briefkasten-pass` | Passbild, Figur, Dorfstand, Lob, Quests von zu Hause, Elternschalter; Gutscheine und Verbindung gehören nicht dazu und bleiben | Briefkästen | nach 13 Monaten ohne Zugriff | Verbindung in der App lösen |
| `freunde-mitteilung` | Push-Abos je Freundschaft | Freunde | nach 30 Tagen | am Gerät ausschalten |
| `push-hinweise` | Push-Abos des Schwarzen Bretts; die Abos in Räumen und Turnieren liegen dort und verschwinden mit ihnen | Verzeichnis, Räume | mit Raum bzw. Turnier | am Gerät ausschalten |
| `tafelrunde-rangliste-offen` | Name, Partien, Siege, Punkte | Verzeichnis | nach einem Jahr | Austreten in der App |
| `schulzuordnung` | Schule bzw. Antrag der Klasse | Klasse und Schule | mit der Klasse | in der App lösen oder ablehnen (kein Werkzeug: beide Seiten müssen zusammenpassen) |
| `welten-speichern`, `stadtbau` | Bauten der Kinder | Weltspeicher, Klasse, Baustelle | Weltspeicher nach 400 Tagen ohne Zugriff | in der App (**bewusst kein Werkzeug**) |
| `stadtwelt` | Bauten der Kinder, Protokoll, Beutel | `CityWork` | Protokoll nach 30 Tagen, Beutel beim Verlassen der Klasse bzw. nach 90 Tagen, alles mit der Klasse | in der App (**bewusst kein Werkzeug**) |
| `freundeswelt` | Bauten, Protokoll, Beutel, selbst gewählte Namen | `CityWork` | Protokoll nach 30 Tagen, Name und Beutel beim Verlassen, alles mit der letzten Person oder nach 400 Tagen ohne Besuch | in der App (**bewusst kein Werkzeug**) |
| `stadt-anlieferung` | öffentlich die Kennung an offenen Baustellen | `CityWork` | mit dem Fertigwerden oder Abbrechen, spätestens mit dem Beutel | keins nötig |
| `stadt-gleisplan` | geplante Gleise, öffentlich mit der Kennung | `CityWork` | Kennung mit dem Bauen oder Verwerfen, spätestens mit dem Beutel | Leitung nimmt sie zurück |
| `abbauberge` | Boden der vier Berge, Mengen je zufälligem Schlüssel | `MineSite` | Konten 90 Tage nach dem letzten Stich | keins nötig, verfällt von selbst |
| `bibliothek` | eingereichte Pakete | Bibliothek | nein | über `/betreiber/bibliothek` |

Alle übrigen Schalter speichern beim Server nichts auf Dauer; Räume halten ihren Stand nur, solange sie bestehen.

**Werkzeug** (`apps/server/scripts/betreiber.mjs`, Logik `apps/server/src/aufraeumen.ts`):

```
OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs https://<Spieleserver> aufraeumen <Schalter> [Klassencode]
```

1. Der Schalter muss in Produktion **aus** sein, sonst lehnt der Server ab. Klassen auf der Testliste `FREIGABEN_TEST` bleiben unberührt.
2. Zuerst läuft immer ein **Probelauf**: Er zählt nur. Danach verlangt das Werkzeug Schalter und Zahl als Bestätigung, z. B. `auswertung 12`. Hat sich die Zahl inzwischen geändert, löscht der Server nichts und meldet das.
3. Gelöscht wird nur, was in der Tabelle steht. Mitglieder, Rollen, Klassenwelten und alles andere bleiben.
4. Für **alle Klassen** braucht das Werkzeug die Liste ihrer Speicher von Cloudflare: dazu `CLOUDFLARE_API_TOKEN` setzen, ein eigenes Token nur mit dem Leserecht „Workers Scripts: Read“ (Cloudflare → Mein Profil → API-Token), nie das Token der CI. Mit einem Klassencode dahinter geht es ohne.

Aus Versehen gelöscht: Eine Klasse lässt sich 30 Tage lang zurückspulen (siehe „Wiederherstellen“), dabei geht aber auch alles verloren, was danach dazukam.

## Gemeinsame Baustelle in Mutschelbach (#2116)

Schalter `stadtbau` in `FREIGABEN` (`apps/server/wrangler.jsonc`, seit 22.12.2026 an; Datenschutztext am selben Tag freigegeben, `apps/web/src/components/LegalTexts.tsx`); solange er fehlt, sehen alle den veröffentlichten Stand wie bisher. Ist er an, beginnt die Baustelle mit der veröffentlichten Standardstadt und ist ab dann die Stadt, die alle sehen. „Für alle veröffentlichen“ ersetzt dann auch den Stand der Baustelle durch den veröffentlichten (`POST /betreiber/baustelle`, `uebernehmen`; vorher wird gesichert); „Veröffentlichung zurückziehen“ lässt die Baustelle, wie sie ist. Geleitet wird sie im Welt-Editor unter Menü → „Baustelle leiten“ mit dem Betreiber-Schlüssel (`OPERATOR_KEY`): Person einladen (Link wird nur einmal angezeigt), Link sperren oder die Einladung löschen, Baustopp, alles einer Person aus einem Zeitraum zurücknehmen (mit Vorschau, widerrufbar) und Sicherungen wiederherstellen. Sicherungen entstehen höchstens alle 10 Minuten vor einer Änderung und vor jedem Eingriff, bleiben 14 Tage; der Verlauf je Einladung bleibt 30 Tage.

## Abbauberg

Die vier Berge heißen `schieferberg`, `kalkberg`, `steinberg` und `erzberg` ([Regeln](spiele/abbauberge.md)). `… betreiber.mjs $S abbauberg <Kennung> stand` zeigt, was noch da ist, `… abbauberg <Kennung> zuruecksetzen` macht den Berg sofort wieder voll. Beutel und Konten bleiben, eine Rückfrage gibt es nicht. Rückgängig geht es über das Zurückspulen (Art `abbauberg`).

## Anmeldung mit Google und Microsoft (#154)

Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` (Einrichtung: [`spiele/konto-anmeldung-einrichtung.md`](spiele/konto-anmeldung-einrichtung.md)). **Das Client-Geheimnis von Microsoft läuft spätestens nach 24 Monaten ab:** Ablauftermin notieren und vorher ein neues Secret setzen, sonst scheitert die Anmeldung mit Microsoft (Meldung „Die Anmeldung ist bei Brett & Blatt gerade falsch eingerichtet“, Code `invalid_client AADSTS7000222`). In `MS_CLIENT_SECRET` gehört der **Wert** des Geheimnisses, nicht die Geheimnis-ID (sonst `AADSTS7000215`, so am 23.11.2026 geschehen). Meldet ein Schülerkonto „Deine Schule muss Brett & Blatt erst freigeben“ (`consent_required`, `AADSTS65001`/`AADSTS90094`), im Schul-Mandanten die Administratorzustimmung erteilen: Entra → Unternehmensanwendungen → Brett & Blatt → Berechtigungen. Ohne die Secrets eines Anbieters ist er im Spiel nicht sichtbar.

## Plattform-KI für Lernkarten (#1055, #1057)

Lehrkräfte einer Schule (Rolle Lehrkraft, Leitung oder Betreiber) und von ihrer Lehrkraft freigegebene Schüler erzeugen Lernkarten über den Schlüssel von Brett & Blatt (Anthropic, Claude Haiku). Ohne Schlüssel gibt es diesen Weg nicht; dann bleibt nur der eigene Schlüssel im Browser.

- **Schalter (#1359):** Zusätzlich zum Schlüssel müssen `ki-lehrkraefte` bzw. `ki-schueler` (und für Fotos `fotos`) in `FREIGABEN` stehen, siehe oben. Ohne sie gibt es den Weg nicht, auch wenn der Schlüssel gesetzt ist.
- **Einschalten:** `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put ANTHROPIC_API_KEY` und den API-Schlüssel aus der Anthropic-Konsole eingeben (eigener Workspace mit eigenem Ausgabenlimit empfohlen). **Ausschalten:** `wrangler secret delete ANTHROPIC_API_KEY`.
- **Grenzen (optional, als Variablen unter `vars` in `apps/server/wrangler.jsonc` oder im Cloudflare-Dashboard):** `AI_BUDGET_USD_CENTS` (Monatsbudget für alle zusammen in US-Cent, Vorgabe 1100 ≈ 10 €) und `AI_TEACHER_MONTHLY` (Anfragen je Lehrkraft und Monat, Vorgabe 20). Schüler: Die Klassenleitung stellt 0–3 Anfragen je Woche ein.
- **Testbetrieb nur für einzelne Schulen (`AI_ALLOWED_ORGS`):** die Emoji-Codes der Schulen bzw. Klassen (sechs Emojis, unter „Online → Vereine“ in der Gruppe), mehrere durch Komma getrennt, z. B. `AI_ALLOWED_ORGS="🦊🍀☀️🎲🐢🌙"`; Leerzeichen zwischen den Emojis stören nicht. Ist die Variable gesetzt, sehen nur Lehrkräfte dieser Schulen (bzw. Schüler dieser Klassen) den Weg „Brett & Blatt“; alle anderen nur den eigenen Schlüssel. Zum Testen eine Schule anlegen, in der nur man selbst Lehrkraft ist, ihren Code eintragen und danach den Schlüssel hinterlegen. **Als Secret setzen**, nicht als Variable im Dashboard: `vars` in `apps/server/wrangler.jsonc` überschreibt bei jedem Deploy die im Dashboard gesetzten Variablen, die Liste wäre dann weg und die KI für alle offen. Also `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put AI_ALLOWED_ORGS` und die Codes eingeben (bleibt bei Deploys erhalten, steht nicht im öffentlichen Repo); für alle freischalten: `wrangler secret delete AI_ALLOWED_ORGS`. Ein Test nur mit dem eigenen Konto und ohne Schülerdaten kann vor der Freigabe durch den Datenschutzbeauftragten laufen; vor weiteren Lehrkräften oder Schülern die Auftragsverarbeitung klären.
- **Zählen:** Das Durable Object `AiBudget` (Migration v14) hält je Monat Kosten und Anfragen, je Woche die der Schüler; Inhalte speichert es nicht. Die Kosten rechnet der Server aus den Token-Zahlen der Antwort (Haiku: 0,10 $ bzw. 0,50 $ je Million Ein- bzw. Ausgabe-Token). Zusätzlich sollte in der Anthropic-Konsole ein festes Ausgabenlimit gesetzt sein.
- **Datenschutz:** Über diesen Weg sieht der Spieleserver Thema, Stufe und (nur bei Lehrkräften) ein Foto ohne Metadaten und reicht sie an Anthropic weiter. Vor dem Einschalten Auftragsverarbeitung mit Anthropic und Zustimmung des Datenschutzbeauftragten klären.
- **Lokal testen:** in `apps/server/.dev.vars` `ANTHROPIC_API_KEY=…` und für einen nachgebildeten Dienst `ANTHROPIC_BASE_URL=http://127.0.0.1:<Port>`.

## Erlaubte Herkünfte (Origins)

Seit #322 erlaubt der echte Spieleserver nur noch die echten Seiten: `https://spiele.lipponer.de`, `https://vr.spiele.lipponer.de` und `https://brett-und-blatt-vr.pages.dev` (`ALLOWED_ORIGINS` in `apps/server/wrangler.jsonc`). Die lokalen Adressen (Vite 5173 und 4173, VR-App 5175 und 4175) setzt nur der lokale Server über `corepack pnpm --filter @brett-und-blatt/server dev` (Skript `dev` in `apps/server/package.json`).

**Bewusst gegen die Produktion testen:** Eine lokal laufende Web-App kommt am echten Server nicht mehr vorbei, das ist gewollt. Zum Prüfen gibt es zwei Wege:
- die veröffentlichte Seite selbst;
- Programme ohne Webseite über das offene Protokoll mit `?client=<name>`, etwa der Text-Client `node apps/cli/src/main.mjs neu --spiel tic-tac-toe --bot leicht --start` (Standard-Server ist die Produktion).

Eine weitere Webseite kommt nur durch einen Eintrag in `ALLOWED_ORIGINS` dazu, also per PR und „deploy“.

## Veröffentlichung und Nachtlauf

- **Termine 2, 8 und 16 Uhr (Europe/Berlin):** `.github/workflows/veroeffentlichen-termin.yml` läuft halbstündlich und startet „Prüfungen“ mit `veroeffentlichen` und `voll`, wenn seit der letzten erfolgreichen Pages-Veröffentlichung ein Termin verstrichen ist und `main` sich seither geändert hat (`scripts/veroeffentlichen-faellig.mjs`). GitHub startet geplante Läufe teils Stunden zu spät; die Veröffentlichung folgt dann beim nächsten Lauf. Läuft schon eine, wartet der Termin; nach drei Fehlschlägen für denselben Stand erst wieder zum nächsten Termin.
- **Wecker im Spieleserver:** Weil GitHubs Zeitplan ausfällt, stößt der Spieleserver den Workflow „Veröffentlichungstermin“ halbstündlich selbst an (`apps/server/src/wecker.ts`, Zeitplan `triggers.crons` in `wrangler.jsonc`). Er braucht das Wrangler-Secret `GITHUB_WECKER_TOKEN`: bei GitHub unter Settings → Developer settings → Personal access tokens → Fine-grained tokens ein Token anlegen, „Only select repositories“ mit `ichthys2k/brett-und-blatt`, Berechtigung „Actions: Read and write“ (sonst nichts), Ablaufdatum notieren; dann `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put GITHUB_WECKER_TOKEN` (oder im Cloudflare-Dashboard am Worker unter Settings → Variables and Secrets). Ohne das Secret geschieht nichts. Läuft das Token ab, bleiben die Termine aus; dann ein neues setzen. Ob der Wecker ankommt, zeigt Actions → „Veröffentlichungstermin“ (Läufe mit „workflow_dispatch“ zur Minute 7 und 37).
- **Pause (z. B. während eines Turniers):** Bis zum Zeitpunkt in der Repo-Variable `VEROEFFENTLICHEN_PAUSE_BIS` (Settings → Secrets and variables → Actions → Variables; Schreibweise `2027-01-05T18:00:00+01:00`) startet kein Termin; ohne die Variable gilt der feste Wert im Workflow. `WECKER_PAUSE_BIS` in `wrangler.jsonc` hält zusätzlich den Wecker selbst an. Der Knopf „Run workflow“ geht in der Pause weiter. Nach der Pause wird beim nächsten halbstündlichen Lauf nachgeholt, was liegen geblieben ist.
- **Sofort:** Actions → „Prüfungen“ → „Run workflow“ auf `main` mit Haken `veroeffentlichen`.
- **Ablauf im Server-Job:** Vorleser-Dateien, `wrangler deploy`, Probe am veröffentlichten Server (`GAME_SERVER`, siehe „Fehler bemerken“). Scheitert einer, bleiben Web-App und VR-App auf dem alten Stand.
- **Roter Nachtlauf:** Die CI legt das Issue „Technik: Nächtlicher Prüflauf ist rot“ an (`fehler`, `status: Idee`) bzw. kommentiert das offene. Nach der Behebung schließen.

## Fehler bemerken

- **Gescheiterte Veröffentlichung:** Die CI legt das Issue „Veröffentlichung gescheitert“ an oder kommentiert das offene, mit den gescheiterten Jobs und dem Link zum Lauf. Nach der nächsten Veröffentlichung, die ganz durchläuft, schließt sie es selbst (Job `veroeffentlichung-meldung` in `.github/workflows/ci.yml`). Auch ein von Hand abgebrochener Lauf zählt.
- **Probe nach dem Veröffentlichen:** Server: Startseite, `/freigaben` enthält alles, was in `wrangler.jsonc` steht, und ein privater Raum lässt sich anlegen und betreten (steht in keiner Liste, läuft von selbst ab); von Hand `node apps/server/scripts/smoke.mjs <Server> --kurz`. Web-App: `version.json` und Startseite nennen den Commit des Laufs, das Startskript lädt; von Hand `node scripts/web-probe.mjs https://spiele.lipponer.de <Commit>`. Scheitert nur die Probe der Web-App, gilt der Stand trotzdem als veröffentlicht: Der nächste Termin versucht es erst bei neuem Stand wieder, sonst „Run workflow“ mit Haken `veroeffentlichen`.
- **Fehlerzähler der App:** Bei einem Absturz schickt die App eine anonyme Meldung an `POST /fehler` (Art, bereinigter Text, Datei, Seite ohne Code, Version, Geräteart; Einzelheiten in `docs/datenschutz-fehlermeldungen.md`). Der Server zählt je Tag und Fehler, 30 Tage lang, und schreibt neue Fehler sowie den 10., 100. und 1000. am Tag als Zeile `{"fehler":…}` ins Protokoll.
- **Zähler ansehen:** `curl -H "Authorization: Bearer $OPERATOR_KEY" "https://brett-und-blatt.lipponer.workers.dev/betreiber/fehler?stunden=72"` (1 bis 720 Stunden) gibt JSON: je Fehler `count`, `isNew`, `days`, `routes`, `devices`, `version`.
- **Leseschlüssel (freiwillig):** `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put FEHLER_KEY` hinterlegt einen zweiten Schlüssel, der nur die Fehlerzähler lesen darf (statt `OPERATOR_KEY` im Aufruf oben). Eine Liste der Fehler bei GitHub gibt es bewusst nicht (Entscheidung vom 25.12.2026): Issues sind öffentlich, die Zähler bleiben im Server.

## Öffentliche Lernpakete-Bibliothek (#1144)

Einreichungen prüfen unter `#/betreiber` → „Öffentliche Bibliothek“ → „Einreichungen laden“ (braucht `OPERATOR_KEY`). Vor der Freigabe ansehen: keine Namen oder Fotos von Menschen, keine fremden Bilder oder Lehrbuchtexte. Abgelehnte und entfernte Dateien werden gelöscht. Meldungen kommen über die Kontaktadresse im Impressum.

## Backzeit-Gutscheine (`BACKZEIT_KEY`)

- Schlüssel der Gutscheine aus den Hausaufträgen (64 Hex-Zeichen, dieselben Bytes wie in Home Assistant): `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put BACKZEIT_KEY`. Ohne Secret gibt es `POST /einloesen` nicht (`404`). Erzeugen, Ablage in Home Assistant und Migration v17: [`docs/spiele/hausauftraege-backzeit.md`](spiele/hausauftraege-backzeit.md), Abschnitt 6. Nie ins Repo oder in einen Chat. Derselbe Schlüssel schaltet den Backzeit-Briefkasten frei (`POST /briefkasten/<Kennung>/…`, Briefkästen im Durable Object `RedeemLedger`, keine eigene Migration; Abschnitt 9).

- Dieselbe Schlüssel-Datei unterschreibt auch die **bezahlte Spielzeit-Sitzung** (`POST /sitzung`, Link `?sitzung=<bis>.<Unterschrift>`, Domäne `brett-und-blatt:sitzung:`). Es braucht dafür kein weiteres Secret; ohne `BACKZEIT_KEY` antwortet der Endpunkt mit `404`.

## Sicherheits-Kopfzeilen der Web-App (Audit OPS-8, #1917)

GitHub Pages erlaubt keine eigenen Kopfzeilen; die CSP steht deshalb nur als `<meta>` (ohne `frame-ancestors`). Der Build schreibt darum eine `_headers`-Datei (`apps/web/csp.ts`) mit derselben CSP als echter Kopfzeile sowie `X-Content-Type-Options`, `Referrer-Policy` und `Permissions-Policy`. Sie wirkt erst, wenn die Web-App bei Cloudflare liegt (Ablauf unten unter „Web-App zu Cloudflare Pages umziehen“). **Offen:** `frame-ancestors` kann erst gesetzt werden, wenn die Turnier-, Serien- und Beamer-Einbettungen unter eigenen Pfaden statt als Hash-Routen laufen; bis dahin schützt nur `frameGuard.ts` (JavaScript).

## Web-App zu Cloudflare Pages umziehen (Bremse je IP bei GitHub Pages)

Anlass: Hinter einem Schulanschluss teilen sich alle Geräte eine IP-Adresse; GitHub Pages antwortet dann mit „Rate limit exceeded“. Statische Dateien sind bei Cloudflare Pages kostenlos und unbegrenzt; nur Aufrufe der Funktion für Ton und Video (`apps/web/cloudflare/`) zählen zu den Worker-Anfragen (im Paid-Tarif 10 Millionen je Monat enthalten). Grenzen: 20 000 Dateien je Veröffentlichung (im Paid-Tarif 100 000 mit der Projekt-Variable `PAGES_WRANGLER_MAJOR_VERSION=4`), 25 MiB je Datei.

Die Adresse bleibt `spiele.lipponer.de`, damit Pässe, Spielstände und die installierte App erhalten bleiben (alles hängt an der Herkunft). Das DNS bleibt bei Strato.

1. Repo-Variable setzen: `gh variable set WEB_CLOUDFLARE --body 1`, dann „Run workflow“ auf `main` mit Haken `veroeffentlichen`. Der Job „Web-App auch bei Cloudflare veröffentlichen“ legt das Projekt `brett-und-blatt-web` an. GitHub Pages wird weiter beliefert.
2. Unter der `pages.dev`-Adresse des Projekts ansehen (Online-Spiele gehen dort nicht, die Herkunft ist nicht freigegeben). Auf einem iPad Ton und ein Avatar-Video prüfen.
3. Cloudflare → Workers & Pages → `brett-und-blatt-web` → Custom domains → `spiele.lipponer.de` hinzufügen. **Zuerst dort, dann DNS**, sonst Fehler 522.
4. Strato: den CNAME `spiele` von `ichthys2k.github.io` auf die `pages.dev`-Adresse ändern. Bis das Zertifikat ausgestellt ist, kann die Seite kurz nicht erreichbar sein: außerhalb des Unterrichts umstellen.

**Zurück:** CNAME wieder auf `ichthys2k.github.io`. Das geht sofort und ohne Verlust, weil GitHub Pages weiter beliefert wird. Nach einigen Wochen ohne Probleme den Job „Veröffentlichen auf spiele.lipponer.de“ entfernen (vorher nicht: GitHub kann sein Zertifikat ohne DNS-Eintrag nicht erneuern, ein späterer Rückweg kann dann einige Stunden dauern).

