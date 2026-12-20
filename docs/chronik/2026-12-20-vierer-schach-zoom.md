# 20.12.2026 – Vierer-Schach: Brett startet ohne Zoom

- `packages/games/four-player-chess/src/ui/index.tsx`: Die Lupe (170 %) wurde im Browser gespeichert und blieb in jeder neuen Partie an, sodass man nicht das ganze Brett sah. Sie wird nicht mehr gemerkt; das Brett startet immer ganz sichtbar, die Lupe bleibt per Knopf zuschaltbar.
