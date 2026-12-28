# HUD und Inventar für die 3D-Welten (genreübergreifend)

Stand: 18.12.2026 · **H0–H5 umgesetzt** (Kern `packages/hud`, Pass-Block `inventar`, Klötzchenland-Beutel darüber; React-Bausteine, `placeWidgets`, Klötzchenland und Gipfelhüpfer umgezogen; Daumengruppe, Radialmenü, Tastenleiste, Aufstellung je Gerät, Fernseher und Controller im Fenster; VR-Tafeln, Handfächer und Zielrahmen unter `@brett-und-blatt/hud/xr`, VR-Einstieg in Klötzchenland und Gipfelhüpfer; Rezeptbuch mit Warteschlange, Befehlskarte, gemeinsame Behälter der Raumleitung, Brezelbach 3D umgezogen, Kiste und Rezeptbuch in Klötzchenland; Auswahl, Kontrollgruppen, Minikarte und Befehle am Ziel, Strategie-Probe in Sammelfieber, sieben geprüfte Genre-Profile; Abweichungen in 8, H0–H5) · Vorhaben [#1802](https://github.com/ichthys2k/brett-und-blatt/issues/1802) · Unter-Issues H0–H5: [#1803](https://github.com/ichthys2k/brett-und-blatt/issues/1803)–[#1808](https://github.com/ichthys2k/brett-und-blatt/issues/1808) (`status: Idee`) · baut auf [`welten-engine.md`](welten-engine.md) (#1611), [`konsole-styleguide.md`](konsole-styleguide.md) (#607/#635/#665) und [`quests.md`](quests.md) (#1648) auf · Grobplan: Claude-Doc „HUD und Inventar“ (https://claude.ai/artifact/Wi8wHMpCHUSXZ9Eij8fQsn)

Diese Datei ist die verbindliche Spezifikation für die Umsetzung. **Bestand** heißt: liegt heute im Repo (mit Pfad). **(neu)** heißt: gibt es noch nicht und entsteht in der genannten Etappe. Jede Etappe wird erst nach Freigabe (`status: Ready`) durch Cornelius umgesetzt.

---

## 1. Ziel, Bestand und Leitplanken

### Ziel

Ein gemeinsames HUD mit Inventar für alle Echtzeit-Welten unter `packages/worlds/*`: Leiste, Behälterfenster, Herstellen, Befehle, Statusanzeigen. Es trägt Jump'n'Run, Bauen, Rollenspiel, Fabrikbau, Zielspiel und Echtzeitstrategie und ist mit Maus und Tastatur, Finger, Controller und in VR gleich gut bedienbar. Eine Welt beschreibt ihr HUD als Daten (`HudSpec`), sie baut es nicht selbst.

### Bestand, auf dem das HUD aufsetzt

| Bereich | Dateien | Was heute gilt |
|---|---|---|
| Eingabe der Welten | `packages/welt3d/src/input/WorldInputManager.ts`, `GamepadSource.ts`, `TouchSticks.tsx`, `touch-controls.css`, `light/inputMath.ts` | `WorldInput` kennt nur `move`, `lookDelta`, `jump`, `primary`, `secondary`, `sprint`, `emote`. Tastatur: WASD/Pfeile, `Q`/`E` drehen, Leertaste, `F`/Enter primär, `R` sekundär, Rücktaste Blick zurück. Gamepad: A Sprung, X primär, B sekundär, Y/LT/RT/L3 Sprint, LB/RB `onToolStep`, Steuerkreuz bewegt mit. Touch: Sticks 112 px (98 px bis 540 px Breite), höchstens drei Knöpfe (`MAX_TOUCH_ACTIONS`), 56 px, Sprung 64 px. |
| Welt-Schnittstelle | `packages/welt3d/src/light/types.ts` (`WorldModule`, `WorldInfo`, `WORLD_GENRES`), `light/testing.ts` (`worldContractChecks`), `tests/welten-repo.test.ts` | Vier Genres (`jump-and-run`, `builder`, `voxel`, `adventure`); HUD und Inventar kommen in der Schnittstelle nicht vor. |
| HUD je Welt | `packages/worlds/{kloetzchenland,gipfelhuepfer,brezelbach-3d,sammelfieber}/src/ui/WorldStage.tsx` (1200–2100 Zeilen) | Jede Welt baut Kopfzeile, Statistik, Meldung, Fenster und Leiste selbst (Klassen `kzl-`, `gpf-`, `b3d-`, `sfv-`). Vierfach derselbe Aufbau `…-hud`, `…-stats`, `…-stat`, `…-modal`, `…-toast`. |
| Inventar | `packages/worlds/kloetzchenland/src/kreislauf.ts` | `Beutel` = `Partial<Record<ItemKey, number>>` (Zählbeutel, höchstens 9999 je Art), `RECIPES`, `canCraft`, `craft`, `collectDrops`, `placeFromBeutel`; gespeichert lokal unter `brett-und-blatt:kloetzchenland:kreislauf`. Der Beutel ist **nicht** Teil des Weltzustands und wird nicht abgeglichen (`KloetzchenNetEvent` kennt nur Blöcke, Rechte, Emotes, Tageszeit). |
| Leiste | `kloetzchenland/src/ui/WorldStage.tsx` (`kzl-hotbar`, `kzl-slot`) | Knöpfe je Block aus `PLACEABLE_VOXEL_BLOCKS` mit Anzahl; Ziffern 1–9 und LB/RB wählen, `B` setzt, `K` Vorlagenkatalog, `R` dreht die Vorlage, `T` öffnet das Tischspiel. |
| VR-Bedienmuster | `apps/xr/src/hand-fan.ts` (`fanAttached`, `fanYaw`, `handAnchor`), `scene/WristMenu.tsx`, `GestureWheel.tsx` (DOM-Rad, Radius 72 px, Taste `G`), `haptics.ts` (`pulse`, fünf Muster), `controllers.ts` (`ensureControllers`), `scene/ui3d` | Liegen in der **App** `apps/xr` (Taverne). Die Welten laufen in der Web-App unter `#/welt/<id>`; die Taverne verlinkt nur dorthin (`world-portal.ts`). VR in Welten ist die WebXR-Sitzung von `welt3d` (`gl.xr`, `manager.sample(dt, xrSession)`). |
| Konsolen-Bausteine | `packages/ui/src/konsole/` (`KnsDialog`, `KnsSheet`, `KnsSubTabs`, `KnsIconButton`, `KnsToolbar`, `KnsStepperRow`, `KnsBanner`, `KnsEmpty`, `askConfirm`), `konsole.css` | Maße `--kns-*`, Ziele ab 44 px, Fokusregeln, Tastenleiste; `data-input-mode` an `<html>` kennt die zuletzt benutzte Eingabe. |
| Großansicht | `packages/ui/src/inspect/CardInspect.tsx` (`CardInspectProvider`, `useInspectProps`, `InspectContent`) | Schweben 300 ms, Rechtsklick, Taste `i`, langes Drücken 450 ms. Eigene Zoom-Fenster sind verboten. |
| Leistung | `apps/xr/src/perf.ts` (`PERF_BUDGET`: 72 Bilder/s, 150 000 Dreiecke, 100 Zeichenaufrufe, 4 Lichter je Auge) | `scripts/welt-rauchtest.mjs` prüft die Welten dagegen. |

### Leitplanken (verbindlich, geprüft durch `hudContractChecks`, soweit maschinell prüfbar)

1. **Kinder zuerst.** Höchstens neun Plätze in einer Leiste, höchstens drei Aktionsknöpfe im Daumenbereich, Text nie kleiner als `--kns-text-s` (18 px bei 1280 px). Jeder Gegenstand hat einen Namen in Klartext; Zahlen stehen an der Sache, nicht in Tabellen.
2. **Nichts geht verloren.** Ein voller Behälter lehnt ab und sagt es („Beutel voll“); der Gegenstand bleibt, wo er war. Es gibt kein stilles Vernichten, keinen Verlust beim Zurücksetzen zum Checkpoint, keine Haltbarkeit, die Dinge zerstört oder entfernt. **Erlaubt ist Abnutzung ohne Verlust** (Entscheidung Cornelius, 18.12.2026, #1841): Ein Gegenstand darf sichtbare Stufen des Gebrauchs zeigen („wie neu“ bis „braucht Pflege“), arbeitet dabei aber unverändert weiter, zerbricht nie, verschwindet nie und wird an einer Station der Welt ohne Kosten oder gegen einfache Funde wieder wie neu. Die Stufen stehen nur in Wort und Anzeige, nie als Mangelwarnung oder Zähler gegen die Zeit (Leitplanke 4).
3. **Keine Kaufmechanik.** `ItemDef` hat kein Preisfeld in echter Währung, keine Seltenheitsstufen mit Zufall, keine Truhen, keine Zeitangebote. Belohnungen folgen `quests.md` (Auswahl steht vorher fest, nur vorhandene Währungen).
4. **Kein Druck.** Keine blinkenden Mangelanzeigen, keine Countdowns bis zum Verfall. (Ranglisten unter Kindern sind seit 23.12.2026 grundsätzlich erlaubt.) Die Drucktext-Liste von `questContractChecks` gilt auch für HUD-Texte.
5. **Gewaltfrei.** „Shooter“ heißt hier Zielspiel (Wasserspritze, Farbkleckse, Zielscheiben). Statusleisten zeigen Ausdauer, Wasser, Farbe; wer „getroffen“ ist, läuft heim (Kinderregel aus `welten-engine.md` 6.1).
6. **Barrierefreiheit.** Alles ist ohne Ziehen, ohne Halten und ohne Zeitdruck bedienbar (Antippen statt Ziehen ist der Grundweg). Jeder Platz hat einen Vorleser-Text („Platz 3: Holz, 12 Stück“), Zustandswechsel werden angesagt (`aria-live="polite"`). Farbe ist nie das einzige Merkmal (Anzahl, Rahmenform, Text). `prefers-reduced-motion` schaltet Flug-, Wackel- und Pulsbewegung ab. Erhöhter Kontrast und Schriftgröße des Browsers wirken, weil nur `--color-*` und `--kns-*` benutzt werden. Linkshänder-Schalter spiegelt die Daumenzonen.
7. **Datenschutz.** Inventar liegt lokal (Gerät bzw. Pass-Block). Speicherung auf dem Server nur hinter dem vorhandenen Schalter `welten-speichern` (`packages/online/src/features.ts`, `featureOn`/`useFeature`); ein Inventar je Kind, das Lehrkraft oder Familie einsehen könnte, bräuchte einen eigenen Schalter in `FREIGABEN` und Cornelius' Wort.
8. **Leistungsbudget.** DOM-HUD: kein `setState` je Bild; Anzeigen aus der Simulation höchstens 4 Hz (wie Sammelfieber) oder bei Ereignis. VR-HUD je Auge: höchstens 8 Zeichenaufrufe, 2 000 Dreiecke, 0 Lichter, ein Symbol-Atlas, Texttexturen nur bei Änderung neu. Beides zählt in `PERF_BUDGET` mit.
9. **Ohne Emoji.** `packages/hud` und die HUD-Dateien der Welten bleiben emoji-frei (`tests/emoji-frei.test.ts`, Baseline 0 für Welten); Symbole kommen aus der Symbolschrift (`packages/ui/src/icons`) oder als Farbfeld bzw. Bild.
10. **Lazy-Grenze.** `@brett-und-blatt/hud/light` importiert weder `react` noch `three` noch DOM; der React-Teil wird nur mit der Welt geladen, der VR-Teil nur in der XR-Sitzung.

---

## 2. Kern: Typen und reine Funktionen

### 2.1 Paketgrenzen (neu)

```
packages/hud/                         (neu, H0)
  src/light/   items.ts containers.ts intents.ts recipes.ts actions.ts layout.ts testing.ts index.ts
  src/         Hotbar.tsx InventoryGrid.tsx ContainerWindow.tsx …  hud.css  index.ts     (H1–H5)
  src/xr/      HudPanel3D.tsx HandBar.tsx handFan.ts                                    (H3)
  exports: "./light" · "." · "./xr"
packages/worlds/<id>/src/hud.ts       (neu je Welt, Export "./hud": die HudSpec)
```

- `./light` hängt von keinem anderen Paket ab außer `@brett-und-blatt/engine` (Seed-Zufall für Tests). Es kennt `welt3d` nicht, damit es später auch 2D-Spielen dienen kann.
- `WorldModule` bleibt unverändert. Die Welt legt ihre Behälter in den eigenen `State` und ruft die reinen Funktionen in `step` bzw. `applyRemoteEvent` auf. Die `HudSpec` steht daneben in `hud.ts`, so wie `tisch.ts` neben dem `GameModule` steht.
- `tests/welten-repo.test.ts` bekommt eine Regel (neu): Wer `src/hud.ts` hat, führt `hudContractChecks` wirklich aus (gleiche Erkennung wie bei `worldContractChecks`).

### 2.2 Gegenstände und Behälter

```ts
export type ItemId = string;        // /^[a-z0-9-]{1,40}$/, eindeutig je Welt
export type ContainerId = string;   // z. B. 'beutel', 'leiste', 'truhe:12,4,-3', 'korb:m1'
export type ActionId = string;

export type HudIcon =
  | { kind: 'swatch'; color: string }        // Farbfeld (heute kzl-swatch)
  | { kind: 'glyph'; name: string }          // Symbolschrift aus packages/ui/src/icons
  | { kind: 'image'; src: string };          // WebP; nie größer gezeigt als die Datei

export interface ItemDef {
  id: ItemId;
  name: string;                 // Einzahl, deutsch: 'Planke'
  plural?: string;              // 'Planken'; sonst name
  text?: string;                // ein Satz für die Großansicht
  category: string;             // Reiter im Behälterfenster (HudSpec.categories)
  icon: HudIcon;
  maxStack: number;             // 1 = nicht stapelbar; Standard 99
  tags?: readonly string[];     // 'block', 'werkzeug', 'futter' – für Platzfilter und Schnellverschieben
  use?: ActionId;               // Aktion, wenn der Gegenstand in der Leiste gewählt und benutzt wird
  keep?: boolean;               // darf weder weggelegt noch verbraucht werden (Auftragsgegenstand)
}

export interface ItemStack {
  item: ItemId;
  count: number;                // 1..maxStack
  /** Nur wenn eine Welt Zustände braucht (Farbe, Füllstand). Stapel verschmelzen nur bei gleichem state. */
  state?: Readonly<Record<string, string | number>>;
}

export interface Container {
  id: ContainerId;
  /** 'grid' = feste Plätze; 'pouch' = Zählbeutel: wird nie voll, sortiert sich selbst (heutiger `Beutel`). */
  form: 'grid' | 'pouch';
  slots: (ItemStack | null)[];  // Länge fest bei 'grid'
  accepts?: readonly string[];  // nur Gegenstände mit einem dieser Tags
  owner: { kind: 'player'; id: string } | { kind: 'team'; id: string } | { kind: 'world' };
  /** Wer über Änderungen entscheidet (Abschnitt 2.5). */
  authority: 'local' | 'host';
  rev: number;                  // zählt jede Änderung; Grundlage für Abgleich
}

export interface SlotRef { container: ContainerId; index: number }
```

Begründungen:
- **Platz statt Gewicht.** Plätze sind sichtbar und zählbar; Gewicht ist eine unsichtbare Rechnung und für Grundschulkinder schwer vorherzusehen. `pouch` deckt den heutigen Zählbeutel ab: Klötzchenland zieht ohne Regeländerung um, und kleine Kinder erleben nie „voll“.
- **`state` statt Unterarten.** Wenige Welten brauchen Zustände; ohne `state` bleibt der Stapel ein Zahlenpaar und der Spielstand klein.
- **Reines JSON, keine Klassen.** Wie Spielstände der Brettspiele: speicherbar, vergleichbar, über `WorldModule.snapshot` verschickbar.

### 2.3 Leiste, Aktionen, Eingaben, Modi

```ts
/** Zwei Arten von Plätzen (wie in Factorio): echt = dort liegt der Stapel; virtuell = Verweis oder Knopf. */
export type SlotKind = 'real' | 'virtual';

export type HotbarSlot =
  | { kind: 'real'; ref: SlotRef }            // zeigt genau diesen Platz eines Behälters
  | { kind: 'item'; item: ItemId }            // virtuell: Abkürzung auf eine Art; Anzahl = Summe aus `counts`
  | { kind: 'action'; action: ActionId }      // virtuell: Knopf (Bauwerk, Befehl, Zauber, Werkzeug ohne Verbrauch)
  | null;

export interface Hotbar {
  id: string;
  label: string;                               // Vorleser: 'Blockauswahl'
  slots: HotbarSlot[];                         // 1..9
  counts?: readonly ContainerId[];             // Behälter, aus denen 'item'-Plätze zählen und verbrauchen
  editable: boolean;                           // darf das Kind Plätze selbst belegen?
}

export interface ActionDef {
  id: ActionId;
  label: string;                               // 'Beutel', 'Setzen', 'Sammeln gehen'
  verb: string;                                // Tastenleiste, höchstens 12 Zeichen
  icon: HudIcon;
  group: 'use' | 'build' | 'command' | 'inventory' | 'view' | 'social' | 'menu';
  /** Reicht die Aktion als `WorldInput`-Feld durch statt als Ereignis (halten möglich). */
  worldInput?: 'primary' | 'secondary' | 'jump' | 'sprint';
  hold?: boolean;                              // wirkt, solange gehalten (Schürfen)
  danger?: boolean;                            // fragt über askConfirm nach
}

export type InputDevice = 'keyboard' | 'mouse' | 'touch' | 'gamepad' | 'xr-controller' | 'xr-hand';

export interface InputBinding {
  action: ActionId;
  device: InputDevice;
  /** 'key:KeyB' · 'mouse:left' · 'wheel:up' · 'pad:rt' · 'xr:right-trigger' · 'hand:pinch-right' · 'touch:slot-2' */
  input: string;
  gesture?: 'press' | 'hold' | 'double';       // Standard 'press'
  modes?: readonly string[];                   // nur in diesen Modi; sonst überall
}

export interface HudMode {
  id: string;                                  // 'laufen', 'bauen', 'befehlen'
  label: string;
  hotbar?: string;                             // welche Leiste unten liegt
  commandCard?: string;                        // welche Befehlskarte rechts liegt
  touchActions: readonly ActionId[];           // Daumenknöpfe, höchstens MAX_TOUCH_ACTIONS (3)
  pointer: 'locked' | 'free';                  // Mausfang (Ego) oder freier Zeiger (Bauen, Strategie)
  crosshair: 'none' | 'dot' | 'target';
  dpad: 'move' | 'hud';                        // Steuerkreuz bewegt die Figur oder bedient das HUD
}
```

Begründungen:
- **Eine Aktions-Tabelle.** Jede Bedienung ist eine `ActionDef`; Tasten, Knöpfe und VR-Gesten sind nur Bindungen darauf. Die Tastenleiste und alle Hinweise („Drücke B“) entstehen aus der Tabelle und der zuletzt benutzten Eingabe (`data-input-mode`), nie als fester Text in der Welt.
- **`worldInput` als Brücke.** `WorldInputManager` bleibt die einzige Quelle für Bewegung und gehaltene Tasten. Das HUD verbraucht nur diskrete Aktionen (über `useInputIntent`) und meldet Daumenknöpfe über `setTouchButton`.
- **Modi tauschen Leisten.** Ein Modus ändert, was unten liegt und was die drei Daumenknöpfe tun, nicht die Lage der Knöpfe. Das Kind lernt die Plätze einmal.

### 2.4 Spezifikation und Layout

```ts
export type HudForm = 'phone-portrait' | 'phone-landscape' | 'desktop' | 'tv' | 'xr';
export type HudAnchor = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
export type HudWidgetKind =
  | 'hotbar' | 'status' | 'feed' | 'minimap' | 'selection' | 'commandCard' | 'crosshair'
  | 'touchMove' | 'touchLook' | 'touchActions' | 'bagButton' | 'modeButton' | 'menuButton' | 'goal';

export interface HudPlacement {
  widget: HudWidgetKind;
  anchor: HudAnchor;
  /** Versatz vom Anker als Anteil der kürzeren Bildschirmkante (0..0,5), zusätzlich zum Sicherheitsrand. */
  dx: number;
  dy: number;
  scale?: number;                              // 0,8..1,4; Ziele bleiben trotzdem >= 44 px
  hidden?: boolean;
}

export interface HudLayout { form: HudForm; places: readonly HudPlacement[] }

/** VR: Tafeln im Raum statt Bildschirmzonen. */
export interface HudPanel3D {
  widget: HudWidgetKind | 'containerWindow';
  mount: 'diorama-edge' | 'body' | 'hand';     // Tischkante des Dioramas, mitlaufend vor dem Körper, Haltehand
  distance: number;                            // m; Strahl 0,8–3, direkt 0,42–0,46
  below: number;                               // Grad unter der Augenlinie (10–35)
  side: number;                                // Grad seitlich (−45..45)
  slotSize: number;                            // m; ergibt mit distance mindestens 2,5°
}

export interface RecipeDef {
  id: string;
  name: string;
  needs: readonly { item: ItemId; count: number }[];
  makes: readonly { item: ItemId; count: number }[];
  seconds?: number;                            // 0/fehlt = sofort; sonst Warteschlange (H4)
  station?: string;                            // Tag eines Behälters/Bauwerks, an dem es geht
}

export interface HudSpec {
  world: string;                               // WorldInfo.id
  items: readonly ItemDef[];
  categories: readonly { id: string; label: string }[];
  containers: readonly { id: ContainerId; label: string; form: 'grid' | 'pouch'; size: number; accepts?: readonly string[]; authority: 'local' | 'host' }[];
  hotbars: readonly Hotbar[];
  recipes?: readonly RecipeDef[];
  actions: readonly ActionDef[];
  bindings: readonly InputBinding[];           // weltspezifische Zusätze zu DEFAULT_BINDINGS (Abschnitt 4)
  modes: readonly HudMode[];                   // modes[0] ist der Startmodus
  widgets: readonly HudWidgetKind[];           // welche Bausteine die Welt überhaupt benutzt
  layouts?: readonly HudLayout[];              // nur Abweichungen von DEFAULT_LAYOUTS
  panels?: readonly HudPanel3D[];              // nur Abweichungen von DEFAULT_PANELS
  /** Schnellverschieben: wohin geht ein Stapel aus welchem Behälter (Reihenfolge = Vorrang). */
  transfer: readonly { from: ContainerId | '*'; to: readonly ContainerId[] }[];
  allowDrop: boolean;                          // Ablegen in die Welt erlaubt (Standard false)
}
```

Layout ist Daten: Anker plus Anteil plus Sicherheitsrand. Dadurch gibt es **eine** Rechnung `placeWidgets(layout, width, height, safeInsets, fontScale)` (rein, getestet, wie `tableLayout` und `knsLayout`), und verschobene Knöpfe am Handy sind nur ein gespeichertes `HudLayout` des Kindes (Abschnitt 9, Frage 3).

### 2.5 Zugvorschläge (Mehrspieler)

Inventar ist Spielzustand. Niemand ändert Behälter direkt; jede Bedienung erzeugt einen Zugvorschlag (`HudIntent`), und `applyIntent` ist die einzige Funktion, die Behälter verändert. Dieselbe Funktion läuft beim Gast (Vorhersage) und bei der Raumleitung bzw. auf dem Server (Entscheidung).

```ts
export type HudIntent =
  | { type: 'move'; from: SlotRef; to: SlotRef; count?: number }       // count fehlt = ganzer Stapel; tauscht bei fremder Art
  | { type: 'quick'; from: SlotRef; count?: number }                   // Schnellverschieben nach HudSpec.transfer
  | { type: 'take'; from: ContainerId; item: ItemId; count: number }   // aus einem Zählbeutel nach Art
  | { type: 'drop'; from: SlotRef; count: number }                     // nur bei allowDrop
  | { type: 'craft'; recipe: string; times: number; from: readonly ContainerId[]; to: ContainerId }
  | { type: 'cancelCraft'; job: number }
  | { type: 'sort'; container: ContainerId }
  | { type: 'consume'; from: readonly ContainerId[]; item: ItemId; count: number; reason: string }  // stellt die Welt, nie die Oberfläche
  | { type: 'grant'; to: readonly ContainerId[]; stacks: readonly ItemStack[]; reason: string };    // ebenso (Fund, Belohnung)

export interface IntentEnvelope { seq: number; by: string; base: Readonly<Record<ContainerId, number>>; intent: HudIntent }

export type IntentRefusal = 'unknown' | 'forbidden' | 'empty' | 'full' | 'missing' | 'stale' | 'kept' | 'filter';
export type HudEvent =
  | { kind: 'moved'; item: ItemId; count: number; from: ContainerId; to: ContainerId }
  | { kind: 'crafted'; recipe: string; times: number }
  | { kind: 'gained' | 'spent' | 'dropped'; item: ItemId; count: number }
  | { kind: 'refused'; reason: IntentRefusal };
export type IntentResult =
  | { ok: true; containers: Readonly<Record<ContainerId, Container>>; events: HudEvent[] }
  | { ok: false; reason: IntentRefusal };
```

Regeln:
- **`authority: 'local'`** (eigener Beutel, eigene Leiste): Das Gerät wendet sofort an. Die Raumleitung prüft erst die Wirkung in der Welt (Block setzen, Bauwerk bauen), wie heute über `validateWorldEvent` und die serverseitige Bauprüfung (#1671). So bleibt das Umsortieren ohne Verzögerung.
- **`authority: 'host'`** (Truhe, Teamvorrat, Werkbank): Der Gast schickt den Umschlag über `WorldNetTransport.sendEvent`, zeigt die Vorhersage und nimmt sie bei Ablehnung zurück. Die Raumleitung wendet in Eingangsreihenfolge an und schickt das Ergebnis mit neuem `rev`. Bei `base`-Stand älter als der aktuelle prüft sie neu; passt es nicht mehr, kommt `stale`.
- `consume` und `grant` darf nur die Weltlogik erzeugen (in `step`), nie ein Client über das Netz; `validateIntentFromPeer` (neu, H4) lehnt sie ab.
- Doppelte Umschläge (gleiche `by` und `seq`) wirken einmal. Zählt gegen `WorldMessageBudget`.
- **„In der Hand“ ist kein Zustand.** Ein aufgenommener Stapel ist nur eine Auswahl der Oberfläche (`SlotRef` plus Menge); verschoben wird erst beim Ablegen in einem Schritt. Schließt das Fenster, ist nichts unterwegs und nichts verloren.
- Quests: Die Welt übersetzt ausgewählte `HudEvent`s in ihre Welt-Ereignisse (Klötzchenland heute `mined`, `placed`, `crafted`); `packages/hud` kennt `packages/quests` nicht.

### 2.6 Reine Funktionen (`@brett-und-blatt/hud/light`, neu)

| Funktion | Regel |
|---|---|
| `createContainer(def, owner)` | Leerer Behälter aus der Spezifikation. |
| `countOf(containers, item)` · `freeSpaceFor(container, defs, item)` | Summe über Behälter; wie viele Stück noch passen (`pouch`: unbegrenzt bis 9999). |
| `addStacks(containers, defs, stacks)` | Füllt zuerst angebrochene Stapel derselben Art (kleinster Index zuerst), dann leere Plätze; gibt den Rest zurück, der nicht passt. Verändert nichts, wenn `all: true` und ein Rest bliebe. |
| `removeItems(containers, item, count)` | Nimmt vom letzten Platz zuerst (hält die Leiste vorn stabil); `null`, wenn zu wenig da ist. |
| `moveStack(containers, defs, from, to, count?)` | Ziel leer: ablegen. Gleiche Art und gleicher `state`: verschmelzen bis `maxStack`, Rest bleibt. Andere Art und ganzer Stapel: tauschen. Andere Art und Teilmenge: abgelehnt (`full`). Filter `accepts` und `keep` gelten. |
| `splitStack(stack, count)` | Teilt in zwei Stapel; `count` 1..`count−1`. Hilfen `half(n) = ceil(n/2)`. |
| `mergeStacks(a, b, maxStack)` | `[verschmolzen, rest]`; nur bei gleicher Art und gleichem `state`. |
| `quickTransfer(containers, defs, spec, from, count?)` | Sucht in `spec.transfer` die erste Regel für den Quellbehälter und läuft deren Ziele in Reihenfolge durch; je Ziel wie `addStacks`. Passt nicht alles, bleibt der Rest liegen (kein Fehler, Ereignis `moved` mit der bewegten Menge). Gibt es keine Regel: abgelehnt. |
| `sortContainer(container, defs, spec)` | Verschmilzt gleiche Stapel, ordnet nach Kategorie, dann nach Reihenfolge in `spec.items`. `pouch` ist immer sortiert. |
| `canCraft(containers, from, recipe, times)` | Genug Zutaten in den genannten Behältern und (bei `station`) eine passende Station. |
| `craft(containers, defs, recipe, times, from, to)` | Alles oder nichts: nimmt Zutaten, legt das Ergebnis ab; passt es nicht, `full` und nichts ändert sich. |
| `stepCraftQueue(queue, dt)` (H4) | Zählt Sekunden herunter; fertige Aufträge erzeugen `grant`. |
| `applyIntent(containers, defs, spec, envelope)` | Einzige verändernde Funktion; gibt `IntentResult`. |
| `resolveHotbar(hotbar, containers, defs)` | Je Platz: Symbol, Anzahl, `disabled` (Anzahl 0), Vorleser-Text. |
| `bindingsFor(spec, mode, device)` · `hintFor(spec, action, device)` | Wirksame Belegung eines Modus; Hinweistext nach zuletzt benutzter Eingabe. |
| `placeWidgets(layout, w, h, safe, fontScale)` · `hudForm(w, h, input, xr)` | Rechtecke je Baustein; Wahl der Form (nutzt `knsLayout` für hoch/quer, `tv` ab 1600 px ohne feinen Zeiger). |
| `beutelToContainer` · `containerToBeutel` | Brücke für `kreislauf.ts` (H0). |

### 2.7 Testplan

`packages/hud/test/` (neu), läuft ohne DOM:
- **Einzelregeln:** je Funktion die Grenzfälle der Tabelle (voller Stapel, Tausch, Filter, `keep`, Teilmenge auf fremde Art, `pouch` gegen `grid`, `maxStack: 1`).
- **Erhaltung:** 500 zufällige Zugvorschläge mit dem Seed-Zufall der Engine; nach jedem Schritt ist die Summe je Art gleich (außer bei `craft`, `grant`, `consume`, `drop`, dort genau um die erklärte Menge), kein Platz über `maxStack`, keine Anzahl unter 1, Zustand bleibt gültiges JSON.
- **Ablehnung lässt alles gleich:** jeder abgelehnte Vorschlag gibt den identischen Zustand zurück (Vergleich über kanonisches JSON).
- **Gleichstand:** dieselbe Folge von Umschlägen ergibt bei Gast und Raumleitung denselben Zustand; doppelte und veraltete Umschläge ändern nichts.
- **Belegung:** `bindingsFor` hat je Modus und Gerät keine doppelt belegte Eingabe; `hintFor` liefert für jede Aktion einen Text.
- **Layout:** `placeWidgets` an den Prüfgrößen 390 × 844, 360 × 640, 844 × 390, 1280 × 800, 1920 × 1080 ohne Überlappung, innerhalb des Sicherheitsrands, Ziele ab 44 px; bei 200 % Schrift ebenso.
- **Klötzchenland:** `packages/worlds/kloetzchenland/test/kreislauf.test.ts` bleibt unverändert grün (H0).

### 2.8 Vertragsprüfung `hudContractChecks(spec, options?)` (neu, `@brett-und-blatt/hud/light`)

Aufruf je Welt in `test/hud.test.ts`: `for (const check of hudContractChecks(hudSpec)) it(check.name, check.run)`.

1. Kennungen gültig und eindeutig (Gegenstände, Behälter, Leisten, Aktionen, Modi, Rezepte); `world` gleich Ordnername.
2. Jeder Gegenstand hat Namen, Kategorie aus `categories`, Symbol, ganzzahliges `maxStack` ≥ 1; Texte ohne Emoji und ohne Wörter der Drucktext-Liste.
3. Rezepte nennen nur bekannte Gegenstände; kein Rezeptkreis vermehrt Dinge aus dem Nichts (Zutatenwert gegen Ergebnis über alle Kreise).
4. Jede Leiste hat 1–9 Plätze; jeder Verweis zeigt auf Vorhandenes; `transfer` nennt nur vorhandene Behälter und führt nicht im Kreis auf sich selbst.
5. Jede Aktion ist auf **jedem** Gerät erreichbar: über eine Bindung oder über einen sichtbaren Baustein (Leistenplatz, Befehlskarte, Daumenknopf, Menü). Zu jedem Kurzbefehl gibt es einen sichtbaren Knopf (Styleguide Abschnitt 5).
6. Keine doppelt belegte Eingabe je Modus und Gerät; gesperrte Eingaben bleiben frei (Esc, Start, `i`, Tab, F-Tasten, alles mit Strg/Alt/Meta).
7. Jeder Modus hat höchstens drei `touchActions`; gefährliche Aktionen (`danger`) liegen nie im Daumenbereich.
8. Layouts aller fünf Formen bestehen die Layout-Prüfung aus 2.7; VR-Tafeln liegen in 0,8–3 m (Strahl) oder 0,42–0,46 m (direkt), Plätze mindestens 2,5° groß, keine Tafel mit `mount: 'hand'` ohne Auslösegeste.
9. Erhaltung, Ablehnung und Gleichstand aus 2.7 mit den Behältern und Rezepten dieser Welt.
10. Vorleser: `resolveHotbar` liefert für jeden Platz einen nicht leeren, je Leiste eindeutigen Text.

---

## 3. Bildschirm-Zonen je Gerät

Sicherheitsrand überall: `max(12 px, env(safe-area-inset-*))`, im Konsolenrahmen zusätzlich `--kns-gutter`. Maße in px gelten bei 16 px Grundschrift; `u` = `--kns-u`.

### 3.1 Handy hoch (390 × 844, Prüfgröße auch 360 × 640)

```
+--------------------------------------+  Rand 12 px
| [Menü]  Ziel: 2/3 Holz      [Karte]  |  Kopf 48 px: menuButton, goal, minimap (72 px, antippen vergrößert)
| Ausdauer ======--                    |  status: höchstens 2 Leisten, 8 px hoch, Beschriftung 14 px daneben
|                                      |
|               Welt                   |  frei: Wischen = Umsehen
|                 +                    |  crosshair (nur Ego)
|                                      |
| Holz +2                              |  feed: links, höchstens 3 Zeilen, nimmt nie den Fokus
|                                      |
|  [1][2][3][4][5][6]        [Beutel]  |  hotbar: 6 sichtbare Plätze je 48 px, Abstand 6 px; Rest über Wischen/Beutel
|                             [Modus]  |
|  ( Stick )            (B)   (A)      |  touchMove 98 px links; touchActions: 56 px, Sprung 64 px
|   Daumen links      (C)   Daumen re. |  Daumenzone: Viertelkreis 200 px um die untere Ecke
+--------------------------------------+
```

- Alles, was oft gedrückt wird, liegt im unteren Drittel innerhalb von 200 px um eine untere Ecke. Das obere Drittel zeigt nur an (Ausnahme: Menü, Karte).
- Die Leiste liegt über den Sticks, nicht zwischen ihnen; sechs Plätze sind sichtbar, Plätze 7–9 erreicht man durch Wischen auf der Leiste.
- Behälterfenster kommen als `KnsSheet` von unten (höchstens 85 % Höhe); Sticks und Daumenknöpfe sind solange ausgeblendet.

### 3.2 Handy quer (844 × 390)

```
+------------------------------------------------------------------------------+
| [Menü] Ausdauer ====--        Ziel: 2/3 Holz                 [Karte 64 px]   |  Kopf 40 px
| Holz +2                                                                      |
|                                   +                                [Beutel]  |
|                                                                    [Modus]   |
| ( Stick )        [1][2][3][4][5][6][7][8]              ( Blick )  (B) (A)    |
|  98–112 px        hotbar: 8 × 44 px, mittig unten       Stick       (C)      |
+------------------------------------------------------------------------------+
```

- Mittelstreifen unten zwischen den Sticks: 844 − 2 × 12 − 112 − etwa 290 (Blick-Stick und Knöpfe) ≈ 420 px; das reicht für 8 Plätze je 44 px mit 6 px Abstand. Eine neunte Stelle fällt hier weg bzw. wird gewischt.
- Befehlskarte und Auswahlfeld (Strategie, Bauen) ersetzen im Modus mit `pointer: 'free'` den Blick-Stick: Karte rechts unten 3 × 2 Knöpfe je 48 px.

### 3.3 Desktop (ab 1000 px, Maus und Tastatur; Maßstab 1280 × 800, u = 8 px)

```
+----------------------------------------------------------------------------------+
| Ausdauer ======--   Wasser ====----              Ziel 2/3      [Karte 20 u]     |  status oben links, minimap oben rechts
| Holz +2                                                                          |
| Planke +4                           +                                            |
|                                                                                  |
| [Auswahl: 3 Helfer]                                              [Befehlskarte]  |  selection unten links, commandCard unten rechts (3 × 3, je 7 u)
|                  [1][2][3][4][5][6][7][8][9]   [Beutel B] [Modus C]              |  hotbar mittig unten: 9 × 7 u (56 px), Ziffer oben links im Platz
|  WASD Laufen · B Beutel · F Benutzen                                             |  Tastenleiste (höchstens 5 Einträge, aus der Aktions-Tabelle)
+----------------------------------------------------------------------------------+
```

- Behälterfenster als `KnsDialog` Größe `m` (80 u) bzw. zwei Behälter nebeneinander in Größe `l` (110 u); die Welt läuft dahinter weiter (kein Anhalten im Mehrspieler), der Mausfang wird gelöst und kommt nach dem Schließen von selbst zurück (#2211).
- Mit feinem Zeiger wächst `u` ab 1280 px nur langsam (Styleguide Abschnitt 2); Plätze bleiben damit bei 56–70 px.

### 3.4 Fernseher und Controller (1920 × 1080, u = 12 px; Steam Deck 1280 × 800)

```
+----------------------------------------------------------------------------------+
|   Rand 5 u (60 px) rundum, nichts Wichtiges außerhalb                            |
|   Ausdauer ========--                                   Ziel 2/3   [Karte 20 u]  |
|                                      +                                           |
|                                                                                  |
|            LB  [1][2][3][4][5][6][7][8][9]  RB                                   |  hotbar: 9 × 7 u (84 px); LB/RB als Zeichen an den Enden
|   A Springen · X Hecht · RT Benutzen · LT Sekundär · Start Menü                  |  Tastenleiste 6 u, immer sichtbar bei Controller
+----------------------------------------------------------------------------------+
```

- Kein Zeiger nötig: im Spiel wählen LB/RB den Platz; im Fenster trägt genau ein Platz den Fokusrahmen (`outline: 0.5u`), räumliche Navigation wie in der Konsole.
- Text mindestens 2,25 u (27 px), Anzahl im Platz 2,5 u; Minikarte und Auswahlfeld halten 1,5 u Innenabstand, damit der Fokusrahmen nie abgeschnitten wird.

### 3.5 VR (WebXR-Sitzung von `welt3d`, Meta Quest)

```
Ansicht von oben (Ego/3rd)                    Ansicht von der Seite
                                              Augenlinie ------------------------------
        [Status]   [Ziel]                          Status/Ziel: 1,6 m weit, 10° unter der Linie, je 20° seitlich
           \         /                             (nur Anzeige, folgt träge, nie mittig im Blick)
            \       /
   [Behälterfenster 1,2 m]                         Fenster: 1,2 m weit, 15–30° unter der Linie, Platz 6 cm (2,9°)
             (Kopf)                                Leiste an der Haltehand: Fächer aus bis zu 9 Plätzen,
   Haltehand: [1][2][3]… Fächer                    Platz 4 cm, 0,42–0,46 m vom Auge, Antippen mit der anderen Hand
                                              Boden -----------------------------------
Diorama (vrDiorama): Leiste, Befehlskarte und Ziel liegen als Tafeln an der vorderen Tischkante
(mount 'diorama-edge', 0,5–0,7 m weit, 30–40° geneigt, Platz 4,5 cm), wie die Bedienleiste eines Brettspiels.
```

- **Strahl** für alles zwischen 0,8 und 3 m, Ziele mindestens 2,5–3° (bei 1,2 m: 5,2–6,3 cm). **Direktes Antippen** nur bei 0,42–0,46 m, Ziele mindestens 3,2 cm mit 0,8 cm Abstand.
- **Nichts klebt am Handgelenk.** Die Handleiste erscheint nur, wenn die Haltehand angehoben und zum Gesicht gedreht ist (Rechnung wie `fanAttached`/`fanYaw` und `stepPalm` in `apps/xr`), und verschwindet beim Wegdrehen. Das Behälterfenster wird mit einer Taste (Y bzw. Menütaste links) vor den Körper gestellt, bleibt dort stehen und folgt erst, wenn man sich mehr als 1,5 m entfernt oder 60° wegdreht.
- Status und Ziel sind nie kopffest; sie folgen träge (0,3 s) am Rand des Blickfelds. Kein HUD-Element liegt näher als 0,4 m oder in der Bildmitte.
- Fadenkreuz in VR entfällt; gezielt wird mit dem Controller-Strahl, das Ziel bekommt einen Rahmen in der Welt (Baustein `TargetMarker`, Abschnitt 5).

---

## 4. Interaktionsmodell je Eingabe

### 4.1 Grundmodell (für alle Geräte gleich)

1. **Auswählen:** Ein Platz der Leiste ist gewählt (Rahmen). Benutzen wirkt mit dem gewählten Gegenstand.
2. **Verschieben in zwei Schritten:** Platz wählen (er „liegt in der Hand“: Rahmen pulsiert, Vorleser „Holz, 12 Stück, aufgenommen“), dann Zielplatz wählen. Ziehen mit Maus oder Finger ist nur eine Abkürzung für dieselben zwei Schritte.
3. **Teilen über die Mengenleiste:** Liegt ein Stapel mit mehr als einem Stück in der Hand, erscheint am Fensterrand „1 · Hälfte · Alle“ mit − und + (Stepper). Das ist auf jedem Gerät derselbe Weg; es gibt keine geheime Geste fürs Teilen.
4. **Schnellverschieben:** ein eigener Kurzbefehl je Gerät und immer ein sichtbarer Knopf „Rüberlegen“ am aufgenommenen Stapel. Wohin, bestimmt `HudSpec.transfer`.
5. **Großansicht** bleibt Plattformregel (`CardInspect`): Schweben 300 ms, Rechtsklick, `i`, langes Drücken 450 ms, Controller X. Deshalb ist Rechtsklick **nicht** „Stapel teilen“. **Ausnahme seit 28.12.2026** (Cornelius: Handhabung wie in Minecraft und Hytale): Im Beutelfenster **mit zweitem Behälter** nimmt der Rechtsklick bzw. X die Hälfte oder legt eins ab; `i` und Schweben zeigen weiter die Großansicht. Mit echten Plätzen (`ContainerWindow` `slots`, Klötzchenland mit Vorrat) gilt das im Beutel immer; die Leiste sind dort die ersten neun Plätze, der Zählbeutel bleibt der gespeicherte Bestand.
6. **Wegwerfen** gibt es nur bei `allowDrop`: der Gegenstand wird in die Welt gelegt (aufhebbar), nie gelöscht. Mit `keep` gesperrt.
7. **Abbrechen** (Esc, B, Tippen daneben) legt die Auswahl ab; es ist nichts unterwegs.

### 4.2 Tastenbelegung (`DEFAULT_BINDINGS`, neu; Welten ergänzen nur)

| Handlung | Maus + Tastatur | Touch | Gamepad | VR-Controller | VR-Hände |
|---|---|---|---|---|---|
| Laufen, Umsehen | WASD/Pfeile, Maus (Bestand) | Sticks, Wischen (Bestand) | Sticks (Bestand) | Sticks, Teleport (Bestand) | Teleport-Geste (Bestand) |
| Haupthandlung (primär: Abbauen, Bauen) | Linksklick, `F`, Enter (Bestand) | Daumenknopf A | **RT** (mit HUD; ohne HUD weiter X) | Abzug rechts | Kneifen rechts |
| Sekundär (Setzen, Kamera, Abbrechen) | Rechtsklick kurz, `R` (Bestand) | Daumenknopf B | **LT** (seit #1964 nicht mehr B) | B (seit H3) | Kneifen links |
| **Kontexttaste „Benutzen“** (Tür, Zauntor, Falltür, Kiste, Hinsetzen und Aufstehen, Tischspiel, Portal, Ort, Tier, Bewohner, Reiten; #1964) | `O` (nur Klötzchenland und Dorf; `E`, `T` für Hinsetzen und Tisch bleiben) | Knopf im Ereignisband, Daumenknopf „Benutzen“ | **LT**: genau die Handlung, die das Ereignisband anbietet („LT Tür öffnen“); sonst wie Sekundär (Setzen); Welten ohne Bauen: nur Benutzen | Knopf im Ereignisband | Knopf im Ereignisband |
| Ducken (wo die Welt es kennt: Brezelbach 3D, Rumpelpfad, Spielwiese, Bewegungslabor) | `Z` | Knopf „Ducken“ | **B** (Menü und Fenster: Zurück; keine Aktion der `HudSpec`) | – | – |
| Springen | Leertaste | Daumenknopf (64 px) | A | A | – (Teleport) |
| Schwimmen, Tauchen, Gleiten, Fliegen (#1823; keine neue Taste) | Leertaste **halten** = gleiten bzw. steigen (im Wasser antippen hüpft heraus), `S`/Pfeil runter sinkt | Sprungknopf halten, Stick zurück sinkt | A halten, Stick links zurück sinkt | A halten, Stick zurück | – (Teleport) |
| Hecht (Aktionsknopf der Bewegung, #1762/#1822) | **`X`** (Welten ohne Modus-Aktion auch `C`) | Daumenknopf „Hecht“ | X | Griff rechts (seit H3) | – |
| Platz in der Leiste wählen | `1`–`9`, **Mausrad** (neu) | Platz antippen, Leiste wischen | LB/RB (Bestand `onToolStep`) | Stick rechts hoch/runter bzw. Fächer antippen | Fächer antippen |
| Beutel öffnen/schließen | **`B`** (siehe 7.1); im Klötzchenland nur **`E`** wie in Minecraft (#2211) | Knopf „Beutel“ | **Y** (neu) | Y (links) | Handfläche zum Gesicht, Knopf „Beutel“ |
| Modus wechseln | **`C`** (neu) | Knopf „Modus“ | Steuerkreuz hoch (bei `dpad: 'hud'`) | X (links) | Knopf am Fächer |
| Radialmenü (Reaktionen) | **`G`** drücken; Wahl, Ziffer 1–8, `G` oder Esc schließt (nichts halten, Leitplanke 6; H2) | Knopf „Reaktionen“ antippen | Steuerkreuz runter (bei `dpad: 'hud'`; wo das Steuerkreuz die Figur bewegt – Brezelbach 3D, Gipfelhüpfer, Sammelfieber beim Laufen –: Y), Steuerkreuz + A wählt, B schließt | Stick links drücken + neigen | Faust öffnen (H3 klären) |
| Sprinten | Umschalt (Bestand) | – | **L3** (mit HUD; ohne HUD weiter Y, LT, RT oder L3) | – | – |
| Karte groß | **`M`** (neu; seit #1964 auch in Klötzchenland) | Karte antippen | **Select** (überall, wo es eine Minikarte gibt; auch Klötzchenland) | – (Tafel ansehen) | – |
| Menü der Welt (`WorldMenu`, G1 #1966) | Esc; im Vollbild mit Esc-Sperre (#2211) auch bei gefangener Maus, sonst nicht bei gefangener Maus und nicht 400 ms danach | Knopf „Menü“ oben links | Start (Priorität vor dem Systemmenü) | Menütaste | Menü am Fenster |
| Sprechen im Raum (Sprechtaste) | **`P`** halten (seit G1; `T` bleibt Tisch bzw. Sammelfieber „alle“) | Sprachknopf im Leuteband | – | – | – |
| Zeiger der Konsole ein/aus | – | – | **R3** (Plattform, seit H2; früher L3/Select) | – | – |
| **Im Behälterfenster** | | | | | |
| Fokus bewegen | Maus, Pfeile | – | Steuerkreuz/Stick links | Strahl | Finger |
| Aufnehmen / Ablegen | Linksklick, Enter | Antippen | A | Abzug | Antippen bzw. Kneifen |
| Menge ändern | Mausrad, `−`/`+` | Stepper antippen | LT / RT | Stick rechts links/rechts | Stepper antippen |
| Schnellverschieben | Umschalt + Klick | Doppeltippen | Y | Griff + Abzug | Knopf „Rüberlegen“ |
| Großansicht | Schweben, Rechtsklick, `i` | lange drücken | X | Strahl 1 s ruhen | Finger 1 s ruhen |
| Reiter wechseln | `[` `]`, Bild↑/↓ | Reiter antippen | LB / RB | Reiter anstrahlen | Reiter antippen |
| Suchen | Tippen ins Suchfeld | Suchfeld | Suchfeld mit A (Bildschirmtastatur) | – (Reiter genügen) | – |
| Herstellen | Rezept wählen, Enter | Rezept antippen, „Herstellen“ | A auf Rezept, A auf „Herstellen“ | Abzug | Antippen |
| Ablegen in die Welt | Knopf „Hinlegen“ (`X` gehört dem Hecht) | Knopf „Hinlegen“ | Knopf „Hinlegen“ mit A (R3 gehört seit H2 dem Zeiger) | Stapel aus dem Fenster ziehen | ebenso |
| Schließen | Esc, `B` (Klötzchenland `E`) | Tippen daneben, „Schließen“ | B | B | Fenster wegdrehen bzw. „Schließen“ |
| **Strategie (H5)** | | | | | |
| Auswählen, Rahmen | Klick, Ziehen | Tippen, Zwei-Finger-Rahmen bzw. Knopf „Alle hier“ | A, A halten = Kreis wächst | Strahl + Abzug, halten = Kreis | Kneifen |
| Befehl am Ziel | Rechtsklick lang bzw. Befehlskarte | Befehlskarte, dann Ziel antippen | X auf Ziel | Abzug auf Ziel | Kneifen auf Ziel |
| Gruppe merken / rufen | Umschalt + `1`–`5` / `1`–`5` | Gruppenknöpfe am Auswahlfeld | Steuerkreuz links/rechts | Fächerplätze | Fächerplätze |

Umgesetzt in H1/H2: `GamepadSource.ts` liest mit HUD (`GamepadLayout.hud`) RT/LT als primär/sekundär, X nur als Hecht (`actionHeld`, seit dem Abgleich mit #1822 nicht mehr zugleich primär) und Sprint nur noch auf L3; ohne HUD (Brezelbach 3D, Sammelfieber) bleibt alles beim Alten. Das Steuerkreuz bewegt die Figur nur bei `dpad: 'move'`, sonst löst es die HUD-Aktionen des Modus aus (`bindingsFor` lässt Steuerkreuz-Bindungen bei `dpad: 'move'` weg). `WorldInputManager` blättert mit dem Mausrad (`onToolStep`). „Zeiger ein/aus“ liegt seit H2 auf **R3** (`packages/ui/src/input/gamepadMapping.ts`, Styleguide 5); R3 ist für Welten reserviert (`isReservedInput`). **Klötzchenland** (H2): `R` setzt immer, Drehen der Vorlage liegt auf **`V`** (Modus „bauen“, am Controller Steuerkreuz links), Reaktionen auf **`G`** (vorher war `R` dreifach belegt), `T` bzw. Steuerkreuz rechts öffnet den Tisch, `C`/`K` bzw. Steuerkreuz hoch wechselt den Modus, `X` bzw. Gamepad-X ist der Hecht (Bewegungskern #1822; `C` hechtet dort nicht). `B` öffnet nur den Beutel und setzt nicht. **Abgleich mit #1824/#1827 (18.12.2026):** Die allgemeine Option `WorldInputManagerOptions.gamepadActionButton` (vierter Parameter von `readGamepadSnapshot`/`pollFirstGamepad`, Standard 2 = X) bleibt für Welten ohne HUD, in denen X noch `primary` ist; Klötzchenland setzt sie nicht, weil dort RT abbaut und R3 den Zeiger schaltet – der Hecht bleibt am Controller **X**. Schwimmen, Tauchen, Gleiten und Fliegen (#1823) brauchen keine eigene Taste: Sie lesen nur `jumpHeld`/`jumpPressed` und die Stickachse (`climbAxis`), damit das Aufzeichnungsformat der Läufe gleich bleibt; daher keine neuen Einträge in `DEFAULT_BINDINGS`, HudSpecs, Tastenleisten oder Daumenzonen. Der Aktionsknopf (Hecht) tut im Wasser nichts.

**Einheitliche Controller-Belegung (#1964, 19.12.2026; angelehnt an Minecraft Bedrock, damit Kinder die Tasten richtig raten):** A Springen (Menü: Bestätigen), B Ducken (Menü: Zurück; nie mehr zugleich Setzen), X Hecht, Y Beutel, LB/RB Leiste, RT Haupthandlung, LT Kontexttaste „Benutzen“ (fällt ohne Anlass auf Setzen zurück), L3 Sprint, R3 Zeiger, Start Weltmenü, Select Karte, Steuerkreuz hoch Modus, runter Reaktionen, links Drehen (nur Bauen), rechts frei. Tastatur und Maus bleiben unverändert. Umsetzung: `DEFAULT_BINDINGS` bindet `benutzen` und `secondary` beide an `pad:lt`; `bindingsFor` lässt dort die Kontexttaste gelten, sobald die Welt die Aktion `benutzen` führt (Modus mit `HudMode.noContext`, z. B. Großbauen: LT bleibt Sekundär). Am Eingabekern liest `GamepadSource` mit HUD LT als Sekundär und B nur als Ducken; bietet die Bühne gerade eine Kontexthandlung an, meldet sie das über `WorldInputManagerOptions.padContext` (`GamepadLayout.ltContext`), dann zählt LT nicht als Sekundär und `useHudPad` löst die Aktion `benutzen` aus. Die Bühne von Klötzchenland und Dorf wählt die Handlung in fester Reihenfolge (Aufstehen und Absteigen, Block im Fadenkreuz, Tier oder Bewohner, Spieltisch, Portal, Ort, Sitzplatz); das Ereignisband beschriftet sie am Controller mit der Taste („LT Tür öffnen“, „LT Hinsetzen“). Hinsetzen und Tischspiel haben am Controller keine eigene Taste mehr (Steuerkreuz links und rechts sind frei, links dreht nur noch im Bauen). Brezelbach 3D und Rumpelpfad lesen den Controller jetzt mit HUD-Belegung (`padLayout: { hud: true, dpad: 'move' }`): RT baut, LT dreht, X ist nur der Hecht. **Vertragsprüfung:** `hudContractChecks` Punkt 12 (`padCoreProblems`) lässt A, B, Y, Select und Steuerkreuz runter nur für ihre Grundaufgabe zu (`PAD_CORE`); Abweichungen stehen mit Begründung in `PAD_EXCEPTIONS` (Großbauen in Klötzchenland, Reaktionen auf Y, wo das Steuerkreuz die Figur bewegt, Befehlen im Sammelfieber). Außerdem muss Select die Karte öffnen, wo es eine Minikarte gibt, und LT „Benutzen“ sein, wo die Welt die Aktion führt. **Seite „Tasten“:** Das Weltmenü hat in jeder Welt mit `HudRoot` einen Abschnitt „Tasten am Controller“, erzeugt aus der `HudSpec` des aktuellen Modus (`padKeyRows`, `HudContextValue.spec`/`mode`); die Zeilen sind mit dem Steuerkreuz erreichbar, B schließt das Menü. `HudSpec.crouch` meldet, dass die Welt das Ducken kennt.

### 4.3 Fokus und Rückmeldung

- **Fokus:** Beim Öffnen liegt er auf dem zuletzt benutzten Platz dieses Fensters, sonst auf dem ersten belegten. Nach dem Schließen liegt er wieder auf dem Auslöser; im Spiel gibt es keinen DOM-Fokus auf der Leiste (sonst fängt sie Leertaste und Enter ab), die Leiste ist `role="group"` mit `aria-pressed` je Platz wie heute `kzl-hotbar`.
- **Eingabewechsel:** Hinweise und Tastenleiste folgen `data-input-mode`; ein Wechsel tauscht nur die Zeichen, nie die Lage der Bausteine. Die Daumenknöpfe erscheinen bei `pointer: coarse` und verschwinden, sobald ein Controller benutzt wird.
- **Ton** (nur vorhandene Klänge über `onSound`, neue nur nach Auswahl durch Cornelius): Aufnehmen und Ablegen leise (`stein-setzen`), Herstellen fertig, Ablehnung dumpf. Kein Ton beim bloßen Überfahren.
- **Haptik:** In VR die fünf Muster aus `apps/xr/src/haptics.ts` (`hover` beim Überfahren, `select` beim Aufnehmen, `move` beim Ablegen, `error` bei Ablehnung); am Gamepad dieselben Stärken über `vibrationActuator`, am Handy kein Vibrieren (stört im Unterricht). Abschaltbar wie in der Taverne.
- **Sichtbar:** Ablehnung zeigt einen Satz im Ereignisband („Der Beutel ist voll.“) und schüttelt den Platz kurz (entfällt bei `prefers-reduced-motion`); nie ein Fenster, das den Zug blockiert.
- **Ansage:** Jede erfolgreiche Handlung sagt ein kurzer Satz an (`aria-live="polite"`), höchstens einer je 500 ms.

---

## 5. Bausteine-Katalog (alle neu, `packages/hud/src/`)

CSS: Klassen der Bausteine beginnen mit `hud-` und stehen in `packages/hud/src/hud.css`; Welten behalten ihren eigenen Präfix nur für wirklich Eigenes. Farben nur `--color-*`, Maße nur `--kns-*` (mit Rückfallwerten, falls eine Welt ohne Konsolenrahmen läuft). Knöpfe tragen zusätzlich `bub-game-button`, Fenster `bub-game-panel` (Styleguide Abschnitt 15). Schauseite: neuer Abschnitt „HUD“ auf `#/bausteine`.

| Baustein | Props (Skizze) | Baut auf | Etappe |
|---|---|---|---|
| `HudRoot` | `spec`, `form`, `mode`, `children` – legt Zonen nach `placeWidgets` an, stellt `CardInspectProvider` und den Ansage-Bereich | `useViewportSize`, `knsLayout` | H1 |
| `Hotbar` | `slots: ResolvedSlot[]`, `selected`, `onSelect(index)`, `label`, `showKeys` | `KnsToolbar`-Muster, `aria-pressed` | H1 |
| `InventoryGrid` | `container`, `defs`, `columns`, `held: SlotRef \| null`, `onSlot(ref)`, `filter?` | räumliche Navigation der Konsole | H1 |
| `ContainerWindow` | `containers: ContainerId[]`, `tabs` (aus `categories`), `search`, `onIntent(intent)`, `onClose` | `KnsDialog` (quer) bzw. `KnsSheet` (hoch), `KnsSubTabs`, `KnsField`, `KnsEmpty` | H1 |
| `AmountBar` (Mengenleiste) | `max`, `value`, `onChange`, `onQuick` | `KnsStepperRow` | H1 |
| `ItemInspect` | `item: ItemDef`, `count?` → `InspectContent` (Titel, Zeilen, Werte) | `useInspectProps` aus `CardInspect`; keine eigene Lupe | H1 |
| `EventFeed` | `lines: { id; text; tone }[]`, höchstens 3 sichtbar, 4 s | Regeln von `KnsBanner`/`Notices` (nimmt nie den Fokus) | H1 |
| `StatusBars` | `bars: { id; label; value; max; tone }[]`, höchstens 3 | `role="meter"` | H1 |
| `GoalChip` | `title`, `lines: { label; have; need }[]` (Form von `GoalStatus`) | – | H1 |
| `Crosshair` / `TargetMarker` | `kind`, `active`, `label?` (Name des Ziels als Text daneben) | DOM-Punkt bzw. 3D-Rahmen | H1 / H3 |
| `TouchCluster` | `actions: ActionDef[]` (≤ 3), `onPress(action, down)`, `mirrored` | `WorldTouchControls` (Bestand) wird erweitert, nicht ersetzt | H2 |
| `RadialMenu` | `title`, `items: { id; label; icon?; disabled?; note? }[]` (4–8), `onPick`, `onClose` (offen = eingehängt) | Geometrie von `GestureWheel` (Radius ab 72 px, Ziffern; `radialLayout`), Fenster mit `aria-modal` | H2 |
| `LayoutPicker` | `value: HudPrefs`, `onChange` (klein/mittel/groß, Linkshänder) | `KnsChoiceRow`, `KnsToggleRow`; Speicher `useHudPrefs` | H2 |
| `KeyLegend` | `entries` aus `bindingsFor` (≤ 5) | Tastenleiste der Konsole | H2 |
| `HudPanel3D`, `HandBar` | `panel: HudPanel3D`, `children` als Platzliste; Text auf Canvas-Textur | `handFan.ts` (aus `apps/xr/src/hand-fan.ts` übernommene Rechnung) | H3 |
| `RecipeBook` | `recipes`, `canCraft(recipe)`, `onCraft(recipe, times)`, `queue?` | `KnsList`, `AmountBar` | H4 |
| `CommandCard` | `commands: { action; label; icon; disabled?; reason? }[]` (≤ 9, Raster 3 × 3) | `KnsIconButton` | H4 |
| `Minimap` | `points: { id; kind; x; z }[]`, `bounds`, `onExpand` | Canvas, 4 Hz; Daten aus `WorldContext.nearbyObjects` | H5 |
| `SelectionPanel` | `selected: { id; name; icon; bars? }[]`, `groups`, `onGroup` | `KnsSeatRow`-Muster | H5 |

Regeln für alle: Jeder Baustein nimmt fertige Daten und meldet Wünsche (`onIntent`, `onSelect`); keiner ändert Behälter selbst und keiner liest den Weltzustand. Gesperrte Befehle nennen den Grund im Vorleser-Text und in der Großansicht („Es fehlen 2 Holz“).

---

## 6. Genre-Profile (Beispiel-HudSpecs)

| Profil | Modi | Bausteine | Behälter und Leisten | Besonderheit |
|---|---|---|---|---|
| **Jump'n'Run** (Gipfelhüpfer) | `laufen` | `StatusBars` (keine oder Ausdauer), `GoalChip` (Sterne, Zeit), `EventFeed` | keine Behälter; keine Leiste | `dpad: 'move'`, Daumenknöpfe Sprung und Aktion; kleinstes HUD. |
| **Bauen** (Klötzchenland) | `laufen`, `bauen` | `Hotbar`, `ContainerWindow` mit `RecipeBook`, `GoalChip`, `Crosshair`, `RadialMenu` (Emotes) | `beutel` (`pouch`, lokal), Leiste aus `item`-Plätzen (virtuell, zählt aus dem Beutel) | Modus `bauen` legt den Vorlagenkatalog als zweite Leiste unter. |
| **Aufbau** (Brezelbach 3D) | `spazieren`, `bauen` | `CommandCard` (Bauwerke nach Kategorie), `StatusBars` (Sterne der Baukasse), `EventFeed`, `Minimap` (später) | kein Beutel; Leiste aus `action`-Plätzen (Bauwerke sind Knöpfe, keine Gegenstände) | `pointer: 'free'`, `crosshair: 'none'`; in VR Tafeln an der Dioramakante. |
| **Rollenspiel** (noch keine Welt) | `laufen`, `reden` | `Hotbar` (echte Plätze), `ContainerWindow` (Beutel + Ausrüstung mit `accepts`), `StatusBars`, `GoalChip`, `EventFeed`, `Minimap` | `beutel` (`grid`, 20 Plätze), `ausruestung` (`grid`, 4 Plätze, Filter), Leiste = erste Zeile des Beutels (`real`) | Auftragsgegenstände `keep`; Händler als zweiter Behälter mit Tausch gegen vorhandene Währung, nie Kauf. |
| **Fabrik** (noch keine Welt) | `laufen`, `bauen`, `leitungen` | `Hotbar` (virtuelle `item`-Plätze), `ContainerWindow` (Maschine: Eingang, Ausgang), `RecipeBook` mit Warteschlange, `CommandCard`, `Minimap` | `beutel` (`grid`), je Maschine zwei Behälter (`authority: 'host'`) | `transfer`: Beutel → Eingang der offenen Maschine, Ausgang → Beutel. |
| **Zielspiel** (noch keine Welt) | `laufen`, `zielen` | `Crosshair`/`TargetMarker`, `StatusBars` (Wasser, Farbe), `Hotbar` (2–4 Werkzeuge), `EventFeed`, `Minimap` | `werkzeuge` (`grid`, 4), Vorrat als `pouch` | Gewaltfrei (Leitplanke 5); RT benutzt, LT zielt; in VR ohne Fadenkreuz. |
| **Echtzeitstrategie** (Probe in Sammelfieber) | `befehlen`, `bauen` | `SelectionPanel`, `CommandCard`, `Minimap`, `StatusBars` (Vorrat), `EventFeed` | Teamvorrat (`pouch`, `owner: team`, `host`); keine Leiste, Kontrollgruppen 1–5 | `pointer: 'free'`, `dpad: 'hud'`; am Controller Kreisauswahl statt Rahmen. |

`WORLD_GENRES` in `packages/welt3d/src/light/types.ts` kennt heute nur vier Werte. Neue Genres (`rpg`, `factory`, `aim`, `strategy`) kommen erst mit der jeweiligen Welt dazu; die HudSpec hängt nicht am Genre.

---

## 7. Migration der vier Welten

### 7.1 Klötzchenland (H0 Kern, H1 Oberfläche)

- **H0:** `kreislauf.ts` behält seine Exporte, rechnet aber über `hud/light`: `ITEM_NAMES`/`ITEM_KEYS` werden zur `ItemDef`-Tabelle in `src/hud.ts` (neu), `RECIPES` zu `RecipeDef`, `canCraft`/`craft`/`collectDrops`/`placeFromBeutel` zu dünnen Hüllen um `applyIntent` (`craft`, `grant`, `consume`). `Beutel` bleibt als Typ der Hülle (`beutelToContainer`). Speicherformat `v: 1` wird weiter gelesen; die Zähler `gesammelt`, `gebastelt`, `gesetzt` sind Zielstatistik und bleiben im Kreislauf, nicht im Inventar.
- **H1:** `kzl-hotbar`/`kzl-slot`/`kzl-swatch`, `KreislaufPanel` (`kzl-kreis-*`), `kzl-crosshair`, `kzl-toast` und der eigene Ziffern-Handler in `WorldStage.tsx` entfallen zugunsten von `Hotbar`, `ContainerWindow` + `RecipeBook`, `Crosshair`, `EventFeed`, `GoalChip`. `onToolStep` bleibt die Quelle für LB/RB und bekommt das Mausrad.
- **Tastenkonflikt:** `B` bedeutet heute „Setzen vor der Figur“; künftig öffnet `B` den Beutel, Setzen bleibt auf Rechtsklick/`R` bzw. Daumenknopf. `K` (Vorlagenkatalog), `R` (Vorlage drehen), `T` (Tischspiel) bleiben als weltspezifische Bindungen.
- **Mehrspieler:** Der Beutel bleibt `authority: 'local'`; gesetzte Blöcke prüft weiter die Raumleitung bzw. der Server (#1671). Gemeinsame Truhen sind kein Teil von H0/H1.

### 7.2 Gipfelhüpfer (H1)

Kein Inventar. `gpf-hud`, `gpf-stats`, `gpf-stat*`, `gpf-prompt-banner`, `gpf-feedback` werden zu `GoalChip`, `StatusBars` und `EventFeed`; das Rätselfenster (`gpf-modal`, `bub-game-panel`) und die Rangliste bleiben Sache der Welt. Die HudSpec hat einen Modus, keine Leiste, `dpad: 'move'`. Zweck der Probe: Das HUD darf einer Welt ohne Inventar nichts aufzwingen.

### 7.3 Brezelbach 3D (H4)

`b3d-palette` (`b3d-cats`, `b3d-catalog-list`, `b3d-item-btn`, `b3d-item-unlock`) wird zur `CommandCard` mit Reitern aus `catalog.ts`; die 19 Bauwerke sind `ActionDef`s, keine Gegenstände. Die Sterne der Baukasse erscheinen als `StatusBars`-Wert, die Aufgabenkarte (`b3d-task-grid`) bleibt. **Tastenkonflikt:** `1`/`2`/`3` wechseln heute die Kamera; künftig wählen Ziffern Plätze der Befehlskarte, die Kamera bleibt auf `V`. `Q` (Ausrichtung drehen) kollidiert mit „drehen“ aus `WorldInputManager` nur in `third` und wird im Modus `bauen` als Bindung geführt.

### 7.4 Sammelfieber (H5, Probe)

Die Traglast (`CARRY_CAP` = 4) wird als Behälter `korb` (`grid`, 4 Plätze, nur Anzeige) geführt, der gemeinsame Vorrat als `StatusBars`-Wert. Probe für Strategie: ein Modus `befehlen`, in dem man die eigenen Bots (`b0` …) auswählt und mit zwei Befehlen schickt („Sammeln gehen“, „Zum Korb“); `SelectionPanel`, `CommandCard` und `Minimap` (Sammelstücke, Korb, Figuren aus `buildSammelContext`). Befehle sind Welt-Ereignisse der Raumleitung (Bots gehören dem Host, #1713). `sfv-hud`, `sfv-stats`, `sfv-select` entfallen.

### 7.5 Was insgesamt wegfällt

Vier eigene Kopf- und Statistikzeilen (`…-hud`, `…-stats`, `…-stat`, `…-stat-strong`, `…-stat-warn`), vier Meldungsarten (`…-toast`, `…-feedback`), eigene Tastatur-Handler für Ziffern in zwei Welten, die Leiste und das Beutelfeld von Klötzchenland, die Palette von Brezelbach 3D. Erwartung: jede `WorldStage.tsx` wird um 150–400 Zeilen kürzer; gemessen wird in H1 an Klötzchenland.

---

## 8. Etappen H0–H5

Für jede Etappe gilt vor dem Hochladen: `corepack pnpm check` grün, betroffene Welten im Welt-Rauchtest, Änderung im Browser angesehen; kein Push nach `main` ohne „deploy“.

### H0 – Kern (Größe M)

- [x] `packages/hud` angelegt (Arbeitsbereich, `exports` `./light`), in `scripts/ci-umfang.mjs` und `tests/ci-umfang.test.ts` eingetragen; `./light` ohne `react`, `three`, DOM (Test wie `welt3d-light.test.ts`).
- [x] Typen aus 2.2–2.5 und Funktionen aus 2.6 bis einschließlich `applyIntent`, `resolveHotbar`, `bindingsFor`, `hintFor`.
- [x] `hudContractChecks` (Punkte 1–7, 9, 10) und die Tests aus 2.7 (ohne Layout).
- [x] `packages/worlds/kloetzchenland/src/hud.ts` und `test/hud.test.ts`; `kreislauf.ts` rechnet über den Kern, `kreislauf.test.ts` unverändert grün; gespeicherte Beutel `v: 1` werden gelesen.
- [x] `tests/welten-repo.test.ts`: Welt mit `hud.ts` muss `hudContractChecks` ausführen.
- [x] Pass-Block `inventar` (neu) mit Abgleich wie die übrigen Pass-Blöcke; gemeinsame Item-Kennungen für weltübergreifende Gegenstände festgelegt (Entscheidung 4 in Abschnitt 9).

Umgesetzt (18.12.2026, Chronik): Abweichungen und Ergänzungen gegenüber der Spezifikation:
- **Pass-Block `inventar`:** `@brett-und-blatt/hud/light` (`pass.ts`) speichert kein Bestandsbild, sondern je Bereich und Gerät nur wachsende Zähler „bekommen/abgegeben“ (wie Hof und Brezelbach); Zusammenführen je Zähler das Maximum. Bereiche: je Welt die Welt-id, für die gemeinsamen Kennungen `SHARED_ITEMS` (holz, stein, erde, sand, schnee, laub, zweig, planken, backstein, glas, erz) der Bereich `gemeinsam`; eine Welt, die eine dieser Kennungen führt, muss sie gleich nennen (Punkt 2 von `hudContractChecks`). Gleichzeitiger Verbrauch auf zwei Geräten kann die Rohsumme unter 0 drücken; der nächste Fund gleicht das zuerst aus. Speicher im Browser unter `./store` (`brett-und-blatt:inventar`, pass-gebunden); ein Gast schreibt nichts. Ein alter Klötzchenland-Beutel wird einmal in den gerade aktiven Pass übernommen.
- **Zusätzliche Funktionen:** `applyEnvelope`/`createIntentSession` (doppelte Umschläge), `baseOf`, `transferTargets`, `inputLabel`, `isReservedInput`, `TOUCH_WIDGETS` (feste Touch-Knöpfe gelten nur mit ihrem Baustein), Standardaktionen `use`, `secondary`, `jump`, `bag`, `mode`, `radial`, `map`, `menu` mit `DEFAULT_BINDINGS`; das Menü der Welt liegt nur auf dem sichtbaren Knopf (Esc und Start gehören der Plattform).
- **Signaturen:** `addStacks`/`removeItems`/`countOf` nehmen eine Behälterliste (Reihenfolge = Vorrang), `canCraft`/`craft` zusätzlich die Stationen in Reichweite, `resolveHotbar` die Aktionen (für Knopf-Plätze), `hintFor` den Modus.
- **Punkt 3** (Rezeptkreis) ist schon aktiv: Kreise mit Produkt Ergebnis/Zutat > 1 je Kante werden abgelehnt (vorsichtig, mehrere Zutaten zählen einzeln). **Punkt 5:** Maus und Tastatur zählen als eine Bedienung; mit VR-Händen ersetzt Teleport Springen und Sprinten.
- **Klötzchenland:** Die Leiste der HudSpec hat neun Plätze (holz, planken, fachwerk, dachziegel, pflaster, backstein, glas, erde, sand); die heutige Leiste mit allen setzbaren Blöcken bleibt bis H1. Ein voller Beutel (9999 je Art) lehnt nur diesen Fund ab; fürs Ziel zählt er trotzdem.

Prüfen: `corepack pnpm exec vitest run packages/hud packages/worlds/kloetzchenland tests/welten-repo.test.ts`, `corepack pnpm check`.

### H1 – Leiste und Inventarfenster (Größe L)

- [x] `HudRoot`, `Hotbar`, `InventoryGrid`, `ContainerWindow` (Reiter, Suche), `AmountBar`, `ItemInspect` über `CardInspect`, `EventFeed`, `StatusBars`, `GoalChip`, `Crosshair`; `hud.css` mit Präfix `hud-`.
- [x] `placeWidgets` mit `DEFAULT_LAYOUTS` für Desktop und beide Handy-Formen (Grundaufstellung), Layout-Prüfung in `hudContractChecks` (Punkt 8 ohne VR).
- [x] Ziffern, Mausrad, Antippen, `B`, Umschalt-Klick, Doppeltippen; Hinweise nach `data-input-mode`.
- [x] Klötzchenland und Gipfelhüpfer umgezogen (7.1, 7.2); alte Klassen und Handler entfernt; Vorleser-Texte und Ansagen geprüft.
- [x] Schauseite `#/bausteine` zeigt den Abschnitt „HUD“.

Umgesetzt (18.12.2026, Chronik): Abweichungen und Ergänzungen gegenüber der Spezifikation:
- **Paketgrenze:** Der React-Teil liegt unter `@brett-und-blatt/hud` (Export `.`, bindet `hud.css` ein); `./light` bleibt ohne React. Die Schauseite lädt den Abschnitt „HUD“ nach (`apps/web/src/console/GalleryHud.tsx` über `lazy`).
- **`placeWidgets`** (`light/place.ts`): Anker plus Versatz als Anteil der kürzeren Kante, Sicherheitsrand mindestens 12 px, Schriftgröße des Browsers wirkt auf Textbausteine. Bei Platzmangel gibt die Leiste zuerst Plätze ab (Rest wird gewischt, mindestens 3 sichtbar), der Feed Zeilen (quer höchstens 2), danach rücken Bausteine aus (unten nach oben, sonst nach unten). Mehrere Einträge desselben Bausteins in einer Aufstellung sind Ausweichplätze. Touch-Zonen (`touchMove`, `touchActions`) werden nur mit sichtbarer Touch-Steuerung frei gehalten. Prüfgrößen `LAYOUT_PROBES` (390 × 844, 360 × 640, 844 × 390, 1280 × 800, 1920 × 1080, Fernseher mit 60 px Rand) bei 100 % und 200 % Schrift; Punkt 8 prüft zusätzlich Anker, Versatz (0 … 0,5) und Maßstab. Der Fernseher nutzt bis H2 die Desktop-Aufstellung.
- **Klötzchenland:** Die Leiste hat die neun Plätze aus `hud.ts`; die Belegung gilt je Gerät (`brett-und-blatt:kloetzchenland:leiste`, `parseLeiste`/`assignLeiste` in `inventar.ts`, kein Pass-Block). Im Beutelfenster legt Umschalt-Klick bzw. Doppeltippen oder „Auf Platz n legen“ einen Gegenstand auf den gewählten Platz; Basteln steht bis zum Rezeptbuch (H4) als Knopfreihe im Fenster. Ohne Kreislauf zeigt das Fenster den Baukasten ohne Anzahlen. Setzen und Abbauen als Knöpfe nur noch mit Maus (`kzl-nur-maus`), auf dem Handy über die Daumenknöpfe. Meldungen, Emote-Ausrufe und Hinweise (Tisch, Wasser, Vorlage) laufen über `EventFeed`; der Tisch-Hinweis trägt die Knöpfe „Spielen“ und „Online mit Freunden“ (Taste `T` bleibt). `WorldStage.tsx` ist dadurch nicht kürzer geworden (+289/−278 Zeilen), weil Fenster, Feed-Anlässe und Leistenbelegung neu dazukommen; die Ersparnis liegt im CSS (netto −137 Zeilen).
- **Gipfelhüpfer:** `GoalChip` (Ziel, Zeit), `StatusBars` (Sterne), `EventFeed` (Rätseltor mit Knopf „Rätsel lösen“, Physik-Hinweis, gefundene Sterne). Der eigene Neustart auf `R` entfällt (R gehört dem Reaktionsrad); „Neu starten“ bleibt als Knopf. Kopfzeile heißt jetzt `gpf-kopf`.
- **Mausrad:** `WorldInputManager` blättert mit dem Rad über `onToolStep` (eine Raste = ein Platz, höchstens alle 90 ms, nur wenn die Welt `onToolStep` nutzt).
- **Welt-Rauchtest:** Klötzchenland hinterlegt vor dem Setzen einen alten Beutel (`v: 1`) und lädt neu; das prüft zugleich die Übernahme ins Inventarbuch (H0). Selektor der Leiste jetzt `[data-hud-slot]`.
- **Offen für H2:** Die Daumenknöpfe von `welt3d` liegen über dem Blick-Stick; der Knopf „Reaktionen“ der Web-App liegt außerhalb des HUD und kann im Querformat den Feed berühren; `R` ist in Klötzchenland dreifach belegt (Setzen, Reaktionen, Drehen im Modus Bauen).

Prüfen: `corepack pnpm check`, `corepack pnpm build`, `node scripts/welt-rauchtest.mjs kloetzchenland gipfelhuepfer` (Desktop und Handy, `PERF_BUDGET`), `node scripts/konsole-gesamtprobe.mjs` (Schauseite: Breite, Ziele ab 44 px, Namen, Fokus).

### H2 – Handy und Controller (Größe L)

- [x] `TouchCluster` (Erweiterung von `WorldTouchControls`), `RadialMenu`, `LayoutPicker` (Größe, Linkshänder), `KeyLegend`.
- [x] `GamepadSource.ts`: RT/LT, `dpad`-Schalter; Fenster vollständig mit Steuerkreuz und A bedienbar (Fokus, LB/RB Reiter, LT/RT Menge, Y Schnellverschieben, X Großansicht, B schließen).
- [x] `DEFAULT_LAYOUTS` für `tv`; Daumenzonen-Regeln (200 px, höchstens 3 Knöpfe) in der Layout-Prüfung.
- [x] Gewählte Layout-Einstellung je Gerät gespeichert (lokal, kein Pass-Block).
- [x] Befunde aus H1 behoben: Daumenknöpfe über dem Blick-Stick, Reaktionsknopf der Web-App außerhalb des HUD, `R` dreifach belegt.

Umgesetzt (18.12.2026, Chronik): Abweichungen und Ergänzungen gegenüber der Spezifikation:
- **Leichter Teil:** `light/prefs.ts` (`HudPrefs`, Schlüssel `brett-und-blatt:hud-layout`, `parseHudPrefs`, Faktor klein 0,85 / mittel 1 / groß 1,2), `light/radial.ts` (`radialLayout`), in `place.ts` `thumbCluster` (erster Knopf 64 px in der Ecke, zweiter daneben, dritter darüber), `mirrorLayout`, `thumbProblems`, `HUD_TV_SAFE` (60 px), `THUMB_RADIUS` (200), `THUMB_MAX_BUTTONS` (3); in `actions.ts` `PAD_INPUTS`, `legendEntries` (höchstens 5), `inputShortLabel` (Steuerkreuz als Pfeil), `isDpadInput`, `ActionDef.prompt` (Knopf im Ereignisband zählt als sichtbar). Neue Bausteine `radialButton` und `keyLegend`. Die Größe wirkt nur auf Sticks und Daumenknöpfe; Leiste, Knöpfe und Text folgen weiter der Schriftgröße.
- **Aufstellungen:** `tv` mit eigenem Rand 60 px (Form `tv` ab 1600 px Breite ohne feinen Zeiger, also mit Controller), LB/RB an den Enden der Leiste. Handy hoch: kein Blick-Stick, Umsehen durch Wischen auf der freien Fläche (`WorldTouchControls.swipeLook`), Beutel, Modus und Reaktionen als Säule am rechten Rand. Handy quer: Blick-Stick links neben der Daumengruppe, bei niedriger Bühne (Kopfzeilen über der Welt) weiter zur Mitte; Reaktionen, Modus und Beutel als Reihe oben rechts (außerhalb der Daumenzone); das Band ist quer höchstens 240 px breit. Neue Prüfgröße 844 × 300 (so viel bleibt in der Web-App unter den Kopfzeilen), dort bis 150 % Schrift. Sticks weichen nicht mehr aus, sondern nehmen ihren nächsten Ausweichplatz oder entfallen (dann Wischen). Punkt 8 von `hudContractChecks` prüft alle Größen und Linkshänder bei 100 % und 200 % Schrift und an den Touch-Prüfgrößen die Daumenzone (jeder Daumenknopf und der Bewegen-Stick innerhalb von 200 px um ihre Ecke, dort höchstens drei Knöpfe einschließlich Beutel, Modus, Menü, Reaktionen).
- **Touch-Steuerung:** `HudRoot.onPlaced` meldet der Welt die Zonen; `WorldTouchControls` (welt3d) nimmt `zones`, `cluster` (`TouchCluster`), `mirrored`, `stickSize` und `swipeLook`. Die Daumenknöpfe zeigen nur das Symbol (Name im Vorleser-Text und `title`), weil „Abbauen“ in 56 px nicht lesbar passt.
- **Controller in der Welt:** `useHudPad` liest die HUD-Tasten des Modus (Y Beutel, Steuerkreuz bei `dpad: 'hud'`) und hält, solange kein Fenster offen ist, die Absichten der Plattform von der Seite fern: Vorher verließ B die Welt (`history.back`), LB/RB wechselten die Reiter der Konsole, A drückte Knöpfe hinter der Bühne. Start bleibt der Schnellzugriff. `WorldInputManager.setSuspended` hält die Figur an, solange ein Fenster offen ist; eine beim Schließen noch gehaltene Taste zählt nicht als neuer Druck. Brezelbach 3D hat seit H4, Sammelfieber seit H5 dieselbe Belegung (Sammelfieber: LB wechselt den Modus, im Befehlen gehört das Steuerkreuz den Befehlen).
- **Fenster mit dem Controller:** Fokus startet auf dem zuletzt benutzten Platz (sonst dem ersten belegten), LB/RB Reiter, LT/RT Menge in der Hand, Y Schnellverschieben (aufgenommener oder fokussierter Stapel), X Großansicht und B Schließen über die Plattform; Tastenzeile unten im Fenster. Am Fernseher und mit Controller deutlicher Fokusring.
- **Zeiger ein/aus auf R3** (Entscheidung 7): `packages/ui/src/input/gamepadMapping.ts`, Styleguide 5, `docs/steam-deck.md`, `konsole-eignung.md`; R3 ist für Welten reserviert.
- **Reaktionen:** Welten mit `WorldInfo.hud` bekommen die Reaktionen als `reactionChoices` und melden die Wahl mit `onReactionPick`; die Web-App blendet ihren Knopf „Reaktionen“ (`apps/web/src/console/welten/WorldReactions.tsx`, jetzt mit `useReactionChoices`) dort aus. In Klötzchenland: `G`, Steuerkreuz runter oder Knopf; in Gipfelhüpfer: `G`, Y oder Knopf (Steuerkreuz bewegt dort die Figur).
- **Klötzchenland:** `R` setzt immer, Drehen auf `V` (Modus „bauen“, Steuerkreuz links, Knopf im Ereignisband statt in der Kopfzeile), Tisch auf `T`/Steuerkreuz rechts, Modus `C`/`K`/Steuerkreuz hoch, Einstellungen (Knopf „Menü“) mit `LayoutPicker`. Die Tastenleiste der Plattform weicht in Welten der des HUD.
- **Abgleich mit dem Bewegungskern (#1822):** Hecht, Wandsprung, Kantengreifen und Leitern bleiben unverändert. Der Hecht ist die Standardaktion `hecht` (`worldInput: 'action'`, `X`, Daumenknopf „Hecht“, Gamepad X); Benutzen liegt am Controller deshalb nur auf RT (X ist keine Zweitbelegung mehr), `B` ist in Klötzchenland nur Beutel. Daumenknöpfe Klötzchenland: „laufen“ Sprung, Hecht, Abbauen; „bauen“ Sprung, Setzen, Abbauen (Drehen über `V`, Steuerkreuz links oder das Ereignisband). Gipfelhüpfer: Sprung, Hecht, Aktion (Kamera über die Kopfzeile, `V`/`R` oder LT). Punkt 5 von `hudContractChecks` lässt den Hecht in VR aus, bis die WebXR-Eingabe einen Aktionsknopf hat (H3).
- **Proben:** `scripts/controller-probe.mjs` spielt Klötzchenland nur mit dem Controller (Beutel, Reiter, Menge, Schnellverschieben, Radialmenü, B/LB/RB ohne Fenster); `scripts/konsole-gesamtprobe.mjs` prüft das HUD von Klötzchenland in vier Größen mit Controller und Finger (Ziele, Namen, Fokus im Beutel); `scripts/welt-rauchtest.mjs` prüft in HUD-Welten, dass nichts vom HUD über Sticks und Daumenknöpfen liegt, hoch, quer und als Linkshänder in „groß“. Die Proben starten Chromium jetzt mit Software-WebGL.
- **Offen für später:** Bei 844 × 300 und 200 % Schrift passen Ziel, Band und Leiste nicht zugleich (dann hilft Vollbild); die Kopfzeilen über der Welt bleiben bis zu einer eigenen Etappe. Mit dem Controller erreicht man die Kopfzeile der Welt (Kamera, Raum) nur über den Zeiger (R3) oder Start. Freies Verschieben der Knöpfe bleibt nach Entscheidung 3 für später.

Prüfen: `corepack pnpm check`, `node scripts/welt-rauchtest.mjs`, `node scripts/controller-probe.mjs` und `node scripts/konsole-gesamtprobe.mjs` (um die Welten-HUD-Fälle erweitert, neu), Bilder in 390 × 844, 844 × 390, 1280 × 800, 1920 × 1080.

### H3 – VR (Größe L)

- [x] `packages/hud/src/xr/`: `HudPanel3D`, `HandBar`, `TargetMarker`; `handFan.ts` als reine Rechnung (aus `apps/xr/src/hand-fan.ts` übernommen, dort wiederverwendet statt kopiert, siehe Frage 6).
- [x] `DEFAULT_PANELS` für Ego/3rd und `vrDiorama`; VR-Teil der Layout-Prüfung (Abstände, Winkelgrößen, Auslösegeste).
- [x] Strahl und direktes Antippen, Haptik wie `apps/xr/src/haptics.ts`; kein kopffestes Element.
- [x] HUD-Anteil je Auge höchstens 8 Zeichenaufrufe und 2 000 Dreiecke; Welt bleibt in `PERF_BUDGET`.

Prüfen: `corepack pnpm check`, `corepack pnpm exec vitest run packages/hud tests/xr-faecher.test.ts tests/xr-leistung.test.ts`, Messung im Quest-Nachbau. Dafür gibt es heute nur `RAUCHTEST_CHROMIUM=/usr/bin/chromium node apps/xr/test/leistung.mjs` für die Taverne; für Welten entsteht in H3 eine entsprechende Messung (neu, als Erweiterung von `scripts/welt-rauchtest.mjs` oder eigenes Skript). Geräteprüfung auf der Quest 3 durch Cornelius.

Umgesetzt (18.12.2026, Chronik): Abweichungen und Ergänzungen gegenüber der Spezifikation:
- **Leichter Teil:** `light/panels.ts` (`DEFAULT_PANELS`, `panelsFor`, `panelProblems`, `xrPanelProblems`, `panelPose`, `needsFollow`, `xrHudDrawEstimate`, Grenzwerte `XR_*`), `light/handFan.ts` (`fanAttached`/`fanYaw` aus `apps/xr/src/hand-fan.ts`, dort nur noch weitergereicht; dazu `fanSlots`, `palmNormal`, `facingDot`, `stepPalmGesture` mit lockereren Schwellen als das Handgelenk-Menü der Taverne: 0,55/0,3, 250 ms), `light/haptics.ts` (die fünf Muster der Taverne, `apps/xr/src/haptics.ts` liest sie von hier). `HudPanel3D` hat neu `gap`, `view`, `trigger` (`always`/`palm`/`button`, Pflicht an der Hand) und `tilt`. Punkt 8 von `hudContractChecks` prüft für `ego` und `diorama` Abstände, Winkelgrößen, Lage unter der Augenlinie, Abstand der Ziele, Auslösegeste und die geschätzten Zeichenaufrufe.
- **Zeichnen (`@brett-und-blatt/hud/xr`, three und R3F, keine neue Fremdbibliothek):** Tafeln als Canvas-Textur (`surface.ts`, 1400 px/m, höchstens 1024 px), `HudPanel3D`, `InfoPanel3D`, `WindowPanel3D`, `HandBar` (Fächer und drei Knöpfe Beutel/Modus/Reaktionen als eine Geometrie mit einem Atlas), `TargetMarker` (Kantenrahmen und Name), `XrHud` als Hülle mit Strahlen. `XrPointerHub` legt Strahlen aus `frame.getPose` je Bild selbst an (die `connected`-Ereignisse von three kommen vor dem Nachladen der Hülle), Abzug wählt, Antippen mit der Fingerspitze (1,5 cm, erneut ab 3,5 cm), Haptik beim Überfahren und Wählen. Ein vom HUD gefangener rechter Abzug wirkt nicht in der Welt (`WorldInputManager.setXrCapture`).
- **Aufstellung:** Die Dioramakante liegt 0,8 m statt 0,5–0,7 m vom Auge, damit sie im Strahlbereich bleibt. Das Behälterfenster steht 15° (statt 20°) unter der Linie, damit es den Fächer an der Kante nicht verdeckt. Ziel, Status und Ereignisband teilen sich eine Tafel, Beutel und Reaktionen die Fenster-Tafel. Im Diorama liegt der Fächer an der Tischkante, solange die Hand unten ist, und springt mit der Handflächen-Geste an die Hand (wie der Kartenfächer der Taverne).
- **Eingabe:** Sekundär liegt in VR auf B, der Hecht auf dem rechten Griff (`WorldInputManager` mit `padLayout.hud`; `inputMath` kennt `xr.actionHeld`). Punkt 5 lässt den Hecht nur noch für VR-Hände aus. Y Beutel, X Modus, Stick links drücken Reaktionen, Stick rechts hoch/runter Platz.
- **Welten:** `WorldVrButton`, `WorldVrBridge` und `enterWorldVr` neu in `welt3d` (`src/xr/WorldVr.tsx`); Klötzchenland (Ansicht `diorama`, mit Ego-Komfort `ego`; Beutel wählt in den gewählten Platz, Zielrahmen statt Markierung) und Gipfelhüpfer (Ziel, Sterne, Ereignisband, Reaktionen; reicht jetzt die XR-Sitzung an `manager.sample` weiter). Die Hülle wird erst in der VR-Sitzung nachgeladen.
- **Messung:** `node scripts/welt-vr-messung.mjs [ids] [--json <Datei>] [--bilder <Ordner>]` (nach `corepack pnpm build`, Quest-3-Nachbau IWER): betritt VR, prüft Fächer an der Hand und an der Kante, Beutel per Y, Strahlwahl in den Platz, Reaktionen; HUD je Auge (alle Objekte unter `userData.hud = 'root'`) und Welt je Auge gegen `XR_HUD_BUDGET` bzw. `PERF_BUDGET`. Stand: Klötzchenland HUD 4–5 Aufrufe / 26–28 Dreiecke, Welt 56–58 / 32 310; Gipfelhüpfer HUD 3–4 / 2–4, Welt 6–8 / 904.
- **Offen:** Das Rätselfenster von Gipfelhüpfer ist in VR nicht zu sehen (DOM); Gipfelhüpfer wirkt im Diorama sehr groß (Bestand des Dioramas); der Zielrahmen erscheint in der Messung nicht (kein Ziel im Strahl), geschätzt 7 Aufrufe mit Rahmen. Handgesten (Faust für Reaktionen) bleiben offen.

### H4 – Bauen und Herstellen (Größe L)

- [x] `RecipeBook` mit Warteschlange (`stepCraftQueue`, `cancelCraft`), `CommandCard`, Stationen (`RecipeDef.station`).
- [x] Behälter mit `authority: 'host'`: Umschläge über `WorldNetTransport`, Vorhersage und Rücknahme, `validateIntentFromPeer`, Zählung im `WorldMessageBudget`; Gleichstand-Test mit zwei Teilnehmern.
- [x] Brezelbach 3D umgezogen (7.3); Klötzchenland-Basteln über `RecipeBook`.
- [x] Rezeptkreis-Prüfung (Punkt 3 von `hudContractChecks`) aktiv.

Prüfen: `corepack pnpm check`, `node scripts/welt-rauchtest.mjs brezelbach-3d kloetzchenland`, `node scripts/welt-net-probe.mjs` (zwei Geräte, Nachzügler bekommt Behälter im Snapshot).

Umgesetzt (18.12.2026, Chronik): Abweichungen und Ergänzungen gegenüber der Spezifikation:
- **Warteschlange (`light/recipes.ts`, `light/intents.ts`):** `CraftJob`/`CraftQueue` mit `createCraftQueue`, `enqueueCraft`, `stepCraftQueue(queue, dt, recipes)` (braucht die Rezepte für die Ergebnisse), `removeCraftJob`, `craftEta`, `takeIngredients`; höchstens `MAX_CRAFT_JOBS` = 8 Aufträge, `seconds` höchstens `MAX_RECIPE_SECONDS` = 120. `craft` mit `seconds` nimmt die Zutaten sofort und reiht ein (nur mit `ApplyOptions.queue`, sonst `forbidden`; volle Schlange `full`), neue Absicht `cancelCraft { job }` gibt die Zutaten zurück (nur der eigene Auftrag), Ereignisse `queued` und `cancelled`. Die Weltlogik ruft `runCraftQueue(containers, defs, spec, queue, dt)`; fertige Aufträge kommen als `grant` vom Absender `WORLD_SENDER` (`welt`). Passt das Ergebnis nicht, bleibt der Auftrag vorn stehen („wartet auf Platz“), es geht nichts verloren.
- **Gemeinsame Behälter (`light/shared.ts`, neu):** Der Gast schickt `PeerIntent { env, carry }`: Weil sein Beutel lokal ist, reist Mitgebrachtes als `carry` (höchstens 4 Stapel) mit; die Raumleitung legt dafür vorübergehend eine „Hand“ unter der Kennung des lokalen Behälters an, wendet `applyIntent` an und gibt Rest bzw. Genommenes als `give` im Bescheid zurück. Bescheide je Absender als Liste (höchstens 16), doppelte Nummern wirken nie zweimal; `SharedSync { state, ack }` geht an alle. `validateIntentFromPeer(spec, msg, sender)` prüft Form, Absender, Nummer, bekannte Behälter, dass ein gemeinsamer Behälter beteiligt ist, und lehnt `consume`/`grant` (und `drop` ohne `allowDrop`) ab; Herstellen an einer gemeinsamen Werkbank nur aus und in gemeinsame Behälter. Die Ratenbremse ist die Schnittstelle `IntentBudget` (der leichte Teil bleibt ohne `welt3d`; `WorldMessageBudget` erfüllt sie); lehnt sie ab, heißt der Bescheid `busy` (neue `IntentRefusal`) und die Nummer bleibt frei, damit die Wiederholung (`resendShared`, nach 1,5 s; höchstens 16 offene Umschläge) wirkt. Gast: `createSharedClient`, `preparePeerIntent`, `submitShared` (prüft vor dem Senden selbst), `predictShared` (bestätigt + offen), `receiveShared`, `receiveGive`; Raumleitung: `createSharedState`, `hostReceive`, `hostOwnIntent`, `runSharedQueue`, `isValidSharedState`.
- **HudSpec und Aufstellung:** `stations` und `commandCards` (`CommandCardDef`, Seiten mit höchstens `MAX_CARD_COMMANDS` = 9 Befehlen), ein Modus nennt seine Karte; `placeWidgets` misst die Karte aus Befehlen der vollsten Seite und Seitenzahl (`commandCardSize`, `HudRoot` reicht beides durch). Eine Welt darf je Form eine eigene Aufstellung führen (Brezelbach 3D für Handy hoch und quer).
- **`hudContractChecks`:** Punkt 3 (Rezeptkreis) war schon seit H0 aktiv; neu prüft er bekannte Stationen und `seconds` 0–120. Punkt 4 prüft Karten (1–9 bekannte, eindeutige Befehle je Seite, Karte des Modus vorhanden, Baustein `commandCard` vorhanden), Punkt 5 zählt die Befehlskarte wie die Leiste auf jedem Gerät, Punkt 9 würfelt Warteschlange und Abbrechen mit und spielt zusätzlich `sharedConvergence` (zwei Gäste, verzögerte und doppelte Zustellung, am Ende gleiche Vorhersage wie bei der Raumleitung, Summen erhalten).
- **Bausteine:** `RecipeBook` (`KnsList`, `AmountBar`, `KnsButton`; Grund „Es fehlen …“ bzw. „Nur an der Station …“, das gewählte Rezept steht unten im Fenster fest, Warteschlange mit Fortschritt und „Abbrechen“) und `CommandCard` (`KnsIconButton`, Seiten mit ‹ ›). Die Knöpfe der Karte tragen nur Symbole; den Namen nennen Vorleser, Hinweis und Großansicht, die Welt nennt den gewählten Befehl im Ereignisband. Beide stehen auf der Schauseite `#/bausteine` (HUD).
- **Brezelbach 3D (`src/hud.ts`):** wie 7.3. Die Werkzeuge (drehen, versetzen, abreißen) sowie „Ausrichtung drehen“ und „Ansicht wechseln“ stehen auf einer eigenen Werkzeug-Seite der Karte, damit sie auch am Handy sichtbar sind; LB/RB und Mausrad schieben die Auswahl über alle Bauwerke und Werkzeuge, die Seite blättert mit. Kosten stehen als Zusatz am Befehl, gesperrt wird nicht (das Bauen nennt den Grund). Die Kopfzeile mit Ansichten, Optionen und Raum bleibt; Bildrate, Zeichenaufrufe und Clip stehen nicht mehr darin (weiter in `__worldContext`). Handy hoch: Karte oben rechts, der Lieferlauf rückt nach links; Handy quer: Karte unten in der Mitte und kein Blick-Stick (Umsehen durch Wischen), weil 300 px Bühne sonst nicht reichen. `E` baut weiter vor der Figur.
- **Klötzchenland:** Rezeptbuch statt Knopfreihe; die Gemeinsame Kiste (`src/kiste.ts`, 12 Plätze) gibt es nur im Raum und mit Kreislauf. Die Raumleitung speichert sie auf ihrem Gerät und bremst je Gast mit `WorldMessageBudget` (8/s, Spitze 12); ein neuer Host übernimmt den zuletzt bestätigten Stand und wendet eigene offene Umschläge selbst an. Allein legt Umschalt-Klick wie bisher auf den Leistenplatz, im Raum geht er an die Kiste.
- **Proben:** `welt-net-probe.mjs` Szenario 6 (`--nur kiste`: Gast legt per Umschalt-Klick in die Kiste, Raumleitung und Nachzügler sehen denselben Stand), `controller-probe.mjs` Teil 7 (LB/RB auf der Befehlskarte, B bleibt in der Welt), `welt-rauchtest.mjs` blättert für das Fass zur Seite Deko.
- **Offen:** Noch keine Welt nutzt Stationen oder Rezepte mit Herstellungszeit (nur Tests und Schauseite). In VR fehlen Rezeptbuch, Kiste und Befehlskarte (Klötzchenland zeigt in VR nur den Beutel, Brezelbach 3D hat keinen VR-HUD). Im Rückfall über den Server gilt für Kisten-Ereignisse zusätzlich dessen Grenze von 10 Ereignissen je Sekunde.

### H5 – Strategie und Kampf (Größe L)

- [x] `SelectionPanel`, `Minimap`, Kontrollgruppen, Rahmen- und Kreisauswahl, Befehle am Ziel; `TargetMarker` mit Zielname.
- [x] Probe in Sammelfieber (7.4): Bots auswählen und schicken – auf Tastatur und Maus, Finger und Controller (VR siehe „Offen“).
- [x] Genre-Profile aus Abschnitt 6 als geprüfte Beispiel-Spezifikationen in `packages/hud/test/` (jede besteht `hudContractChecks`).

Prüfen: `corepack pnpm check`, `node scripts/welt-rauchtest.mjs sammelfieber`, `node scripts/welt-net-probe.mjs`, Controller-Probe.

Umgesetzt (18.12.2026, Chronik): Abweichungen und Ergänzungen gegenüber der Spezifikation:
- **Auswahl als reine Logik (`light/select.ts`, neu):** `SelectionDef` (`label`, `unit`, `groups` 0–9, `circleRadius`, `modes`) in `HudSpec.selection`; Zustand `SelectionState` mit `createSelection`, `selectIds` (ersetzen, dazu, umschalten), `storeGroup`, `recallGroup`, `pressGroup` (leere Gruppe plus Auswahl merkt), `pruneSelection`, `cycleSelection`; Trefferrechnung `boxFromDrag`, `unitsInRect`, `unitsInCircle`, `unitsInLasso` (kleines Lasso = Kreis um die Mitte, `LASSO_MIN_RADIUS`), `unitAt` (`SELECT_TAP_RADIUS` = 28 px), Ansagen `selectionSpeech`; Minikarte `minimapProject`/`minimapUnproject`/`minimapSpeech` (Daten, keine Weltzustände). `HudSpec.statusBars` (1–3) sagt `placeWidgets`, wie hoch die Statusleisten werden.
- **`hudContractChecks`:** Punkt 2 prüft auch Auswahl-Texte und kennt eine Liste gewaltvoller Wörter (`HUD_VIOLENCE_WORDS`, Leitplanke 5); Punkt 4 Auswahl ⇔ Baustein `selection`, Gruppen 0–9, Kreis (0, 50] m, `statusBars` 1–3; Punkt 5 zählt `map` mit Minikarte als sichtbar; Punkt 6 verbietet in Modi mit Kontrollgruppen Leiste und Ziffer-Bindungen 1 … `groups`.
- **Bausteine:** `SelectionPanel` (Namen als Text, Gruppenknöpfe ab 44 px, optional Knopf „Merken“ für Finger), `Minimap` (Canvas, eigene Formen je Art, Antippen öffnet `MinimapWindow`, dort meldet Antippen den Weltpunkt), `SelectionLayer` (Maus Rahmen, Finger und Stift Lasso, Klick bzw. Antippen meldet den Punkt mit Zeigerart, Rechtsklick den Befehl am Ziel; eigene native Ereignisse, damit die Bühne nichts doppelt bekommt) und `TargetTag` als Zielname am Bildschirmpunkt. Der `TargetMarker` in VR bleibt der aus H3; am Bildschirm übernimmt `TargetTag` den Namen. `useHudKeys` meldet Umschalt + Ziffer über `onStoreSlot`. Grundaufstellungen: Auswahl und Minikarte haben Plätze in allen Formen; `layoutShapeProblems` gilt auch für die Grundaufstellungen.
- **Genre-Profile (`packages/hud/test/profile.ts`, `profile.test.ts`):** Jump'n'Run, Bauen, Aufbau, Rollenspiel, Fabrik, Zielspiel (Wasserspritze und Farbpinsel) und Echtzeitstrategie (Helfer sammeln und bringen), jedes mit `hudContractChecks`; dazu Gegenproben (Gewaltwort, Auswahl ohne Baustein, Ziffer-Bindung im Gruppenmodus, zwölf Gruppen).
- **Sammelfieber (`src/hud.ts`, 7.4):** Modi `laufen` und `befehlen` (`C`, am Controller LB, am Handy Modusknopf; Befehlen schaltet in die Draufsicht und zurück). Befehlskarte mit sechs Befehlen: „Frei sammeln“ (Q, Y), „Zum Korb bringen“ (E, B), „Bei mir sammeln“ (H, Steuerkreuz runter), „Alle Helfer wählen“ (T, Steuerkreuz hoch), „Helfer in der Nähe wählen“ (N, RB, 7 m) und „Nächste Gruppe“ (Steuerkreuz rechts; ohne Gruppen der Reihe nach je ein Helfer). Rechtsklick bzw. Antippen auf freien Boden und Antippen der großen Karte schicken die Auswahl zum Sammeln an diesen Punkt (grüner Ring, Schild „Sammelpunkt“). **Vier** statt fünf Kontrollgruppen: Vier Gruppenknöpfe und „Merken“ passen nebeneinander ins Auswahlfeld (260 px). Der Korb ist eine Statusleiste (Behälter `korb` nur in der Spezifikation), die Rundenzeit samt Sternen eine feste Zeile im Ereignisband. Aufträge sind Welt-Ereignisse `command` an den Host (`by` = Absender), der Host setzt `SammelPlayerState.order` (`korb` endet am Korb, `sammeln` mit Punkt sucht im Umkreis von `ORDER_AREA` = 6 m); die Bot-Meldung trägt den Auftrag als achten Wert (ältere Hosts schicken sieben). `sfv-hud`, `sfv-stats`, `sfv-select` sind entfallen (Kopfzeile `sfv-kopf`, Bots mit − und +); Ziffern rufen im Befehlen Gruppen, die Kamera liegt auf `V`, `R` und Rechtsklick (im Laufen). `C` hechtet in Sammelfieber nicht mehr (`WorldInputManagerOptions.hechtKeys`, neu), B im Befehlen wechselt die Kamera nicht. Korb, Pfahl und Fähnchen sind Teil des zusammengefassten Geländes: Eine Figur kostet rund 40 Zeichenaufrufe, mit Bot lag die Bühne je nach Feld bei bis zu 102.
- **Flackernder Sprung im Rauchtest:** Ursache war das Zufallsfeld: Rechts vom Startplatz standen in etwa jedem vierten Feld Drehbalken oder Schiebetor; ein Stoß lässt 600 ms stolpern, und in der Zeit zählt kein Sprung. Der Rauchtest läuft in Sammelfieber nach links (Taste A, Stick nach links).
- **Proben:** `welt-rauchtest.mjs sammelfieber` (Befehlen mit C, T, E, Rahmen, Rechtsklick mit Zielschild, Umschalt+1; am Handy Modusknopf, „Alle“, „Zum Korb“; HUD-Aufstellung hoch, quer und Linkshänder), `controller-probe.mjs` Teil 8 (LB, Steuerkreuz, B bleibt in der Welt), `welt-net-probe.mjs` (Gast schickt die Bots des Hosts „Bei mir sammeln“ und wieder frei). Für Proben schreibt die Welt `window.__sammelHelpers`.
- **Offen:** In VR hat Sammelfieber kein HUD (keine VR-Tafeln, kein Auswählen per Strahl); die Auswahl „A halten = Kreis wächst“ und Kneifen der VR-Hände fehlen. Kein Zielspiel und kein Aufbau als echte Welt, die Profile sind nur Vorlagen. Am Handy quer (Bühne um 260 px unter den Kopfzeilen) fehlt das Ereignisband, wie in den anderen Welten.

---

## 9. Entscheidungen von Cornelius (früher: offene Fragen)

1. **Wie viele Behälter trägt ein Kind?** Vorschlag: genau einer (Beutel) plus Leiste; Ausrüstung und Truhen nur in Welten, die sie brauchen. **Entschieden (Cornelius, 18.12.2026): Ein Beutel plus Leiste; Ausrüstung und Truhen nur in Welten, die sie brauchen.**
2. **Platz oder Gewicht?** Vorschlag: nur Platz; für kleine Kinder der Zählbeutel (`pouch`), der nie voll wird. Soll Klötzchenland beim Zählbeutel bleiben oder feste Plätze bekommen? **Entschieden (Cornelius, 18.12.2026): Klötzchenland behält den Zählbeutel; feste Plätze nur in Welten, die sie brauchen.**
3. **Knöpfe am Handy frei verschiebbar oder feste Layouts?** Vorschlag für H2: feste Layouts mit Größe (klein, mittel, groß) und Linkshänder-Schalter; freies Verschieben erst später, weil es eine eigene Bearbeiten-Ansicht und Prüfungen gegen Überlappung braucht. **Entschieden (Cornelius, 18.12.2026): Feste Layouts mit Größe (klein, mittel, groß) und Linkshänder-Schalter in H2; freies Verschieben später.**
4. **Inventar weltübergreifend über den Spielerpass?** Vorschlag: nein; je Welt eigenes Inventar, lokal gespeichert. Weltübergreifend nur, was es schon gibt (Teile der Spielfigur, Stempel). Serverseitig nur hinter `welten-speichern`. **Entschieden (Cornelius, 18.12.2026): Ja, das Inventar wandert über den Spielerpass mit (abweichend vom Vorschlag). Folge: eigener Pass-Block für das Inventar (neu), Abgleich wie bei den übrigen Pass-Blöcken; serverseitige Speicherung weiter nur hinter `welten-speichern`. Welche Gegenstände weltübergreifend gelten (gemeinsame Item-Kennungen) und wie Welten sie einordnen, klärt H0.**
5. **Taste `B` für den Beutel** (Klötzchenland verliert „`B` = Setzen“) und **`C` für den Moduswechsel** – einverstanden, oder andere Tasten? `E` und `Q` sind durch „drehen“ belegt, `i` durch die Großansicht. **Entschieden (Cornelius, 18.12.2026): `B` = Beutel, `C` = Moduswechsel.**
6. **VR-Teile:** Soll die Rechnung aus `apps/xr/src/hand-fan.ts` in ein Paket umziehen (dann nutzt die Taverne sie von dort), oder wird sie für die Welten kopiert? Und: eigene schlanke Tafeln mit Canvas-Text oder `@react-three/uikit` (in `welten-engine.md` als Möglichkeit genannt, braucht Eintrag in `THIRD_PARTY.md`)? **Entschieden (Cornelius, 18.12.2026): Die Rechnung aus `apps/xr/src/hand-fan.ts` zieht nach `packages/hud`, die Taverne nutzt sie von dort; eigene schlanke Tafeln mit Canvas-Text, keine neue Fremdbibliothek.**
7. **Gamepad:** RT/LT künftig Benutzen/Sekundär statt Sprint, Sprint auf L3 – das stößt sich mit „L3 = Zeiger ein/aus“ aus dem Styleguide. Welche Taste gibt nach? **Entschieden (Cornelius, 18.12.2026): RT/LT = Benutzen/Sekundär, Sprint auf L3; „Zeiger ein/aus“ aus dem Styleguide bekommt eine andere Taste (in H2 festlegen und im Styleguide nachziehen).**
8. **Rechtsklick bleibt Großansicht** (Plattformregel), Teilen läuft überall über die Mengenleiste. Oder soll im Inventar doch der genreübliche Rechtsklick „halber Stapel“ gelten? **Entschieden (Cornelius, 18.12.2026): Rechtsklick bleibt Großansicht; Teilen überall über die Mengenleiste „1 · Hälfte · Alle“.**
9. **Ablegen in die Welt** (`allowDrop`): grundsätzlich aus, je Welt einschaltbar – oder ganz weglassen, bis eine Welt es braucht (Tauschen zwischen Kindern)? **Entschieden (Cornelius, 18.12.2026): Ablegen in die Welt grundsätzlich aus, je Welt über `allowDrop` einschaltbar.**
10. **Zielspiel und Strategie:** Bleibt es bei gewaltfreien Fassungen (Leitplanke 5), und soll die Strategie-Probe in Sammelfieber wirklich Bots befehligen oder lieber eine eigene kleine Welt bekommen? **Entschieden (Cornelius, 18.12.2026): Gewaltfrei; die Strategie-Probe läuft in Sammelfieber (Bots auswählen und schicken).**

## 10. Weltmenü und Leuteband (Vorhaben #1964, G0 #1965 und G1 #1966, 19.12.2026)

Zonenordnung je Genre und Zielbild je Welt: [`hud-genres.md`](hud-genres.md). Umgesetzt in G1:

- **`WorldMenu`** (`packages/hud/src/WorldMenu.tsx`, Regeln in `light/worldMenu.ts`): zwei Knöpfe oben links, „Menü“ und „Zurück“
  (am Handy nur Symbole), das Fenster ist ein `KnsDialog` mit Abschnitten in fester Reihenfolge `WORLD_MENU_SECTIONS`
  (Zurück, Kamera und Ansicht, Figur, Touch, Knöpfe am Bildschirm mit `LayoutPicker`, Online-Raum, Neu starten, Welt).
  Einträge (`WorldMenuItem`) sind Knöpfe, Schalter (`onToggle`/`checked`, `role="switch"`), Wahl (`pressed`), Info-Zeilen
  (`value`) oder eigener Inhalt (`content`, z. B. `WorldVrButton`, Welt-Plätze); `data-*`-Kennungen der früheren
  Kopfzeilen bleiben an den Einträgen (`data-camera`, `data-course-btn`, `data-action`, `data-option`). Öffnet mit Esc und
  Start (`useInputIntent('menu')` mit Priorität 30, vor dem Systemmenü der Konsole). Fenster zeichnen sich in
  `HudRoot`-eigene Ablage (`hud-portal`), damit sie im Vollbild sichtbar bleiben.
- **`PeopleBand`** (`packages/hud/src/PeopleBand.tsx`): oben rechts, Party zuerst, dann Mitspieler (`orderPeople`), höchstens
  vier Gesichter plus „+n“, Sprechende mit Ring, Ansage `peopleSummary`. Aufgeklappt das Fenster „Leute hier“ mit Stumm,
  Ausblenden und Melden je Person über Rückrufe, dazu Plattform-Aktionen (Party, Sagen und Leute) und Werkzeuge
  (Sprachknopf). Daten nur per Props, gedrosselt auf `PEOPLE_UPDATE_MS` (250 ms, 4 Hz). Die Web-App baut die Props in
  `apps/web/src/console/welten/worldPeople.tsx` (`useWorldPeople`: Party über `usePartyState`, Raum über `roomState`,
  Melden über `reportMember` mit Rückfrage, danach stumm und ausgeblendet).
- **Lage:** `HudWidgetKind` hat `people`; `placeWidgets` legt `menuButton` oben links und `people` oben rechts in allen
  Grundaufstellungen. **HUD 11** in `hudContractChecks`: Welt mit `menuButton` braucht `HudSpec.menu` mit `back` und
  `layout`; erster Platz von `menuButton` oben links, von `people` oben rechts. Bei 844 × 300 mit großen Knöpfen bzw. 150 %
  Schrift darf `people` keinen Platz finden (HUD 8); `HudRoot` legt es dann als Ersatzlage oben rechts über die Bühne.
- **Einbau:** Klötzchenland, Gipfelhüpfer, Brezelbach 3D, Sammelfieber und das Dorf (über Klötzchenland) haben keine
  Kopfzeile mehr; Rumpelpfad, Spielwiese und Bewegungslabor (ohne HUD-Gerüst) nutzen `WorldMenu fixed` und
  `PeopleBand fixed`. Die Party-Pille ist in diesen Modi aus (`PARTY_IN_PEOPLE_BAND` in `console/PartyBar.tsx`), das
  Party-Fenster öffnet `openPartyDialog()` aus dem Leuteband. Die Personenliste des Dorf-Fensters (`DorfPanel`) ist ins
  Leuteband gewandert.
- **Tasten:** Die Sprechtaste ist **`P`** (`PUSH_TO_TALK_CODE`), `KeyP` ist reserviert (`isReservedInput`).
- **Skripte:** `welt-rauchtest.mjs`, `welt-net-probe.mjs` und `welt-vr-messung.mjs` öffnen vor Kamera-, Kurs-, Raum- und
  VR-Knöpfen das Weltmenü (`menuClick`); `controller-probe.mjs` prüft Start → Weltmenü → B. Fotos: `scripts/hud-fotos.mjs`.
- **Offen für spätere Etappen:** Partybildschirm (G6). (Ranglisten sind seit G3 ersetzt, s. u.)

**G2 (#1967): eigene Dorf-Belegung.** `DORF_HUD` (`packages/worlds/dorf/src/hud.ts`) hat keine Leiste, Behälter, Rezepte und
Modi; `KloetzchenVariant.hud` reicht sie an die Bühne, `variant.mapBounds` schaltet die Minikarte ein. Neu in `packages/hud`:
`HudWidgetKind` `world` und der Baustein `WorldChip` (Ort, Tageszeit und Wetter als Symbol und Wort, optionaler Hinweis und
Knopf „Zurück an meinen Platz“; `daypartOfPhase`, `worldChipSpeech` in `light/worldChip.ts`), in allen Grundaufstellungen
direkt unter dem Menüknopf, Vertragspunkt HUD 11 verlangt dafür `menuButton` und eine Lage oben links. Im Dorf ersetzt er
Ortsname und Tageszeit-Wort im Leuteband; Klötzchenland übernimmt ihn erst mit G4. Schwarzes Brett, „Heute im Dorf“, Tischliste,
Schutzblase und Klassendorf-Werkzeuge sind Einträge im Weltmenü und Fenster (`apps/web/src/console/dorf/`).

**G3 (#1968): Laufleiste und Ergebniskarte statt Ranglisten.** `HudWidgetKind` `run` (`RunTrack`) und `result` (`ResultCard`):
Die Laufleiste steht oben in der Mitte (Handy: eine Zeile mit Zeit, Zwischenzielen, Sternen und Bestzeit; sonst zwei Zeilen und ein
Balken), die Ergebniskarte ist eine Überlagerung in der Mitte (`OVERLAY_WIDGETS`: darf Zonen zudecken, nie Bewegen-Stick und
Daumenknöpfe; Knöpfe „Nochmal“ und „Zurück“, am Controller A und B). Beide bekommen nur Daten per Props; Zeit, Sterne
(`starsForTime` gegen eine Richtzeit der Strecke), Teamsumme (`teamTotal`: Summe erst, wenn alle im Ziel sind; Namen nach Name oder
Beitritt, nie nach Zeit) und Vorlesetexte stehen in `packages/hud/src/light/run.ts`. Eigene Bestzeiten liegen je Gerät unter
`brett-und-blatt:bestzeiten` (`useBestTime`, `recordBest`: kürzere Zeit gewinnt, Sterne als Höchstwert), nie auf dem Server;
Gipfelhüpfer und Lieferlauf behalten ihre Läufe samt Geist (`physik3d/run`). Vertragspunkte: HUD 11 (Laufleiste am oberen Rand,
Ergebniskarte in der Mitte und nur mit Laufleiste), HUD 8 (bei 844 × 300 darf die Laufleiste fehlen, `HudRoot` legt sie dann oben
in die Mitte). Entwicklerwerte nur mit `?technik=1` (`technikOn`). Der Rumpelpfad hat seit G3 eine eigene `RUMPEL_HUD`.

**G4 (#1969): Infokarte, Minikarten, Abnutzung und Ortsanzeige.**
- `HudWidgetKind` `info` und der Baustein `InfoCard` (`packages/hud/src/InfoCard.tsx`, Logik ohne React in `light/info.ts`:
  `InfoCardData` mit Art `object | person | place`, Titel, bis zu drei Angaben, **Sperrgründen** und „Passt hier“; `infoCardLines`
  gibt Sperrgründen Vorrang, `infoCardSpeech`, `infoCardKey` für die Ansage, `starCostLabel`). Nur Anzeige, nimmt keine Eingabe;
  Sperrgründe stehen mit dem Wort „Geht nicht“ (nie nur Farbe). Lage: nach allen wichtigen Zonen, in den Grundaufstellungen unter
  Leuteband und Karte rechts bzw. links; sie darf bei 844 × 300 und Handy quer, auf der kleinsten Bühne (360 × 640) und bei 200 %
  Schrift fehlen (HUD 8), `HudRoot` legt sie dann schmal über die Bühne (`hud-zone-info-over`).
- Brezelbach 3D: `villageInfoCard` (`packages/worlds/brezelbach-3d/src/infokarte.ts`, rein, nutzt `canPlaceBuilding` und
  `effectiveBuildCost` der Bauregeln) macht aus Feld unter dem Zeiger, Werkzeug und Stand die Karte: Größe, Kosten, Sterne,
  Sperrgründe („Das Feld ist schon belegt.“, „Es fehlen 2 Sterne.“, „Dieses Land ist noch nicht bebaubar.“, „Hier darf nur die
  Raumleitung bauen.“); bei Drehen und Abreißen das Gebäude auf dem Feld. `Brezel3dStage.onHoverCellChange` reicht das Feld nach oben.
- **Minikarten:** Brezelbach 3D zeigt Insel und Brezelwiese (`MAP_BOUNDS` −18…18 × −18…40) mit Bauwerken (Raute), Haltepunkten des
  Lieferlaufs (Quadrat), Mitspielern (Ring) und dir (Dreieck); `Brezel3dHudSnapshot.pos/others` liefern die Lagen mit 4 Hz. Taste
  `M`, am Controller Select, Antippen öffnet die große Karte. Klötzchenland (`KloetzchenVariant.mapRadius = 40`) zeigt einen
  Ausschnitt rund um die eigene Lage, auf 4 Blöcke gerastert (`kartenAusschnitt`), die große Karte den dreifachen; nur Orte im
  Ausschnitt (`imAusschnitt`), du und der Wegpunkt bleiben am Rand als Richtung. Klötzchenland hat dafür **keine Taste** (am
  Controller ist keine mehr frei: LB/RB wählen, Select ist Benutzen), die Karte öffnet das Antippen (Zeiger R3).
- **Abnutzungsbalken:** `light/meter.ts` (`SlotMeter`, `wearMeter(stufe, wörter)`, `meterSpeech`), `resolveHotbar(…, meterOf)` hängt ihn an
  Plätze, `Hotbar` zeichnet Stufen (volle Stufen = wie neu, Wort der Stufe im Vorleser-Text und im Namen). Werkzeuge liegen in
  Klötzchenland nicht auf der Leiste (nur Blöcke sind setzbar, das Auto-Werkzeug wählt selbst), deshalb zeigt `Hotbar.held` das
  zuletzt benutzte Werkzeug rechts in der Namenszeile (Symbol und Balken, 600-ms-Abfrage der Stufe). Weiterhin nur Anzeige: nichts
  zerbricht, die Werkbank macht kostenlos wie neu.
- **Ortsanzeige in Klötzchenland:** `world` im `KLOETZCHEN_HUD`; Ort = Zone, sonst Ort in der Nähe (Truhe, Brezelstand), sonst Gelände
  (`VOXEL_BIOME_NAMES`, nur Welten der Version 2), sonst „Klötzchenland“; Tageszeit und Wetter wie im Dorf. Der frühere
  Tageszeit-Schriftzug und die Ortsangabe in der Kopfzeile entfallen damit (`chipOn`). Eigene Handy-Aufstellungen in `hud.ts`
  (Ziel links unter der Ortsanzeige, enge Knopfsäule rechts; quer Ortsanzeige und Ziel neben dem Menüknopf).
- **Reaktionen in Brezelbach 3D:** `meta.hud: true`, Aktion `radial` (G, am Controller Y; das Steuerkreuz bewegt die Figur), Knopf
  `radialButton`, `RadialMenu` mit den Reaktionen der Web-App (`reactionChoices`, `onReactionPick`); der eigene Knopf der Web-App
  (`WorldReactions`) entfällt dort.
- Vertrag: HUD 8 (Infokarte darf auf den kleinsten Bühnen fehlen), Tests `packages/hud/test/info.test.tsx`,
  `packages/worlds/brezelbach-3d/test/infokarte.test.ts`, `packages/worlds/kloetzchenland/test/wegpunkt.test.ts`.

**G5 (#1970): Questanzeige und Sammelbuch.**
- **`QuestChip`** (`packages/hud/src/QuestChip.tsx`, Logik in `light/quest.ts`): Titel der aktiven Quest, nächstes Ziel mit „n von m“ und ein
  Balken in der Zielzone `goal` (Handy quer ohne Zielzeile). Nur Anzeige; der Vorleser sagt einen Satz, wenn Quest oder Schritt wechseln
  (`questChipKey`), nicht bei jedem Zähler. Kein Druck: geschafft heißt „geschafft“, nichts zählt herunter, die Zahl weiterer Aufgaben
  steht nur als Zahl im Vorlesetext. `packages/hud` kennt `packages/quests` nicht.
- **Auswahl der Quest** liegt in der Web-App: `apps/web/src/lib/questChip.ts` (`questChipFor`: offene Quest mit `worldEvent`-Ziel in der
  Welt nach `questWorldId`, zuerst die begonnene, sonst die erste in der Reihenfolge des Quest-Buchs; `useWorldQuestChip` liest dafür
  `useQuestEntries`). `ConsoleWorld` reicht das Ergebnis als `quest` herein. `undefined` (Gast, Quest-Buch ausgeblendet) lässt die
  Welt ihre eigene Anzeige zeigen: Klötzchenland die feste Kette `goalOf`, die anderen nichts. Keine neue Datenerhebung, kein
  Serververkehr.
- **Welten:** Klötzchenland (Bewohner-Quests `npc:…` sind eingeschlossen, weil sie `worldEvent`-Ziele haben), Dorf (neue Quest
  `welt:dorf:tisch`, gezählt von der Web-App beim Öffnen oder Platznehmen am Tisch; eigene Handy-quer-Aufstellung `DORF_HUD.layouts`),
  Brezelbach 3D (Zone `goal`, eigene Aufstellungen; auf dem Handy hoch bei großen Knöpfen darf sie fehlen, `HudSpec.softWidgets`,
  `HudRoot` legt sie dann schmal unter die Kopfreihe). Gipfelhüpfer, Rumpelpfad und Sammelfieber bekommen den Chip nicht (Plan: nur
  Klötzchenland, Dorf, Brezelbach 3D).
- **`CollectionBook`** (`packages/hud/src/CollectionBook.tsx`, Logik in `light/collection.ts`): Fenster (`KnsDialog`) mit Abschnitten
  (Funde, Gebastelt, Tiere bzw. Häuser, Markt, …), je Eintrag Mini-Icon aus dem gewählten Symbolsatz (`HudIcon` `item`), Name und das
  Wort „Gefunden“ bzw. „Noch offen“ (nie nur Farbe); Zeilen sind Knöpfe, damit Steuerkreuz und A die Liste durchlaufen. Erreichbar aus
  dem Weltmenü, Abschnitt „Diese Welt“ (Eintrag „Sammelbuch“); Start-Taste öffnet das Menü, B schließt. Keine Ränge, keine Ziele.
- **Daten:** Klötzchenland `kloetzchenSammelbuch` (`src/sammelbuch.ts`): Funde (Gegenstände, die nicht gebastelt werden) aus
  `gesammelt`, Gebasteltes aus `gebastelt`, Tiere (nur mit Tieren in der Welt) aus der Merkliste gesehener Arten (alle 1,5 s: Tiere
  im Umkreis 9 Blöcke). Brezelbach 3D `brezelSammelbuch`: Katalog der Bauwerke, gebaut = steht im Dorf oder wurde einmal gesetzt. Die
  Merkliste (`brett-und-blatt:sammelbuch`, nur Kennungen, `markCollected`/`useCollected`) liegt je Gerät, nicht im Pass und nicht auf
  dem Server.
- Vertrag: HUD 8 kennt `softWidgets`; Tests `packages/hud/test/quest.test.tsx`, `packages/worlds/kloetzchenland/test/sammelbuch.test.ts`,
  `packages/worlds/brezelbach-3d/test/sammelbuch.test.ts`, `apps/web/test/questChip.test.ts`.
- **Entscheidungen:** (1) Die Tiere des Sammelbuchs gibt es nur, wo Tiere eingeschaltet sind (`?tiere=1` bzw. `?zaehmen=1`). (2) „Bauwerke“
  in Klötzchenland heißen „Gebastelt“, denn gesetzte Blöcke sind dort Funde; Bauwerke im Sinn des Katalogs gibt es in Brezelbach 3D.
  (3) Das Dorf bekam eine eigene eingebaute Quest, weil es sonst keine Welt-Quest hatte.
