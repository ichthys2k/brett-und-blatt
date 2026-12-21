import { KnsButton } from '@brett-und-blatt/ui';
import { navigate, paths } from '../../lib/router';
import { LOBBY_WORLD_ID } from '../../lib/worlds';

/**
 * Einstieg in die Stadt Mutschelbach (Refs #2161, Paket D1): auffälliges Feld ganz oben unter „Spielen“ und auf „Start“.
 * Es nutzt die Maße des Weiterspielen-Felds (`kns-resume`), damit Controller-Navigation und Hochformat dieselben bleiben;
 * der Knopf trägt eine feste Kennung für die Fokus-Wiederherstellung.
 */
export function StadtEinstieg({ idPrefix, autoFocus = false }: { idPrefix: string; autoFocus?: boolean }) {
  return (
    <section className="kns-resume kns-stadt-einstieg" data-stadt="" aria-label="Mutschelbach: Stadt und Treffpunkt">
      <span className="kns-resume-art" aria-hidden="true">
        ◈
      </span>
      <div className="kns-resume-text">
        <p className="kns-resume-kicker">Neu: Hier geht alles los</p>
        <p className="kns-resume-name">Mutschelbach: Stadt und Treffpunkt</p>
        <p className="kns-stadt-einstieg-text">Lauf durch die Stadt, setz dich an einen Tisch oder geh durch ein Portal.</p>
      </div>
      <div className="kns-resume-actions">
        <KnsButton variant="primary" data-kns-id={`${idPrefix}:stadt`} {...(autoFocus ? { 'data-kns-autofocus': '' } : {})} onClick={() => navigate(paths.world(LOBBY_WORLD_ID))}>
          In die Stadt
        </KnsButton>
      </div>
    </section>
  );
}
