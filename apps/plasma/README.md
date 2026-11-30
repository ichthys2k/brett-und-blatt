# Brezelbach als KDE-Plasma-Widget

Die Brezel von Brett & Blatt in der Kontrollleiste von KDE Plasma 6 (#1028). Gespielt wird weiter auf [spiele.lipponer.de](https://spiele.lipponer.de); das Widget backt, zeigt und öffnet Links.

| Aktion | Wirkung |
|---|---|
| Linksklick auf die Brezel | eine Brezel backen (ohne Verbindung: Einstellungen öffnen) |
| Zahl neben der Brezel | Vorrat in Kurzform, z. B. „1,5k“; rot bei neuen Runden oder Zetteln |
| Maus darüber | genaue Zahl, Ertrag pro Sekunde, Brett und Runden |
| Mittelklick | Brezelstube im Standardbrowser öffnen |
| Rechtsklick | Brezelstube, „Schwarzes Brett und offene Runden“ (Ausklappfenster), Jetzt abgleichen, Einstellungen |
| Meldungen | neue Runden (nur Lieblingsspiele, falls welche gewählt) und neue Zettel, mit Knopf „Mitspielen“ |

## Installieren

Noch nicht im KDE Store. So geht es aus dem Quellcode (Node.js ≥ 22):

```bash
git clone https://github.com/ichthys2k/brett-und-blatt.git
cd brett-und-blatt
corepack pnpm install
corepack pnpm --filter @brett-und-blatt/plasma install-widget
```

Danach: Rechtsklick auf die Kontrollleiste › „Widgets hinzufügen …“ › „Brezelbach“ in die Leiste ziehen. Ein späteres `install-widget` erneuert das Widget; Plasma lädt es nach dem nächsten Anmelden (oder `plasmashell --replace`) neu. Entfernen: `kpackagetool6 -t Plasma/Applet -r de.lipponer.brezelbach`.

## Verbinden

1. In Brett & Blatt die Brezelstube öffnen (Brezelbach), oben auf ⚙ Einstellungen und unter „Brezel in der KDE-Leiste“ auf **Kopieren** tippen. Der Verbindungscode (`bub1.…`) enthält den Schlüssel deines Spielerpasses – nicht weitergeben.
2. Rechtsklick auf die Brezel in der Leiste › „Brezelbach einrichten …“ › Code einfügen › Anwenden.

Das Widget wird ein eigenes Gerät deines Passes (Kennung `k…`): Seine Brezeln landen im selben Dorf wie die der Web-App und der Browser-Erweiterung. Lieblingsspiele und der Schalter deiner Klasse stecken im Code; ändern sie sich, den Code neu kopieren.

## Technik

- `package/` – das Plasmoid: `metadata.json`, `contents/ui/main.qml` (Anzeige, Zeitgeber, Ablage in `LocalStorage`; Wächter für hängende Abgleiche und Aufwach-Erkennung nach dem Standby), `contents/ui/configGeneral.qml`, `contents/config/main.xml`.
- `src/` – reine Logik in TypeScript, gebaut zu `contents/ui/logic.js` (`scripts/build.mjs`, Einstellungen in `scripts/bundle.mjs`): ES2016, weil QML (V4) weder `async` noch Objekt-Spread kennt; davor `src/polyfills.js` (nur, was fehlt, nichts wird ersetzt – alle Widgets teilen sich eine JavaScript-Umgebung).
- Abgleich: derselbe Kern wie die Erweiterung (`apps/erweiterung/src/passSync.ts`), die Verschlüsselung über `@noble/hashes` und `@noble/ciphers` (`src/nobleCrypto.ts`) statt Web Crypto, das Netz über `XMLHttpRequest`. Alle Anfragen tragen `?client=brezelbach-kde`; der Server erlaubt dafür `PUT /sicherung` ohne `Origin` (`docs/protokoll.md`).
- Deutsche Zahlen: `src/locale.ts` ersetzt `Number.prototype.toLocaleString` nur während der Anzeige-Berechnung.

## Prüfen

```bash
corepack pnpm exec vitest run apps/plasma
```

`test/bundle.test.ts` führt die gebaute Logik-Datei ohne `TextEncoder`, `crypto`, `fetch` und `BigInt` aus (verbinden, backen, abgleichen mit nachgebautem Server). Echte Probe in Qt: Widget bauen, dann

```bash
plasmawindowed de.lipponer.brezelbach
```

(nach `install-widget`) oder die Logik-Datei mit `qml6` laden (`QT_QPA_PLATFORM=offscreen QT_FORCE_STDERR_LOGGING=1`).
