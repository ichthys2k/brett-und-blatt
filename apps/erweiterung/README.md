# Brezelbach – Erweiterung für Chrome und Edge

Die Brezel aus der Kopfzeile von [Brett & Blatt](https://spiele.lipponer.de) als Browser-Erweiterung (#1027):

| Aktion | Wirkung |
|---|---|
| **Klick auf die Brezel** | eine Brezel backen (die Brezel zuckt kurz) |
| **Plakette** | Vorrat in Kurzform („842“, „1,2k“, „12M“); rot mit Zahl bei neuen Runden oder Zetteln; „?“ = noch nicht verbunden, „–“ = in deiner Klasse abgeschaltet |
| **Maus darüber** | genaue Zahl, Brezeln pro Sekunde, Zettel und offene Runden |
| **Rechtsklick** | 🥨 Brezelstube öffnen · 📌 Schwarzes Brett · 🚪 Offene Runden ▸ (Klick = beitreten) · 🔔 Meldungen an/aus · 🎲 Brett & Blatt öffnen |
| **Alt+Umschalt+B** | Brezelstube öffnen (änderbar unter `chrome://extensions/shortcuts`) |
| **Meldungen** | neue offene Runden (mit Lieblingsspielen nur deren Runden) und neue Zettel am Schwarzen Brett, mit Knopf „Mitspielen“ |

Gespielt wird weiter auf der Seite – die Erweiterung öffnet nur Tabs.

## Installieren (solange sie in keinem Store steht)

1. Quellcode holen und bauen (Node.js ≥ 22):
   ```sh
   corepack pnpm install
   corepack pnpm --filter @brett-und-blatt/erweiterung build
   ```
2. In Chrome `chrome://extensions` bzw. in Edge `edge://extensions` öffnen und den **Entwicklermodus** einschalten.
3. **„Entpackte Erweiterung laden“** und den Ordner `apps/erweiterung/dist` wählen.
4. Die Brezel anheften: Puzzle-Symbol 🧩 oben rechts, dann die Pin-Nadel neben „Brezelbach“ (Edge: „In Symbolleiste anzeigen“).
5. Auf https://spiele.lipponer.de/#/brezelbach im Abschnitt **„Brezel in der Symbolleiste“** auf **„Verbinden“** tippen. Dafür braucht der Pass einen Passschlüssel (Pass angelegt bzw. geöffnet).

## Wie sie funktioniert

- **Dorfstand:** Die Erweiterung ist ein **eigenes Gerät deines Spielerpasses** (Gerätekennung `e…`). Ihre Klicks landen in ihren eigenen, nur wachsenden Zählern und gelangen über den verschlüsselten Pass-Block `brezelbach` in dein Dorf (`src/passSync.ts`). Der Server sieht nur verschlüsselte Daten. Gekauft wird weiter auf der Seite.
- **Verbinden:** Die Seite gibt der Erweiterung über ein kleines Inhaltsskript (`src/bridge.ts`, nur auf spiele.lipponer.de) den Passschlüssel des aktiven Passes, den Leitungsschalter der Klasse und die Lieblingsspiele (`apps/web/src/lib/extensionBridge.ts`). „Trennen“ auf derselben Seite löscht den Schlüssel aus der Erweiterung.
- **Server:** Schreiben (PUT) schickt `Origin: chrome-extension://cbnfjkinggiijogddkkhieelmklbkegk` mit; diese Herkunft steht in `ALLOWED_ORIGINS` (`apps/server/wrangler.jsonc`). Lesen per GET schickt Chrome aus der Erweiterung ohne `Origin` – deshalb liest sie die Sicherung über einen Schreibversuch mit unmöglichem Stand (`READ_REV`, Antwort 409 mit dem aktuellen Block) und fragt `/rooms/open` und `/brett` mit `?client=brezelbach-erweiterung` (offenes Protokoll, `docs/protokoll.md`).
- **Feste Kennung:** `key` im Manifest legt die Kennung `cbnfjkinggiijogddkkhieelmklbkegk` fest (für entpackte Installation). Stores vergeben eigene Kennungen; die müssen beim Veröffentlichen zusätzlich in `ALLOWED_ORIGINS`.
- **Berechtigungen:** `storage`, `alarms` (Plakette alle 30 s, Runden und Brett jede Minute, Abgleich alle 5 min), `contextMenus`, `notifications`; Zugriff nur auf spiele.lipponer.de und den Spieleserver.

## Entwickeln und prüfen

```sh
corepack pnpm exec vitest run apps/erweiterung                 # reine Logik und Abgleich
ERWEITERUNG_SERVER=http://127.0.0.1:8787 corepack pnpm --filter @brett-und-blatt/erweiterung dev   # Testfassung nach dist-dev
RAUCHTEST_CHROMIUM=/usr/bin/chromium node apps/erweiterung/scripts/probe.mjs                        # Probe im echten Chromium
```

Geprüft am 29.11.2026 in Chromium und Microsoft Edge (`RAUCHTEST_CHROMIUM=/usr/bin/microsoft-edge-stable`): Edge schickt dieselbe Herkunft `chrome-extension://cbnf…`, ein Eintrag in `ALLOWED_ORIGINS` reicht für beide.

Die Testfassung (`dist-dev`, „Brezelbach (lokal)“) läuft zusätzlich auf `http://localhost:5173` mit dem lokalen Spieleserver und hat einen Prüfhaken `bubProbe` für die Probe. Die Probe braucht laufenden Server und Web-App (Befehle oben in `scripts/probe.mjs`) und prüft: feste Kennung, Erkennen auf der Seite, Verbinden, Abgleich in beide Richtungen, Plakette und Tooltip, offene Runde, Schwarzes Brett, Meldung, Leitungsschalter, Trennen.
