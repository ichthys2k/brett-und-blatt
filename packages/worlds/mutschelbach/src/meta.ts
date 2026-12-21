import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/** Steckbrief von „Mutschelbach in Kenney-Optik“ (#2101): Stadt und Umland nur aus Kenney-Bausteinen, ohne Voxel. Frei von three und DOM. */
export const meta: WorldInfo = {
  id: 'mutschelbach',
  name: 'Mutschelbach in Kenney-Optik',
  description:
    'Die Reutlinger Stadt Mutschelbach mit Mauer, Toren, Marktplatz und Marienkirche, dazu Echaz, Achalm und Albtrauf, ganz aus Kenney-Bausteinen. Gemeinsam durch Stadt und Umland laufen.',
  genre: 'adventure',
  players: { min: 1, max: 64 },
  cameras: ['third'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Laufe mit WASD oder den Pfeiltasten, mit Umschalt rennst du; E benutzt Tische und Portale. Mit gezogener Maus oder Q und R siehst du dich um, am Controller mit dem rechten Stick. Am Handy ziehst du mit dem Daumen. Oben rechts schaltest du auf Vollbild.',
    'Die Stadtmauer hat drei Tore: das Tübinger Tor im Süden, das Nordtor und das Gartentor im Osten.',
    'Vor den Toren liegen Felder und Wald, im Süden fließt die Echaz, dahinter steigt die Achalm auf.',
    'Mit dem Raumcode laufen Freunde in derselben Stadt.',
  ],
  draft: false,
  requiresServerSaveFeature: false,
};
