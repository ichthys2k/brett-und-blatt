# Freunde und Anwesenheit

Stand 2.12.2026 · Issue [#1120](https://github.com/ichthys2k/brett-und-blatt/issues/1120)

## Ziel

Freunde finden sich wieder, ohne Raumcodes austauschen zu müssen: Wer ist gerade da, was spielt er, und kann ich nachkommen? Vorbild sind die Freundeslisten sozialer Plattformen (Meta Horizon, Roblox), aber ohne Konto und ohne dass der Server weiß, wer mit wem befreundet ist.

## Entscheidungen (Cornelius, 2.12.2026)

- **Verschlüsselt:** Der Server sieht nur undurchsichtige Fächer und Datensalat, nie Namen, Freundschaften oder Aufenthaltsorte. Passt zum Versprechen des Spielerpasses („Der Server sieht nichts“).
- **Sichtbarkeit anfangs aus:** Freunde sehen nur Name und Bild, bis man „Freunde sehen, wo ich bin“ selbst einschaltet.
- **Nachkommen in private Räume nur mit Anfrage an die Raumleitung** (Anklopfen). Öffentliche Räume und die Taverne gehen direkt.
- Keine öffentliche Personensuche (Kinder spielen mit).

## Ablauf

1. **Freundescode:** A tippt „Freundescode zeigen“ und bekommt einen Kurzcode (drei Minuten gültig). Er läuft über den Kopplungsweg der Pässe (`/kopplung`, #732) mit dem Gerätenamen „Freundschaft“; Pass-Codes und Freundescodes werden nicht verwechselt.
2. B gibt ihn unter Online → Freunde ein. Beide sehen dasselbe **Prüfbild** (drei Emoji): nur dann sprechen sie wirklich miteinander und nicht mit einem Dritten.
3. A bestätigt. A erzeugt ein neues gemeinsames Geheimnis (32 Bytes) und legt es samt Namen verschlüsselt in den Umschlag; B holt ihn ab.
4. Aus dem Geheimnis leiten beide (HKDF) je Seite ein **Fach** und einen AES-GCM-Schlüssel ab. In sein Fach schreibt jede Seite ihren **Zettel**: Name, Bild und – nur wenn eingeschaltet – die Anwesenheit (online, Raum mit Code und Spiel, Partie, Taverne). Die Seite geht als zusätzliche Angabe in die Verschlüsselung ein.
5. Mit eingeschalteter Anwesenheit wird der Zettel jede Minute erneuert; nach drei Minuten ohne neuen Zettel gilt man als nicht mehr da. Die Freundesliste liest die Fächer der Freunde alle 30 Sekunden.

## Bausteine

- **Server:** `PUT`/`DELETE /freunde/<Fach>`, `POST /freunde/lesen` (bis 64 Fächer), Durable Object `FriendBoard` (16 Teile nach dem ersten Zeichen, unberührte Fächer nach 120 Tagen weg). Logik `packages/online/src/friends.ts`, Tests `packages/online/test/friends.test.ts`.
- **Web-App:** `apps/web/src/lib/friendsCore.ts` (Liste, Zettel, Anwesenheit), `friendsCrypto.ts`, `friends.ts` (Speicher, Pass-Block `freunde`, Zettel schreiben und lesen, Freundescode), Seite `console/ConsoleFriends.tsx` unter `#/freunde` (Online → Freunde). Räume (`screens/Room.tsx`) und lokale Partien (`screens/Play.tsx`) melden die Anwesenheit über `setOwnPresence`. Tests `apps/web/test/friends.test.ts`.
- Liste und Schalter gehören zum Pass (`SCOPED_KEYS`), die Liste wandert im Pass-Block `freunde` mit Löschvermerken.

## Grenzen und nächste Schritte

- **Anklopfen** bei privaten Räumen: braucht Wartende im Raum, die die Raumleitung hereinlässt (Raum-Protokoll). Bis dahin zeigt der Knopf einen Hinweis.
- **VR-App:** Anzeige der Freunde in der Taverne. Die VR-App hat noch keinen Spielerpass; Freunde müssten dort erst über den Pass oder einen eigenen Freundescode ankommen.
- Ein Freund, der mich entfernt, verschwindet bei mir erst, wenn ich ihn auch entferne (sein Fach ist dann leer, sein Name bleibt).
