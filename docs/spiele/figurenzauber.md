# Figurenzauber

Verdeckte Rollen in 3D, gewaltfrei, Vorbild ist die Familie der Rollenspiele à la „Murder Mystery“: eigene Regeln, eigene
Figuren. Stand 25.12.2026: spielbar nur über den Direktlink `#/figurenzauber`, noch nicht in Bibliothek oder Portalen.

## Regeln

- 4 bis 32 Spielende, private Tische, kein Freitext, keine Sprache. Testbetrieb ab zwei nur mit `FIGUR_TEST=1`.
- Rollen: Verwandler (verzaubert durch Berühren oder Karte zu Holzfiguren), Wächter (enttarnt mit der Laterne; wer
  danebenleuchtet, wird selbst zur Figur), Gäste. Ab 13 je zwei Verwandler und Wächter.
- Ablauf: 15 s Vorsprung, dann die Runde (Burg: 4 Minuten), Verwandelte schweben als Geister und dürfen am Ende raten.
- Gäste gewinnen: Verwandler enttarnt, Zeit abgelaufen oder durchs Tor entkommen. Verwandler gewinnen: alle anderen
  verzaubert.
- **Ausgang:** erst alle vier Siegel, dann beide Winden zugleich besetzt. Das Tor bleibt 8 s nach dem Loslassen offen. Leben
  höchstens drei, rastet jede einmal besetzte Winde ein. An den Winden zählt jede lebende Figur, auch ein Verwandler –
  eine Platte, die nicht reagiert, würde die Rolle verraten.

## Karte „Burg Lichtenstein“

Eigene, vereinfachte Klötzchen-Fassung in Kenney-Optik (`packages/worlds/figurenzauber/src/burg/`): `map.ts` (Kästen,
Leitern, Winden, Fallgatter, Kriechgänge, Grenzen; ohne Grafik, später auch für Schneegestöber nutzbar), `decor.ts`
(Kenney-Teile). Was die Sicht versperrt, ist genau ein Kasten und wird so gezeichnet (`BurgKarte.tsx`).

| Ebene | Orte |
| --- | --- |
| Hof (0 m) | Vorburg (Start) mit Bastion, Zwingermauer (Fallgatter 9 s auf / 7 s zu, Kriechgang, Leitern), Hof mit Turm, Kapelle, Hauptbau |
| oben | Turm in drei Stufen (11,4 m), Kapellendach, Dach des Hauptbaus mit Altan |
| unten (−4 m) | trockener Graben, Felsband rundum, Kasematten mit Keller |

| Ziel | Weg 1 | Weg 2 |
| --- | --- | --- |
| Siegel Turm | drei Leitern | Wandlauf an der Westseite, je Stufe |
| Siegel Kapellendach | Leiter von Norden | Wandsprung zwischen Strebepfeiler und Westwand |
| Siegel Keller | Längsgang vom Graben | geduckt durch den Kriechspalt vom Quergang |
| Siegel Altan | Leiter im Saal durch die Dachluke | Anbau, dann Kantengriff |
| Winde Bastion | Kantengriff | über die Ringmauer |

- Geheime Abkürzungen: Schacht hinter dem Altar der Kapelle in die Kasematten; Stollen vom nördlichen Felsband in den Saal.
- Vom Turm trägt der Gleitschirm (Sprung halten) bis aufs Felsband; zurück durch Stollen oder Leitern.
- Die Wege sind mit der echten Bewegung getestet (`apps/web/test/figurenzauberBurg.test.ts`).
- Kamera: eigene Rechnung gegen die Kästen (`clearFraction`), bei Wand im Rücken von oben, im Kriechgang flach.
- Mit dem Finger duckt sich die Figur im Kriechgang von selbst (bei Wächter und Verwandler ist kein Daumenplatz frei).

## Offen

- Mit vier und mehr echten Menschen ausprobieren: Rundendauer, Wege, Zahl der Siegel und Winden (nicht nach Gruppengröße
  gestaffelt).
- Der Server hat keine Physik: Er prüft Tempo und Kartengrenzen, nicht ob jemand durch Wände läuft.
- Bots, Geisterfunken, VR, eigene Klänge, feste Sätze und Gesten; Controller und echtes Handy noch nicht in der Hand gehabt.
- Aufnahme in Bibliothek und Portale, dann auch Text unter `content/neuigkeiten/`.
- Schneegestöber könnte die Burg übernehmen (dort steht bisher der erfundene Bausatz `schloss`).
