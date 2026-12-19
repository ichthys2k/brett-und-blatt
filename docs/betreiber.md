# Betreiber-Schlüssel

Für den Betreiber (Cornelius) gibt es kein Konto, sondern einen **Schlüssel**: ein langes Geheimwort, das als Secret im Spieleserver liegt. Er erlaubt zwei Aufräumbefehle per Kommandozeile und sonst nichts.

- **Einrichten (einmal):** `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put OPERATOR_KEY` und ein langes Zufallswort (mindestens 16 Zeichen, besser 40) eingeben – oder in Cloudflare unter Workers → Einstellungen → Variablen und Secrets. Lokal in `apps/server/.dev.vars`. **Nie** ins Repo, in einen Chat oder in einen Commit. Ohne das Secret gibt es die Endpunkte nicht (`404`).
- **Im Browser (9.11.2026):** Seite `https://spiele.lipponer.de/#/betreiber` (nirgends verlinkt). Schlüssel eingeben, „Anmelden und Turniere laden“ zeigt alle öffentlichen Turniere mit 🗑️ Löschen; darunter „Per Code löschen“ für Turniere (auch nicht öffentliche) und Klassen. Der Schlüssel bleibt nur im Speicher der Seite. Der Server liefert die Liste unter `GET /betreiber/liste`.
- **Turnier löschen (Kommandozeile):** `OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs https://brett-und-blatt.lipponer.workers.dev turnier <Code>` (der Code steht in der Adresse der Turnierseite `#/turnier/<Code>`). Das Turnier verschwindet auch aus „Offene Runden“.
- **Klasse auflösen:** dasselbe mit `klasse` und dem Klassencode (sechs Emoji).
- **Was er nicht kann:** Ausweise, Sicherungen, Schlösser, geteilte Pässe oder Partien lesen oder ändern.
- **Schutz:** Falsche Schlüssel zählt der Server wie Fehlversuche beim Spielercode (gemeinsame Bremse je Absender, `packages/online/src/brake.ts`, #321). Erreicht das Anlegen von Räumen, Turnieren, Klassen oder Serien die Obergrenze für alle zusammen, steht `{"bremse":"global",…}` im Protokoll des Workers; die Grenzen stehen in `BRAKE_GLOBAL_RULES`. Jeder Löschbefehl steht ohne den Schlüssel im Protokoll des Workers (Art, Ziel, Zeit).
- **Schlüssel getauscht oder verloren:** neues Secret setzen, der alte gilt sofort nicht mehr.

## Freigabepflichtige Schulfunktionen (#1359)

Funktionen, die für den Schuleinsatz eine Datenschutz-Freigabe brauchen (#1180), sind fertig gebaut, in Produktion aber **aus**, bis Cornelius sie freigibt. Derzeit an: `briefkasten-pass` (Freigabe am 14.12.2026, Merge #1715) und `stillarbeit-mikrofon` (Freigabe am 19.12.2026, #1771). Die Liste mit Text und Issue je Schalter steht in `packages/online/src/features.ts`:

| Schalter | Funktion |
|---|---|
| `auswertung` | Lernstand je Kind für die Leitung, anonyme fällige Karten der Klasse, Klassensicht im Hub (#224, #1176) |
| `ki-lehrkraefte` | KI über den Plattform-Schlüssel für Lehrkräfte (#1055); `AI_ALLOWED_ORGS` grenzt danach weiter ein |
| `ki-schueler` | KI über den Plattform-Schlüssel für Schüler (#1057) |
| `fotos` | Foto als KI-Vorlage, mit eigenem und mit Plattform-Schlüssel (#1054) |
| `mitleitung` | Mitleitung in Schulklassen und geteilte Klassenausweise (#743) |
| `schulzuordnung` | Klasse einer Schule zuordnen, Schulsicht, Klassenliste für Schulgeräte (#740–#744); Lösen und Ablehnen gehen immer |
| `briefkasten-pass` | Passbild, Dorfstand und Lob über den Backzeit-Briefkasten (#1575–#1578); **in Produktion an** |
| `bibliothek` | Einreichen in die öffentliche Paketbibliothek; Ansehen und Herunterladen gehen immer (#1144) |
| `welten-speichern` | Eigene Welt-Plätze auf dem Server (#1850): bis zu drei Plätze je Pass (`POST /welten/<Kennung>`, Durable Object `WorldVault`, Kennung = Prüfwert eines Geheimnisses im Pass) und drei Klassenwelten je Klasse (`POST /klassen/<Code>`, im Speicher der Klasse). Gespeichert werden nur Welt-Art, Startwert, Generator-Version, Blöcke als Chunk-Abbilder und Kisteninhalt – keine Namen, kein Chat, kein Verlauf, nicht wer was gebaut hat, keine gezähmten Tiere (Besitzer). Aus: der Server lehnt Liste, Laden und Sichern mit 403 ab und speichert nichts; Löschen (Platz, alle Plätze des Passes, Klassenwelt durch die Leitung) geht immer. Klasse auflösen löscht ihre Welten mit; Welt-Kisten eines Passes verschwinden nach 400 Tagen ohne Zugriff. Keine öffentliche Galerie. Vor dem Einschalten: Datenschutztext (Abschnitt 3D-Welten in `LegalTexts.tsx`, Entwurf) freigeben |
| `stillarbeit-mikrofon` | Mikrofon für die Stillarbeits-Tiere (`#/stillarbeit`, #1771): Der Browser misst nur den Pegel im Klassenraum (nichts wird aufgenommen, gespeichert oder gesendet). Aus: nur Handmodus (Lehrkraft tippt „leise“ oder „laut“). Rein im Browser, der Server sieht nichts davon; der Schalter steuert nur das Angebot der Oberfläche. Vor dem Einschalten: Datenschutztext der Schule klären (Mikrofonzugriff im Klassenraum, auch wenn nichts übertragen wird) |; **in Produktion an** (Freigabe 19.12.2026)

- **Einschalten:** in `apps/server/wrangler.jsonc` unter `vars` die Variable `FREIGABEN` füllen (Namen durch Komma, z. B. `"auswertung,fotos"`, oder `"alle"`) und über einen PR nach `main` bringen. Bewusst **nicht** im Cloudflare-Dashboard: Jeder Deploy überschreibt die Variablen dort mit `wrangler.jsonc`. So steht im Repo, was gerade an ist.
- **Nur für einzelne Klassen oder Schulen testen (Testliste `FREIGABEN_TEST`):** z. B. die eigene Familien-Klasse mit den eigenen Kindern, für die kein Schulrahmen gilt. Die Emoji-Codes der Klassen (bzw. Schulen) durch Komma getrennt als **Secret** setzen: `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put FREIGABEN_TEST` und z. B. `🦊🍀☀️🎲🐢🌙` eingeben (Leerzeichen zwischen den Emojis stören nicht). Für diese Codes sind alle Schalter an, überall sonst gilt `FREIGABEN`. Für eine Klasse zählt nur ihr eigener Code (eine Schule auf der Liste schaltet ihre Klassen nicht mit ein). Secret statt Variable, weil ein Klassencode zugleich der Zugang zur Klasse ist; es bleibt bei Deploys erhalten. Beenden: `wrangler secret delete FREIGABEN_TEST`. Für die KI braucht es zusätzlich `ANTHROPIC_API_KEY`; ist `AI_ALLOWED_ORGS` gesetzt, muss der Code auch dort stehen.
- **Ausschalten:** Namen wieder aus `FREIGABEN` entfernen. Widerrufen, Löschen und Ausschalten bleiben für alle immer möglich, damit niemand auf Daten sitzen bleibt.
- **Wirkung:** Der Server prüft jede betroffene Route und antwortet ausgeschaltet mit `403` und `{ error, feature }`; die Web-App fragt `GET /freigaben` und zeigt an der Stelle „Noch nicht freigeschaltet“ (`apps/web/src/lib/features.ts`, `console/FeatureOff.tsx`).
- **Lokal:** `corepack pnpm --filter @brett-und-blatt/server dev` setzt `FREIGABEN=alle`. Zum Ausprobieren des Produktionszustands `wrangler dev` mit `--var FREIGABEN:` starten.
- **Bewusst ohne Schalter:** die freiwillige Anmeldung mit Google oder Microsoft (#154, Entscheidung Cornelius 5.12.2026).
- **Neue Funktion, die eine Freigabe braucht:** Schalter in `features.ts` ergänzen, Server-Route mit `featureOn` prüfen, Oberfläche mit `useFeature`.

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

## Öffentliche Lernpakete-Bibliothek (#1144)

Einreichungen prüfen unter `#/betreiber` → „Öffentliche Bibliothek“ → „Einreichungen laden“ (braucht `OPERATOR_KEY`). Vor der Freigabe ansehen: keine Namen oder Fotos von Menschen, keine fremden Bilder oder Lehrbuchtexte. Abgelehnte und entfernte Dateien werden gelöscht. Meldungen kommen über die Kontaktadresse im Impressum.

## Backzeit-Gutscheine (`BACKZEIT_KEY`)

- Schlüssel der Gutscheine aus den Hausaufträgen (64 Hex-Zeichen, dieselben Bytes wie in Home Assistant): `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put BACKZEIT_KEY`. Ohne Secret gibt es `POST /einloesen` nicht (`404`). Erzeugen, Ablage in Home Assistant und Migration v17: [`docs/spiele/hausauftraege-backzeit.md`](spiele/hausauftraege-backzeit.md), Abschnitt 6. Nie ins Repo oder in einen Chat. Derselbe Schlüssel schaltet den Backzeit-Briefkasten frei (`POST /briefkasten/<Kennung>/…`, Briefkästen im Durable Object `RedeemLedger`, keine eigene Migration; Abschnitt 9).

## Sicherheits-Kopfzeilen der Web-App (Audit OPS-8, #1917)

GitHub Pages erlaubt keine eigenen Kopfzeilen; die CSP steht deshalb nur als `<meta>` (ohne `frame-ancestors`). Der Build schreibt darum eine `_headers`-Datei (`apps/web/csp.ts`) mit derselben CSP als echter Kopfzeile sowie `X-Content-Type-Options`, `Referrer-Policy` und `Permissions-Policy`. Sie wirkt erst, wenn die Web-App bei Cloudflare liegt (Pages oder Workers-Assets, wie die VR-App im CI-Job „VR-App“): dazu `wrangler pages deploy apps/web/dist`, die Domain `spiele.lipponer.de` dorthin umstellen (DNS) und den GitHub-Pages-Schritt entfernen – das macht Cornelius im Cloudflare-Konto. **Offen:** `frame-ancestors` kann erst gesetzt werden, wenn die Turnier-, Serien- und Beamer-Einbettungen unter eigenen Pfaden statt als Hash-Routen laufen; bis dahin schützt nur `frameGuard.ts` (JavaScript).
