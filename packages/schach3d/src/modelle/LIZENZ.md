# Modelle des 3D-Schachs

| Datei | Figur | Herkunft | Lizenz |
|---|---|---|---|
| `monster-pilzkoenig.glb` | König | „MushroomKing“ | CC0 1.0 |
| `monster-alien.glb` | Dame | „Alien“ | CC0 1.0 |
| `monster-yeti.glb` | Turm | „Yeti“ | CC0 1.0 |
| `monster-kaktus.glb` | Läufer | „Cactoro“ | CC0 1.0 |
| `monster-frosch.glb` | Springer | „Frog“ | CC0 1.0 |
| `monster-hase.glb` | Bauer | „Bunny“ | CC0 1.0 |

Alle aus dem Paket **„Ultimate Monsters“ von Quaternius** (https://quaternius.com/packs/ultimatemonsters.html, Ordner `Big/glTF`), CC0 1.0 Universal (gemeinfrei). Bezogen am 22.11.2026 über das öffentliche Repo `series-ai/jam-ready-assets` (`quaternius-ultimate-monsters/3D/monster`, Lizenzdatei mit Verweis auf die Quelle).

Umgewandelt mit `node scripts/grafik/gltf-zu-glb.mjs <Monster>.gltf monster-<name>.glb Idle,Walk,Jump,Punch,Weapon,HitReact,Death,Wave,Yes,No`: eingebetteter Puffer als GLB, nur diese Bewegungsabläufe, sonst unverändert.

Der frühere Platzhalter „RobotExpressive“ (Tomás Laulhé/Quaternius, CC0) ist seit dem Wechsel zu den Monstern nicht mehr enthalten.
