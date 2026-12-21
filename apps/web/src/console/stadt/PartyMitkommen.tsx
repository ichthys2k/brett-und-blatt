import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { partyFollow, usePartyFollow } from '../../lib/partyFollow';
import { stadtRueckwegMerken } from '../../lib/stadtRueckweg';

/**
 * Angebot „Mitkommen“ (Refs #2161, Paket D1): Die Party-Leitung ist aus der Stadt durch ein Portal oder an einen Tisch gegangen.
 * Wer noch in der Stadt steht, entscheidet selbst; „Mitkommen“ merkt den Rückweg in die Stadt und folgt.
 */
export function PartyMitkommen() {
  const offer = usePartyFollow();
  if (!offer) return null;
  const mit = () => {
    stadtRueckwegMerken(offer.ankunft);
    partyFollow.clear();
    window.location.hash = offer.href;
  };
  return (
    <KnsDialog
      title="Die Party geht weiter"
      size="s"
      onClose={() => partyFollow.clear()}
      actions={
        <>
          <KnsButton variant="primary" data-kns-autofocus="" onClick={mit}>
            Mitkommen
          </KnsButton>
          <KnsButton onClick={() => partyFollow.clear()}>Hierbleiben</KnsButton>
        </>
      }
    >
      <p>Eure Party-Leitung geht {offer.ziel}. Kommst du mit? Danach findest du zurück in die Stadt.</p>
    </KnsDialog>
  );
}
