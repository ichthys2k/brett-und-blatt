# Eins! (Uno-Familie)

| Steckbrief | |
|---|---|
| Spieler | 2–10 |
| Dauer | 10–25 Minuten |
| Modi | Solo gegen Bot, Hot-Seat, online |
| Muster | verdeckt (Handkarten und Nachziehstapel), Zug um Zug |
| Etappe | 7 |
| Ordner | `packages/games/uno` |

Das bunte Ablegespiel für Familie und Freunde: Passend zur Farbe oder Zahl ablegen, mit Aussetzen, Richtungswechsel und Strafkarten. Vor der letzten Karte heißt es: „Eins!“

## Varianten

1. **Klassisch (Classic):** 108 Karten (0–9 in 4 Farben, Aussetzen, Richtungswechsel, +2, Farbwahl, +4 Farbwahl).
2. **Keine Gnade (No Mercy):** Extrem-Variante mit 168 Karten, seit #1040 näher am Original: je Farbe 0–9 doppelt, 3 × Aussetzen, 3 × Richtungswechsel, 2 × Zieh 2, 2 × **Zieh 4 (farbig)**, 3 × **Alle abwerfen** (alle übrigen Karten der Farbe gehen mit), 2 × Alle aussetzen; Joker 8 × Richtungswechsel Zieh 4, 8 × Zieh 6, 4 × Zieh 10, 8 × Farbroulette; **kein einfacher Joker**. Die Aufteilung stammt aus Zweitquellen (Mattel-Anleitung nicht abrufbar), die Summe 168 stimmt. Beim **Farbroulette** wählt der Getroffene die Farbe (Zug `rouletteColor`, `UnoState.rouletteVictim`) und zieht, bis sie kommt. Standard „Nach Variante“: aufsteigend stapeln, 7-0 an, **ziehen bis passend**. 25-Karten-Gnadenregel: Wer ausscheidet, dessen Karten kommen gemischt unter den Nachziehstapel.
3. **Wenden (Flip):** 112 beidseitige Karten mit Helle Seite (Light) und Dunkle Seite (Dark: +5, Skip All, Farbwahl mit Ziehen bis passend). **Musik je Seite (#51, 30.11.2026):** Die Oberfläche meldet über `GameUi.musicVariant` die aktive Seite; der Musikkatalog führt dafür die Playlists `eins-hell` und `eins-dunkel` (`Playlist.variant`), beim Wenden blendet die Musik über. Solange eine der beiden noch keine Stücke hat, läuft die gewöhnliche Playlist „Kartentisch“; eine eigene Playlist-Wahl in den Ton-Einstellungen geht vor. Suno-Aufträge für beide Seiten: [`eins-musik.md`](eins-musik.md); vorhandene Stücke lassen sich mit `also` zusätzlich hineinlegen.
4. **Nur Joker (All Wild):** Jede Karte ist ein Joker mit speziellem Aktionseffekt. Wie im Original ist der einfache Joker die Mehrheit (58 von 112; #1040) – mit den früheren vielen Strafkarten wuchsen die Hände schneller, als sie schrumpften, und Partien mit Handtausch endeten kaum. „Joker Zieh 2 gezielt“ lässt einen frei gewählten Mitspieler 2 Karten ziehen (kein Aussetzen, nicht stapelbar), „Joker Handtausch“ tauscht die Hand mit einem frei gewählten Mitspieler; beide fragen nach der Farbe auch nach dem Ziel und dürfen nicht zwischengeworfen werden (29.11.2026).
5. **Werfer (Kartenkanone, nach Uno Extreme/Attack, #1038):** 112 Karten nach der Ausgabe von 1999 (`decks/attack.ts`): je Farbe 1–9 doppelt (keine 0), 2 × **Drück 2 Mal** (`hit2`), 2 × Richtungswechsel, 2 × Aussetzen, 1 × Alle abwerfen, 1 × **Handtausch** (`tradeHands`, Ziel wie beim Joker-Handtausch); 4 Farbwahl-Joker, 2 × **Joker Alle drücken** (`wildAllHit`, alle anderen drücken einmal), 2 × **Joker Dauerfeuer** (`wildHitFire`, der Nächste drückt, bis Karten kommen, und setzt aus). Statt zu ziehen drückt man auf den Werfer (Zug `draw`); danach endet der Zug immer (Entscheidung Cornelius, 29.11.2026). Ein Druck (`launcherShot`): mit 30 % Karten, dann 1–12 (abgeschnitten geometrisch, Mittel etwa 3) – die echte Verteilung ist nicht veröffentlicht. Strafen zählen als Drücke (`pendingDraw`), wer „Eins!“ vergisst, drückt zweimal. **Spannung:** `src/ui/Spectacle.tsx` friert das Brett nach einem Druck ein, während `Launcher.tsx` das Gerät groß aufladen und zittern lässt (Lämpchen, immer stärkeres Zittern, Stille) und dann „Puh! Nichts.“ mit Rauchwölkchen oder eine Kartensalve mit „+N!“ (ab 5 „Volle Ladung!“) zeigt; erst danach fliegen die Karten in die Hand. Bots warten so lange (`LAUNCHER_ANIMATION_MS`). Klänge aus dem Bestand (`wuerfelbecher-schuetteln`, `wasser`); eigene nur nach Auswahl durch Cornelius. Bekannte Grenze: Die Spielerleiste außerhalb des Bretts zeigt die neue Kartenzahl schon während der Animation.
6. **Glücksrad (Spin, nach der Neuauflage von Uno Spin 2025, #1039):** klassisches Deck (`decks/spin.ts`) mit 24 Spin-Karten (je Farbe eine 1–5 und die 4 Farbwahl-Joker; `CardFace.spin`, bunter Rand und kleines Rad). Wer eine Spin-Karte legt, dreht selbst (Zug `spin`, `UnoState.spinPending`; Entscheidung Cornelius, 29.11.2026). Fünf gleich große Felder (`SPIN_FIELDS`): **Farbe ziehen** (vier Farbabschnitte, der Abschnitt entscheidet die Farbe; ziehen, bis sie kommt), **Joker-Farbe ziehen** (Farbe wählen, dann ziehen), **Farbe abwerfen** (alle Karten einer eigenen Farbe unter den Ablagestapel; mit der letzten gewonnen), **Handtausch** (Mitspieler wählen), **Doppel-Dreh** (bis zur nächsten Spin-Karte darf jeder nach der ersten Karte eine zweite legen oder „Zug beenden“, `extraPlay`, `endTurn`; nur wenn die erste Karte den Zug normal weitergibt, also nicht nach Aussetzen, Strafen o. Ä.). Wahl nach dem Dreh: `spinChoice` mit Zügen `spinColor`/`spinTarget`. Spin-Karten gibt es nicht als Doppelzug. **Spannung:** `src/ui/Wheel.tsx` lässt das Rad über die Hülle `Spectacle.tsx` groß anlaufen, lange auslaufen (Zeiger klappert immer seltener), fast bis ins Nachbarfeld kriechen und zurückrucken, dann steht das Ergebnis groß da (grün bei guten, rot bei schlechten Feldern); Bots warten `SPIN_ANIMATION_MS`. Mit acht Feldern (vier eigenen Farbfeldern) endeten Zufallspartien zu zweit kaum; fünf Felder entsprechen der Anleitung.
7. **Junior:** Kindgerechte Tiermotive (Bär, Löwe, Elefant, Affe ...) statt reiner Zahlen.

## Hausregeln (in der Lobby wählbar)

- **Standard „Nach Variante“ (`variant`, 29.11.2026):** Stapeln und 7-0 stehen anfangs auf „Nach Variante“; dann gilt bei Keine Gnade aufsteigendes Stapeln mit 7-0-Regel, sonst gleiches Stapeln ohne 7-0. Vorher füllte `index.ts` fehlende Werte mit dem allgemeinen Standard, sodass Keine Gnade nie seine eigenen Standards bekam.
- **Strafkarten stapeln:** `same` (+2 auf +2, +4 auf +4), `progressive` (+4 auf +2, +6 auf +4 etc.) oder `off`.
- **7-0 Tauschregel:** 7 tauscht die Hand mit einem Wunschspieler; 0 lässt alle Hände in Spielrichtung wandern. Tauschkarten (7, Joker Handtausch) gibt es nicht als Doppelzug – zweimal tauschen hieße zurücktauschen.
- **Zwischenwerfen (Jump-in):** Wer eine identische Karte (Farbe + Wert) hat, darf sie sofort außerhalb der Reihe ablegen.
- **Nachziehen:** 1 Karte ziehen oder so lange ziehen, bis eine passende kommt (`untilMatch`, seit #1040 wirklich bis passend; vorher wirkte es wie „1 Karte“).
- **„Eins!“ rufen:** Wer die vorletzte Karte legt, muss „Eins!“ rufen; hat er dafür 3 Sekunden (auch nach dem Legen noch), sonst zieht er automatisch 2 Strafkarten (`catchUno` löst die Oberfläche nach Ablauf aus; `useCallDeadline` in `packages/ui`).
- **Mathe-Karten (`mathLabels`):** Im Modus „An (Kopfrechnen & Brüche)“ zeigen Zahlenkarten (`0–9`) in der Kartenmitte Rechenterme, Potenzen und Brüche (Klasse 5/6, z. B. `42 : 7`, `2³`, `3/4 · 8`) statt der Ziffer; in den Ecken steht `?`, sodass vor dem Ablegen im Kopf gerechnet werden muss.

## Umsetzung

- Modulare Kartendecks in `src/decks/` (`classic.ts`, `noMercy.ts`, `flip.ts`, `allWild.ts`, `junior.ts`).
- Deterministische Spielleitung ohne Seiteneffekte mit `Rng`-Zufallszustand (`rng`, in der Sicht genullt).
- `sampleHidden`: Füllt unbekannte fremde Hände und den Nachziehstapel für Bot-Simulationen auf.
- KI-Bot `unoBot` in drei Stufen (`easy`, `medium`, `hard`) mit Taktiken für Farbwahl, Aussetzen, Farbmehrheiten und Anprangern.
- Oberfläche: Handkarten-Fächer (`CardFan` mit `minStep`) bricht bei vielen Karten in bis zu vier überlappende Reihen um, sodass von jeder Karte die Ecke mit Zahl oder Symbol sichtbar bleibt (31.10.2026, F-001); nicht spielbare Karten werden abgedunkelt statt durchscheinend. Mitspieler zeigen ihre Kartenzahl zusätzlich als kleinen verdeckten Fächer (W-019). Pointer Drag & Drop (`usePointerDrag`), sichtbare kaskadierende Flug-Animationen beim Kartenlegen und Nachziehen (inkl. Aufprall-Impuls und organischem Ablagewinkel), Richtungsring mit CSS-Animation, pulsierender „Eins!“-Button, Farbwahl-Modal.
- Registriert auf dem Cloudflare-Spieleserver (`apps/server/src/games.ts` und `package.json`).

## Viele Mitspieler am kleinen Bildschirm (14.11.2026, #377)

Ab fünf Plätzen und wo der große Tischring (`SeatRing`, ab 680 × 560 px) nicht passt, sitzen die Mitspieler als kleiner Ring um die Tischmitte (`.uno-ring`, Positionen aus `seatRingPosition`): Name, Kartenzahl und „Eins!“-Marke, der Spieler am Zug ist hervorgehoben. Die Tischmitte schrumpft mit dem Ring (`ringScale`), die Leiste, die seitlich rollte, entfällt. In der Seitenleiste des Spielrahmens verlieren die Spieler-Chips im niedrigen Querformat bei vielen Plätzen die Detailzeile (`[data-crowded]` in `apps/web/src/styles.css`), damit die Liste nicht rollt.
