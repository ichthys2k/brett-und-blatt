# Farmen: Zäune, Gehege, Felder

Teil des Echazwerks im Gelände (Masterplan L1 bis L5, #2577). Felder und Zäune baut man von Hand, danach liefert die Farm im Rechenkern mit fester Rate. Nichts verhungert oder verwelkt. Der Hof in der Feldflur ([`brezelbach-hof.md`](brezelbach-hof.md), `packages/hof`) bleibt davon unberührt.

## Stand

L1 als reine Logik in `packages/farmen`, noch nirgends angeschlossen.

| Datei | Inhalt |
|---|---|
| `src/cells.ts` | Zaun, Tor und Acker je 1-m-Baufeld setzen und wegnehmen, Ablehnungsgründe, Prüfung gespeicherter Stände |
| `src/ground.ts` | Höhe, Nässe und Boden eines Baufelds aus dem [Höhenvertrag](gelaende-vertrag.md) |
| `src/find.ts` | Gehege, Felder und offene Zaunenden erkennen, Platz für Tiere |

## Regeln

- **Baufeld:** 1 m wie in der Fabrik, je Feld ein Stück. Ein Tor hält Tiere wie ein Zaun und ersetzt ein Zaunstück direkt.
- **Gehege:** waagerecht und senkrecht vom Rand der Baufläche nicht erreichbar. Schräg gesetzte Zäune halten, die Ecken eines Rechtecks sind also freiwillig. Ohne Tor kommt kein Tier hinein.
- **Gelände:** nie auf nassem Grund. Zaun bis 100 cm Höhenunterschied je Feld, Acker bis 25 cm und nur auf Erde, Lehm oder unberührtem Boden. Weide ist bis 50 cm Unterschied nutzbar, Ziegen nutzen bis 100 cm.
- **Graben danach:** Zäune bleiben stehen; Acker und Weide zählen nur, was noch passt. Nichts wird von selbst entfernt.
- **Platz je Tier** (kleinste Weide): Huhn 2 m² (4), Schaf und Ziege 6 m² (12), Kuh 12 m² (24), höchstens 24 Tiere je Gehege.

Alle Zahlen sind Startwerte und nicht mit Kindern erprobt.

## Offen

- Bedienung in der Welt (nach D1): setzen, Zaunbild mit Verbindungen (schräg mit Querbalken), Hinweis auf offene Enden.
- Wer führt, speichert `FarmCells` im Werkort (B5/B6); Zaunstücke aus Holz als Kosten erst mit D2/D3.
- L2: Farmen als Quellen im Rechenkern. L3 bis L5: säen und ernten, Tiere, Dung, Wasser, Bienen.
