# Leichter Einstieg für neue Besucher (26.12.2026)

**Ziel:** Wer zum ersten Mal am Handy kommt (z. B. über ein Reel), ist mit einem Tipp in der ersten Partie.

## Befund vorher
- Erste Partie: 3 Tipps und Scrollen (Spiele → Spiel → „Spiel starten“).
- „Loslegen“ markierte nur die Kachel „Spiele“.
- Die Begrüßung stand unter Neuigkeiten-Hinweis, drei Wegen und Stadt-Karte, halb verdeckt vom Party-Knopf.
- Unter „Spiele“ kam zuerst die Stadt-Karte.
- Beim Teilen des Links gab es kein Vorschaubild.

## Umgesetzt
„Neu“ ist ein Gerät ohne Profil, ohne Gast-Pass, ohne laufende und ohne gespielte Partie (`apps/web/src/lib/newcomer.ts`).

1. Start: ganz oben „Sofort losspielen“ mit Vier in einer Reihe, Tic-Tac-Toe, Mau-Mau, Solitaire. Ein Tipp startet die Partie gegen den Computer auf „leicht“ (`?autostart=1&stufe=leicht`; der Verlaufseintrag wird ersetzt, „Zurück“ startet nicht neu).
2. Darunter die drei Wege, „Schon einen Pass?“, die Stadt und die Regale. Die Begrüßung mit „Loslegen“ entfällt.
3. Neuigkeiten-Hinweis, Ausrufer und Party-Knopf erscheinen erst, wenn das Gerät nicht mehr neu ist (wer in einer Party ist, sieht den Knopf immer).
4. „Spiele“: für neue Geräte ohne Stadt-Karte über der Liste.
5. Vorschaubild beim Teilen (`apps/web/public/og.png`, Angaben in `index.html`).

Pässe, Klassen, Turnier- und Einladungslinks bleiben unverändert.

## Offen
- In der Instagram-App selbst noch nicht geprüft (eigener Browserspeicher, getrennt von Safari/Chrome).
