import { SyncError } from '@brett-und-blatt/ui/sync';
import { KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { readMemberCard, rescueCodeFromQr, type EnrollResult, type ScannedPerson } from '../lib/memberCard';
import { scanSupported, startScan, type Scan } from '../lib/qrScan';
import { Avatar } from '../components/Avatar';

type Step = { kind: 'scan' } | { kind: 'reading' } | { kind: 'confirm'; person: ScannedPerson } | { kind: 'saving'; person: ScannedPerson };

/**
 * „Mit Karte hinzufügen“ (#816): Kamera bzw. Webcam auf die Rettungskarte (oder Klassenkarte) halten oder den Rettungscode
 * abtippen; dann zeigt das Fenster Bild und Namen, und erst „Eintragen“ trägt die Person ein. Die Kamera läuft nur, solange
 * gescannt wird; die geöffnete Karte bleibt nur im Speicher dieses Fensters.
 */
export function AddByCardDialog({ target, onEnroll, onClose, onDone }: { target: string; onEnroll: (person: ScannedPerson) => Promise<EnrollResult>; onClose: () => void; onDone: (message: string) => void }) {
  const [step, setStep] = useState<Step>({ kind: 'scan' });
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(scanSupported);
  const video = useRef<HTMLVideoElement>(null);
  const scan = useRef<Scan | null>(null);

  const open = async (code: string) => {
    setError(null);
    setStep({ kind: 'reading' });
    try {
      setStep({ kind: 'confirm', person: await readMemberCard(code) });
    } catch (problem) {
      setError(problem instanceof SyncError ? problem.message : 'Die Karte ließ sich gerade nicht lesen. Bitte noch einmal versuchen.');
      setStep({ kind: 'scan' });
    }
  };

  const scanning = step.kind === 'scan' && camera;
  useEffect(() => {
    if (!scanning || !video.current) return;
    let cancelled = false;
    void startScan(
      video.current,
      (code) => void open(code),
      (message) => {
        setCamera(false);
        setError(`${message} Du kannst den Rettungscode auch abtippen.`);
      },
      rescueCodeFromQr,
    ).then((s) => {
      if (cancelled) s.stop();
      else scan.current = s;
    });
    return () => {
      cancelled = true;
      scan.current?.stop();
      scan.current = null;
    };
    // Die Kamera startet nur beim Wechsel in den Scan-Schritt neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  const typedCode = rescueCodeFromQr(typed);
  const enroll = async (person: ScannedPerson) => {
    setStep({ kind: 'saving', person });
    try {
      const result = await onEnroll(person);
      const who = person.name;
      const base = result.already ? `${who} war schon in ${target}.` : `${who} ist jetzt in ${target}.`;
      onDone(result.listed ? base : `${base} Auf dem eigenen Gerät erscheint es erst, wenn dort einmal der Code eingegeben wird.`);
    } catch (problem) {
      setError(problem instanceof SyncError ? problem.message : 'Das Eintragen hat nicht geklappt. Bitte noch einmal versuchen.');
      setStep({ kind: 'confirm', person });
    }
  };

  const person = step.kind === 'confirm' || step.kind === 'saving' ? step.person : null;
  return (
    <KnsDialog
      title="🪪 Mit Karte hinzufügen"
      onClose={onClose}
      actions={
        person ? (
          <>
            <KnsButton variant="quiet" disabled={step.kind === 'saving'} onClick={() => setStep({ kind: 'scan' })}>
              Andere Karte
            </KnsButton>
            <KnsButton variant="primary" disabled={step.kind === 'saving'} onClick={() => void enroll(person)}>
              {step.kind === 'saving' ? 'Trage ein …' : 'Eintragen'}
            </KnsButton>
          </>
        ) : undefined
      }
    >
      {person ? (
        <KnsSection title="Diese Person eintragen?" hint={`Sie wird Mitglied in ${target}. Name und Bild sieht die ganze Gruppe.`}>
          <p className="kns-addcard-person">
            <span className="kns-addcard-avatar" aria-hidden="true">
              {person.avatar ? <Avatar value={person.avatar} /> : '🙂'}
            </span>
            <span>{person.name}</span>
          </p>
        </KnsSection>
      ) : (
        <KnsSection hint="Halte die Rettungskarte oder Klassenkarte mit dem QR-Code vor die Kamera. Nur Karten scannen, die dir dafür gegeben werden: Der Code öffnet den ganzen Pass. Dieses Gerät übernimmt nur Name und Bild und merkt sich den Code nicht.">
          {camera && step.kind === 'scan' && <video ref={video} className="kns-scan-video" playsInline muted aria-label="Kamerabild zum Scannen der Karte" />}
          {step.kind === 'reading' && <p className="kns-row-hint">Lese die Karte …</p>}
          <KnsTextRow label="Oder Rettungscode abtippen" placeholder="XXXX-XXXX-XXXX-XXXX" value={typed} onChange={setTyped} autoComplete="off" disabled={step.kind === 'reading'} />
          <KnsActionRow label="Karte öffnen" action="→" variant="primary" disabled={!typedCode || step.kind === 'reading'} onAction={() => typedCode && void open(typedCode)} />
        </KnsSection>
      )}
      {error && <KnsBanner tone="warning">{error}</KnsBanner>}
    </KnsDialog>
  );
}
