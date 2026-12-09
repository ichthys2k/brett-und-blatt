# Vorleser für Aufgaben und Lösungen (#1432)

Für Grundschulkinder, die erst lesen lernen, sollen Fragen, Antworten und Lösungen des Lernstoffs mit einer gleichbleibenden, hochwertigen Stimme vorgelesen werden. Die Browserstimme der Geräte ist dafür zu schlecht und klingt auf jedem Gerät anders.

Konzept mit Varianten und Begründung: https://claude.ai/artifact/P7pALmFNC1E8cSsC2opmTW

## Entscheidungen

- **Stimme (6.12.2026):** Kinderstimme „k1“ (= „v7-kind“), mit Qwen3-TTS (Apache-2.0) lokal auf dem Desktop entworfen. Die verbindliche Referenz liegt im privaten Grafik-Repo unter `hoerproben/vorleser-stimme/` (`referenz.wav`, `referenz.txt`, `stimme.json` mit Modellständen, Seed, Sampling und Nachbearbeitung). Neue Sätze entstehen immer als Klon dieser Datei (Qwen3 Base), nie durch neues Entwerfen. Hörproben: https://claude.ai/artifact/7cqKPPVtjFNy2gf1ym2grg und https://claude.ai/artifact/TYov8LmKErTNeXiye7EzQB.
- **Ausgeschlossen wegen Lizenz:** F5-TTS-Deutsch (CC-BY-NC), XTTS-v2 (CPML), Fish Speech, IndexTTS, Spark-TTS. Chatterbox (MIT) setzt ein Wasserzeichen und wird nicht mehr gepflegt.
- **Ablauf:** feste Texte vorab rendern und als kleine Dateien ausliefern; Aufgabenvorlagen mit Zufallszahlen über Bausteine (Zahlen, Satzteile), später ggf. eine eigene Browserstimme aus der Vorleser-Stimme.

## Baustein 1: Sprechtext (`mathToSpeech`)

`packages/engine/src/anki/speech.ts` macht aus Lernstoff einen Text, den die Stimme ohne Mathe-Wissen richtig liest. Der Sprechtext ist zugleich der Schlüssel der Audiodateien (gleicher Text, gleiche Datei).

| Eingabe | Sprechtext |
|---|---|
| `\(\frac{3}{4}\)`, `\(2\frac{3}{5}\)` | drei Viertel, zwei und drei Fünftel |
| `\(\frac{x+1}{2}\)` | x plus eins, geteilt durch zwei |
| `3,25`, `0,\overline{3}` | drei Komma zwei fünf, null Komma Periode drei |
| `3,25 €`, `0,50 €`, `305 ct` | drei Euro fünfundzwanzig, fünfzig Cent, dreihundertfünf Cent |
| `6 · _ = 48`, `68 : 7` | sechs mal Lücke ist gleich achtundvierzig, achtundsechzig geteilt durch sieben |
| `(12 − 4) · 3`, `−8` | Klammer auf, zwölf minus vier, Klammer zu, mal drei; minus acht |
| `340 085`, `1 000 000` | dreihundertvierzigtausend und fünfundachtzig, eine Million |
| `15:30 Uhr`, `1 h`, `5 cm²`, `−15 °C` | fünfzehn Uhr dreißig, eine Stunde, fünf Quadratzentimeter, minus fünfzehn Grad Celsius |
| `im Verhältnis 1 : 4`, `die 3. Spalte`, `A(1\|3)` | eins zu vier, die dritte Spalte, A mit x eins und y drei |

Weitere Regeln: Anki-Lückentext `{{c1::…}}` wird zur Antwort, Klammern werden nur gesprochen, wenn darin gerechnet wird, und mit Kommas davor und danach, damit die Stimme kurz absetzt (Wunsch Cornelius nach der Hörprobe), Mengen `{1, 2}` werden „die Menge eins, zwei“, Zeichen ohne Zahl („das Zeichen <“) werden ausgeschrieben. Die Tests (`packages/engine/test/anki-speech.test.ts`) schicken jeden hörbaren Text aller Mathe-Pakete durch die Funktion und verlangen, dass keine Ziffer und kein Rechenzeichen übrig bleibt.

**Hörkontrolle (6.12.2026)** mit der Kinderstimme und Whisper small (Grafik-Repo `hoerproben/vorleser-sprechtext-2026-12-06/`): 9 von 16 Sprechtexten fehlerfrei erkannt. Cornelius hat alle Hörproben bis auf die Klammern (s15) abgenommen, „tausend und …“ und „zwei und drei Fünftel“ bestätigt. Daraus folgt eine Regel: Ein Rest unter hundert hinter „tausend“ bekommt ein „und“ („dreihundertvierzigtausend und fünfundachtzig“, 3 von 3 Seeds richtig, zusammengeschrieben 2 von 3). Für „Fünftel“ und „Zwölftel“ hilft keine andere Schreibweise („Fünf-tel“ wurde schlechter); die Endung -tel bleibt eine Schwäche der Stimme. Beim Rendern deshalb jede Datei mit Whisper gegenprüfen und bei Abweichung mit neuem Seed wiederholen. Auffällig außerdem „Hundertstelstelle“ und „Periode“ (s10, s14).

## Nächste Schritte

1. Render-Skript für ComfyUI bzw. qwen-tts mit Prüfsummen, Whisper-Kontrolle und Lautheitsangleich.
2. Abspielen in der Web-App: Lautsprecher-Knopf, Einstellung „aus / auf Knopfdruck / automatisch“, Lautstärke „Sprache“, Caching; zuerst Mathe Grundschule.
3. Vorlagen über Bausteine vorlesbar machen.

## Umsetzung (#1444, 8.12.2026)

- **Manifest/Arbeitsliste:** `node scripts/vorleser/texte-sammeln.mjs` liest standardmäßig alle Mathe-Stufen (`content/mathe/gs1`–`gs4`, `sek5`–`sek7`, `gym5`–`gym7`; per Argument einschränkbar), überspringt Aufgabenvorlagen (`task`, Zufallszahlen) und schreibt `apps/web/src/lib/vorleser-manifest.json` (Hash → Datei, für die Web-App) sowie lokal `scripts/vorleser/arbeit.json`/`bericht.json` (gitignoriert).
- **Rendern (Desktop):** `~/tts-hoerprobe/qwen/bin/python scripts/vorleser/rendern.py --out ../brett-und-blatt-klaenge/vorleser` rendert nur fehlende MP3s (Qwen3-TTS Base, Klon von `bub-grafik-vorleser/hoerproben/vorleser-stimme/referenz.wav`, Seed 1432 pro Satz neu gesetzt), normalisiert mit ffmpeg genau nach `stimme.json` und prüft jede Datei mit faster-whisper (`small`, Deutsch). Bei Abweichung bis zu 3 Neuversuche, sonst Eintrag in `scripts/vorleser/render-bericht.json`.
- **Auslieferung:** MP3s im privaten Repo `brett-und-blatt-klaenge/vorleser/` (on demand, nicht vorab gecacht; Service-Worker-Cache `vorleser`, CacheFirst). Das öffentliche Repo enthält kein MP3.
- **Web-App:** `apps/web/src/lib/vorleser.ts` spielt `klaenge/vorleser/<hash>.mp3` ab; fehlt die Datei, fällt es auf Browser-`speechSynthesis` mit `mathToSpeech` zurück. Einstellung „Vorlesen“ (aus/Knopfdruck/automatisch) und Lautstärke „Sprache“ in `#/ton` und in der Partie-Tonschublade. Lautsprecher-Knopf in der Lernrunde (Frage/Antwort) und in der Quiz-Hülle (Frage, Lösung).
- **Hörprobe:** `scripts/vorleser/hoerprobe.html` (20 zufällige Einträge, lokal öffnen).
