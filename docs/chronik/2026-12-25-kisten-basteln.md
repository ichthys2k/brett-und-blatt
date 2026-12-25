**25.12.2026 – Kisten griffiger, Basteln aus der Kiste (Refs #1802).** Plan „Inventar und Crafting“, Etappe 4: Die Kistenfenster im Klötzchenland haben „Alles nehmen“, „Passendes ablegen“ (nur Arten, die schon drin liegen) und „Sortieren“ (`packages/hud/src/light/bulk.ts`, gewöhnliche Zugvorschläge, keine neuen Servernachrichten; die Kreiskiste ohne Sortieren und mit höchstens acht Schritten je Druck). Fehlt dem Beutel eine Zutat, nimmt das Basteln sie aus der Eigenen Kiste und, nur allein, aus Kisten in der Nähe (`packages/worlds/kloetzchenland/src/kistenBasteln.ts`); das Rezeptbuch zeigt dafür eine kleine Kiste und zählt den Vorrat mit, gespeicherte Formate bleiben gleich. Dabei behoben: Beim Umlagern in der Eigenen Kiste fiel alles hinter dem neunten der 18 Plätze weg (`eigeneKiste.ts`).

Nachprüfung vor dem Merge (nichts darf verschwinden):

- „Alles nehmen“ nimmt je Art höchstens, was in den Beutel passt (`packages/hud/src/light/bulk.ts`).
- Raum: Ein von der Bremse abgelehnter Zug, den ein späterer überholt, gibt das Mitgebrachte zurück (`packages/hud/src/light/shared.ts`, `packages/worlds/kloetzchenland/src/kiste.ts`).
- Tests: `packages/worlds/kloetzchenland/test/kistenSammeln.test.ts`.
