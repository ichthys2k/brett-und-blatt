# Werkzeuge für die Fachpakete: Grundlagen

Stand: 21.12.2026 (#2007). Kurze Beschreibung der drei Werkzeuge, auf denen die Lernpakete der neun weiteren Fächer aufbauen. Wie ein Paket geschrieben wird, steht in [Fachpakete bauen](fach-pakete-bauen.md).

## Strenge Prüfung getippter Antworten

Schlagwort je Notiz, in `fragen`, `paare`, `merkkaesten`, `begriffe`:

| Schlagwort | Notiz | richtig getippt | falsch getippt |
|---|---|---|---|
| `tippen::genau` | Lösung `Straße` | Straße | Strasse, straße |
| `tippen::genau` | Lösung `H₂SO₄` | H2SO4, H₂SO₄ | h2so4, HSO4 |
| `tippen::akzente` | Lösung `l’école` | l'école, l’école. | l'ecole, L'école |
| `tippen::genau` | Lösung `(the) house / home` | house, the house, home | House |
| ohne | Lösung `Straße` | strasse, Strase | Weg |

Die Regel der Notiz geht der Option „Tippfehler“ der Partie vor und erscheint als Hinweis zur Antwortform. Sie steht als `typing` in `ChoiceItem` und `QuizQuestion` und wirkt in der Quiz-Hülle, im Wissensrad, in der Schatzleiter und im Drachenspiel. Grenzen: Aufgabenvorlagen, Schätzfragen, Ereignisse und Bildzonen beachten das Schlagwort nicht; freie Ratespiele (Umschreiben, Wer bin ich) bleiben nachsichtig. Code: `packages/engine/src/math/textAnswer.ts` (`typingRuleOf`, `checkExactText`).

## Jahre vor Christus

Im Feld „Jahr“ des Notiztyps Ereignis steht eine ganze Zahl, vor Christus negativ:

| Feld | gezeigt | vorgelesen |
|---|---|---|
| `-753` | 753 v. Chr. | siebenhundertdreiundfünfzig vor Christus |
| `753 v. Chr.` | 753 v. Chr. | ebenso (wird auch gelesen, in Paketen aber die Zahl verwenden) |
| `1789` | 1789 | wie bisher |
| `0` | – | gilt nicht als Jahr |

Falschantworten bleiben in derselben Zeitrechnung und liegen nie in der Zukunft. Als Schätzfrage wird nach der Zahl mit der Einheit „v. Chr.“ gefragt. Getippt gilt `753 v. Chr.`, `753 vor Christus` und `-753`, nicht `753`. Grenze: In der Anki-App selbst erscheint der Feldinhalt, also „-753“. Code: `packages/engine/src/anki/years.ts` (`formatYear`, `parseEventYear`).

## Test und Dossier

```sh
corepack pnpm exec vitest run --no-fsModuleCache tests/fach-pakete.test.ts
FACH_PFAD=chemie/kl8 corepack pnpm exec vitest run --no-fsModuleCache tests/fach-pakete.test.ts
FACH_DOSSIER=/tmp/dossier FACH_DOSSIER_PAKETE=chemie/kl8,latein/kl6/01-salve corepack pnpm exec vitest run --no-fsModuleCache tests/fach-dossier.test.ts
```

Neue Ordner unter `content/` erst nach `rm -rf node_modules/.vite/vitest node_modules/.vitest-cache`. Die Auffälligkeiten im Dossier sind Hinweise, keine Fehler; ob ein Fakt stimmt, prüft das Dossier nicht. Bildtafeln unter `content/<fach>/bildzonen/` haben eigene Tests und stehen in keinem Dossier.
