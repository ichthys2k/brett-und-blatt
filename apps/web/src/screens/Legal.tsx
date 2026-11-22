import type { ReactNode } from 'react';
import { Button } from '../components/controls';
import { t } from '../i18n';
import { PUSH_PUBLIC_KEY } from '../lib/push';
import { navigate, paths } from '../lib/router';
import { ImprintText, PrivacyText } from '../components/LegalTexts';

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <header className="mb-4 flex items-center gap-2">
        <Button variant="ghost" className="px-3" aria-label={t('play.back')} onClick={() => navigate(paths.menu)}>
          ←
        </Button>
        <h1 className="text-2xl font-bold">{title}</h1>
      </header>
      <div className="space-y-4 leading-relaxed [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </div>
  );
}

export function Impressum() {
  return (
    <LegalPage title={t('legal.imprint')}>
      <ImprintText />
    </LegalPage>
  );
}

/**
 * Hinweise aufs Gerät (Web Push, #242). **Entwurf, nicht juristisch geprüft** – Cornelius liest gegen. Der Abschnitt erscheint nur,
 * wenn die Funktion sichtbar ist (öffentlicher Schlüssel im Build), damit die Erklärung nie etwas beschreibt, das es noch nicht gibt.
 */
export function Datenschutz() {
  return (
    <LegalPage title={t('legal.privacy')}>
      <PrivacyText />
    </LegalPage>
  );
}
