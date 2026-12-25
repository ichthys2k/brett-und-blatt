# Datenschutz: Technische Fehlermeldungen

Von Cornelius am 25.12.2026 in dieser Fassung freigegeben (ohne öffentliche Fehlerliste). Derselbe Wortlaut steht in `apps/web/src/components/LegalTexts.tsx`, Abschnitt „Technische Fehlermeldungen“; beide zusammen ändern.

## Wortlaut

**Technische Fehlermeldungen**

Stürzt in der App etwas ab, schickt sie eine kurze Meldung an den Spieleserver, damit der Fehler behoben werden kann. Die Meldung enthält nur: die Art des Fehlers und den technischen Fehlertext (höchstens 200 Zeichen), den Namen der betroffenen Programmdatei, die Art der Seite (zum Beispiel „Raum“ oder „Partie“), die Version der App und die grobe Geräteart (Handy, Tablet, Rechner, Fernseher oder VR-Brille).

Nicht enthalten sind dein Name, dein Pass, eine Geräte-Kennung, Codes von Räumen, Klassen oder Pässen, Spielstände und Eingaben. Bevor die Meldung dein Gerät verlässt, entfernt die App aus dem Fehlertext alles, was wie ein Name, ein Code, eine E-Mail- oder Internetadresse oder eine längere Nummer aussieht; der Server prüft das noch einmal.

Der Spieleserver zählt nur, wie oft ein Fehler vorkommt, und löscht diese Zähler nach 30 Tagen. Deine IP-Adresse wird dabei nicht zusammen mit der Meldung gespeichert; sie dient wie bei allen Anfragen nur kurz dazu, zu viele Meldungen von einem Anschluss zu bremsen. Neue und häufige Fehler stehen mit dem bereinigten Text zusätzlich im technischen Protokoll des Servers, ohne Bezug zu dir; veröffentlicht werden sie nicht. Damit dein Gerät denselben Fehler nicht mehrfach meldet, merkt es sich die letzten Meldungen, bis du den Tab schließt. Rechtsgrundlage ist das berechtigte Interesse, Fehler zu finden und die App stabil zu halten (Art. 6 Abs. 1 lit. f DSGVO).

## Was die Technik tut

- Felder der Meldung: `name`, `text`, `file`, `route`, `version`, `device` (`packages/online/src/errorReport.ts`). Der Server lehnt jedes weitere Feld ab.
- Bereinigung auf dem Gerät mit den Namen, die es kennt (Pässe, Klassen, Mitspieler), und noch einmal auf dem Server. Eine Regel, die jeden denkbaren Namen in jedem Fehlertext erkennt, gibt es nicht; deshalb werden zitierte Stellen in Fehlertexten grundsätzlich entfernt.
- Höchstens fünf Meldungen je Stunde und Tab, derselbe Fehler einmal am Tag (`sessionStorage`).
- Zähler je Tag und Fehler im Durable Object `LobbyRegistry` (eigenes Objekt `fehler`, Rechtsraum EU), 30 Tage (`apps/server/src/errors.ts`).
- Die Bremse je Anschluss ist die gemeinsame Bremse des Servers (`packages/online/src/brake.ts`); ihr Zähler verfällt nach einer Stunde und ist nicht mit der Meldung verknüpft.
