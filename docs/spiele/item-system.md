# Item-System: Weltgegenstände, Beute und Behälter

Stand: 19.12.2026 · Vorhaben #2037 · Etappen A1 #2038 (Server und Protokoll, umgesetzt), A2 (Darstellung und Abbau-Beute), B (Ablegen, Kisten), C (Tausch) · baut auf [`hud-inventar.md`](hud-inventar.md) und [`welten-ausbau.md`](welten-ausbau.md) auf. Recherche-Doc und Entscheidungen von Cornelius liegen im Vorhaben-Issue.

## Entscheidungen

- Weltgegenstände liegen sichtbar in der Welt. **Der Server bucht jeden Schritt**, nie der Client. Jeder Gegenstand liegt immer an genau einer Stelle (Beutel, Behälter oder Welt); Wechsel sind atomar und tragen eine Vorgangs-Kennung (`op`, idempotent), damit nichts doppelt entsteht. Nach dem Verlassen des Raums entsteht nichts mehr.
- Eintrag: `{id, item, count, pos, ownerId, ownerGroup, src, at, ownerUntil, partyUntil, expiresAt}`.
- Stufen der Aufhebe-Rechte: 0,5 s Sperre für alle; dann nur der Erbeuter; ab `ownerUntil` (5 s) der ganze Kreis (private Sitzung, Party, Klasse, Freunde); in öffentlichen Welten ab `partyUntil` (die letzten 30 s vor dem Verfall) auch Dritte; selbst Abgelegtes (`src: 'drop'`, Etappe B) nie für Dritte. Die Menge bleibt immer voll.
  Abweichung vom ersten Entwurf („5–45 s Kreis“): Der Kreis behält sein Vorrecht bis `partyUntil`, sonst gäbe es zwischen 45 s und 4,5 min keine Stufe.
- Verfall nach 5 min, dann verschwindet der Gegenstand ohne Ersatz. Höchstens 400 je Raum (60 je Erbeuter), die ältesten weichen. Gleiche Gegenstände desselben Erbeuters im Radius 1,5 verschmelzen (bis 99, der Verfall verlängert sich dabei nie). Nichts wird dauerhaft gespeichert.
- **Ereignisse statt Takt:** Der Server meldet nur Erscheinen und Verschwinden; Verfall wird beim nächsten Ereignis und über den Alarm (`Room.nextWakeup`) geprüft. Kein `setTimeout`/`setInterval` im Raum (Hibernation des Durable Object).
- Im Dorf (öffentlich) nur Abbau- und Fundbeute (`mine`, `find`); kein Ablegen, keine gemeinsame Kiste, kein Tausch (Etappen B und C gelten dort nicht).
- Jugendschutz ([`../jugendschutz.md`](../jugendschutz.md)): nur Kennung und Zahl, nie Freitext, nie frei beschriftbare Objekte.
- **Leitplanke „kein Verfall“ aus [`welten-ausbau.md`](welten-ausbau.md) Abschnitt 2:** gilt für den Beutel und Behälter unverändert; nur herumliegende Weltgegenstände verfallen (von Cornelius so entschieden, damit Welten nicht zumüllen). Der Verfall wird in A2 ohne Druck dargestellt (leises Verblassen, keine Zahl, kein Countdown, siehe `questContractChecks`).

## Umsetzung A1

- Logik: `packages/online/src/worldItems.ts` (rein, getestet). Raum: `packages/online/src/room.ts` (`receiveWorldItem`). Protokoll: `worldItemSpawn`, `worldItemPickup` (Client), `worldItems` (Server), siehe `docs/protokoll.md`.
- **Wer meldet `spawn`?** Der Client, der abgebaut oder gefunden hat (nur er kennt `dropsOf` aus `kreislauf.ts`). Der Server setzt Erbeuter und Kreis selbst, prüft Form, Entfernung zur zuletzt gemeldeten Pose (12 Blöcke), Rate (2/s, Spitze 12) und die Obergrenzen. Ein Betrüger kann so nur wenige verfallende Gegenstände erzeugen, die nur ihm selbst gehören.
- **Kreis:** In privaten Räumen ist der Raum der Kreis. In öffentlichen Welten kennt der Server keine Party; `Room.setWorldCircle(memberId, group)` ordnet ein Mitglied einem Kreis zu (Anbindung an Party und Klasse folgt, bis dahin gelten dort nur Erbeuter und späte Dritte).
- **Schalter:** Kein `FREIGABEN`-Eintrag, da nichts je Kind gespeichert wird (nur flüchtig im Speicher des Raums); Rückschalter `WELT_BEUTE=0` (Umgebungsvariable des Servers).

## Schnittstelle für A2

1. Beim Abbau und Fund: `worldItemSpawn { items: [{ item, count, pos, src: 'mine' | 'find' }] }` senden, nur wenn die Welt online ist (`room.world`); offline weiter direkt in den Beutel.
2. Auf `worldItems` hören: `full` ersetzt die Liste, `appear` fügt hinzu bzw. ersetzt gleiche `id`, `gone` entfernt. Zeiten sind Serverzeit (`now` der Nachricht gegen die Uhr abgleichen).
3. Aufheben: `worldItemPickup { id, op }` mit einer frischen `op` je Versuch; erst auf `result.ok` (`item`, `count`) in den Beutel buchen, bei `repeat: true` nicht noch einmal.
4. Darstellung der Stufen am Client aus `rightOf` (`@brett-und-blatt/online`) mit denselben Zeiten, nur zur Anzeige; entschieden wird allein am Server.
