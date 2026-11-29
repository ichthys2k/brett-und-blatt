# Brezelbach als Browser-Erweiterung (Chrome und Edge)

Stand: 29.11.2026 · Issue [#1027](https://github.com/ichthys2k/brett-und-blatt/issues/1027) · KDE-Widget später: [#1028](https://github.com/ichthys2k/brett-und-blatt/issues/1028)

## Entscheidungen (Cornelius, 29.11.2026)

- **Bedienung „Klick backt, Rechtsklick-Menü“:** kein Ausklappfenster. Linksklick backt, Plakette zeigt den Vorrat (rot bei Neuigkeiten), Tooltip die genaue Zahl, Rechtsklick öffnet Brezelstube, Schwarzes Brett und offene Runden (Klick = beitreten).
- **Brett-Meldungen erst allgemein (Weg 1):** neue Zettel und neue offene Runden, gefiltert nach Lieblingsspielen. Persönliche Meldungen („Bin dabei“ auf *meinem* Zettel) brauchen die Geräte-Kennung der Seite und kommen später.
- „Fange mit den Plugins an“: zuerst die Erweiterung, das Plasma-Widget (#1028) baut darauf auf.

## Umsetzung

- **Ordner `apps/erweiterung`** (Manifest V3, kein Store), Anleitung und Technik in [`apps/erweiterung/README.md`](../../apps/erweiterung/README.md). Gebaut mit esbuild (`scripts/build.mjs`), Hintergrund als Service Worker (`src/background.ts`), reine Logik in `src/core.ts` (Plakette höchstens 4 Zeichen, Menü höchstens 6 Einträge oben, Meldungen), Abgleich in `src/passSync.ts`, Brücke `src/bridge.ts` mit `src/names.ts`.
- **Eigenes Gerät im Pass:** Zähler unter `e<16 Hex>`; Zusammenführen mit `mergeBrezelbach` wie zwischen zwei Browsern. Die Erweiterung rechnet den Vorrat nur hoch (`liveStock`), gutgeschrieben wird weiter auf der Seite.
- **Web-App:** `apps/web/src/lib/extensionBridge.ts` (Start in `main.tsx`), Abschnitt „Brezel in der Symbolleiste“ auf `#/brezelbach` (`console/brezelbach/ExtensionSection.tsx`; ohne Erweiterung nur in Desktop-Chrome/-Edge ein Hinweis mit Anleitung).
- **Server:** `ALLOWED_ORIGINS` um `chrome-extension://cbnfjkinggiijogddkkhieelmklbkegk`; `GET /brett` (nur die Zahl) auch mit `?client=` (`docs/protokoll.md`). Chrome schickt bei GET aus der Erweiterung keinen `Origin`, bei PUT schon – darum liest der Abgleich per PUT mit `READ_REV` (immer 409 mit aktuellem Block).
- **Prüfen:** `apps/erweiterung/test/` (Logik, Schlüssel gleich der Web-App, Abgleich gegen nachgebauten Server mit `applyBackupPut`, Manifest-Kennung in `wrangler.jsonc`), Probe im Chromium `apps/erweiterung/scripts/probe.mjs`.

## Offen

- Veröffentlichen im Chrome Web Store (einmalig etwa 5 $) und bei Edge Add-ons (kostenlos): Konten legt Cornelius an; die Store-Kennungen kommen zusätzlich in `ALLOWED_ORIGINS`.
- Persönliche Brett-Meldungen (Weg 2 oder 3 aus #1027).
- Ton beim Backen (bräuchte `chrome.offscreen` und Klänge aus dem privaten Klang-Repo – nicht ins öffentliche Repo).
- Leitungsschalter: Die Erweiterung erfährt ihn nur, wenn die Seite geöffnet wird (Abfrage der Klassen läuft in der Web-App).
