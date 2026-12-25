import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/** Steckbrief von „Mutschelbach in Kenney-Optik“ (#2101): Stadt und Umland nur aus Kenney-Bausteinen, ohne Voxel. Frei von three und DOM. */
export const meta: WorldInfo = {
  id: 'mutschelbach',
  name: 'Mutschelbach',
  description:
    'Die Stadt Mutschelbach als Treffpunkt: Markt, Brettgasse mit zwölf Spieltischen, Abenteuerviertel mit Portalen zu den 3D-Spielen, Forschungslabor mit Experimenten, Gelehrtenviertel und Kirchviertel. Gemeinsam durch die Stadt laufen, Partien beobachten und Runden eröffnen.',
  genre: 'adventure',
  players: { min: 1, max: 64 },
  cameras: ['third'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Laufe mit WASD oder den Pfeiltasten, mit Umschalt rennst du; E benutzt Tische, Portale und Orte. Mit gezogener Maus oder mit Komma und Punkt siehst du dich um, am Controller mit dem rechten Stick. Am Handy ziehst du mit dem Daumen.',
    'Am Markt stehen Rathaus, Turniertafel und Schwarzes Brett. In der Brettgasse warten zwölf Spieltische: tritt heran, um Platz zu nehmen, eine Partie zu beginnen oder einer laufenden Partie zuzuschauen.',
    'Im Abenteuerviertel führen Portale in die 3D-Spiele, im Forschungslabor in die Experimente.',
    'Fällst du hoch über dem Boden, halte die Sprungtaste: Dein Gleitschirm öffnet sich. Loslassen klappt ihn ein, erneutes Halten öffnet ihn wieder.',
    'Mit dem Tischcode laufen Freunde in derselben Stadt.',
  ],
  hud: true,
  draft: false,
  requiresServerSaveFeature: false,
};
