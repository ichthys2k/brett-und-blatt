# Brezelbach als KDE-Plasma-Widget (#1028)

Stand 29.11.2026: umgesetzt in `apps/plasma` (Plasmoid für Plasma 6), Anleitung in [`apps/plasma/README.md`](../../apps/plasma/README.md). Schwester der [Browser-Erweiterung](brezelbach-erweiterung.md) (#1027).

## Entscheidungen

- **Verschlüsselung in reinem JavaScript** (Cornelius, 29.11.2026): `@noble/hashes` und `@noble/ciphers` (MIT, geprüft) ins Widget gebündelt – keine Abhängigkeiten auf dem Rechner, KDE-Store-tauglich. Verworfen: Python-Hilfsprogramm (braucht `python-cryptography`), eingebetteter Browser (schwer, eigener Speicher).
- **Gemeinsamer Kern mit der Erweiterung:** `apps/erweiterung/src/passSync.ts` nimmt Verschlüsselung (`BlockCrypto`) und Netz (`Fetch`) als Parameter; Erweiterung `webCrypto.ts`, Widget `nobleCrypto.ts`. Anzeige-Helfer (`badgeFor`, `newNotices`, `sanitizeRooms`, `roomPath`) aus `apps/erweiterung/src/core.ts`.
- **QML-Umgebung:** ES2016 (kein `async`, kein Objekt-Spread), Polyfills nur für Fehlendes (`Object.hasOwn`, `flat`, `BigInt`-Ersatz für die Längen in GCM …). Zufall für den IV ohne `crypto.getRandomValues`: SHA-256-Vorrat aus Gerät, Zähler, Uhr und `Math.random` – der IV muss nur einmalig sein.
- **Verbinden per Code:** Das Widget sieht die Webseite nicht. Die Brezelstube gibt unter ⚙ Einstellungen › „Brezel in der KDE-Leiste“ (`apps/web/src/console/brezelbach/PlasmaSection.tsx`, nur Linux-Desktop) einen Verbindungscode `bub1.<Base64url-JSON>` aus (`apps/plasma/src/code.ts`): Passschlüssel, Server und Seite (nur abweichend), Leitungsschalter, Lieblingsspiele. Er steht in den Plasma-Einstellungen des Benutzers.
- **Server:** `PUT /sicherung/<Kennung>?client=…` ohne `Origin` (Lesen über Konflikt wie in der Erweiterung). Der `Origin` schützt nur vor fremden Webseiten; GET bleibt Webseiten vorbehalten.

## Grenzen

- Leitungsschalter und Lieblingsspiele gelten so, wie sie beim Kopieren des Codes waren (das Widget kann die Klassen nicht abfragen). Wer die Klasse abschaltet, erreicht das Widget erst mit einem neuen Code.
- Nicht im KDE Store; das Konto legt Cornelius an, dann `apps/plasma/dist/de.lipponer.brezelbach` als `.plasmoid` (Zip) hochladen.

## Offen

- Veröffentlichung im KDE Store.
- Ton beim Backen (Auswahl durch Cornelius).
