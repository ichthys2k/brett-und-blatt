#!/usr/bin/env python3
"""
Rendert die Vorleser-MP3s für Mathe GS (#1444).

Liest scripts/vorleser/arbeit.json (von texte-sammeln.mjs), erzeugt fehlende
MP3s im Zielordner (Standard: ../brett-und-blatt-klaenge/vorleser/).

Voraussetzungen (Desktop): venv ~/tts-hoerprobe/qwen, ffmpeg, GPU frei.
Aufruf:
  ~/tts-hoerprobe/qwen/bin/python scripts/vorleser/rendern.py \
    --ref /home/clipponer/code/bub-grafik-vorleser/hoerproben/vorleser-stimme/referenz.wav \
    --ref-text /home/clipponer/code/bub-grafik-vorleser/hoerproben/vorleser-stimme/referenz.txt \
    --out ../brett-und-blatt-klaenge/vorleser
"""
from __future__ import annotations

import argparse
import json
import os
import random
import re
import subprocess
import sys
import tempfile
from pathlib import Path

VOICE = "vorleser-kind"
SEED = 1432
MAX_NEW_TOKENS = 8192
SAMPLE_RATE = 24000


def set_seed(seed: int) -> None:
    random.seed(seed)
    import numpy as np
    import torch

    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


_ONES = {0:'null',1:'eins',2:'zwei',3:'drei',4:'vier',5:'fuenf',6:'sechs',7:'sieben',8:'acht',9:'neun',10:'zehn',11:'elf',12:'zwoelf',13:'dreizehn',14:'vierzehn',15:'fuenfzehn',16:'sechzehn',17:'siebzehn',18:'achtzehn',19:'neunzehn'}
_TENS = {20:'zwanzig',30:'dreissig',40:'vierzig',50:'fuenfzig',60:'sechzig',70:'siebzig',80:'achtzig',90:'neunzig'}

def _num_to_words(n: int) -> str:
    if n < 0: return 'minus ' + _num_to_words(-n)
    if n < 20: return _ONES[n]
    if n < 100:
        t, o = divmod(n, 10)
        if o == 0: return _TENS[t*10]
        return ('ein' if o==1 else _ONES[o]) + 'und' + _TENS[t*10]
    if n < 1000:
        h, r = divmod(n, 100)
        return ('ein' if h==1 else _ONES[h]) + 'hundert' + (_num_to_words(r) if r else '')
    if n < 1000000:
        th, r = divmod(n, 1000)
        return (('ein' if th==1 else _num_to_words(th)) + 'tausend' + (_num_to_words(r) if r else ''))
    return str(n)

def _normalize_numbers(text: str) -> str:
    # Zahlen in Ziffern zu Zahlwörtern (gleiche Basis wie TTS-Eingabe), damit Whisper-Normalisierung nicht als Fehler zählt.
    def repl(m):
        s = m.group(0)
        try: return _num_to_words(int(s))
        except Exception: return s
    return re.sub(r'\d+', repl, text)

def normalize(text: str) -> str:
    text = text.lower().strip()
    text = text.replace('ß', 'ss').replace('ä','ae').replace('ö','oe').replace('ü','ue')
    text = _normalize_numbers(text)
    text = re.sub(r"[^\w ]+", " ", text, flags=re.UNICODE)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def postprocess(wav_in: Path, mp3_out: Path) -> None:
    mp3_out.parent.mkdir(parents=True, exist_ok=True)
    af = (
        "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,"
        "areverse,"
        "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15,"
        "areverse,"
        "loudnorm=I=-16:TP=-1.5:LRA=11"
    )
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(wav_in),
        "-af", af,
        "-ac", "1", "-ar", str(SAMPLE_RATE),
        "-c:a", "libmp3lame", "-b:a", "64k",
        str(mp3_out),
    ]
    subprocess.run(cmd, check=True)


def load_whisper(model_name: str):
    # Kompatibilität: av.open() in neuer Version kennt metadata_errors nicht mehr.
    try:
        import av
        _orig_open = av.open
        def _open(*a, **kw):
            kw.pop('metadata_errors', None)
            return _orig_open(*a, **kw)
        av.open = _open
    except Exception:
        pass
    from faster_whisper import WhisperModel
    # CPU reicht für kurze Clips und blockiert die GPU nicht dauerhaft.
    return WhisperModel(model_name, device="cpu", compute_type="int8")


def transcribe(model, audio_path: Path) -> str:
    segments, _info = model.transcribe(str(audio_path), language="de", beam_size=5, vad_filter=True)
    return " ".join(seg.text for seg in segments).strip()


def similar(a: str, b: str) -> bool:
    a = normalize(a)
    b = normalize(b)
    if not a or not b:
        return False
    if a == b:
        return True
    # Toleranz: kleine Abweichungen (Satzzeichen/Einzelwörter) kommen bei Whisper vor.
    a_words = a.split()
    b_words = b.split()
    if not a_words or not b_words:
        return False
    common = 0
    b_left = b_words[:]
    for w in a_words:
        if w in b_left:
            common += 1
            b_left.remove(w)
    ratio = common / max(len(a_words), len(b_words))
    return ratio >= 0.88


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--arbeit", default="scripts/vorleser/arbeit.json")
    ap.add_argument("--out", default="../brett-und-blatt-klaenge/vorleser")
    ap.add_argument("--ref", default="/home/clipponer/code/bub-grafik-vorleser/hoerproben/vorleser-stimme/referenz.wav")
    ap.add_argument("--ref-text", default="/home/clipponer/code/bub-grafik-vorleser/hoerproben/vorleser-stimme/referenz.txt")
    ap.add_argument("--limit", type=int, default=0, help="Nur die ersten N fehlenden rendern (0 = alle)")
    ap.add_argument("--whisper", default="small")
    ap.add_argument("--skip-whisper", action="store_true")
    ap.add_argument("--report", default="scripts/vorleser/render-bericht.json")
    args = ap.parse_args()

    work = json.loads(Path(args.arbeit).read_text(encoding="utf-8"))
    items = work["items"]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    ref = Path(args.ref)
    ref_text = Path(args.ref_text).read_text(encoding="utf-8").strip()

    todo = [it for it in items if not (out / f"{it['hash']}.mp3").exists()]
    if args.limit > 0:
        todo = todo[: args.limit]
    print(f"gesamt={len(items)} fehlend={len(todo)} ziel={out}")

    if not todo:
        report = {"total": len(items), "missing": 0, "rendered": 0, "skippedExisting": len(items), "failed": [], "mismatches": []}
        Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("nichts zu tun")
        return 0

    # Modell laden
    import torch
    from qwen_tts import Qwen3TTSModel

    dtype = torch.bfloat16
    model = Qwen3TTSModel.from_pretrained(
        "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
        device_map="cuda:0",
        dtype=dtype,
        attn_implementation="sdpa",
    )
    set_seed(SEED)
    prompt = model.create_voice_clone_prompt(ref_audio=str(ref), ref_text=ref_text, x_vector_only_mode=False)

    whisper = None if args.skip_whisper else load_whisper(args.whisper)

    rendered = 0
    failed = []
    mismatches = []
    for i, item in enumerate(todo, 1):
        target = out / f"{item['hash']}.mp3"
        text = item["text"]
        ok = False
        last_heard = ""
        try:
          for attempt in range(3):
            seed = SEED if attempt == 0 else SEED + attempt * 101
            set_seed(seed)
            wavs, sr = model.generate_voice_clone(
                text=text,
                language="German",
                voice_clone_prompt=prompt,
                max_new_tokens=MAX_NEW_TOKENS,
                do_sample=True,
                temperature=0.9,
                top_p=1.0,
                top_k=50,
                repetition_penalty=1.05,
                subtalker_dosample=True,
                subtalker_temperature=0.9,
                subtalker_top_p=1.0,
                subtalker_top_k=50,
            )
            with tempfile.TemporaryDirectory() as td:
                wav_path = Path(td) / "out.wav"
                # qwen-tts gibt numpy/torch arrays zurück; soundfile schreiben
                import soundfile as sf
                audio = wavs[0]
                if hasattr(audio, "cpu"):
                    audio = audio.cpu().numpy()
                sf.write(str(wav_path), audio, sr)
                postprocess(wav_path, target)
            if whisper is None:
                ok = True
                break
            try:
                heard = transcribe(whisper, target)
            except Exception as e:
                print(f"  WHISPER-FEHLER {i}/{len(todo)} hash={item['hash']}: {e}")
                heard = ""
            last_heard = heard
            if heard and similar(text, heard):
                ok = True
                break
            if heard:
                print(f"  MISMATCH {i}/{len(todo)} versuch={attempt+1} hash={item['hash']}\n    soll: {text}\n    ist:  {heard}")
            else:
                print(f"  KEIN WHISPER-ERGEBNIS {i}/{len(todo)} versuch={attempt+1} hash={item['hash']}")
        except Exception as e:
          print(f"  FEHLER {i}/{len(todo)} hash={item['hash']}: {e}")
          failed.append({"hash": item["hash"], "text": text, "error": str(e)})
          # defekte Teil-Datei entfernen
          try:
            if target.exists() and not ok:
              target.unlink()
          except Exception:
            pass
          continue
        if ok:
            rendered += 1
        else:
            mismatches.append({"hash": item["hash"], "text": text, "heard": last_heard})
        if i % 25 == 0 or i == len(todo):
            print(f"[{i}/{len(todo)}] gerendert={rendered} abweichungen={len(mismatches)}")
    report = {
        "total": len(items),
        "missingBefore": len(todo),
        "rendered": rendered,
        "skippedExisting": len(items) - len(todo),
        "failed": failed,
        "mismatches": mismatches,
        "voice": VOICE,
        "seed": SEED,
    }
    Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != 'mismatches'}, ensure_ascii=False))
    print(f"abweichungen={len(mismatches)} bericht={args.report}")
    return 0 if not failed else 2


if __name__ == "__main__":
    raise SystemExit(main())
