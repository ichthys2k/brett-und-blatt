/*
 * Bild, Ton oder Video eines offenen Felds. Nur das Gerät, auf dem die Datei liegt, zeigt oder spielt sie; alle anderen sehen
 * einen Hinweis. Ton und Video laufen erst auf Knopfdruck und verstummen, sobald das Feld verlassen wird. Die Markierung von
 * „Stelle im Bild zeigen“ erscheint erst mit der Lösung.
 */
import { useEffect, useRef, useState } from 'react';
import { loadMedia, type StoredMedia } from '../mediaStore';

/** Die Web-App dämpft damit die Hintergrundmusik (`apps/web/src/lib/music.ts`). */
const announce = (playing: boolean) => window.dispatchEvent(new CustomEvent('bub:medien', { detail: playing }));

const clock = (seconds: number): string => (Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '–:––');

function Player({ url, kind }: { url: string; kind: 'audio' | 'video' }) {
  const ref = useRef<HTMLMediaElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ at: 0, of: Number.NaN });
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const element = ref.current;
    return () => {
      element?.pause();
      announce(false);
    };
  }, []);

  const toggle = () => {
    const element = ref.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setBroken(true));
    else element.pause();
  };
  const seek = (to: number) => {
    if (ref.current) ref.current.currentTime = Math.max(0, to);
  };
  const events = {
    src: url,
    preload: 'metadata' as const,
    onPlay: () => (setPlaying(true), announce(true)),
    onPause: () => (setPlaying(false), announce(false)),
    onTimeUpdate: () => setTime({ at: ref.current!.currentTime, of: ref.current!.duration }),
    onLoadedMetadata: () => setTime({ at: 0, of: ref.current!.duration }),
    onError: () => setBroken(true),
  };
  const name = kind === 'audio' ? 'Ton' : 'Video';
  return (
    <div className="gp-player">
      {kind === 'video' ? (
        <video ref={(element) => void (ref.current = element)} {...events} playsInline disablePictureInPicture onClick={toggle} />
      ) : (
        <audio ref={(element) => void (ref.current = element)} {...events} />
      )}
      <div className="gp-controls" role="group" aria-label={`${name} steuern`}>
        <button type="button" className="bub-game-button" data-gp-play onClick={toggle}>
          {playing ? '⏸ Anhalten' : `▶ ${name} abspielen`}
        </button>
        <button type="button" className="bub-game-button" aria-label="Von vorn" onClick={() => seek(0)}>
          ⏮
        </button>
        <button type="button" className="bub-game-button" aria-label="5 Sekunden zurück" onClick={() => seek((ref.current?.currentTime ?? 0) - 5)}>
          −5 s
        </button>
        <button type="button" className="bub-game-button" aria-label="5 Sekunden vor" onClick={() => seek((ref.current?.currentTime ?? 0) + 5)}>
          +5 s
        </button>
        <span className="gp-time">
          {clock(time.at)} / {clock(time.of)}
        </span>
      </div>
      {broken && (
        <p className="gp-info" role="alert">
          Die Datei lässt sich hier nicht abspielen.
        </p>
      )}
    </div>
  );
}

export function BoardMedia({ id, solved, leader }: { id: string; solved: boolean; leader: boolean }) {
  const [file, setFile] = useState<{ record: StoredMedia; url: string } | null | 'missing'>(null);

  useEffect(() => {
    let url: string | null = null;
    let gone = false;
    setFile(null);
    void loadMedia(id).then((record) => {
      if (gone) return;
      if (!record) return setFile('missing');
      url = URL.createObjectURL(record.blob);
      setFile({ record, url });
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  if (file === null) return null;
  if (file === 'missing')
    return (
      <p className="gp-info gp-elsewhere" role="status">
        <span aria-hidden="true">📺</span> {leader ? 'Die Datei zu diesem Feld liegt nicht auf diesem Gerät.' : 'Bild/Ton läuft am Gerät der Leitung.'}
      </p>
    );
  const { record, url } = file;
  if (record.kind !== 'image') return <Player key={url} url={url} kind={record.kind} />;
  const mark = solved ? record.mark : undefined;
  return (
    <figure className="gp-picture">
      <img src={url} alt="Bild zur Frage" draggable={false} />
      {mark && <span className="gp-mark" role="img" aria-label="Die gesuchte Stelle ist markiert" style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%` }} />}
    </figure>
  );
}
