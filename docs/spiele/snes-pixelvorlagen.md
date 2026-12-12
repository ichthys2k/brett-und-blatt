# SNES: Pixel-Vorlagen aus gemalten Motiven (#1427)

Probe, ob sich die gemalten Motive der Web-App als Vorlage für Sprites in „Brett & Blatt 16“ eignen: herunterrechnen auf 16 × 16 bzw. 32 × 32 Pixel, höchstens 15 Farben plus Transparenz (eine 4bpp-Sprite-Palette), Farben auf BGR555 gerastert, optional 1 Pixel dunkle Kontur.

**Werkzeug:** `apps/snes/werkzeuge/pixel_vorlage.py` (Python 3 + Pillow; ohne `pnpm`):

```bash
node apps/snes/werkzeuge/schach_grafik.mjs /tmp/res          # nur für den Vergleich mit den bisherigen Sprites
python3 -I apps/snes/werkzeuge/pixel_vorlage.py /tmp/probe --schach-res /tmp/res
```

Ausgabe: `kontaktbogen.png` (Nearest-Neighbor 4×) und je Motiv/Größe `*.4bpp` (fertige SNES-Kacheln) und `*.pal` (16 BGR555-Einträge), also direkt für `data.asm`/OAM verwendbar.

**Motive:** Schach-Springer (`chess/ui/figuren/wood-n-w.webp`), Dame Herz (`ui/cards/portraits/dame-herz.webp`), Fuchs (`uno/ui/bilder/tier-fox.webp`).

![Kontaktbogen](snes-pixelvorlagen.png)

Von links: gemalt · 16 × 16 · 32 × 32 mit Kontur · 32 × 32 ohne Kontur · bisheriger Battle-Chess-Springer (nur Zeile 1).

## Befund

- **Freigestellte Einzelmotive (Springer, Fuchs) gehen gut.** Bei 32 × 32 ist das Ergebnis eine brauchbare Rohvorlage: Silhouette, Farbflächen und Lichter stimmen, die Kontur macht es sprite-tauglich. Es sieht fotografischer und „weicher“ aus als die handgesetzten Sprites (die bisherige Figur hat klare Flächen, Schattenkante und Animation in vier Posen).
- **16 × 16 trägt nur Silhouetten**: Der Springer wird schmal, der Fuchs bleibt als Tier erkennbar; Gesichter und Details gehen verloren. Für Spielsteine, Marker, Symbole taugt das, für Figuren nicht.
- **Vollflächige Gemälde (Kartenporträt) scheitern** an 15 Farben: der dunkle Hintergrund frisst die Palette, das Gesicht wird matschig. Dafür bräuchte es Freistellen, Kontrast anheben und eine feste, von Hand gesetzte Palette je Motivgruppe.
- **Animation gibt es nicht gratis.** Die Vorlage liefert ein Standbild; die vier Posen (Stand, Lauf, Angriff, Sturz) der Schachfiguren müssen weiter von Hand bzw. per Skript aus dem Standbild abgeleitet werden.
- Alle Motive nutzen eigene Farben je Bild; für ein ROM sollten Motivgruppen sich Paletten teilen (3 Brettpaletten je Spiel, 4 Sprite-Paletten), sonst reicht der Palettenplatz nicht.

## Einschätzung

Der Weg spart Zeit **für statische, freigestellte Sprites in 32 × 32** (Tiere bei Paare finden/Schwarzer Peter, Spielsteine, Wappen): etwa 1 Minute je Motiv für die Rohvorlage, dann 10–20 Minuten Nacharbeit (Palette vereinheitlichen, Pixel an Kanten säubern) statt eines kompletten Neuzeichnens. Für **animierte Figuren** (Battle Chess) und **Kartenporträts** spart er wenig; dort bleiben die handgesetzten Sprites besser.

Nächste Schritte, falls Cornelius den Weg freigibt: gemeinsame Palette je Motivgruppe (Median-Cut über alle Motive der Gruppe), Pixel-Bereinigung (einzelne Ausreißerpixel, Kontur nur außen), Übernahme als `*_grafik.mjs`-Eingabe statt Formeln.

## Entscheidung (Cornelius, 12.12.2026)

Die bisherigen handgesetzten Sprites sind besser. Der Weg wird nicht weiterverfolgt; das Werkzeug bleibt als Probe im Repo.
