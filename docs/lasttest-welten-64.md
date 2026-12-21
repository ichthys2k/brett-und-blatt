# Lasttest: 64 Spieler in einem Welt-Raum (Stand 21.12.2026, #2064)

Dieser Test misst den Welt-Raum des Spieleservers mit 64 nachgebauten Spielern (nur offenes Protokoll, WebSocket-Rückfall; im Normalfall laufen Posen der Nahen direkt über WebRTC, das hier gemessene ist also die Obergrenze).

## Ablauf (lokal)

```
WRANGLER_SEND_METRICS=false corepack pnpm --filter @brett-und-blatt/server dev     # Fenster 1, Server auf :8787
node scripts/welt-last-64.mjs --seconds 20 --area 40       # alle nah beieinander (schlimmster Fall)
node scripts/welt-last-64.mjs --seconds 20 --area 400      # verteilt
node scripts/welt-last-64.mjs --rennen --seconds 20        # Rumpelpfad-Rennen mit Zielereignis
node apps/server/scripts/lasttest-welt.mjs http://127.0.0.1:8787 15 64   # Prüfungen: 64 rein, der 65. abgewiesen, nah/fern, Latenz
```

Ohne Server läuft derselbe Raum im Speicher in der CI: `packages/online/test/welt-last-64.test.ts`.

## Messwerte vom 21.12.2026 (lokales Wrangler/workerd, Sandbox-Rechner, Generator und Server teilen sich die CPU)

| Lauf | Nachr./s hinaus (Server) | je Spieler runter | je Spieler hoch | Fehler | Zurücksetzen | Getrennt | Uhr-Streuung |
|---|---|---|---|---|---|---|---|
| 20 s, Feld 40 m | 8 311 | 11,8 KiB/s (max. 11,9) | 1,6 KiB/s | 0 | 0 | 0 | 6,5 ms |
| 20 s, Feld 400 m | 4 654 | 6,8 KiB/s (max. 8,8) | 1,6 KiB/s | 0 | 0 | 0 | 3,1 ms |
| 20 s, Rennen | 8 315 | 9,9 KiB/s (max. 10,0) | 1,3 KiB/s | 0 | 0 | 0 | 3,7 ms |

Stöße (gerichtete Ereignisse) kamen zu rund 95 % innerhalb der Messung an (338 von 353, 336 von 353, 333 von 363); der Rest wird bei Dauerlast mit Verzug nach dem Ende ausgeliefert. `lasttest-welt.mjs` (15 s): 64 von 64 angemeldet, Platz 65 abgewiesen (`roomFull`), 124 Posen je Spieler und s, Latenz p50 66 ms, p95 167 ms, max. 576 ms, alle Verbindungen blieben offen, ferne Spieler bekamen deutlich weniger Posen.

## Was das aussagt und was nicht

- Gemessen ist **nur lokal**. Die Cloudflare-Produktion wurde bewusst nicht belastet (Kosten, fremde Nutzer, Betreiber-Absprache nötig). Lokale Werte zeigen die Raumlogik (Auslieferung, Ausdünnung, Plausibilität), nicht Netzlaufzeit, Durable-Object-Grenzen oder Abrechnung.
- Für eine Messung auf Cloudflare: gegen eine **Vorabversion** (`wrangler deploy --env` o. Ä. mit eigenem Worker-Namen, nicht `main`), `--server https://<testname>.workers.dev` und kurze Läufe (20 s); `Origin` muss in `ALLOWED_ORIGINS` der Testversion stehen. Auf Cornelius' Wort.
