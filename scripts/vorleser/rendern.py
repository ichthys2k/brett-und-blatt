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


# --- Vergleich von Soll- und Whisper-Text -------------------------------------
# Whisper schreibt gesprochene Wörter wieder als Ziffern und Kürzel („fünf Zentimeter“ → „5 cm“,
# „1.440 Grad“ → „1.440 Grad“, „180 Grad minus 50 Grad“ → „180°-50°“). Für die Hörkontrolle werden
# beide Seiten deshalb in eine gemeinsame Form gebracht; verglichen wird zeichenweise ohne
# Leerzeichen, damit Whisper-Zerlegungen („Zahlengeraden“ / „Zahlen geraden“) nicht stören.
# Die Zahlwörter folgen bewusst packages/engine/src/anki/speech.ts.
SIMILARITY_THRESHOLD = 0.85

_ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fuenf', 'sechs', 'sieben', 'acht', 'neun',
         'zehn', 'elf', 'zwoelf', 'dreizehn', 'vierzehn', 'fuenfzehn', 'sechzehn', 'siebzehn',
         'achtzehn', 'neunzehn']
_TENS = ['', '', 'zwanzig', 'dreissig', 'vierzig', 'fuenfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig']


def _below_1000(n: int, one: str) -> str:
    h, r = divmod(n, 100)
    out = '' if h == 0 else ('hundert' if h == 1 else _ONES[h] + 'hundert')
    if r == 1:
        out += 'eins' if h else one
    elif r < 20:
        if r:
            out += _ONES[r]
    else:
        t, o = divmod(r, 10)
        out += ('' if not o else ('ein' if o == 1 else _ONES[o]) + 'und') + _TENS[t]
    return out


def _num_to_words(n: int) -> str:
    if n < 0:
        return 'minus ' + _num_to_words(-n)
    if n == 0:
        return 'null'
    if n >= 10 ** 12:
        return ' '.join(_ONES[int(d)] for d in str(n))
    billions, millions = n // 10 ** 9, (n % 10 ** 9) // 10 ** 6
    thousands, rest = (n % 10 ** 6) // 1000, n % 1000
    parts = []
    if billions:
        parts.append('eine Milliarde' if billions == 1 else _below_1000(billions, 'eins') + ' Milliarden')
    if millions:
        parts.append('eine Million' if millions == 1 else _below_1000(millions, 'eins') + ' Millionen')
    tail = ''
    if thousands:
        tail += 'tausend' if thousands == 1 else _below_1000(thousands, 'ein') + 'tausend'
    if rest and n >= 1000 and rest < 100:
        tail += ' und '
    if rest:
        tail += _below_1000(rest, 'eins')
    if tail:
        parts.append(tail)
    return ' '.join(parts)


def _digits_to_words(s: str) -> str:
    return ' '.join(_ONES[int(d)] for d in s)


# Einheiten und Zeichen, die Whisper abkürzt. Reihenfolge zählt (cm³ vor cm, °C vor °).
_UNITS = [
    ('kubikzentimeter', r'(?<![a-z0-9])cm\s*kubik'),
    ('kubikzentimeter', r'(?<![a-z])cc(?![a-z])'),
    ('kubikzentimeter', r'(?<![a-z0-9])cm\s*[³3]'),
    ('kubikmeter', r'(?<![a-z0-9])m\s*[³3]'),
    ('quadratzentimeter', r'(?<![a-z0-9])cm\s*[²2]'),
    ('quadratmeter', r'(?<![a-z0-9])m\s*[²2]'),
    ('kilometer', r'(?<![a-z])km(?![a-z])'),
    ('dezimeter', r'(?<![a-z])dm(?![a-z])'),
    ('zentimeter', r'(?<![a-z])cm(?![a-z])'),
    ('millimeter', r'(?<![a-z])mm(?![a-z])'),
    ('kilogramm', r'(?<![a-z])kg(?![a-z])'),
    ('milligramm', r'(?<![a-z])mg(?![a-z])'),
    ('milliliter', r'(?<![a-z])ml(?![a-z])'),
    ('gramm', r'(?<![a-z])g(?![a-z])'),
    ('meter', r'(?<![a-z])m(?![a-z])'),
    ('liter', r'(?<![a-z])l(?![a-z])'),
    ('prozent', r'%'),
    ('euro', r'€'),
    ('grad', r'°'),
]
_GREEK = {'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'λ': 'lambda', 'μ': 'mikro',
          'π': 'pi', 'σ': 'sigma', 'ω': 'omega'}
# Bruchzeichen, die Whisper aus dem Sprechtext zurückschreibt (Reihenfolge: ½ zuletzt, s. o.)
_FRACTIONS = [
    ('⅓', 'ein drittel'), ('⅔', 'zwei drittel'), ('¼', 'ein viertel'), ('¾', 'drei viertel'),
    ('⅕', 'ein fuenftel'), ('⅖', 'zwei fuenftel'), ('⅗', 'drei fuenftel'), ('⅘', 'vier fuenftel'),
    ('⅙', 'ein sechstel'), ('⅚', 'fuenf sechstel'), ('⅐', 'ein siebtel'), ('⅛', 'ein achtel'),
    ('⅜', 'drei achtel'), ('⅝', 'fuenf achtel'), ('⅞', 'sieben achtel'), ('⅑', 'ein neuntel'),
    ('⅒', 'ein zehntel'), ('½', 'ein halb'),
]

# Einzelbuchstaben, die Whisper als Namen zurückschreibt („C“ → „See“). Nur wenn der ganze
# kanonische Text ein solcher Name ist – sonst würde jedes „See“ zum Buchstaben.
_LETTER_NAMES = {
    'be': 'b', 'cee': 'c', 'see': 'c', 'de': 'd', 'dee': 'd', 'eh': 'e', 'ef': 'f', 'ge': 'g',
    'ha': 'h', 'jot': 'j', 'ka': 'k', 'ell': 'l', 'em': 'm', 'en': 'n', 'pe': 'p', 'ku': 'q',
    'er': 'r', 'es': 's', 'te': 't', 'vau': 'v', 'we': 'w', 'ix': 'x', 'ypsilon': 'y', 'zett': 'z',
}
# „sechseinhalb Kilogramm“ (= 6,5 kg) und „6,5 kg“ gleich behandeln
_HALF_WORDS = {'ein': 1, 'zwei': 2, 'drei': 3, 'vier': 4, 'fuenf': 5, 'sechs': 6, 'sieben': 7,
               'acht': 8, 'neun': 9, 'zehn': 10, 'elf': 11, 'zwoelf': 12}


def _price_words(m: re.Match) -> str:
    """„27,20 Euro“ → „siebenundzwanzig Euro zwanzig“ (so sprechen money() und speech.ts)."""
    euros, cents = int(m.group(1)), int(m.group(2))
    if euros == 0:
        return ' ' + _num_to_words(cents) + ' cent '
    if cents == 0:
        return ' ' + _num_to_words(euros) + ' euro '
    word = _num_to_words(euros) + ' euro ' + _num_to_words(cents)
    if cents < 10:
        word += ' cent'
    return ' ' + word + ' '


def _fraction_words(m: re.Match) -> str:
    """„4.9.“ → „vier Neuntel“, „9.12. Liter“ → „neun Zwölftel Liter“ (Whisper-Schreibweise)."""
    return ' ' + _num_to_words(int(m.group(1))) + ' ' + _num_to_words(int(m.group(2))) + 'stel '


def canonical(text: str) -> str:
    t = text.lower().replace('ß', 'ss').replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue')
    t = re.sub(r'°\s*[-–—]\s*', ' grad minus ', t)  # 180°-50°, 180°-alpha
    t = re.sub(r'°\s*c(?![a-z])', ' grad celsius ', t)
    t = re.sub(r'°\s*f(?![a-z])', ' grad fahrenheit ', t)
    for word, pattern in _UNITS:
        t = re.sub(pattern, ' ' + word + ' ', t)
    t = t.replace('grad celsius', 'grad').replace('grad fahrenheit', 'grad')
    # Abkürzungen, die Whisper stehen lässt (der Sprechtext schreibt sie aus)
    t = re.sub(r'\bz\.\s*b\.?', ' zum beispiel ', t)
    t = re.sub(r'\bd\.\s*h\.?', ' das heisst ', t)
    t = re.sub(r'\bbzw\.?', ' beziehungsweise ', t)
    t = re.sub(r'\busw\.?', ' und so weiter ', t)
    t = re.sub(r'\bca\.', ' circa ', t)
    # „sechseinhalb“ und „6,5“ sind dasselbe
    t = re.sub(r'\b(ein|zwei|drei|vier|fuenf|sechs|sieben|acht|neun|zehn|elf|zwoelf)einhalb\b',
               lambda m: ' ' + _num_to_words(_HALF_WORDS[m.group(1)]) + ' komma fuenf ', t)
    # Preise: 27,20 Euro
    t = re.sub(r'\b(\d+),(\d{2})\s*euro\b', _price_words, t)
    t = re.sub(r'\bcent\b', ' ', t)  # Whisper lässt „Cent“ weg oder schreibt es als „ct“
    # Brüche: 6.24. / 4.9. / 9.12. Liter; ein 33. ist „ein Dreiunddreißigstel“
    t = re.sub(r'\b(\d+)\.(\d{1,2})\.(?=\s*(?:liter|$))', _fraction_words, t)
    t = re.sub(r'(?<![a-z0-9])ein\s+(\d{1,2})\.(?=\s|$)', lambda m: ' ein ' + _num_to_words(int(m.group(1))) + 'stel ', t)
    for symbol, word in _GREEK.items():
        t = t.replace(symbol, ' ' + word + ' ')
    # Bruchzeichen wie im Sprechtext: „5 ½ kg“ = „fünfeinhalb Kilogramm“, „½“ = „ein Halb“
    t = re.sub(r'\b(\d+)\s*½', lambda m: ' ' + _num_to_words(int(m.group(1))) + ' komma fuenf ', t)
    for symbol, words in _FRACTIONS:
        t = t.replace(symbol, ' ' + words + ' ')
    t = re.sub(r'[·×]', ' mal ', t)
    # Bindestrich zwischen Zahl/Variable und Zahl ist ein Minus („3a-12“, „180°-50°“)
    t = re.sub(r'(?<=[a-z0-9])\s*[-–—]\s*(?=\d)', ' minus ', t)
    t = re.sub(r'(?<=\d)\s*[x*]\s*(?=\d)', ' mal ', t)
    # Deutsche Schreibweisen: 19.438 → 19438, 3,25 → drei komma zwei fünf
    t = re.sub(r'\b\d{1,3}(?:\.\d{3})+\b', lambda m: _num_to_words(int(m.group(0).replace('.', ''))), t)
    t = re.sub(r'\b(\d+),(\d+)\b',
               lambda m: _num_to_words(int(m.group(1))) + ' komma ' + _digits_to_words(m.group(2)), t)
    t = re.sub(r'\bein(?=hundert|tausend)', '', t)  # „eintausend“ und „1.000“ gleich behandeln
    t = re.sub(r'\d+', lambda m: _num_to_words(int(m.group(0))), t)
    t = re.sub(r'[^a-z0-9]', '', t)
    return _LETTER_NAMES.get(t, t)


def _levenshtein(a: str, b: str) -> int:
    if len(a) < len(b):
        a, b = b, a
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca != cb)))
        previous = current
    return previous[-1]


def similarity(a: str, b: str) -> float:
    """Ähnlichkeit 0…1 der kanonischen Formen; 1 = identisch."""
    ca, cb = canonical(a), canonical(b)
    if not ca or not cb:
        return 0.0
    return 1 - _levenshtein(ca, cb) / max(len(ca), len(cb))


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


def transcribe(model, audio_path: Path, language: str = "de") -> str:
    segments, _info = model.transcribe(str(audio_path), language=language, beam_size=5, vad_filter=True)
    return " ".join(seg.text for seg in segments).strip()


def similar(a: str, b: str) -> bool:
    return similarity(a, b) >= SIMILARITY_THRESHOLD


def run_batched(todo, file_of, out, model, prompt, whisper, args):
    """Gebündelte Aufnahme: mehrere Texte je generate_voice_clone-Aufruf (nach Länge sortiert, damit der längste
    Text im Stapel nicht alle ausbremst), Whisper-Kontrolle parallel auf der CPU. Fehlgeschlagene Texte eines Stapels
    werden bis zu dreimal mit anderem Seed neu aufgenommen; bei zu wenig Grafikspeicher wird der Stapel halbiert.
    Je Eintrag in der Arbeitsliste sind optional `language` (Sprache der Stimme, Standard German) und `whisper`
    (Sprache der Kontrolle, Standard de) erlaubt."""
    import torch
    import soundfile as sf
    from concurrent.futures import ThreadPoolExecutor

    todo = sorted(todo, key=lambda it: len(it["text"]))
    batches = [todo[i:i + args.batch] for i in range(0, len(todo), args.batch)]
    pool = ThreadPoolExecutor(max_workers=args.whisper_threads)
    rendered = 0
    failed, mismatches = [], []
    finished = 0

    def tokens_for(items):
        longest = max(len(it["text"]) for it in items)
        return min(MAX_NEW_TOKENS, max(120, int(longest * 2.5) + 100))

    def gen(items, seed):
        set_seed(seed)
        oom = False
        try:
            wavs, sr = model.generate_voice_clone(
                text=[it["text"] for it in items],
                language=[it.get("language", "German") for it in items],
                voice_clone_prompt=prompt,
                max_new_tokens=tokens_for(items),
                do_sample=True, temperature=0.9, top_p=1.0, top_k=50, repetition_penalty=1.05,
                subtalker_dosample=True, subtalker_temperature=0.9, subtalker_top_p=1.0, subtalker_top_k=50,
            )
            return [w.cpu().numpy() if hasattr(w, "cpu") else w for w in wavs], sr
        except torch.cuda.OutOfMemoryError:
            oom = True
        # Erst nach dem except-Block aufräumen: Solange die Ausnahme lebt, hält sie die Tensoren fest.
        import gc
        gc.collect()
        torch.cuda.empty_cache()
        if oom and len(items) == 1:
            raise RuntimeError("zu wenig Grafikspeicher für einen einzelnen Text")
        half = len(items) // 2
        print(f"  Speicher knapp, Stapel {len(items)} wird geteilt")
        a, sr = gen(items[:half], seed)
        b, _ = gen(items[half:], seed)
        return a + b, sr

    def evaluate(audio, sr, item):
        import tempfile as _tf
        with _tf.TemporaryDirectory() as td:
            wav_path = Path(td) / "out.wav"
            sf.write(str(wav_path), audio, sr)
            mp3 = Path(td) / "out.mp3"
            postprocess(wav_path, mp3)
            data = mp3.read_bytes()
            try:
                heard = transcribe(whisper, mp3, item.get("whisper", "de")) if whisper is not None else ""
            except Exception as e:
                print(f"  WHISPER-FEHLER hash={item['hash']}: {e}")
                heard = ""
        score = 1.0 if whisper is None else (similarity(item["text"], heard) if heard else 0.0)
        return data, heard, score

    for batch in batches:
        state = {it["hash"]: {"best": -1.0, "mp3": None, "heard": ""} for it in batch}
        pending = list(batch)
        for attempt in range(3):
            if not pending:
                break
            seed = SEED + attempt * 101
            try:
                wavs, sr = gen(pending, seed)
            except Exception as e:
                print(f"  FEHLER Stapel ({len(pending)} Texte): {e}")
                for it in pending:
                    failed.append({"hash": it["hash"], "text": it["text"], "error": str(e)})
                pending = []
                break
            results = list(pool.map(lambda pair: evaluate(pair[0], sr, pair[1]), zip(wavs, pending)))
            nxt = []
            for it, (data, heard, score) in zip(pending, results):
                st = state[it["hash"]]
                if score > st["best"]:
                    st["best"], st["mp3"] = score, data
                st["heard"] = heard
                if whisper is not None and not (heard and score >= SIMILARITY_THRESHOLD):
                    print(f"  MISMATCH versuch={attempt+1} hash={it['hash']} score={score:.2f}\n    soll: {it['text']}\n    ist:  {heard}")
                    nxt.append(it)
            pending = nxt
        failed_hashes = {f["hash"] for f in failed}
        for it in batch:
            st = state[it["hash"]]
            if st["mp3"] is not None and it["hash"] not in failed_hashes:
                (out / f"{file_of(it)}.mp3").write_bytes(st["mp3"])
                if st["best"] >= SIMILARITY_THRESHOLD or whisper is None:
                    rendered += 1
                else:
                    mismatches.append({"hash": it["hash"], "text": it["text"], "heard": st["heard"], "score": round(st["best"], 3)})
        finished += len(batch)
        print(f"[{finished}/{len(todo)}] gerendert={rendered} abweichungen={len(mismatches)}", flush=True)
    return rendered, failed, mismatches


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
    ap.add_argument("--ersatz", default="scripts/vorleser/ersatz.json", help="Neuaufnahmen: Hash -> neuer Dateiname ohne .mp3 (z. B. <hash>-2)")
    ap.add_argument("--nur-ersatz", action="store_true", help="Nur die Texte aus --ersatz rendern (neuer Dateiname fehlt)")
    ap.add_argument("--teil", default="", help="Aufteilen auf mehrere Läufe: k/n rendert nur Hashes mit hash mod n == k (eigener --report je Lauf)")
    ap.add_argument("--batch", type=int, default=1, help="Texte je Aufnahme-Aufruf (1 = einzeln wie bisher)")
    ap.add_argument("--whisper-threads", type=int, default=4, help="Parallele Whisper-Kontrollen (nur mit --batch > 1)")
    ap.add_argument("--seed", type=int, default=0, help="Anderer Start-Seed (z. B. 1433 für eine Neuaufnahme)")
    args = ap.parse_args()
    global SEED
    if args.seed:
        SEED = args.seed

    work = json.loads(Path(args.arbeit).read_text(encoding="utf-8"))
    items = work["items"]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    ref = Path(args.ref)
    ref_text = Path(args.ref_text).read_text(encoding="utf-8").strip()

    ersatz_path = Path(args.ersatz)
    ersatz = json.loads(ersatz_path.read_text(encoding="utf-8")) if ersatz_path.exists() else {}
    # Neuaufnahmen liegen unter eigenem Namen (Hash plus Zähler): Der Hash allein ist unbegrenzt zwischengespeichert.
    def file_of(it):
        return ersatz.get(it["hash"], it["hash"])
    todo = [it for it in items if not (out / f"{file_of(it)}.mp3").exists() and (not args.nur_ersatz or it["hash"] in ersatz)]
    if args.teil:
        k, n = (int(x) for x in args.teil.split("/"))
        todo = [it for it in todo if int(it["hash"], 16) % n == k]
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
    if args.batch > 1:
        rendered, failed, mismatches = run_batched(todo, file_of, out, model, prompt, whisper, args)
        todo_single = []
    else:
        todo_single = todo
    for i, item in enumerate(todo_single, 1):
        target = out / f"{file_of(item)}.mp3"
        text = item["text"]
        ok = False
        last_heard = ""
        best_score = -1.0
        best_mp3 = None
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
                heard = ""
                with tempfile.TemporaryDirectory() as td:
                    wav_path = Path(td) / "out.wav"
                    # qwen-tts gibt numpy/torch arrays zurück; soundfile schreiben
                    import soundfile as sf
                    audio = wavs[0]
                    if hasattr(audio, "cpu"):
                        audio = audio.cpu().numpy()
                    sf.write(str(wav_path), audio, sr)
                    attempt_mp3 = Path(td) / "out.mp3"
                    postprocess(wav_path, attempt_mp3)
                    mp3_bytes = attempt_mp3.read_bytes()
                    if whisper is None:
                        score = 1.0
                    else:
                        try:
                            heard = transcribe(whisper, attempt_mp3)
                        except Exception as e:
                            print(f"  WHISPER-FEHLER {i}/{len(todo)} hash={item['hash']}: {e}")
                            heard = ""
                        last_heard = heard
                        score = similarity(text, heard) if heard else 0.0
                if score > best_score:
                    best_score, best_mp3 = score, mp3_bytes
                if whisper is None or (heard and score >= SIMILARITY_THRESHOLD):
                    ok = True
                    break
                if heard:
                    print(f"  MISMATCH {i}/{len(todo)} versuch={attempt+1} hash={item['hash']} score={score:.2f}\n    soll: {text}\n    ist:  {heard}")
                else:
                    print(f"  KEIN WHISPER-ERGEBNIS {i}/{len(todo)} versuch={attempt+1} hash={item['hash']}")
        except Exception as e:
            print(f"  FEHLER {i}/{len(todo)} hash={item['hash']}: {e}")
            failed.append({"hash": item["hash"], "text": text, "error": str(e)})
            if best_mp3 is not None:
                target.write_bytes(best_mp3)
            else:
                target.unlink(missing_ok=True)
            continue
        if best_mp3 is not None:
            # Bei drei Fehlversuchen die ähnlichste Fassung behalten, nicht blind die letzte.
            target.write_bytes(best_mp3)
        if ok:
            rendered += 1
        else:
            mismatches.append({"hash": item["hash"], "text": text, "heard": last_heard, "score": round(best_score, 3)})
        if i % 25 == 0 or i == len(todo):
            print(f"[{i}/{len(todo)}] gerendert={rendered} abweichungen={len(mismatches)}")
    report = {
        "total": len(items),
        "missingBefore": len(todo),
        "rendered": rendered,
        "skippedExisting": len(items) - len(todo),
        "failed": failed,
        "mismatches": mismatches,
        "threshold": SIMILARITY_THRESHOLD,
        "voice": VOICE,
        "seed": SEED,
    }
    Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != 'mismatches'}, ensure_ascii=False))
    print(f"abweichungen={len(mismatches)} bericht={args.report}")
    return 0 if not failed else 2


if __name__ == "__main__":
    raise SystemExit(main())
