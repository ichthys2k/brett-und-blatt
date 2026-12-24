# Party-Sprachchat bleibt, solange die Party offen ist (24.12.2026)

Der Party-Sprachchat (`apps/web/src/lib/party.ts`) lag schon über allen Seiten, riss aber an fünf Stellen ab:

- **Verbindungsabriss oder Veröffentlichung:** Der Server vergaß beim Trennen, wer spricht, der Browser meldete es nicht neu. Jetzt meldet sich das Mikrofon nach jedem Wiederverbinden an (Party und private Räume; im Raum wurde es vorher ganz abgebaut, `lib/voice.ts`).
- **Stilles App-Update** zwischen zwei Runden lud die Seite neu: Solange das Mikrofon an ist, wartet es (`lib/reloadHold.ts`), der Hinweis bleibt.
- **Neuladen** (von Hand, Update-Knopf, vom Handy verworfene Seite): Im selben Tab geht das Mikrofon wieder an, mit sichtbarem Hinweis samt Knopf „Aussteigen“.
- **Mikrofonspur endet** (Headset ab, Anruf): neue Spur statt stummem Chat (`packages/rtc/src/voice.ts`).
- **Lange Party:** TURN-Zugangsdaten werden alle drei Stunden erneuert (sie gelten vier).

Außerdem: Gleichzeitiges Beitreten ließ die Verbindung manchmal hängen (in der Probe 2 von 10), jetzt bietet beim Erstaufbau nur eine Seite an (`packages/rtc/src/mesh.ts`). Im Spielraum der eigenen Party gibt es keinen zweiten Raum-Sprachchat, solange das Party-Mikrofon an ist und keine Gäste dabei sind.
