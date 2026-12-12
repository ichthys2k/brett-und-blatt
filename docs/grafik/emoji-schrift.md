# Emoji-Schrift „Brett und Blatt Emoji“

Teil des Vorhabens Emoji-Unabhängigkeit (#1520). Statt jede Emoji-Stelle im Code zu ersetzen, zeichnet eine eigene Schrift die Emoji im Text mit unseren Symbolen. Das gilt für Text, Knöpfe, Überschriften und `aria-label`-freie Anzeigen überall.

- **Quelle:** die Symbole des Katalogs (`packages/ui/src/icons/sprite.ts`, Zuordnung Emoji → Symbol in `catalog.ts`, Feld `glyphs`). Ein neues Symbol oder ein weiteres Emoji für ein Symbol kommt dort hinein.
- **Bauen:** `node scripts/emoji-schrift/bauen.mjs` (richtet beim ersten Lauf eine Python-Umgebung mit `nanoemoji` unter `~/.cache/brett-und-blatt-schrift` ein, Netz nötig). Ergebnis wird eingecheckt: `apps/web/src/assets/schrift/bub-emoji.woff2`, `.css`, `.json`. `tests/emoji-schrift.test.ts` meldet eine veraltete Schrift.
- **Format Symbole:** COLRv1 (Chrome, Edge, Firefox ab 107). `currentColor` folgt der Textfarbe, das Gold ist fest. Safari und iOS kennen COLRv1 nicht und zeigen dort weiter die Systemglyphe.
- **Format Bilder:** zweite Datei `bub-emoji-bilder.woff2` im Bitmap-Format sbix (96 px, aus den gemalten Bildern: erst die Symbole von „Fix gefunden!“, dann die Avatare, `scripts/emoji-schrift/bilder.py`). Im Chromium getestet; Safari liest sbix von Haus aus, Firefox ist ungetestet. Die Schrift ist gut 1 MB groß, der Browser lädt sie über `unicode-range` nur, wenn eines ihrer Zeichen auf der Seite steht.
- **Einbindung:** `@font-face` mit `unicode-range` nur für die abgedeckten Zeichen; die Schrift steht in `--font-sans` (`styles.css`) und im Serifen-Stapel der Taverne (`look.css`) an erster Stelle.
- **Ausnahme:** Die 16 Raumcode-Emoji bleiben echte Emoji. Elemente, die sie zeigen, tragen die Klasse `bub-roomcode` (`ui.css`), die nur die Systemschrift nennt (`KnsCode` setzt sie selbst).
- **Grenze:** Mehrteilige Emoji (Hautfarben, Familien, Flaggen) und Emoji ohne Symbol bleiben Systemglyphen, bis ein Symbol im Katalog steht. Gemalte Bilder (Tiere, Gegenstände) gehören in eine Bitmap-Schrift, nicht in COLRv1.
