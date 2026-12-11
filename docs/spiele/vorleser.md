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

Weitere Regeln: Anki-Lückentext `{{c1::…}}` wird zur Antwort, Klammern werden nur gesprochen, wenn darin gerechnet wird, und mit Kommas davor und danach, damit die Stimme kurz absetzt (Wunsch Cornelius nach der Hörprobe), Mengen `{1, 2}` werden „die Menge eins, zwei“, Zeichen ohne Zahl („das Zeichen <“) werden ausgeschrieben. Seit 11.12.2026 schreibt `speakPlain` außerdem häufige Abkürzungen aus (`z. B.` → „zum Beispiel“, `d. h.`, `bzw.`, `usw.`, `ca.`, `Nr.`, `vgl.`, `evtl.`, `ggf.`, `inkl.`) und Bruchzeichen (`½` → „ein Halb“, `¼`, `⅓` … `⅒`); vorher las die Stimme „z. B.“ als „zehn B.“ und „½“ unverständlich. Die Tests (`packages/engine/test/anki-speech.test.ts`) schicken jeden hörbaren Text aller Mathe-Pakete durch die Funktion und verlangen, dass keine Ziffer und kein Rechenzeichen übrig bleibt.

**Hörkontrolle (6.12.2026)** mit der Kinderstimme und Whisper small (Grafik-Repo `hoerproben/vorleser-sprechtext-2026-12-06/`): 9 von 16 Sprechtexten fehlerfrei erkannt. Cornelius hat alle Hörproben bis auf die Klammern (s15) abgenommen, „tausend und …“ und „zwei und drei Fünftel“ bestätigt. Daraus folgt eine Regel: Ein Rest unter hundert hinter „tausend“ bekommt ein „und“ („dreihundertvierzigtausend und fünfundachtzig“, 3 von 3 Seeds richtig, zusammengeschrieben 2 von 3). Für „Fünftel“ und „Zwölftel“ hilft keine andere Schreibweise („Fünf-tel“ wurde schlechter); die Endung -tel bleibt eine Schwäche der Stimme. Beim Rendern deshalb jede Datei mit Whisper gegenprüfen und bei Abweichung mit neuem Seed wiederholen. Auffällig außerdem „Hundertstelstelle“ und „Periode“ (s10, s14).

## Nächste Schritte

1. Render-Skript für ComfyUI bzw. qwen-tts mit Prüfsummen, Whisper-Kontrolle und Lautheitsangleich.
2. Abspielen in der Web-App: Lautsprecher-Knopf, Einstellung „aus / auf Knopfdruck / automatisch“, Lautstärke „Sprache“, Caching; zuerst Mathe Grundschule.
3. Vorlagen über Bausteine vorlesbar machen.

## Umsetzung (#1444, 8.12.2026)

- **Manifest/Arbeitsliste:** `node scripts/vorleser/texte-sammeln.mjs` liest standardmäßig alle Mathe-Stufen (`content/mathe/gs1`–`gs4`, `sek5`–`sek7`, `gym5`–`gym7`; per Argument einschränkbar), überspringt Aufgabenvorlagen (`task`, Zufallszahlen) und schreibt `apps/web/src/lib/vorleser-manifest.json` (Hash → Datei, für die Web-App) sowie lokal `scripts/vorleser/arbeit.json`/`bericht.json` (gitignoriert). Jede Zelle läuft vor `mathToSpeech` durch `fieldText` (HTML-Tags und Zeichenverweise auflösen) – genau wie in der Web-App; sonst sprechen Skript und App bei Zellen mit `<br>`/`&lt;` verschiedene Texte und die Hashes passen nicht zusammen (10.12.2026 behoben).
- **Rendern (Desktop):** `~/tts-hoerprobe/qwen/bin/python scripts/vorleser/rendern.py --out ../brett-und-blatt-klaenge/vorleser` rendert nur fehlende MP3s (Qwen3-TTS Base, Klon von `bub-grafik-vorleser/hoerproben/vorleser-stimme/referenz.wav`, Seed 1432 pro Satz neu gesetzt), normalisiert mit ffmpeg genau nach `stimme.json` und prüft jede Datei mit faster-whisper (`small`, Deutsch). Bei Abweichung bis zu 3 Neuversuche, sonst Eintrag in `scripts/vorleser/render-bericht.json`.
  - **Hörkontrolle seit 10.12.2026:** Whisper schreibt die Wörter als Ziffern und Kürzel zurück („fünf Zentimeter“ → „5 cm“, „1.440“ → „1.440“, „180°-50°“), deshalb vergleicht `similar()` nicht mehr Wort für Wort, sondern über `canonical()`: Einheiten (`cm³`, `km`, `kg`, `%`, `€`, `°C`, griechische Buchstaben), deutsche Tausenderpunkte, Kommazahlen, `x`/`·` und Minuszeichen werden zu Wörtern, Leerzeichen fallen weg, danach zählt die Levenshtein-Ähnlichkeit (Schwelle `0.85`, Zahlwörter wie `speech.ts`). Von 136 als Abweichung gemeldeten Sätzen des Laufs vom 10.12. waren danach 124 Fehlalarm; übrig blieben echte Hörkandidaten (u. a. „Darlehen“, „Siebtel“).
  - **Feinschliff 11.12.2026:** `canonical()` gleicht zusätzlich Preise (`27,20 Euro` → „siebenundzwanzig Euro zwanzig“, `0,50 Euro` → „fünfzig Cent“), Brüche in Whisper-Schreibweise (`6.24.` → „sechs Vierundzwanzigstel“, `9.12. Liter`), `cm kubik`/`cc`, `Grad Celsius` (nur „Grad“ zählt), den weggelassenen Zusatz „Cent“ und einzelne Buchstabennamen (`C` → „See“) an. Abkürzungen (`z. B.`, `bzw.`, `d. h.`, `usw.`, `ca.`) und Bruchzeichen (`½`, `⅓` … `⅒`) schreibt `speakPlain` im Sprechtext aus; der Vergleich kennt beide Formen. Gemischte Zahlen vor einer Einheit werden als ein Wort gesprochen („5 ½ kg“ → „fünfeinhalb Kilogramm“), und sächliche Einheiten bekommen „ein halbes“ („\frac{1}{2} kg“ → „ein halbes Kilogramm“).
  - **Stand 11.12.2026:** Manifest 18.457 Texte. Gerendert wurden 160 neue Hashes; nach dem Feinschliff kamen 6 geänderte Texte dazu. Dieser letzte Lauf lief ohne Abweichung, die vier Abweichungen davor waren Fehlalarme durch `z. B.`/`bzw.` und „6,5 kg“.
  - Bei drei Fehlversuchen bleibt die **ähnlichste** Fassung erhalten (nicht blind die letzte); jedes Mismatch im Bericht trägt seinen `score`.
- **Auslieferung über R2, nicht über den Web-Build (11.12.2026):** Mit allen Mathe-Stufen wiegen die MP3s über 500 MB – zu groß, um sie wie die übrigen On-Demand-Klänge (`apps/web/klaenge.ts`) in jeden Pages-Deploy einzubetten, sonst würde jeder Deploy mit jedem neuen Sprechtext weiter wachsen. Die Dateien liegen stattdessen im eigenen R2-Bucket `vorleser-brett-und-blatt` (analog zur Lernpakete-Bibliothek #1144, aber ohne deren Einreichungs-/Freigabe-Logik, da rein lesend und ohne Nutzerbezug). Ausgeliefert über den Spieleserver: `GET /vorleser/<hash>.mp3` in `apps/server/src/index.ts`, unbegrenzt cachebar (`Cache-Control: immutable`, der Hash ist der Dateiinhalt). Hochladen mit `node scripts/vorleser/hochladen.mjs` (S3-kompatible R2-API, Zugangsdaten in `scripts/vorleser/.env`, gitignoriert; inkrementell über `ListObjectsV2`, lädt nur fehlende Dateien hoch). Die CI tut das bei jedem Deploy automatisch im Job `deploy-server` (`.github/workflows/ci.yml`), mit den Secrets `R2_ACCOUNT_ID`/`R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY` neben dem schon vorhandenen `KLAENGE_DEPLOY_KEY`; nach dem Rendern reicht also ein normaler Deploy, kein manueller Upload mehr nötig. Für die lokale Entwicklung spiegelt `node scripts/vorleser/lokal-spiegeln.mjs` die Dateien in den lokalen `wrangler dev`-Bucket. Das private Klang-Repo bleibt weiterhin die Ablage der Originaldateien; R2 ist nur die Auslieferung.
- **Web-App:** `apps/web/src/lib/vorleser.ts` spielt `<GAME_SERVER>/vorleser/<hash>.mp3` ab; fehlt die Datei oder gibt es keinen Server, fällt es auf Browser-`speechSynthesis` mit `mathToSpeech` zurück. Einstellung „Vorlesen“ (aus/Knopfdruck/automatisch) und Lautstärke „Sprache“ in `#/ton` und in der Partie-Tonschublade. Lautsprecher-Knopf in der Lernrunde (Frage/Antwort) und in der Quiz-Hülle (Frage, Lösung).
- **Quiz-Hülle in Einzelteilen (11.12.2026):** Frage, Antwortbuchstabe und Antworttext werden nicht mehr zu einem Satz zusammengezogen, sondern als Sequenz gesprochen (`speakUiSequence` über `registerSpeechSequence` in `packages/ui/src/speech.ts`, angemeldet mit `speakMathSequence`). Grund: Im zusammengesetzten Text las die Stimme „A: 0“ als „A geteilt durch null“, und die gemischte Antwortreihenfolge macht einen festen Zusammenschnitt unmöglich. Rückmeldungen ebenso in Teilen („Richtig.“, Antwort; bzw. „Falsch.“, „Richtig war:“, Antwort, Erklärung). Die festen Bausteine `A`–`D`, „Richtig.“, „Falsch.“, „Richtig war:“ stehen in `FIXED_TEXTS` in `scripts/vorleser/texte-sammeln.mjs` und werden mitgerendert.
- **Hörprobe:** `scripts/vorleser/hoerprobe.html` (20 zufällige Einträge, lokal öffnen).
