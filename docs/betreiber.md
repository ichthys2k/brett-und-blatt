# Betreiber-Schlüssel

Für den Betreiber (Cornelius) gibt es kein Konto, sondern einen **Schlüssel**: ein langes Geheimwort, das als Secret im Spieleserver liegt. Er erlaubt zwei Aufräumbefehle per Kommandozeile und sonst nichts.

- **Einrichten (einmal):** `corepack pnpm --filter @brett-und-blatt/server exec wrangler secret put OPERATOR_KEY` und ein langes Zufallswort (mindestens 16 Zeichen, besser 40) eingeben – oder in Cloudflare unter Workers → Einstellungen → Variablen und Secrets. Lokal in `apps/server/.dev.vars`. **Nie** ins Repo, in einen Chat oder in einen Commit. Ohne das Secret gibt es die Endpunkte nicht (`404`).
- **Im Browser (9.11.2026):** Seite `https://spiele.lipponer.de/#/betreiber` (nirgends verlinkt). Schlüssel eingeben, „Anmelden und Turniere laden“ zeigt alle öffentlichen Turniere mit 🗑️ Löschen; darunter „Per Code löschen“ für Turniere (auch nicht öffentliche) und Klassen. Der Schlüssel bleibt nur im Speicher der Seite. Der Server liefert die Liste unter `GET /betreiber/liste`.
- **Turnier löschen (Kommandozeile):** `OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs https://brett-und-blatt.lipponer.workers.dev turnier <Code>` (der Code steht in der Adresse der Turnierseite `#/turnier/<Code>`). Das Turnier verschwindet auch aus „Offene Runden“.
- **Klasse auflösen:** dasselbe mit `klasse` und dem Klassencode (sechs Emoji).
- **Was er nicht kann:** Ausweise, Sicherungen, Schlösser, geteilte Pässe oder Partien lesen oder ändern.
- **Schutz:** Falsche Schlüssel zählt der Server wie Fehlversuche beim Spielercode (gemeinsame Bremse je Absender, `packages/online/src/brake.ts`, #321). Erreicht das Anlegen von Räumen, Turnieren, Klassen oder Serien die Obergrenze für alle zusammen, steht `{"bremse":"global",…}` im Protokoll des Workers; die Grenzen stehen in `BRAKE_GLOBAL_RULES`. Jeder Löschbefehl steht ohne den Schlüssel im Protokoll des Workers (Art, Ziel, Zeit).
- **Schlüssel getauscht oder verloren:** neues Secret setzen, der alte gilt sofort nicht mehr.

## Anmeldung mit Google und Microsoft (#154)

Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` (Einrichtung: [`spiele/konto-anmeldung-einrichtung.md`](spiele/konto-anmeldung-einrichtung.md)). **Das Client-Geheimnis von Microsoft läuft spätestens nach 24 Monaten ab:** Ablauftermin notieren und vorher ein neues Secret setzen, sonst scheitert die Anmeldung mit Microsoft (Meldung „Die Anmeldung ist bei Brett & Blatt gerade falsch eingerichtet“, Code `invalid_client AADSTS7000222`). In `MS_CLIENT_SECRET` gehört der **Wert** des Geheimnisses, nicht die Geheimnis-ID (sonst `AADSTS7000215`, so am 23.11.2026 geschehen). Meldet ein Schülerkonto „Deine Schule muss Brett & Blatt erst freigeben“ (`consent_required`, `AADSTS65001`/`AADSTS90094`), im Schul-Mandanten die Administratorzustimmung erteilen: Entra → Unternehmensanwendungen → Brett & Blatt → Berechtigungen. Ohne die Secrets eines Anbieters ist er im Spiel nicht sichtbar.

## Plattform-KI für Lernkarten (#1055, #1057)

Lehrkräfte einer Schule (Rolle Lehrkraft, Leitung oder Betreiber) und von ihrer Lehrkraft freigegebene Schüler erzeugen Lernkarten über den Schlüssel von Brett & Blatt (Anthropic, Claude Haiku). Ohne Schlüssel gibt es diesen Weg nicht; dann bleibt nur der eigene Schlüssel im Browser.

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
